/**
 * 過去の点呼の場所 (点呼の営業所) を後から登録する画面の組み立て。
 *
 * - 口は rust-tenko-book-worker の `POST /api/tenko-book/tenko-locations` (1 件。`office_id: null` で登録をやめる)、
 *   `POST /api/tenko-book/tenko-locations/bulk` (その日の場所が空の点呼を端末の営業所でまとめて) と
 *   `GET /api/tenko-book/tenko-locations?tenko_record_id=` (その点呼の履歴。新しい順)
 * - 点呼の場所の出し方は worker の優先順 (登録した場所 → 記録の場所 → 端末の営業所で補った値)。
 *   空か補った値の点呼が「場所を登録」の対象 (`isLocationBlank`)
 */

import {
  EMPTY,
  formatTenkoTime,
  isLocationBlank,
  officeHeading,
  otherTenkos,
  previousLabel,
  shownReason,
  type Row,
  type TenkoListItem,
  type VehicleBook,
} from './tenko-book-table'

/** `POST /api/tenko-book/tenko-locations` の body */
export interface LocationBody {
  tenko_record_id: string
  /** null = 登録をやめる (記録の値に戻す) */
  office_id: string | null
  reason: string
  previous_label: string
  changed_by_name: string
}

/** 保存の body。previous_label は今その点呼に出ている場所 (空なら「空欄」)。理由は前後の空白を除く */
export function locationBody(item: Pick<TenkoListItem, 'id' | 'location'>, officeId: string | null, reason: string, changedBy: string): LocationBody {
  return {
    tenko_record_id: item.id,
    office_id: officeId,
    reason: reason.trim(),
    previous_label: previousLabel(item.location === EMPTY ? '' : item.location),
    changed_by_name: changedBy,
  }
}

/** `POST /api/tenko-book/tenko-locations/bulk` の body */
export interface BulkLocationBody {
  date: string
  reason: string
  changed_by_name: string
}

export function bulkLocationBody(date: string, reason: string, changedBy: string): BulkLocationBody {
  return { date, reason: reason.trim(), changed_by_name: changedBy }
}

/** `POST /api/tenko-book/tenko-locations/bulk` の応答 */
export interface BulkLocationResult {
  registered: number
  /** 端末の営業所が 1 つに決まらず飛ばした件数 */
  skipped_ambiguous: number
}

/** まとめて登録の結果の文言 */
export function bulkLocationMessage(r: BulkLocationResult): string {
  const base = `${r.registered} 件を登録しました`
  return r.skipped_ambiguous ? `${base} (営業所が決まらない ${r.skipped_ambiguous} 件は飛ばしました)` : base
}

/** 履歴 1 行 (pg.rs `LocationHistory`) */
export interface LocationHistory {
  office_id: string | null
  /** 営業所名 (登録をやめた行は null) */
  office_name: string | null
  reason: string
  previous_label: string
  changed_by_name: string
  created_at: string
}

/** `GET /api/tenko-book/tenko-locations` の応答 */
export interface LocationsResponse {
  locations: LocationHistory[]
}

/** 履歴の 1 行 (画面の文言) */
export interface LocationHistoryItem {
  key: string
  /** 変えた日時 (JST) */
  changedAt: string
  changedBy: string
  previous: string
  /** 登録した営業所 (やめた行は「登録をやめた」) */
  office: string
  reason: string
}

/** 履歴を新しい順に */
export function locationHistoryItems(list: LocationHistory[]): LocationHistoryItem[] {
  return [...list]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((l, i) => ({
      key: `${l.created_at}/${i}`,
      // 日付を必ず出す (date に空を渡して「MM/DD HH:MM」に)
      changedAt: formatTenkoTime(l.created_at, ''),
      changedBy: l.changed_by_name || EMPTY,
      previous: l.previous_label || EMPTY,
      office: l.office_id ? l.office_name || EMPTY : '登録をやめた',
      reason: shownReason(l.reason),
    }))
}

/** 場所に選べる営業所 (その日の点呼簿の営業所。「会社名 営業所名」) */
export function locationOfficeOptions(book: VehicleBook): { label: string, value: string }[] {
  return book.offices.map(o => ({ label: officeHeading(o.office_name, o.company_name), value: o.office_id }))
}

/** その日の場所が空 (補った値を含む) の点呼の件数 (営業所の行と所属未確定の全部。同じ点呼は 1 件) */
export function blankLocationCount(book: VehicleBook): number {
  const rows: Row[] = [
    ...book.offices.flatMap(o => o.vehicles.flatMap(v => v.crews)),
    ...book.unassigned.map(u => u.row),
  ]
  const blank = new Set<string>()
  for (const row of rows) {
    for (const t of [row.pre, row.post, ...otherTenkos(row)]) {
      if (t && isLocationBlank(t)) blank.add(t.id)
    }
  }
  return blank.size
}

/** 点呼簿の上の注意 (0 件なら null) */
export function blankLocationNotice(count: number): string | null {
  return count ? `場所が空の点呼が ${count} 件あります` : null
}
