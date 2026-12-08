/**
 * 点呼簿の画面が叩く API の型と呼び出しをここに集約する。
 *
 * - `/api/tenko-book/*` は rust-tenko-book-worker (auth-worker `/alc-proxy` 経由)
 *
 * 画面からは `/api/proxy/api/...` を叩く (server/api/proxy が auth-worker に渡す)。
 * fetch の実体は引数で受ける (画面は $fetch、テストは偽物)。
 */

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

export function createTenkoBookApi(fetcher: Fetcher) {
  return {
    health(): Promise<Health> {
      return fetcher<Health>(`${TENKO_BOOK_BASE}/health`)
    },
    me(): Promise<Me> {
      return fetcher<Me>(`${TENKO_BOOK_BASE}/me`)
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
