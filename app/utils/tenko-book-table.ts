/**
 * 1 日分の点呼簿を、全ト協の「点呼記録簿」記入例の列で組み立てる。
 *
 * - 応答は rust-tenko-book-worker の `GET /api/tenko-book/vehicle-book?date=YYYY-MM-DD`
 *   (crates/tenko-book/src/vehicle_book.rs の `VehicleBook`。点呼の中身は book.rs の `Tenko`)
 * - 1 行 = 営業所の車両 × 乗務員 (運行の無い車両は運転者名を「—」にして車両だけ)
 * - 点呼の時刻 (`recorded_at`) は本物の UTC。表示は JST、日付の境目も JST
 * - デジタコの日時 (`garage_out_at` 等) は末尾に `Z` が付くが中身は日本時間の壁時計。
 *   時差を足さずに文字列の日付・時刻をそのまま使う (`formatDtakoWallClock`)
 * - 出庫・帰庫・運行の様子は「運行の確認」画面 (`operations-table.ts`) に出す
 */

/** 自己申告 (book.rs `SelfDeclaration`)。記録に無ければ null */
export interface SelfDeclaration {
  illness: boolean | null
  fatigue: boolean | null
  sleep_deprivation: boolean | null
}

/** 点呼 1 件 (book.rs `Tenko`) */
export interface Tenko {
  /** UTC の ISO 時刻 */
  recorded_at: string
  tenko_method: string
  alcohol_result: string | null
  alcohol_value: number | null
  manager_name: string | null
  self_declaration: SelfDeclaration
  daily_inspection: 'ok' | 'ng' | null
  instruction: string | null
  report_vehicle_road_status: string | null
  report_driver_alternation: string | null
  report_no_report: boolean | null
  temperature: number | null
  systolic: number | null
  diastolic: number | null
  location: string | null
}

/** 一番星の運行 1 件 (book.rs `Trip`) */
export interface Trip {
  customer_name: string
  origin: string
  dest: string
}

/** 乗務員 1 人の 1 日 (book.rs `Row`) */
export interface Row {
  employee_id: string
  name: string
  driver_cd: string | null
  pre: Tenko | null
  post: Tenko | null
  normal: Tenko | null
  /**
   * 乗務前の 2 件目以降・乗務後の最後以外・区別なしの全部 (時刻順)。
   * まだ出していない worker の版もあるので optional (無ければ `normal` を使う)
   */
  others?: Tenko[]
  /** デジタコの日時。`Z` 付きだが中身は日本時間の壁時計 (UTC ではない) */
  garage_out_at: string | null
  garage_in_at: string | null
  trips: Trip[]
}

/** デジタコの運行 1 件 (vehicle_book.rs `Operation`)。日時は壁時計 */
export interface Operation {
  unko_no: string
  garage_out_at: string | null
  garage_in_at: string | null
  departure_at: string | null
  return_at: string | null
}

/** 車両の乗務員 1 人 (vehicle_book.rs `CrewRow`) */
export interface CrewRow extends Row {
  operations: Operation[]
}

/** 車両 1 台 (vehicle_book.rs `VehicleRow`) */
export interface VehicleRow {
  vehicle_cd: string
  vehicle_name: string
  operated: boolean
  crews: CrewRow[]
}

export interface OfficeVehicles {
  office_id: string
  office_name: string
  company_name: string | null
  vehicles: VehicleRow[]
}

/** 所属未確定の理由 (vehicle_book.rs `VehicleReason`) */
export type VehicleReason = 'no_vehicle' | 'vehicle_unmapped'

/** 一番星の部門・デジタコの営業所 (book.rs `Affiliation`) */
export interface Affiliation {
  code: string
  name: string
}

export interface Unassigned {
  row: Row
  ichiban_dept: Affiliation | null
  dtako_office: Affiliation | null
  reason: VehicleReason
}

/** `GET /api/tenko-book/vehicle-book` の応答 */
export interface VehicleBook {
  date: string
  offices: OfficeVehicles[]
  unassigned: Unassigned[]
  /** 直近の運行の営業所が対応表に無く、どの営業所にも載らなかった車両の数 */
  unplaced_vehicle_count: number
  ichiban: { ok: boolean, truncated: boolean }
}

