/**
 * 1 日分の点呼簿を、大石運輸倉庫の「点呼記録簿」の様式 (乗務前始業 / 中間電話 / 乗務後終業) で組み立てる。
 *
 * - 応答は rust-tenko-book-worker の `GET /api/tenko-book/vehicle-book?date=YYYY-MM-DD`
 *   (crates/tenko-book/src/vehicle_book.rs の `VehicleBook`。点呼の中身は book.rs の `Tenko`)
 * - 1 行 = 営業所の車両 × 乗務員 (運行の無い車両は乗務員を空にして車両だけ)
 * - 点呼の無い欄は空 (印刷して手書きできるように)。丸で囲む欄は選択肢を並べ、該当だけ丸 (`Choice`)
 * - 点呼の時刻 (`recorded_at`) は本物の UTC。表示は JST、日付の境目も JST
 * - デジタコの日時 (`garage_out_at` 等) は末尾に `Z` が付くが中身は日本時間の壁時計。
 *   時差を足さずに文字列の日付・時刻をそのまま使う (`formatDtakoWallClock`)
 * - 出庫・帰庫は「運行の確認」画面 (`operations-table.ts`) に出す
 */

import { unassignedLinkRows, vehicleLinkRows, type DtakoLinkRow } from './dtako-links'
import type { CrewContent, EntryValue, RowEntries, StatusContent, TenkoContent } from './tenko-book-entries'

/** 自己申告 (book.rs `SelfDeclaration`)。記録に無ければ null */
export interface SelfDeclaration {
  illness: boolean | null
  fatigue: boolean | null
  sleep_deprivation: boolean | null
}

/** 点呼 1 件 (book.rs `Tenko`) */
export interface Tenko {
  /** 点呼の記録の ID (借りる点呼を指すのに使う。画面には出さない) */
  id: string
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
  /** 場所 (後から登録した場所 → 記録の場所 → 空なら点呼の端末の営業所で補った値) */
  location: string | null
  /** `location` を後から登録した場所にした (`POST /tenko-locations`) */
  location_registered: boolean
  /** `location` を端末の営業所で補った (記録の場所は空) */
  location_derived: boolean
}

