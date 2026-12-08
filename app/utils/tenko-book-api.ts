/**
 * 点呼簿の画面が叩く API の型と呼び出しをここに集約する。
 *
 * - `/api/tenko-book/*` は rust-tenko-book-worker (auth-worker `/alc-proxy` 経由)
 * - `/api/tenko/records` は alc-tenko-worker (同じ proxy で振り分け済み)
 *
 * 画面からは `/api/proxy/api/...` を叩く (server/api/proxy が auth-worker に渡す)。
 * fetch の実体は引数で受ける (画面は $fetch、テストは偽物)。
 */

import { jstDayRange, type TenkoRecord, type TenkoRecordsResponse } from './tenko-book-table'

export const API_BASE = '/api/proxy/api'
export const TENKO_BOOK_BASE = `${API_BASE}/tenko-book`
/** 点呼記録の一覧 (alc-tenko-worker `GET /tenko/records`) */
export const TENKO_RECORDS_URL = `${API_BASE}/tenko/records`

/** worker の 1 ページの件数の上限 (alc-tenko-worker models.rs `paging`: 既定 50・上限 100) */
export const RECORDS_PER_PAGE = 100

/** `GET /api/tenko-book/health` */
export interface Health {
  ok: boolean
}

/** `GET /api/tenko-book/me` (ログイン中の人) */
export interface Me {
  tenant_id: string
  email: string
}

export interface FetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number>
  headers?: Record<string, string>
}

export type Fetcher = <T>(url: string, options?: FetchOptions) => Promise<T>

/** 実際に HTTP を投げる関数 ($fetch に渡す形)。画面は $fetch、テストは偽物 */
export type RequestFn = (url: string, options: {
  method: NonNullable<FetchOptions['method']>
  body?: Record<string, unknown>
  query?: FetchOptions['query']
  headers: Record<string, string>
}) => Promise<unknown>

export interface AuthedFetcherDeps {
  /** 今の browser JWT (無ければ null) */
  token: () => string | null | undefined
  /** 401 (ログイン切れ) のとき認証状態を捨てる */
  clearAuth: () => void
  /** 401 のとき /login へ戻す */
  toLogin: () => unknown
  request: RequestFn
}

/**
 * JWT を Bearer で載せ、401 なら認証状態を捨てて /login へ戻してからエラーを投げ直す fetcher。
 */
export function createAuthedFetcher(deps: AuthedFetcherDeps): Fetcher {
  return async <T>(url: string, options: FetchOptions = {}) => {
    const headers: Record<string, string> = { ...options.headers }
    const token = deps.token()
    if (token) headers.Authorization = `Bearer ${token}`
    try {
      return await deps.request(url, {
        method: options.method ?? 'GET',
        body: options.body as Record<string, unknown> | undefined,
        query: options.query,
        headers,
      }) as T
    }
    catch (e) {
      if (errorStatus(e) === 401) {
        deps.clearAuth()
        await deps.toLogin()
      }
      throw e
    }
  }
}

export function createTenkoBookApi(fetcher: Fetcher) {
  return {
    health(): Promise<Health> {
      return fetcher<Health>(`${TENKO_BOOK_BASE}/health`)
    },
    me(): Promise<Me> {
      return fetcher<Me>(`${TENKO_BOOK_BASE}/me`)
    },
    /** JST の 1 日 (YYYY-MM-DD) の点呼記録を全部 (1 ページ 100 件の上限を超えればページを回す) */
    async dayRecords(date: string): Promise<TenkoRecord[]> {
      const range = jstDayRange(date)
      const all: TenkoRecord[] = []
      for (let page = 1; ; page++) {
        const res = await fetcher<TenkoRecordsResponse>(TENKO_RECORDS_URL, {
          query: { ...range, page, per_page: RECORDS_PER_PAGE },
        })
        all.push(...res.records)
        if (res.records.length === 0 || all.length >= res.total) return all
      }
    },
  }
}

export type TenkoBookApi = ReturnType<typeof createTenkoBookApi>

/** fetch のエラーの HTTP status (読めなければ undefined)。401 で /login へ戻す判定に使う */
export function errorStatus(e: unknown): number | undefined {
  if (!e || typeof e !== 'object') return undefined
  const f = e as { status?: number, statusCode?: number }
  return f.status ?? f.statusCode
}
