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
import type { BulkLocationBody, BulkLocationResult, LocationBody, LocationHistory, LocationsResponse } from './tenko-locations'
import type { EntriesResponse, EntryBody, EntryHistory, EntrySlot } from './tenko-book-entries'
import type { MailPreview, MailRecipient, MailRecipientBody, MailRecipientsResponse, MailSendResult } from './mail-recipients'

export const API_BASE = '/api/proxy/api'
export const TENKO_BOOK_BASE = `${API_BASE}/tenko-book`
/** 毎朝 7 時のメールの宛先 (notify-worker。`?group=tenko-book` でグループ「点呼簿」) */
export const MAIL_RECIPIENTS_BASE = `${API_BASE}/notify/alert-mail`
/** notify-worker の口で読み書きするグループ (worker 側でグループ「点呼簿」に対応する) */
export const MAIL_GROUP = 'tenko-book'
/** `GET /api/tenko-book/health` */
export interface Health {
  ok: boolean
}

/** `GET /api/tenko-book/me` の結び付いた社員 (role は manager / admin などの役割) */
export interface MeEmployee {
  name: string
  role: string[]
}

/**
 * `GET /api/tenko-book/me` (ログイン中の人)。
 * `allowed` は点呼簿を開けるか (運行管理者だけ。無い古い worker は開けるとみなす)
 */
export interface Me {
  tenant_id: string
  email: string
  allowed?: boolean
  employee?: MeEmployee | null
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
  /** 403 `not_manager` (運行管理者でない) のとき。どの口でも同じ「開けません」を出すため */
  onNotManager?: () => void
  request: RequestFn
}

/**
 * JWT を Bearer で載せ、401 なら認証状態を捨てて /login へ戻してからエラーを投げ直す fetcher。
 * 403 `not_manager` なら `onNotManager` を呼んでから投げ直す。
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
      else if (isNotManagerError(e)) {
        deps.onNotManager?.()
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
    /** 点呼の場所 (営業所) を登録する (`office_id: null` で登録をやめる) */
    async postTenkoLocation(body: LocationBody): Promise<void> {
      await fetcher(`${TENKO_BOOK_BASE}/tenko-locations`, { method: 'POST', body })
    },
    /** その日の場所が空の点呼を、端末の営業所でまとめて登録する */
    postTenkoLocationsBulk(body: BulkLocationBody): Promise<BulkLocationResult> {
      return fetcher<BulkLocationResult>(`${TENKO_BOOK_BASE}/tenko-locations/bulk`, { method: 'POST', body })
    },
    /** その点呼の場所の登録の履歴 (新しい順) */
    async tenkoLocations(tenkoRecordId: string): Promise<LocationHistory[]> {
      const res = await fetcher<LocationsResponse>(`${TENKO_BOOK_BASE}/tenko-locations`, {
        query: { tenko_record_id: tenkoRecordId },
      })
      return res.locations
    },
    /** 点呼簿の欄に手で書く (`content: null` で手書きを消す) */
    async postEntry(body: EntryBody): Promise<void> {
      await fetcher(`${TENKO_BOOK_BASE}/entries`, { method: 'POST', body })
    },
    /** その欄の手書きの履歴 (新しい順)。entryKey は中間だけ */
    async entries(date: string, rowKey: string, slot: EntrySlot, entryKey: string): Promise<EntryHistory[]> {
      const query: Record<string, string> = { date, row_key: rowKey, slot }
      if (entryKey) query.entry_key = entryKey
      const res = await fetcher<EntriesResponse>(`${TENKO_BOOK_BASE}/entries`, { query })
      return res.entries
    },
    /** その日の点呼簿のメールの見本 (件名と HTML)。date は JST の YYYY-MM-DD */
    mailPreview(date: string): Promise<MailPreview> {
      return fetcher<MailPreview>(`${TENKO_BOOK_BASE}/mail-preview`, { query: { date } })
    },
    /** その日の点呼簿のメールを宛先 (グループ「点呼簿」) へ今すぐ送る。date は JST の YYYY-MM-DD */
    mailSend(date: string): Promise<MailSendResult> {
      return fetcher<MailSendResult>(`${TENKO_BOOK_BASE}/mail-send`, { method: 'POST', query: { date } })
    },
    /** 毎朝 7 時のメールの宛先 (メールのある宛先と、グループ「点呼簿」に入っているか) */
    mailRecipients(): Promise<MailRecipientsResponse> {
      return fetcher<MailRecipientsResponse>(MAIL_RECIPIENTS_BASE, { query: { group: MAIL_GROUP } })
    },
    /** 宛先を作ってグループに入れる (同じメールが在れば入れるだけ) */
    postMailRecipient(body: MailRecipientBody): Promise<MailRecipient> {
      return fetcher<MailRecipient>(MAIL_RECIPIENTS_BASE, { method: 'POST', body, query: { group: MAIL_GROUP } })
    },
    /** 宛先をグループに入れる / 外す */
    async putMailRecipientMember(recipientId: string, member: boolean): Promise<void> {
      await fetcher(`${MAIL_RECIPIENTS_BASE}/${encodeURIComponent(recipientId)}`, {
        method: 'PUT',
        body: { member },
        query: { group: MAIL_GROUP },
      })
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

/** worker の 403 `{"error":"not_manager"}` (運行管理者でない) か */
export function isNotManagerError(e: unknown): boolean {
  return errorStatus(e) === 403 && (e as { data?: { error?: unknown } }).data?.error === 'not_manager'
}
