/**
 * 点呼一覧のモーダルと「運行の確認」から、デジタコの画面 (nuxt-dtako-admin、https://dtako.ippoan.org) を
 * 別タブで開くリンクを組み立てる。
 *
 * - デジタコの日報: `/operations/<運行NO>` (デジタコの行 = `source: "dtako"` で運行NO があるとき)
 * - 位置情報: `/dvr-map?vehicle=<車輌CD>&at=<YYYY-MM-DDTHH:MM>` (車輌CD が無ければ `vehicle_name=<車番>`)
 * - 日報を直す (一番星の運転日報): `/daily-report-edit?from=…&to=…&driver=…&vehicleCd=…`
 *
 * 組み立ては nuxt-dtako-admin の `app/utils/fuel-intank.ts` (`normalizeVehicleCd`・`compactVehicleName`・
 * `dvrMapQuery`・`dailyReportEditQuery`) を写したもの (別 repo なので import しない)。
 * デジタコの日時は末尾 `Z` でも中身は日本時間の壁時計なので、文字列の先頭をそのまま使う (時差を足さない)。
 */
import type { CrewRow, Unassigned, VehicleRow } from './tenko-book-table'

export const DTAKO_ORIGIN = 'https://dtako.ippoan.org'

/** 開くリンク 1 つ */
export interface DtakoLink {
  label: string
  icon: string
  url: string
}

/** 点呼一覧のモーダルに並べる 1 行 (車番・乗務員とリンク) */
export interface DtakoLinkRow {
  key: string
  /** 車両名 (所属未確定は空) */
  vehicle: string
  /** 乗務員名 (運行の無い車両は空) */
  crew: string
  links: DtakoLink[]
}

/** リンクの材料 (車両・乗務員・運行) */
export interface DtakoLinkTarget {
  vehicleCd: string | null
  vehicleName: string | null
  driver: string | null
  /** デジタコの運行NO (デジタコの行だけ) */
  unkoNo: string | null
  /** 出庫・帰庫 (デジタコの壁時計) */
  garageOutAt: string | null
  garageInAt: string | null
}

/**
 * 車輌CD の受け渡し用の形。数字だけなら先頭ゼロを落とした文字列 (全部 0 なら `"0"`)、それ以外は null。
 * 写し元: nuxt-dtako-admin `app/utils/fuel-intank.ts` `normalizeVehicleCd`
 */
export function normalizeVehicleCd(v: string | null | undefined): string | null {
  if (!v || !/^\d+$/.test(v)) return null
  return v.replace(/^0+(?=\d)/, '')
}

/**
 * 車番の空白を詰めた形 (空なら null)。
 * 写し元: nuxt-dtako-admin `app/utils/fuel-intank.ts` `compactVehicleName`
 */
export function compactVehicleName(v: string | null | undefined): string | null {
  const s = (v ?? '').replace(/\s+/g, '')
  return s === '' ? null : s
}

/** デジタコの壁時計 → `YYYY-MM-DDTHH:MM` (時差を足さない) */
function wallClockMinute(wallClock: string): string {
  return wallClock.slice(0, 16).replace(' ', 'T')
}

/** `YYYY-MM-DD` (日時の先頭) を days 日ずらす。写し元: nuxt-dtako-admin `app/utils/fuel-intank.ts` `shiftDate` */
function shiftDay(ymd: string, days: number): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10)
}

/** デジタコの日報 (運行の詳細) の URL */
export function dtakoReportUrl(unkoNo: string): string {
  return `${DTAKO_ORIGIN}/operations/${encodeURIComponent(unkoNo)}`
}

/**
 * 位置情報 (`/dvr-map`) の URL。`at` は出庫 (壁時計)、無ければ選んだ日の 0:00。
 * 車の指定は車輌CD、無ければ車番。どちらも無ければ null。
 * 写し元: nuxt-dtako-admin `app/utils/fuel-intank.ts` `dvrMapQuery`
 */
export function dvrMapUrl(t: DtakoLinkTarget, date: string): string | null {
  const at = t.garageOutAt ? wallClockMinute(t.garageOutAt) : `${date}T00:00`
  const vehicle = normalizeVehicleCd(t.vehicleCd)
  const name = compactVehicleName(t.vehicleName)
  let car: Record<string, string>
  if (vehicle) car = { vehicle }
  else if (name) car = { vehicle_name: name }
  else return null
  return `${DTAKO_ORIGIN}/dvr-map?${new URLSearchParams({ ...car, at })}`
}