/** 無い欄の表示 */
export const EMPTY = '—'

const DAY_MS = 24 * 60 * 60 * 1000
const JST_OFFSET_MS = 9 * 60 * 60 * 1000
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function parseDate(date: string): number {
  const m = DATE_RE.exec(date)
  if (!m) throw new Error(`日付の形が違います: ${date}`)
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

function toDateString(utcMidnight: number): string {
  return new Date(utcMidnight).toISOString().slice(0, 10)
}

/** 日付を days 日ずらす (YYYY-MM-DD) */
export function shiftDate(date: string, days: number): string {
  return toDateString(parseDate(date) + days * DAY_MS)
}

/** 印刷の見出しの日付 (「2026年12月7日」。形が違えばそのまま) */
export function printDateLabel(date: string): string {
  const m = DATE_RE.exec(date)
  if (!m) return date
  return `${m[1]}年${Number(m[2])}月${Number(m[3])}日`
}

/** now の JST での前日 (YYYY-MM-DD)。画面の既定 */
export function yesterdayJst(now: Date): string {
  const today = toDateString(now.getTime() + JST_OFFSET_MS)
  return shiftDate(today, -1)
}

const WALL_CLOCK_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/

/** 「YYYY-MM-DDTHH:MM…」を、date と同じ日なら「HH:MM」、違えば「MM/DD HH:MM」に (読めなければ null) */
function clockOn(text: string, date: string): string | null {
  const m = WALL_CLOCK_RE.exec(text)
  if (!m) return null
  const [, y, mo, d, clock] = m
  if (`${y}-${mo}-${d}` === date) return clock!
  return `${mo}/${d} ${clock}`
}

/**
 * デジタコの出庫・帰庫の時刻 (HH:MM)。
 * 末尾に `Z` が付くが中身は日本時間の壁時計なので、時差を足さず文字列の日付・時刻をそのまま使う
 * (点呼の `recorded_at` は本物の UTC なので `formatTenkoTime` で JST に直す。取り違えないこと)。
 * 文字列の日付が date (YYYY-MM-DD) と違えば「12/08 03:10」のように日付も。
 * 無ければ「—」、形が読めなければ文字列のまま
 */
export function formatDtakoWallClock(wallClock: string | null, date: string): string {
  if (!wallClock) return EMPTY
  return clockOn(wallClock, date) ?? wallClock
}

/**
 * 点呼日時 (本物の UTC → JST の「HH:MM」)。JST の日付が date と違えば「12/08 03:10」。
 * 読めなければ文字列のまま
 */
export function formatTenkoTime(recordedAt: string, date: string): string {
  const ms = Date.parse(recordedAt)
  if (Number.isNaN(ms)) return recordedAt
  return clockOn(new Date(ms + JST_OFFSET_MS).toISOString(), date)!
}

/**
 * 運行の様子 (「発地→着地」を 1 行ずつ)。得意先は出さない。
 * 発地も着地も空の明細は出さず、同じ「発地→着地」は最初に出た順で 1 行にまとめる (回数は付けない)。
 * 何も残らなければ「—」1 行
 */
export function formatTrips(trips: Trip[]): string[] {
  const routes = new Set<string>()
  for (const t of trips) {
    if (!t.origin && !t.dest) continue
    routes.add(`${t.origin || EMPTY}→${t.dest || EMPTY}`)
  }
  return routes.size ? [...routes] : [EMPTY]
}

/** 営業所の見出し (「会社名 営業所名」。会社名が無ければ営業所名だけ) */
export function officeHeading(officeName: string, companyName?: string | null): string {
  return companyName ? `${companyName} ${officeName}` : officeName
}

/** 記録簿の点呼 1 件の欄 */
export type KirokuField =
  | 'time'
  | 'method'
  | 'detector'
  | 'drunk'
  | 'health'
  | 'sleep'
  | 'inspection'
  | 'vehicleRoad'
  | 'alternation'
  | 'instruction'
  | 'other'
  | 'manager'

export const FIELD_LABELS: Record<KirokuField, string> = {
  time: '点呼日時',
  method: '点呼方法',
  detector: 'アルコール検知器の使用の有無',
  drunk: '酒気帯びの有無',
  health: '疾病・疲労等の状況',
  sleep: '睡眠の状況',
  inspection: '日常点検の状況',
  vehicleRoad: '自動車・道路及び運行の状況',
  alternation: '交替運転者に対する通知',
  instruction: '指示事項',
  other: 'その他必要な事項',
  manager: '点呼執行者',
}

/**
 * 表の列見出し (語の切れ目で改行した行の並び。各行は折り返さない)。
 * つなげると `FIELD_LABELS` と同じ文字列になる
 */
export const FIELD_HEADING_LINES: Record<KirokuField, string[]> = {
  time: ['点呼', '日時'],
  method: ['点呼', '方法'],
  detector: ['アルコール検知器の', '使用の有無'],
  drunk: ['酒気帯び', 'の有無'],
  health: ['疾病・疲労等', 'の状況'],
  sleep: ['睡眠の', '状況'],
  inspection: ['日常点検の', '状況'],
  vehicleRoad: ['自動車・道路及び', '運行の状況'],
  alternation: ['交替運転者に', '対する通知'],
  instruction: ['指示', '事項'],
  other: ['その他', '必要な事項'],
  manager: ['点呼', '執行者'],
}

export type PhaseKey = 'pre' | 'mid' | 'post'

export interface Phase {
  key: PhaseKey
  label: string
  fields: KirokuField[]
}

/**
 * 記入例の 3 つの点呼と、その欄 (記入例の順)。
 * 乗務途中点呼 (中間点呼) には乗務前・乗務後に入らなかった点呼 (`otherTenkos`) を全部入れる。
 * 全部の点呼は別に点呼一覧 (`collectTenkos`) でも見せる
 */
export const PHASES: Phase[] = [
  {
    key: 'pre',
    label: '乗務前点呼',
    fields: ['time', 'method', 'detector', 'drunk', 'health', 'sleep', 'inspection', 'instruction', 'other', 'manager'],
  },
  {
    key: 'mid',
    label: '乗務途中点呼 (中間点呼)',
    fields: ['time', 'method', 'detector', 'drunk', 'health', 'sleep', 'instruction', 'other', 'manager'],
  },
  {
    key: 'post',
    label: '乗務後点呼',
    fields: ['time', 'method', 'detector', 'drunk', 'vehicleRoad', 'alternation', 'instruction', 'other', 'manager'],
  },
]

/** 酒気帯びの有無 (normal で値 0 / pass は「無」、検知・超過は「有 (値)」、測定エラー、無ければ「—」) */
export function formatDrunk(result: string | null, value: number | null): string {
  if (!result) return EMPTY
  const detected = `有${value != null ? ` (${value.toFixed(2)})` : ''}`
  switch (result) {
    case 'normal':
      return value != null && value > 0 ? detected : '無'
    case 'pass':
      return '無'
    case 'fail':
    case 'over':
      return detected
    case 'error':
      return '測定エラー'
    default:
      return result
  }
}

/** 疾病・疲労等 (どちらか true で「有」、両方 false で「無」、分からなければ「—」) */
export function formatHealth(d: SelfDeclaration): string {
  if (d.illness || d.fatigue) return '有'
  if (d.illness === false && d.fatigue === false) return '無'
  return EMPTY
}

/** 睡眠の状況 (不足 / 良 / —) */
export function formatSleep(d: SelfDeclaration): string {
  if (d.sleep_deprivation == null) return EMPTY
  return d.sleep_deprivation ? '不足' : '良'
}

/** 日常点検の状況 (良 / 否 / —) */
export function formatInspection(v: Tenko['daily_inspection']): string {
  if (v === 'ok') return '良'
  if (v === 'ng') return '否'
  return EMPTY
}

/** その他必要な事項 (「体温 36.5 / 血圧 120/80」。無ければ「—」) */
export function formatOther(t: Pick<Tenko, 'temperature' | 'systolic' | 'diastolic'>): string {
  const parts: string[] = []
  if (t.temperature != null) parts.push(`体温 ${t.temperature.toFixed(1)}`)
  if (t.systolic != null && t.diastolic != null) parts.push(`血圧 ${t.systolic}/${t.diastolic}`)
  return parts.length ? parts.join(' / ') : EMPTY
}

/** 乗務後の報告 (報告なしなら「異常なし」、空なら「—」) */
export function formatReport(text: string | null, noReport: boolean | null): string {
  if (noReport) return '異常なし'
  return text || EMPTY
}

export type KirokuCell = Record<KirokuField, string>

/** 点呼 1 件 → 記録簿の欄 (点呼が無ければ全部「—」)。date は選んだ日 */
export function toKirokuCell(t: Tenko | null, date: string): KirokuCell {
  if (!t) {
    return Object.fromEntries(Object.keys(FIELD_LABELS).map(k => [k, EMPTY])) as KirokuCell
  }
  return {
    time: formatTenkoTime(t.recorded_at, date),
    method: t.tenko_method || EMPTY,
    detector: t.alcohol_result ? '有' : '無',
    drunk: formatDrunk(t.alcohol_result, t.alcohol_value),
    health: formatHealth(t.self_declaration),
    sleep: formatSleep(t.self_declaration),
    inspection: formatInspection(t.daily_inspection),
    vehicleRoad: formatReport(t.report_vehicle_road_status, t.report_no_report),
    alternation: formatReport(t.report_driver_alternation, t.report_no_report),
    instruction: t.instruction || EMPTY,
    other: formatOther(t),
    manager: t.manager_name || EMPTY,
  }
}

/**
 * 乗務前・乗務後に入らなかった点呼 (時刻順)。`others` があればそれを全部、
 * 無い版の worker なら区別なしの点呼 (`normal`) 1 件
 */
export function otherTenkos(row: Row): Tenko[] {
  if (row.others) return row.others
  return row.normal ? [row.normal] : []
}

/** 記録簿の 1 行 */
export interface KirokuRow {
  key: string
  /** 運転者名の列 (運行の無い車両は「—」) */
  driver: string
  /** 車両番号の列 (車両名。所属未確定は「—」) */
  vehicle: string
  /** 欄ごとに 1 件ずつ縦に並べる (乗務前・乗務後は 1 件、中間点呼は 0 件以上。点呼が無ければ「—」の 1 件) */
  pre: KirokuCell[]
  mid: KirokuCell[]
  post: KirokuCell[]
  /** その他の点呼の印 (「他 1 件」。無ければ空) */
  othersLabel: string
}

export interface KirokuUnassignedRow extends KirokuRow {
  reason: string
}

export interface KirokuSection {
  key: string
  heading: string
  rows: KirokuRow[]
  /** この営業所のその日の点呼の一覧 (モーダル) */
  tenkos: TenkoListItem[]
}

export interface KirokuView {
  offices: KirokuSection[]
  unassigned: KirokuUnassignedRow[]
  /** 所属未確定の点呼の一覧 */
  unassignedTenkos: TenkoListItem[]
  /** 営業所が決まらない車両の注意 (無ければ null) */
  unplacedNotice: string | null
}

export const REASON_LABELS: Record<VehicleReason, string> = {
  no_vehicle: 'デジタコの運行なし',
  vehicle_unmapped: '車両の営業所が対応表に未登録',
}

/** 所属未確定の理由の文言 (知らない理由は「—」) */
export function reasonLabel(reason: string): string {
  return REASON_LABELS[reason as VehicleReason] ?? EMPTY
}

/** 営業所が決まらない車両の注意 (0 台なら null) */
export function unplacedNotice(count: number): string | null {
  if (count < 1) return null
  return `営業所が決まらない車両が ${count} 台あります (営業所の対応表を登録してください)`
}

/** その他の点呼の印 (0 件なら空) */
export function othersLabel(count: number): string {
  return count ? `他 ${count} 件` : ''
}

/** 点呼一覧の 1 行 */
export interface TenkoListItem {
  key: string
  /** 点呼日時 (JST) */
  time: string
  crew: string
  /** 車両名 (同じ点呼が複数の車両の行に出ていれば「 / 」でつなぐ。無ければ「—」) */
  vehicle: string
  /** 点呼簿でどこに入ったか (乗務前 / 乗務後 / その他) */
  kind: string
  method: string
  drunk: string
  manager: string
}

/** 点呼一覧の材料 (乗務員の行と、その行の車両名。所属未確定は空) */
export interface TenkoSource {
  row: Row
  vehicle: string
}

/**
 * 行の点呼 (乗務前・乗務後・その他) を全部集めて時刻順の一覧に。
 * 同じ乗務員が複数の車両に乗ると同じ点呼が各行に入るので、乗務員と点呼日時で 1 件にまとめる
 */
export function collectTenkos(sources: TenkoSource[], date: string): TenkoListItem[] {
  const found = new Map<string, { tenko: Tenko, row: Row, kind: string, vehicles: string[] }>()
  for (const { row, vehicle } of sources) {
    const entries: [string, Tenko | null][] = [
      ['乗務前', row.pre],
      ['乗務後', row.post],
      ...otherTenkos(row).map((t): [string, Tenko] => ['その他', t]),
    ]
    for (const [kind, tenko] of entries) {
      if (!tenko) continue
      const key = `${row.employee_id}/${tenko.recorded_at}`
      const seen = found.get(key)
      if (!seen) found.set(key, { tenko, row, kind, vehicles: vehicle ? [vehicle] : [] })
      else if (vehicle && !seen.vehicles.includes(vehicle)) seen.vehicles.push(vehicle)
    }
  }
  return [...found.entries()]
    .sort(([, a], [, b]) => Date.parse(a.tenko.recorded_at) - Date.parse(b.tenko.recorded_at))
    .map(([key, { tenko, row, kind, vehicles }]) => ({
      key,
      time: formatTenkoTime(tenko.recorded_at, date),
      crew: row.name,
      vehicle: vehicles.length ? vehicles.join(' / ') : EMPTY,
      kind,
      method: tenko.tenko_method || EMPTY,
      drunk: formatDrunk(tenko.alcohol_result, tenko.alcohol_value),
      manager: tenko.manager_name || EMPTY,
    }))
}

/** 複数件の点呼 → 欄 (無ければ「—」の 1 件) */
function kirokuCells(tenkos: Tenko[], date: string): KirokuCell[] {
  return tenkos.length ? tenkos.map(t => toKirokuCell(t, date)) : [toKirokuCell(null, date)]
}

function kirokuRow(key: string, driver: string, vehicle: string, row: Row | null, date: string): KirokuRow {
  const others = row ? otherTenkos(row) : []
  return {
    key,
    driver,
    vehicle,
    pre: [toKirokuCell(row?.pre ?? null, date)],
    mid: kirokuCells(others, date),
    post: [toKirokuCell(row?.post ?? null, date)],
    othersLabel: othersLabel(others.length),
  }
}

/** 車両 1 台 → 記録簿の行 (乗務員ごとに 1 行。乗務員が居なければ運転者名「—」の 1 行) */
export function vehicleKirokuRows(v: VehicleRow, date: string): KirokuRow[] {
  if (!v.crews.length) return [kirokuRow(v.vehicle_cd, EMPTY, v.vehicle_name, null, date)]
  return v.crews.map(c => kirokuRow(`${v.vehicle_cd}/${c.employee_id}`, c.name, v.vehicle_name, c, date))
}

/** 応答 → 記録簿の画面 (営業所ごとの表 + 所属未確定 + 注意)。date は選んだ日 */
export function buildKirokuView(book: VehicleBook, date: string): KirokuView {
  return {
    offices: book.offices.map(o => ({
      key: o.office_id,
      heading: officeHeading(o.office_name, o.company_name),
      rows: o.vehicles.flatMap(v => vehicleKirokuRows(v, date)),
      tenkos: collectTenkos(o.vehicles.flatMap(v => v.crews.map(row => ({ row, vehicle: v.vehicle_name }))), date),
    })),
    unassigned: book.unassigned.map(u => ({
      ...kirokuRow(u.row.employee_id, u.row.name, EMPTY, u.row, date),
      reason: reasonLabel(u.reason),
    })),
    unassignedTenkos: collectTenkos(book.unassigned.map(u => ({ row: u.row, vehicle: '' })), date),
    unplacedNotice: unplacedNotice(book.unplaced_vehicle_count),
  }
}
