/**
 * 点呼簿の画面が叩く API の型と呼び出しをここに集約する。
 *
 * - `/api/tenko-book/*` は rust-tenko-book-worker (auth-worker `/alc-proxy` 経由)
 *
 * 画面からは `/api/proxy/api/...` を叩く (server/api/proxy が auth-worker に渡す)。
 * fetch の実体は引数で受ける (画面は $fetch、テストは偽物)。
 */

import type { VehicleBook } from './tenko-book-table'
import type { OfficeSources, SourceKind } from './office-sources'
import type { TenkoLinkBody, TenkoLinkHistory, TenkoLinksResponse } from './tenko-links'

export const API_BASE = '/api/proxy/api'
export const TENKO_BOOK_BASE = `${API_BASE}/tenko-book`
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
    /** 1 日分の点呼簿 (営業所ごとの車両 + 所属未確定)。date は JST の YYYY-MM-DD */
    vehicleBook(date: string): Promise<VehicleBook> {
      return fetcher<VehicleBook>(`${TENKO_BOOK_BASE}/vehicle-book`, { query: { date } })
    },
    /** 営業所の対応表と選択肢 */
    officeSources(): Promise<OfficeSources> {
      return fetcher<OfficeSources>(`${TENKO_BOOK_BASE}/office-sources`)
    },
    /** 対応表の 1 件を登録・変更する */
    async putOfficeSource(source: SourceKind, code: string, officeId: string): Promise<void> {
      await fetcher(officeSourceUrl(source, code), { method: 'PUT', body: { office_id: officeId } })
    },
    /** 対応表の 1 件を消す (未設定に戻す) */
    async deleteOfficeSource(source: SourceKind, code: string): Promise<void> {
      await fetcher(officeSourceUrl(source, code), { method: 'DELETE' })
    },
    /** 乗務前・乗務後の欄に点呼を手で借りる (`tenko_record_id: null` でやめる) */
    async postTenkoLink(body: TenkoLinkBody): Promise<void> {
      await fetcher(`${TENKO_BOOK_BASE}/tenko-links`, { method: 'POST', body })
    },
    /** その行 (運行NO × 乗務員) の手で借りた履歴 (新しい順) */
    async tenkoLinks(date: string, unkoNo: string, employeeId: string): Promise<TenkoLinkHistory[]> {
      const res = await fetcher<TenkoLinksResponse>(`${TENKO_BOOK_BASE}/tenko-links`, {
        query: { date, unko_no: unkoNo, employee_id: employeeId },
      })
      return res.links
    },
  }
}

/** 対応表の 1 件の URL (code は path に入るので encode する) */
export function officeSourceUrl(source: SourceKind, code: string): string {
  return `${TENKO_BOOK_BASE}/office-sources/${source}/${encodeURIComponent(code)}`
}

export type TenkoBookApi = ReturnType<typeof createTenkoBookApi>

/** fetch のエラーの HTTP status (読めなければ undefined)。401 で /login へ戻す判定に使う */
export function errorStatus(e: unknown): number | undefined {
  if (!e || typeof e !== 'object') return undefined
  const f = e as { status?: number, statusCode?: number }
  return f.status ?? f.statusCode
}