/**
 * 日報を直す (`/daily-report-edit`) の URL。from は出庫の日 0:00、to は帰庫の日の**翌日** 23:59
 * (日報の一覧は読取日で絞るので、帰庫より後に読み取った運行を落とさない)。
 * 片方しか無ければもう片方の日、どちらも無ければ選んだ日 (to はその翌日)。乗務員名・車輌CD (1〜8 桁) は有るときだけ。
 * 写し元: nuxt-dtako-admin `app/utils/fuel-intank.ts` `dailyReportEditQuery`
 */
export function dailyReportEditUrl(t: DtakoLinkTarget, date: string): string {
  const out = t.garageOutAt || t.garageInAt
  const back = t.garageInAt || t.garageOutAt
  const from = out ? out.slice(0, 10) : date
  const to = shiftDay(back || date, 1)
  const query: Record<string, string> = { from: `${from}T00:00`, to: `${to}T23:59` }
  const driver = t.driver?.trim()
  if (driver) query.driver = driver
  const vehicleCd = normalizeVehicleCd(t.vehicleCd)
  if (vehicleCd && vehicleCd.length <= 8) query.vehicleCd = vehicleCd
  return `${DTAKO_ORIGIN}/daily-report-edit?${new URLSearchParams(query)}`
}

/**
 * 並べるリンク (デジタコの日報 → 位置情報 → 日報を直す)。
 * 運行NO が無ければ日報なし、車が無ければ位置情報なし、乗務員が居なければ日報を直すなし
 */
export function dtakoLinks(t: DtakoLinkTarget, date: string): DtakoLink[] {
  const links: DtakoLink[] = []
  if (t.unkoNo) links.push({ label: 'デジタコの日報', icon: 'i-lucide-file-text', url: dtakoReportUrl(t.unkoNo) })
  const map = dvrMapUrl(t, date)
  if (map) links.push({ label: '位置情報', icon: 'i-lucide-map-pin', url: map })
  if (t.driver?.trim()) links.push({ label: '日報を直す', icon: 'i-lucide-pencil', url: dailyReportEditUrl(t, date) })
  return links
}

/** 車両の乗務員 1 人 → 材料 (運行NO はデジタコの行だけ。点呼簿の `crewSlots` と同じ) */
export function crewLinkTarget(v: VehicleRow, c: CrewRow): DtakoLinkTarget {
  return {
    vehicleCd: v.vehicle_cd,
    vehicleName: v.vehicle_name,
    driver: c.name,
    unkoNo: (c.source === 'dtako' ? c.operations[0]?.unko_no : undefined) || null,
    garageOutAt: c.garage_out_at,
    garageInAt: c.garage_in_at,
  }
}

/** 運行の無い車両 → 材料 (位置情報だけになる) */
export function vehicleLinkTarget(v: VehicleRow): DtakoLinkTarget {
  return { vehicleCd: v.vehicle_cd, vehicleName: v.vehicle_name, driver: null, unkoNo: null, garageOutAt: null, garageInAt: null }
}

/** 所属未確定の乗務員 → 材料 (車両が分からないので日報を直すだけになる) */
export function unassignedLinkTarget(u: Unassigned): DtakoLinkTarget {
  return { vehicleCd: null, vehicleName: null, driver: u.row.name, unkoNo: null, garageOutAt: u.row.garage_out_at, garageInAt: u.row.garage_in_at }
}

/** 営業所の車両 → 点呼一覧のモーダルの行 (車両 × 乗務員。運行の無い車両は車両だけ) */
export function vehicleLinkRows(vehicles: VehicleRow[], date: string): DtakoLinkRow[] {
  return vehicles.flatMap((v) => {
    if (!v.crews.length) return [{ key: v.vehicle_cd, vehicle: v.vehicle_name, crew: '', links: dtakoLinks(vehicleLinkTarget(v), date) }]
    return v.crews.map(c => ({
      key: `${v.vehicle_cd}/${c.employee_id}`,
      vehicle: v.vehicle_name,
      crew: c.name,
      links: dtakoLinks(crewLinkTarget(v, c), date),
    }))
  })
}

/** 所属未確定 → 点呼一覧のモーダルの行 */
export function unassignedLinkRows(unassigned: Unassigned[], date: string): DtakoLinkRow[] {
  return unassigned.map(u => ({ key: u.row.employee_id, vehicle: '', crew: u.row.name, links: dtakoLinks(unassignedLinkTarget(u), date) }))
}
