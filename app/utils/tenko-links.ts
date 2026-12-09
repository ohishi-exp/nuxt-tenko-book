/**
 * 点呼簿の空欄 (乗務前・乗務後) に点呼を手で借りる画面の組み立て。
 *
 * - 口は rust-tenko-book-worker の `POST /api/tenko-book/tenko-links` (保存。`tenko_record_id: null` で借りるのをやめる) と
 *   `GET /api/tenko-book/tenko-links?date&unko_no&employee_id` (その行の履歴。crates/tenko-book/src/pg.rs `TenkoLinkHistory`)
 * - 欄の印 (※1) と備考は `tenko-book-table.ts` の `markRows`
 */

import { errorStatus, isNotManagerError } from './tenko-book-api'
import { NOT_MANAGER_TITLE } from './manager-gate'
import {
  EMPTY,
  collectTenkos,
  formatBookTime,
  formatTenkoTime,
  shownReason,
  type BookSlot,
  type LinkKind,
  type TenkoListItem,
  type TenkoSource,
  type VehicleBook,
} from './tenko-book-table'

/** `POST /api/tenko-book/tenko-links` の body */
export interface TenkoLinkBody {
  work_date: string
  unko_no: string
  employee_id: string
  kind: LinkKind
  /** null = 借りるのをやめる */
  tenko_record_id: string | null
  reason: string
  previous_label: string
  changed_by_name: string
}

/**
 * 保存の body。tenkoRecordId が null なら借りるのをやめる。理由は前後の空白を除く。
 * previous_label は今その欄に出ている文字 (空なら「空欄」)
 */
export function linkBody(
  slot: Pick<BookSlot, 'kind' | 'unkoNo' | 'employeeId' | 'previousLabel'>,
  date: string,
  tenkoRecordId: string | null,
  reason: string,
  changedBy: string,
): TenkoLinkBody {
  return {
    work_date: date,
    unko_no: slot.unkoNo,
    employee_id: slot.employeeId,
    kind: slot.kind,
    tenko_record_id: tenkoRecordId,
    reason: reason.trim(),
    previous_label: slot.previousLabel,
    changed_by_name: changedBy,
  }
}

/** 履歴 1 行 (pg.rs `TenkoLinkHistory`) */
export interface TenkoLinkHistory {
  kind: string
  tenko_record_id: string | null
  /** 借りた点呼の時刻 (UTC。やめた行は null) */
  recorded_at: string | null
  reason: string
  previous_label: string
  changed_by_name: string
  created_at: string
}

/** `GET /api/tenko-book/tenko-links` の応答 */
export interface TenkoLinksResponse {
  links: TenkoLinkHistory[]
}

/**
 * 借りる点呼の候補: その営業所の全行と所属未確定から、その乗務員の乗務前・乗務後・その他を集め、
 * 同じ点呼を 1 件にまとめて時刻順 (`collectTenkos`)。officeId に当たる営業所が無ければ所属未確定だけ
 */
export function borrowCandidates(book: VehicleBook, officeId: string, employeeId: string, date: string): TenkoListItem[] {
  const office = book.offices.find(o => o.office_id === officeId)
  const sources: TenkoSource[] = [
    ...(office?.vehicles ?? []).flatMap(v => v.crews.map(row => ({ row, vehicle: v.vehicle_name }))),
    ...book.unassigned.map(u => ({ row: u.row, vehicle: '' })),
  ]
  return collectTenkos(sources.filter(s => s.row.employee_id === employeeId), date)
}

/** 履歴の 1 行 (画面の文言) */
export interface LinkHistoryItem {
  key: string
  /** 変えた日時 (JST) */
  changedAt: string
  changedBy: string
  previous: string
  /** 借りた点呼の時刻 (やめた行は「借りるのをやめた」) */
  tenkoTime: string
  reason: string
}

/** 履歴のうち、その欄 (kind) の行を新しい順に */
export function linkHistoryItems(links: TenkoLinkHistory[], kind: LinkKind, date: string): LinkHistoryItem[] {
  return links
    .filter(l => l.kind === kind)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((l, i) => ({
      key: `${l.created_at}/${i}`,
      // 日付を必ず出す (date に空を渡して「MM/DD HH:MM」に)
      changedAt: formatTenkoTime(l.created_at, ''),
      changedBy: l.changed_by_name || EMPTY,
      previous: l.previous_label || EMPTY,
      tenkoTime: l.recorded_at ? formatBookTime(l.recorded_at, date) : '借りるのをやめた',
      reason: shownReason(l.reason),
    }))
}

/**
 * 保存する人の表示名 (ヘッダーの利用者名と同じ: メールアドレスなら @ の前)。無ければ空
 */
export function changedByName(username: string | null | undefined): string {
  if (!username) return ''
  return username.includes('@') ? username.split('@')[0]! : username
}

/** worker の 400 の error → 日本語 (手で借りる・場所の登録・手書きで共通) */
export const LINK_ERROR_MESSAGES: Record<string, string> = {
  invalid_body: '入力の形が正しくありません',
  invalid_kind: '欄の種類が正しくありません',
  invalid_unko_no: '運行NO がありません',
  invalid_reason: '理由を入れてください',
  invalid_changed_by_name: '利用者名が取れません。ログインし直してください',
  invalid_tenko_record: '選んだ点呼が見つかりません',
  employee_mismatch: '選んだ点呼は別の乗務員のものです',
  date_mismatch: '選んだ点呼はこの日のものではありません',
  invalid_employee: '乗務員が見つかりません',
  invalid_date: '日付が正しくありません',
  invalid_query: '問い合わせの形が正しくありません',
  invalid_office: '選んだ営業所が見つかりません',
  invalid_row_key: '書く行が分かりません (行・伝達事項の鍵の形が正しくありません。点呼簿を読み直してください)',
  invalid_slot: '書く欄の種類が正しくありません',
  invalid_entry_key: '中間の欄の鍵が正しくありません',
  invalid_content: '入力の形が正しくありません (時刻は HH:MM)',
}

export const SAVE_FAILED = '保存できませんでした。時間をおいてやり直してください'
export const HISTORY_FAILED = '履歴を取れませんでした。時間をおいてやり直してください'

/** 保存・履歴の取得に失敗したときの文言 (403 は権限 (`not_manager` は開けない理由)、400 は理由を日本語で、それ以外は fallback) */
export function linkErrorMessage(e: unknown, fallback: string = SAVE_FAILED): string {
  const status = errorStatus(e)
  if (isNotManagerError(e)) return NOT_MANAGER_TITLE
  if (status === 403) return 'この操作は運行管理者だけができます'
  if (status === 400) {
    const code = (e as { data?: { error?: unknown } }).data?.error
    return (typeof code === 'string' && LINK_ERROR_MESSAGES[code]) || '入力が正しくありません'
  }
  return fallback
}
