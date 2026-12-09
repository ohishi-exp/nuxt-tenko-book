/**
 * 「運行の確認」画面 (営業所ごと・車両ごとの出庫・帰庫・運行の様子) を組み立てる。
 *
 * - 応答は点呼簿と同じ `GET /api/tenko-book/vehicle-book` (`VehicleBook`)
 * - 出庫・帰庫はデジタコの壁時計 (`Z` 付きだが日本時間。時差を足さない)
 * - 運行が 2 つ以上ある乗務員は、運行ごとに「出庫〜帰庫」を 1 行ずつ並べる (今は見せるだけ)
 */
import {
  EMPTY,
  formatDtakoWallClock,
  formatTrips,
  officeHeading,
  reasonLabel,
  type Operation,
  type Row,
  type VehicleBook,
  type VehicleRow,
} from './tenko-book-table'
import { crewLinkTarget, dtakoLinks, unassignedLinkTarget, vehicleLinkTarget, type DtakoLink } from './dtako-links'

/** 運行の確認の 1 行 */
export interface OperationRow {
  key: string
  /** 車両名 (所属未確定は「—」) */
  vehicle: string
  /** 乗務員名 (運行の無い車両は「—」) */
  crew: string
  /** 出庫 (デジタコ) */
  garageOut: string
  /** 帰庫 (デジタコ) */
  garageIn: string
  /** 運行が 2 つ以上のとき、運行ごとの「出庫〜帰庫」(1 つ以下なら空) */
  spans: string[]
  /** 運行の様子 (一番星) */
  trips: string[]
  /** デジタコの画面へのリンク (日報・位置情報・日報を直す。有るものだけ) */
  links: DtakoLink[]
}

export interface OperationUnassignedRow extends OperationRow {
  reason: string
}

export interface OperationSection {
  key: string
  heading: string
  rows: OperationRow[]
}

export interface OperationsView {
  offices: OperationSection[]
  unassigned: OperationUnassignedRow[]
  /** 表の上に出す注意 */
  notices: string[]
}

/** 運行ごとの「出庫〜帰庫」(壁時計。2 つ以上のときだけ並べる) */
export function operationSpans(ops: Operation[], date: string): string[] {
  if (ops.length < 2) return []
  return ops.map(o => `${formatDtakoWallClock(o.garage_out_at, date)}〜${formatDtakoWallClock(o.garage_in_at, date)}`)
}

function operationRow(key: string, vehicle: string, row: Row, ops: Operation[], date: string, links: DtakoLink[]): OperationRow {
  return {
    key,
    vehicle,
    crew: row.name,
    garageOut: formatDtakoWallClock(row.garage_out_at, date),
    garageIn: formatDtakoWallClock(row.garage_in_at, date),
    spans: operationSpans(ops, date),
    trips: formatTrips(row.trips),
    links,
  }
}

/** 車両 1 台 → 行 (乗務員ごと。乗務員が居なければ「—」の 1 行) */
export function vehicleOperationRows(v: VehicleRow, date: string): OperationRow[] {
  if (!v.crews.length) {
    return [{ key: v.vehicle_cd, vehicle: v.vehicle_name, crew: EMPTY, garageOut: EMPTY, garageIn: EMPTY, spans: [], trips: [EMPTY], links: dtakoLinks(vehicleLinkTarget(v), date) }]
  }
  return v.crews.map(c => operationRow(`${v.vehicle_cd}/${c.employee_id}`, v.vehicle_name, c, c.operations, date, dtakoLinks(crewLinkTarget(v, c), date)))
}

/** 一番星の取得の注意 */
export function ichibanNotices(ichiban: VehicleBook['ichiban']): string[] {
  if (!ichiban.ok) return ['一番星から運行の様子を取れませんでした']
  if (ichiban.truncated) return ['一番星の運行が多すぎて一部しか取れていません']
  return []
}

/** 応答 → 運行の確認の画面。date は選んだ日 */
export function buildOperationsView(book: VehicleBook, date: string): OperationsView {
  return {
    offices: book.offices.map(o => ({
      key: o.office_id,
      heading: officeHeading(o.office_name, o.company_name),
      rows: o.vehicles.flatMap(v => vehicleOperationRows(v, date)),
    })),
    unassigned: book.unassigned.map(u => ({
      ...operationRow(u.row.employee_id, EMPTY, u.row, [], date, dtakoLinks(unassignedLinkTarget(u), date)),
      reason: reasonLabel(u.reason),
    })),
    notices: ichibanNotices(book.ichiban),
  }
}