/** 一番星の運行 1 件 (book.rs `Trip`) */
export interface Trip {
  customer_name: string
  origin: string
  dest: string
  /**
   * 積み (`load`)・積みと降しの間の日 (`transit`)・降し (`unload`)。
   * まだ出していない worker の版もあるので optional (無ければ `load` と同じ)
   */
  kind?: 'load' | 'transit' | 'unload'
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

/** 乗務前・乗務後のどちらの欄か (vehicle_book.rs `LinkKind`) */
export type LinkKind = 'pre' | 'post'

/** 手で借りた点呼の出どころと記録 (vehicle_book.rs `LinkInfo`) */
export interface LinkInfo {
  /** その点呼が自動で入っていた行の車両 (どこにも入っていなければ null) */
  source_vehicle_cd: string | null
  source_unko_no: string | null
  reason: string
  changed_by_name: string
  created_at: string
}

/** 車両の乗務員 1 人 (vehicle_book.rs `CrewRow`)。デジタコの運行 1 件、または一番星だけの乗務員 */
export interface CrewRow extends Row {
  /** 行の出どころ (デジタコの運行 / 一番星だけ) */
  source: 'dtako' | 'ichiban'
  operations: Operation[]
  /** 乗務前を手で借りた点呼に置き換えたとき */
  pre_link: LinkInfo | null
  /** 乗務後を手で借りた点呼に置き換えたとき */
  post_link: LinkInfo | null
  /** 手書きの行の鍵 (デジタコの行 = 運行NO / 一番星だけの行 = `ichiban:<vehicle_cd>:<driver_cd>`) */
  row_key: string
  /** この行の手書き (vehicle_book.rs `apply_entries`) */
  entries: RowEntries
}

/** 車両 1 台 (vehicle_book.rs `VehicleRow`) */
export interface VehicleRow {
  vehicle_cd: string
  vehicle_name: string
  operated: boolean
  crews: CrewRow[]
  /** 手書きの行の鍵 `vehicle:<vehicle_cd>` (運行の無い車両の行に書く) */
  row_key: string
  /** 車両の行の手書き */
  entries: RowEntries
}

/** 営業所の表に手で足した車両の行 (vehicle_book.rs `AddedRow`。その日だけ) */
export interface AddedRow {
  /** 欄の手書きの行の鍵 `added:<office_id>:<uuid>` */
  row_key: string
  /** 車番 (定義の手書きの文字) */
  vehicle_label: string
  /** 行の定義 (row_key `added-row:<office_id>:<uuid>`・slot `status`・`{text: 車番}`) */
  definition: EntryValue<StatusContent>
  /** 欄の手書き */
  entries: RowEntries
}

export interface OfficeVehicles {
  office_id: string
  office_name: string
  company_name: string | null
  vehicles: VehicleRow[]
  /** 本日の伝達事項 (row_key `notice:<office_id>`・slot `status`。書いていなければ無い。古い worker も無い) */
  notice?: EntryValue<StatusContent>
  /** 手で足した車両の行 (足した順。古い worker は無い) */
  added_rows?: AddedRow[]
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

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

/** 様式の日付 (「2026 年 12 月 7 日 ( 月 )」。形が違えばそのまま) */
export function bookDateLabel(date: string): string {
  const m = DATE_RE.exec(date)
  if (!m) return date
  const weekday = WEEKDAYS[new Date(parseDate(date)).getUTCDay()]
  return `${m[1]} 年 ${Number(m[2])} 月 ${Number(m[3])} 日 ( ${weekday} )`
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

/** 積みの「発地→着地」(発地も着地も空なら null = 出さない) */
function loadLabel(t: Trip): string | null {
  if (!t.origin && !t.dest) return null
  return `${t.origin || EMPTY}→${t.dest || EMPTY}`
}

/**
 * 運行の様子 (文言は worker のメールと同じ)。得意先は出さない。
 * - 積み (`kind` が無い古い worker も): 「発地→着地」。発地も着地も空の明細は出さない
 * - 間の日 (`transit`): 「<着地>向走行中」(着地が空なら「走行中」)
 * - 降し (`unload`): 「<着地>降し」(着地が空なら「降し」)。同じ日に積みもあれば最初の積みと組にして
 *   「<着地>降し　<発地>→<着地>」の 1 行 (残りの積みは別の行)
 *
 * 並びは降し → 積み → 走行中。同じ文言は最初に出た順で 1 行にまとめる (回数は付けない)。
 * 何も残らなければ「—」1 行
 */
export function formatTrips(trips: Trip[]): string[] {
  const unloads: string[] = []
  const loads: string[] = []
  const transits: string[] = []
  for (const t of trips) {
    if (t.kind === 'unload') unloads.push(`${t.dest}降し`)
    else if (t.kind === 'transit') transits.push(t.dest ? `${t.dest}向走行中` : '走行中')
    else {
      const label = loadLabel(t)
      if (label) loads.push(label)
    }
  }
  const [firstUnload, ...restUnloads] = unloads
  const lines = firstUnload === undefined
    ? [...loads, ...transits]
    : loads.length
      ? [`${firstUnload}\u3000${loads[0]}`, ...restUnloads, ...loads.slice(1), ...transits]
      : [firstUnload, ...restUnloads, ...transits]
  return lines.length ? [...new Set(lines)] : [EMPTY]
}

/** 営業所の見出し (「会社名 営業所名」。会社名が無ければ営業所名だけ) */
export function officeHeading(officeName: string, companyName?: string | null): string {
  return companyName ? `${companyName} ${officeName}` : officeName
}

export type PhaseKey = 'pre' | 'mid' | 'post'

/**
 * 様式の点呼 1 件の列。`alcohol` は「アルコール」の見出しの下に「検知器使用」「酒気帯び」の 2 列。
 * `license` (免許証)・`certificate` (車検証) はデータが無いので空欄 (手書き用)
 */
export type BookColumn = 'time' | 'location' | 'method' | 'license' | 'certificate' | 'alcohol' | 'checks' | 'manager'

/**
 * 列の見出し (語の切れ目で改行した行の並び。各行は折り返さない)。
 * `alcohol` は上の段、`detector`・`drunk` はその下の段
 */
export const COLUMN_HEADING_LINES: Record<BookColumn | 'detector' | 'drunk', string[]> = {
  time: ['点呼', '時刻'],
  location: ['場所'],
  method: ['対面①', '電話②', '遠隔③'],
  license: ['免許証'],
  certificate: ['車検証'],
  alcohol: ['アルコール'],
  detector: ['検知器', '使用'],
  drunk: ['酒気', '帯び'],
  checks: ['確認', '事項'],
  manager: ['点呼者'],
}

/** 表の左端の 3 列 (車番 / 乗務員 / 運行状況) の上の注意書き (1 要素 = 1 行) */
export const DETECTOR_NOTE: string[] = [
  '検知器の記入は、対面での始業前点呼時に携帯用検知器の動作確認結果を記録する',
  '電話点呼の場合は携帯用検知器を使用したかの確認を行なう。',
]

export interface BookPhase {
  key: PhaseKey
  label: string
  /** 大見出しの下の箇条書き (・で 1 行ずつ) */
  notes: string[]
  columns: BookColumn[]
}

/**
 * 大石運輸倉庫の「点呼記録簿」の 3 つの点呼と列 (様式の順)。
 * 中間には乗務前・乗務後に入らなかった点呼のうち電話点呼だけを入れる (`midTenkos`)。
 * それ以外は表に出さず、点呼一覧 (`collectTenkos`) でだけ見せる
 */
export const BOOK_PHASES: BookPhase[] = [
  {
    key: 'pre',
    label: '乗務前始業点呼',
    notes: ['日常点検 (異常の有無・備品等)', '健康状態 (疾病・疲労・睡眠不足等)', 'チャート紙・服装'],
    columns: ['time', 'location', 'method', 'license', 'certificate', 'alcohol', 'checks', 'manager'],
  },
  {
    key: 'mid',
    label: '中間電話 (乗務途中) 点呼',
    notes: ['健康状態 (疾病・疲労等・睡眠不足等)', '積載品・車輌・道路・天候等の状況'],
    columns: ['time', 'location', 'alcohol', 'checks', 'manager'],
  },
  {
    key: 'post',
    label: '乗務後終業点呼',
    notes: ['健康状態 (疾病・疲労)', '車輌・道路及び運行の状況・その他異常の有無', '交代運転者に対する通告'],
    columns: ['time', 'location', 'method', 'alcohol', 'checks', 'manager'],
  },
]

/** 大見出しが横に何列またぐか (`alcohol` は 2 列) */
export function phaseSpan(p: BookPhase): number {
  return p.columns.reduce((n, c) => n + (c === 'alcohol' ? 2 : 1), 0)
}

/** 丸で囲む選択肢 1 つ (「1」「有」など) */
export interface Choice {
  label: string
  circled: boolean
}

function choices(labels: string[], circled: string | null): Choice[] {
  return labels.map(label => ({ label, circled: label === circled }))
}

/** 点呼方法 → 様式の番号 (対面 1 / 電話 2 / 遠隔 3。知らない値は null) */
export function methodNumber(method: string | null): string | null {
  switch (method) {
    case '通常点呼':
    case '対面点呼':
    case 'IT点呼': // IT 点呼は対面と同じ扱い (「IT」の文字は点呼簿に出さない)
      return '1'
    case '電話点呼':
      return '2'
    case '遠隔点呼':
      return '3'
    default:
      return null
  }
}

/** IT 点呼 (点呼簿では対面と同じ扱い。点呼者は空欄・「IT」の文字は出さない) */
export function isItTenko(method: string | null): boolean {
  return method === 'IT点呼'
}

/** 点呼一覧の「方法」の文言 (IT 点呼は「対面」。無ければ「—」) */
export function methodLabel(method: string | null): string {
  if (isItTenko(method)) return '対面'
  return method || EMPTY
}

/** 対面①電話②遠隔③の欄 (「1・2・3」を並べ、該当の番号を丸) */
export function methodChoices(method: string | null): Choice[] {
  return choices(['1', '2', '3'], methodNumber(method))
}

/** 検知器使用の欄 (「有・無」を並べ、検知器の結果があれば「有」を丸。無ければ丸なし) */
export function detectorChoices(result: string | null): Choice[] {
  return choices(['有', '無'], result ? '有' : null)
}

/** 酒気帯びの判定 (true = 有 / false = 無 / null = 分からない) */
function drunkPresent(result: string | null, value: number | null): boolean | null {
  switch (result) {
    case 'normal':
      return value != null && value > 0
    case 'pass':
      return false
    case 'fail':
    case 'over':
      return true
    default:
      return null
  }
}

/** 酒気帯びの欄 (「有・無」を並べ、正常なら「無」・検知/超過なら「有」を丸) */
export function drunkChoices(result: string | null, value: number | null): Choice[] {
  const present = drunkPresent(result, value)
  return choices(['有', '無'], present == null ? null : present ? '有' : '無')
}

/** 酒気帯びの欄に小さく添える文字 (「有」なら値、測定エラー、知らない結果はそのまま。他は空) */
export function drunkNote(result: string | null, value: number | null): string {
  if (!result) return ''
  if (result === 'error') return '測定エラー'
  const present = drunkPresent(result, value)
  if (present == null) return result
  return present && value != null ? value.toFixed(2) : ''
}

/** 酒気帯びの有無 (点呼一覧の文言。「無」/「有 (値)」/ 測定エラー / 無ければ「—」) */
export function formatDrunk(result: string | null, value: number | null): string {
  if (!result) return EMPTY
  const present = drunkPresent(result, value)
  if (present === false) return '無'
  if (present) return `有${value != null ? ` (${value.toFixed(2)})` : ''}`
  return drunkNote(result, value)
}

/**
 * 確認事項 (問題があるものだけ短く。何も無ければ「良」)。
 * 疾病/疲労 →「疾病・疲労」、睡眠不足 →「睡眠不足」、日常点検 ng →「点検否」、
 * 乗務後の報告 (車輌・道路 / 交代運転者) はその文。指示事項があれば末尾に「(指示: …)」
 */
export function formatChecks(t: Tenko): string {
  const d = t.self_declaration
  const issues: string[] = []
  if (d.illness || d.fatigue) issues.push('疾病・疲労')
  if (d.sleep_deprivation) issues.push('睡眠不足')
  if (t.daily_inspection === 'ng') issues.push('点検否')
  if (t.report_vehicle_road_status) issues.push(t.report_vehicle_road_status)
  if (t.report_driver_alternation) issues.push(t.report_driver_alternation)
  const base = issues.length ? issues.join('・') : '良'
  return t.instruction ? `${base} (指示: ${t.instruction})` : base
}

/**
 * 点呼時刻 (本物の UTC → JST の「H:MM」。時の先頭の 0 は落とす)。
 * JST の日付が date と違えば「12/08 3:10」。読めなければ文字列のまま
 */
export function formatBookTime(recordedAt: string, date: string): string {
  return dropLeadingZero(formatTenkoTime(recordedAt, date))
}

/** 「04:18」「12/08 03:10」の時の先頭の 0 を落とす */
function dropLeadingZero(time: string): string {
  return time.replace(/(^|\s)0(\d:\d{2})$/, '$1$2')
}

/**
 * 備考のデジタコの時刻 (出庫・帰庫の壁時計を「H:MM」。日が違えば「12/08 3:10」。無ければ「—」)。
 * 時差は足さない (`formatDtakoWallClock`)
 */
export function formatDtakoBookTime(wallClock: string | null, date: string): string {
  return dropLeadingZero(formatDtakoWallClock(wallClock, date))
}

/** デジタコの運行 1 件の出庫・帰庫 (壁時計。無ければ null) */
export interface DtakoSpan {
  unkoNo: string
  out: string | null
  in: string | null
}

/**
 * デジタコの行 (`source: "dtako"`・運行がある) の運行 (備考の「デジタコ 1926 4:18〜16:49」の材料)。
 * まとめた行 (worker が同じ乗務員・同じ車両の運行を 1 行にした) は運行が 2 件以上
 */
export interface DtakoShift {
  employeeId: string
  /** 乗務員名 (デジタコの名前。手書きの乗務員ではない) */
  name: string
  vehicle: string
  /** 運行 (行の運行の順。1 件以上) */
  spans: DtakoSpan[]
}

/** 乗務員の行 → デジタコの運行 (デジタコの行で運行があるときだけ。それ以外は null) */
export function dtakoShift(c: CrewRow, vehicle: string): DtakoShift | null {
  if (c.source !== 'dtako' || !c.operations.length) return null
  const spans = c.operations.map(op => ({ unkoNo: op.unko_no, out: op.garage_out_at, in: op.garage_in_at }))
  return { employeeId: c.employee_id, name: c.name, vehicle, spans }
}

/**
 * 運行 1 件の「出庫〜帰庫」。帰庫が無ければ「4:18〜」。
 * 出庫か帰庫のどちらかが点呼簿の日と違えば両方に日付 (「12/06 13:38〜12/08 12:37」。時刻が戻って見えないように)
 */
function dtakoSpanLabel(s: DtakoSpan, date: string): string {
  const otherDay = [s.out, s.in].some(w => (w?.slice(0, 10) ?? date) !== date)
  // 日付を付けるときは、どの日とも一致しない date で書かせる
  const on = otherDay ? '' : date
  return `${formatDtakoBookTime(s.out, on)}〜${s.in ? formatDtakoBookTime(s.in, on) : ''}`
}

/**
 * 備考のデジタコの行 (「※3 岸上 勝吉: デジタコ 1926 4:18〜16:49」)。車番は 4 桁。
 * まとめた行は運行を「 + 」でつなぐ (「12/06 13:38〜12/08 12:37 + 13:08〜13:27」。日付は運行ごと)
 */
export function dtakoShiftNote(mark: string, s: DtakoShift, date: string): string {
  return `${mark} ${s.name}: デジタコ ${vehicleNumber(s.vehicle)} ${s.spans.map(sp => dtakoSpanLabel(sp, date)).join(' + ')}`
}

/** 同じ乗務員のデジタコの行が 2 行以上ある乗務員 (employee_id) */
function multiShiftCrews(rows: BookRow[]): Set<string> {
  const counts = new Map<string, number>()
  for (const r of rows) {
    if (r.shift) counts.set(r.shift.employeeId, (counts.get(r.shift.employeeId) ?? 0) + 1)
  }
  return new Set([...counts].filter(([, n]) => n >= 2).map(([id]) => id))
}

/** 運行をまとめる鍵の頭 (`merge:<運行NO>` = この運行を直前の運行とまとめる。worker と同じ) */
export const MERGE_PREFIX = 'merge:'

/** 「この運行を直前の運行とまとめる」の行の鍵 */
export function mergeRowKey(unkoNo: string): string {
  return `${MERGE_PREFIX}${unkoNo}`
}

/** まとめる中身 (content が null = 分ける) */
export const MERGE_TEXT = 'merge'

/** 運行状況の ※ から選べること (前の行とまとめる / 次の行とまとめる / 分ける) */
export type MergeKind = 'prev' | 'next' | 'split'

export const MERGE_KIND_LABELS: Record<MergeKind, string> = {
  prev: '前の行とまとめる',
  next: '次の行とまとめる',
  split: '分ける',
}

/** ※ から選べること 1 つ */
export interface MergeAction {
  kind: MergeKind
  label: string
  /** 書く運行 (`merge:<運行NO>` の運行NO。分けるは 2 つ目以降の運行それぞれ) */
  unkoNos: string[]
  /** true = まとめる (`{"text":"merge"}`)、false = 分ける (`null`) */
  merge: boolean
}

function mergeAction(kind: MergeKind, unkoNos: string[]): MergeAction {
  return { kind, label: MERGE_KIND_LABELS[kind], unkoNos, merge: kind !== 'split' }
}

/** 同じ乗務員・同じ車両のデジタコの行か */
function sameCrewVehicle(a: DtakoShift, b: DtakoShift): boolean {
  return a.employeeId === b.employeeId && a.vehicle === b.vehicle
}

/**
 * 運行状況の ※ から選べること (表の上から見た rows の i 行目)。
 * - 同じ乗務員・同じ車両の前の行がある: 前の行とまとめる (この行の最初の運行)
 * - 無くて後ろの行がある (1 行目): 次の行とまとめる (次の行の最初の運行)
 * - まとめた行 (運行が 2 件以上): 分ける (2 つ目以降の運行)
 */
export function mergeActions(rows: BookRow[], i: number): MergeAction[] {
  const s = rows[i]?.shift
  if (!s) return []
  const same = (r: BookRow) => !!r.shift && sameCrewVehicle(r.shift, s)
  const prev = rows.slice(0, i).some(same)
  const next = rows.slice(i + 1).find(same)?.shift
  const actions: MergeAction[] = []
  if (prev) actions.push(mergeAction('prev', [s.spans[0]!.unkoNo]))
  else if (next) actions.push(mergeAction('next', [next.spans[0]!.unkoNo]))
  if (s.spans.length >= 2) actions.push(mergeAction('split', s.spans.slice(1).map(sp => sp.unkoNo)))
  return actions
}

/** 様式の点呼 1 件の欄 */
export interface BookCell {
  time: string
  location: string
  method: Choice[]
  detector: Choice[]
  drunk: Choice[]
  /** 酒気帯びに小さく添える値など (無ければ空) */
  drunkNote: string
  checks: string
  manager: string
  /** 手書きの欄 (背景色で分かるようにする) */
  manual: boolean
  /** 手書きの中身 (直す・消す・履歴に使う。自動の欄は null) */
  entry: EntryValue<TenkoContent> | null
}

/** 文字の列 (点呼時刻・場所・確認事項・点呼者) の中身。丸の列 (`method`・`alcohol`) と手書きの列は空 */
export function cellText(c: BookCell, column: BookColumn): string {
  switch (column) {
    case 'time':
    case 'location':
    case 'checks':
    case 'manager':
      return c[column]
    default:
      return ''
  }
}

/** 点呼 1 件 → 様式の欄。点呼が無ければ空欄 (選択肢は丸なしで並べる。印刷して手書きできるように) */
export function toBookCell(t: Tenko | null, date: string): BookCell {
  if (!t) {
    return {
      time: '',
      location: '',
      method: methodChoices(null),
      detector: detectorChoices(null),
      drunk: drunkChoices(null, null),
      drunkNote: '',
      checks: '',
      manager: '',
      manual: false,
      entry: null,
    }
  }
  return {
    time: formatBookTime(t.recorded_at, date),
    location: t.location || '',
    method: methodChoices(t.tenko_method),
    detector: detectorChoices(t.alcohol_result),
    drunk: drunkChoices(t.alcohol_result, t.alcohol_value),
    drunkNote: drunkNote(t.alcohol_result, t.alcohol_value),
    checks: formatChecks(t),
    // IT 点呼の点呼者は手書き用に空ける
    manager: isItTenko(t.tenko_method) ? '' : t.manager_name || '',
    manual: false,
    entry: null,
  }
}

/** 有無の選択 (true = 有 / false = 無 / 無ければ丸なし) */
function presenceChoices(v: boolean | undefined): Choice[] {
  return choices(['有', '無'], v == null ? null : v ? '有' : '無')
}

/**
 * 手書きの点呼 1 件 → 様式の欄 (時刻は「HH:MM」の時の先頭の 0 を落とす)。
 * 備考 (note) は確認事項の後ろに「(備考: …)」
 */
export function manualBookCell(entry: EntryValue<TenkoContent>): BookCell {
  const c = entry.content
  const checks = c.checks ?? ''
  return {
    time: dropLeadingZero(c.time),
    location: c.location ?? '',
    method: choices(['1', '2', '3'], c.method == null ? null : String(c.method)),
    detector: presenceChoices(c.detector_used),
    drunk: presenceChoices(c.drunk),
    drunkNote: '',
    checks: c.note ? `${checks}${checks ? ' ' : ''}(備考: ${c.note})` : checks,
    manager: c.manager_name ?? '',
    manual: true,
    entry,
  }
}

/** 乗務前・乗務後の欄 (手書きがあれば手書き、無ければ点呼) */
function phaseCell(t: Tenko | null, manual: EntryValue<TenkoContent> | undefined, date: string): BookCell {
  return manual ? manualBookCell(manual) : toBookCell(t, date)
}

/**
 * 中間の欄: 自動 (電話点呼) と手書きを時刻順に (点呼は JST の日時、手書きは選んだ日の「HH:MM」で並べる)。
 * どちらも無ければ空欄の 1 件
 */
export function midCells(auto: Tenko[], manual: EntryValue<TenkoContent>[], date: string): BookCell[] {
  const items = [
    ...auto.map(t => ({ at: new Date(Date.parse(t.recorded_at) + JST_OFFSET_MS).toISOString().slice(0, 16), cell: toBookCell(t, date) })),
    ...manual.map(e => ({ at: `${date}T${e.content.time}`, cell: manualBookCell(e) })),
  ]
  if (!items.length) return [toBookCell(null, date)]
  return items.sort((a, b) => a.at.localeCompare(b.at)).map(i => i.cell)
}

/**
 * 乗務前・乗務後に入らなかった点呼 (時刻順)。`others` があればそれを全部、
 * 無い版の worker なら区別なしの点呼 (`normal`) 1 件
 */
export function otherTenkos(row: Row): Tenko[] {
  if (row.others) return row.others
  return row.normal ? [row.normal] : []
}

/** 中間電話点呼の欄に入れる点呼 (乗務前・乗務後に入らなかった点呼のうち電話点呼だけ。時刻順) */
export function midTenkos(row: Row): Tenko[] {
  return otherTenkos(row).filter(t => t.tenko_method === '電話点呼')
}

/** 様式の 1 行 */
export interface BookRow {
  key: string
  /** 車番 (車両名。所属未確定は空) */
  vehicle: string
  /** 乗務員 (運行の無い車両は空) */
  crew: string
  /** 運行状況 (一番星の「発地→着地」を 1 行ずつ。無ければ空) */
  trips: string[]
  /** 欄ごとに 1 件ずつ縦に並べる (乗務前・乗務後は 1 件、中間は電話点呼を 1 件以上。点呼が無ければ空欄の 1 件) */
  pre: BookCell[]
  mid: BookCell[]
  post: BookCell[]
  /** 表に出ていない点呼の印 (「他 1 件」。点呼一覧で見せる。無ければ空) */
  othersLabel: string
  /** デジタコの行 (運行NO がある行) の乗務前・乗務後の欄を手で借りる材料 (それ以外の行は null) */
  slots: Record<LinkKind, BookSlot> | null
  /** 手書きの行の鍵 (所属未確定の行は書けないので null) */
  rowKey: string | null
  /** 乗務員の欄の手書き (無ければ null) */
  crewEntry: EntryValue<CrewContent> | null
  /** 運行状況の欄の手書き (無ければ null) */
  statusEntry: EntryValue<StatusContent> | null
  /** 手で足した行の定義 (車番。足した行でなければ null) */
  addedEntry: EntryValue<StatusContent> | null
  /** デジタコの運行 (デジタコの行で運行があるときだけ。それ以外は null) */
  shift: DtakoShift | null
  /**
   * 運行状況の欄の印 (「※3」。同じ乗務員のデジタコの行が 2 行以上のときと、まとめた行。無ければ空)。
   * 押すと `mergeActions` を選ぶ (無ければ何も開かない)
   */
  tripsMark: string
  /** 運行状況の ※ から選べること (前の行とまとめる / 次の行とまとめる / 分ける。無ければ空) */
  mergeActions: MergeAction[]
}

/** 乗務前・乗務後の欄 1 つを手で借りる材料 */
export interface BookSlot {
  kind: LinkKind
  unkoNo: string
  employeeId: string
  /** 手で借りた記録 (借りていなければ null) */
  link: LinkInfo | null
  /** 手で借りた欄の印 (「※1」。営業所の表の中で上から順。借りていなければ空) */
  mark: string
  /** 欄が空で、点呼を借りられる */
  canBorrow: boolean
  /** 今その欄に出ている文字 (保存の previous_label。空なら「空欄」) */
  previousLabel: string
}

export const LINK_KINDS: LinkKind[] = ['pre', 'post']

export const LINK_KIND_LABELS: Record<LinkKind, string> = {
  pre: '乗務前',
  post: '乗務後',
}

/** 欄に出ている文字 → 保存の previous_label (空なら「空欄」) */
export function previousLabel(text: string): string {
  return text || '空欄'
}

/**
 * 車両名の番号 4 桁 (末尾の数字。「38-34」のようなハイフン区切りもつなぐ)。
 * 4 桁に満たなければ車両名のまま
 */
export function vehicleNumber(name: string): string {
  const m = /(\d[\d-]*)\D*$/.exec(name)
  const digits = m ? m[1]!.replace(/-/g, '') : ''
  return digits.length >= 4 ? digits.slice(-4) : name
}

/** 理由を空で保存したとき worker が入れる文字 (画面では空で出す) */
export const REASON_NOT_ENTERED = '（未記入）'

/** 履歴・備考に出す理由 (空で保存した「（未記入）」は空) */
export function shownReason(reason: string): string {
  return reason === REASON_NOT_ENTERED ? '' : reason
}

/**
 * 備考の 1 行 (「※1 3834 乗務前: 3829 の 7:05 の点呼を参照 (理由: ○○)」)。
 * 元の車両が分からなければ「—」。理由が空 (未記入を含む) なら「(理由: …)」を付けない
 */
export function linkNote(mark: string, vehicle: string, kind: LinkKind, sourceVehicle: string | null, time: string, reason: string): string {
  const source = sourceVehicle == null ? EMPTY : vehicleNumber(sourceVehicle)
  const shown = shownReason(reason)
  const tail = shown ? ` (理由: ${shown})` : ''
  return `${mark} ${vehicleNumber(vehicle)} ${LINK_KIND_LABELS[kind]}: ${source} の ${time} の点呼を参照${tail}`
}

/**
 * 営業所の表の上から順に ※ の通し番号 (※1, ※2 …) を付け、備考の行を番号の順に返す。
 * 1 行の中は運行状況 → 乗務前 → 乗務後の順。
 * - 運行状況: 同じ乗務員のデジタコの行が 2 行以上なら、その乗務員の各行 (手書きの運行状況でも付ける)。
 *   まとめた行 (運行が 2 件以上) にも付ける (分けられるように)。備考は ※ 1 つに 1 行 (まとめた行は運行を「 + 」でつなぐ)。
 *   選べること (`mergeActions`) もここで入れる
 * - 乗務前・乗務後: 手で借りた欄 (手書きの欄は手書きを出すので付けない)
 * vehicleNames は車両コード → 車両名 (借りた元の車番を引く)
 */
export function markRows(rows: BookRow[], vehicleNames: Map<string, string>, date: string): string[] {
  const multi = multiShiftCrews(rows)
  const notes: string[] = []
  const next = () => `※${notes.length + 1}`
  rows.forEach((r, i) => {
    if (r.shift && (multi.has(r.shift.employeeId) || r.shift.spans.length >= 2)) {
      r.tripsMark = next()
      r.mergeActions = mergeActions(rows, i)
      notes.push(dtakoShiftNote(r.tripsMark, r.shift, date))
    }
    for (const kind of LINK_KINDS) {
      const s = r.slots?.[kind]
      // 手書きの欄は手書きを出すので、借りた点呼の印も付けない
      if (!s?.link || r[kind][0]!.manual) continue
      s.mark = next()
      const source = s.link.source_vehicle_cd == null ? null : vehicleNames.get(s.link.source_vehicle_cd) ?? null
      notes.push(linkNote(s.mark, r.vehicle, kind, source, r[kind][0]!.time, s.link.reason))
    }
  })
  return notes
}

/** デジタコの行 (運行NO がある行) の乗務前・乗務後の欄の材料 (それ以外は null)。まとめた行は乗務前 = 先頭・乗務後 = 最後の運行NO */
export function crewSlots(c: CrewRow, date: string): Record<LinkKind, BookSlot> | null {
  // 手書きの欄には借りない
  const ops = c.source === 'dtako' ? c.operations : []
  if (!ops.length) return null
  // まとめた行 (運行が 2 件以上) は乗務前 = 先頭・乗務後 = 最後の運行で借りる (worker と同じ)
  const unkoNos: Record<LinkKind, string> = { pre: ops[0]!.unko_no, post: ops[ops.length - 1]!.unko_no }
  const slot = (kind: LinkKind): BookSlot => {
    const unkoNo = unkoNos[kind]
    const t = c[kind]
    const link = kind === 'pre' ? c.pre_link : c.post_link
    return {
      kind,
      unkoNo,
      employeeId: c.employee_id,
      link,
      mark: '',
      canBorrow: !t && !link && !c.entries[kind],
      previousLabel: previousLabel(t ? formatBookTime(t.recorded_at, date) : ''),
    }
  }
  return { pre: slot('pre'), post: slot('post') }
}

export interface BookUnassignedRow extends BookRow {
  reason: string
}

export interface BookSection {
  key: string
  /** 点呼一覧のモーダルの見出し (「会社名 営業所名」) */
  heading: string
  /** 様式の左上の会社名 (無ければ空) */
  companyName: string
  /** 日付の行に出す営業所名 */
  officeName: string
  /** 車両の行 → 手で足した行 (足した順) */
  rows: BookRow[]
  /** 本日の伝達事項 (書いていなければ null) */
  notice: EntryValue<StatusContent> | null
  /** 表の下の備考 (※ の印ごとに 1 行。番号の順。無ければ空) */
  notes: string[]
  /** この営業所のその日の点呼の一覧 (モーダル) */
  tenkos: TenkoListItem[]
  /** 点呼一覧のモーダルに並べるデジタコの画面へのリンク (車両 × 乗務員ごと) */
  links: DtakoLinkRow[]
}

export interface BookView {
  offices: BookSection[]
  unassigned: BookUnassignedRow[]
  /** 所属未確定の点呼の一覧 */
  unassignedTenkos: TenkoListItem[]
  /** 所属未確定のデジタコの画面へのリンク */
  unassignedLinks: DtakoLinkRow[]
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
  /** 点呼の記録の ID (借りる点呼を選ぶのに使う。画面には出さない) */
  id: string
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
  /** 場所 (無ければ「—」。補った値も出す) */
  location: string
  /** 場所を後から登録した (「変更」と履歴) */
  locationRegistered: boolean
  /** 場所が空か補った値 (「場所を登録」を出す) */
  locationBlank: boolean
}

/**
 * 場所が空の点呼か (後から登録していなくて、記録の場所が空 = 空のままか端末の営業所で補った値)。
 * 「場所を登録」と「場所が空の点呼が N 件」に使う
 */
export function isLocationBlank(t: Tenko): boolean {
  return !t.location_registered && (t.location_derived || !t.location?.trim())
}

/** 点呼一覧の材料 (乗務員の行と、その行の車両名。所属未確定は空) */
export interface TenkoSource {
  row: Row
  vehicle: string
}

/**
 * 行の点呼 (乗務前・乗務後・その他) を全部集めて時刻順の一覧に。
 * 同じ乗務員が複数の車両に乗ると同じ点呼が各行に入るので、点呼の ID で 1 件にまとめる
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
      const key = tenko.id
      const seen = found.get(key)
      if (!seen) found.set(key, { tenko, row, kind, vehicles: vehicle ? [vehicle] : [] })
      else if (vehicle && !seen.vehicles.includes(vehicle)) seen.vehicles.push(vehicle)
    }
  }
  return [...found.entries()]
    .sort(([, a], [, b]) => Date.parse(a.tenko.recorded_at) - Date.parse(b.tenko.recorded_at))
    .map(([key, { tenko, row, kind, vehicles }]) => ({
      key,
      id: tenko.id,
      time: formatTenkoTime(tenko.recorded_at, date),
      crew: row.name,
      vehicle: vehicles.length ? vehicles.join(' / ') : EMPTY,
      kind,
      method: methodLabel(tenko.tenko_method),
      drunk: formatDrunk(tenko.alcohol_result, tenko.alcohol_value),
      manager: tenko.manager_name || EMPTY,
      location: tenko.location?.trim() || EMPTY,
      locationRegistered: tenko.location_registered,
      locationBlank: isLocationBlank(tenko),
    }))
}

/** 運行状況 (`formatTrips` の「—」だけの 1 行は空に) */
function bookTrips(trips: Trip[]): string[] {
  return formatTrips(trips).filter(t => t !== EMPTY)
}

/** 手書きの無い行 (所属未確定の行) */
const NO_ENTRIES: RowEntries = { mid: [] }

/** 行の手書きの鍵と中身 (所属未確定の行は書けないので rowKey が null) */
interface RowWrite {
  rowKey: string | null
  entries: RowEntries
}

/** 様式の 1 行。手書きがある欄は手書きを優先して出す (自動の値は出さない) */
function bookRow(key: string, vehicle: string, row: Row | null, date: string, write: RowWrite, slots: BookRow['slots'] = null, shift: DtakoShift | null = null): BookRow {
  const others = row ? otherTenkos(row) : []
  const mid = row ? midTenkos(row) : []
  const e = write.entries
  return {
    key,
    vehicle,
    crew: e.crew?.content.name ?? row?.name ?? '',
    trips: e.status ? [e.status.content.text] : bookTrips(row?.trips ?? []),
    pre: [phaseCell(row?.pre ?? null, e.pre, date)],
    mid: midCells(mid, e.mid, date),
    post: [phaseCell(row?.post ?? null, e.post, date)],
    othersLabel: othersLabel(others.length - mid.length),
    slots,
    rowKey: write.rowKey,
    crewEntry: e.crew ?? null,
    statusEntry: e.status ?? null,
    addedEntry: null,
    shift,
    tripsMark: '',
    mergeActions: [],
  }
}

/** 車両 1 台 → 様式の行 (乗務員ごとに 1 行。乗務員が居なければ乗務員を空にした 1 行 = 車両の行の手書き) */
export function vehicleBookRows(v: VehicleRow, date: string): BookRow[] {
  if (!v.crews.length) return [bookRow(v.vehicle_cd, v.vehicle_name, null, date, { rowKey: v.row_key, entries: v.entries })]
  return v.crews.map(c => bookRow(`${v.vehicle_cd}/${c.employee_id}`, v.vehicle_name, c, date, { rowKey: c.row_key, entries: c.entries }, crewSlots(c, date), dtakoShift(c, v.vehicle_name)))
}

/** 手で足した行 → 様式の行 (運行の無い車両の行と同じ形。欄は手書きだけ。借りるは無い) */
export function addedBookRow(a: AddedRow, date: string): BookRow {
  return { ...bookRow(a.row_key, a.vehicle_label, null, date, { rowKey: a.row_key, entries: a.entries }), addedEntry: a.definition }
}

/** 応答 → 点呼記録簿の画面 (営業所ごとの表 + 所属未確定 + 注意)。date は選んだ日 */
export function buildBookView(book: VehicleBook, date: string): BookView {
  const vehicleNames = new Map(book.offices.flatMap(o => o.vehicles.map(v => [v.vehicle_cd, v.vehicle_name] as const)))
  return {
    offices: book.offices.map((o) => {
      const rows = o.vehicles.flatMap(v => vehicleBookRows(v, date))
      // 足した行は借りる材料もデジタコの運行も無いので ※ の番号付けに数えない
      const added = (o.added_rows ?? []).map(a => addedBookRow(a, date))
      return {
        key: o.office_id,
        heading: officeHeading(o.office_name, o.company_name),
        companyName: o.company_name ?? '',
        officeName: o.office_name,
        rows: [...rows, ...added],
        notice: o.notice ?? null,
        // 備考: ※ の番号の順 (表の上から。借りた点呼と同じ乗務員のデジタコ 2 行以上の運行)
        notes: markRows(rows, vehicleNames, date),
        tenkos: collectTenkos(o.vehicles.flatMap(v => v.crews.map(row => ({ row, vehicle: v.vehicle_name }))), date),
        links: vehicleLinkRows(o.vehicles, date),
      }
    }),
    unassigned: book.unassigned.map(u => ({
      ...bookRow(u.row.employee_id, '', u.row, date, { rowKey: null, entries: NO_ENTRIES }),
      reason: reasonLabel(u.reason),
    })),
    unassignedTenkos: collectTenkos(book.unassigned.map(u => ({ row: u.row, vehicle: '' })), date),
    unassignedLinks: unassignedLinkRows(book.unassigned, date),
    unplacedNotice: unplacedNotice(book.unplaced_vehicle_count),
  }
}
