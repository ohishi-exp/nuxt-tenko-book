/**
 * 1 日分の点呼簿 (営業所ごとの表) を組み立てる。
 *
 * - 応答は rust-tenko-book-worker の `GET /api/tenko-book/book?date=YYYY-MM-DD`
 *   (crates/tenko-book/src/book.rs の `Book`)
 * - 点呼の時刻 (`recorded_at`) は本物の UTC。表示は JST、日付の境目も JST
 * - デジタコの出庫・帰庫 (`garage_out_at` / `garage_in_at`) は末尾に `Z` が付くが中身は日本時間の壁時計。
 *   時差を足さずに文字列の日付・時刻をそのまま使う (`formatDtakoWallClock`)
 * - 行のキーは `employee_id` (= デジタコの `driver_id`)
 */
import { formatJstClock } from '@ohishi-exp/dtako-kit'

/** 点呼 1 件 (book.rs `Tenko`) */
export interface Tenko {
  /** UTC の ISO 時刻 */
  recorded_at: string
  tenko_method: string
  alcohol_result: string | null
  alcohol_value: number | null
  manager_name: string | null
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
  /** デジタコの日時。`Z` 付きだが中身は日本時間の壁時計 (UTC ではない) */
  garage_out_at: string | null
  garage_in_at: string | null
  trips: Trip[]
}

/** 一番星の部門・デジタコの営業所 (book.rs `Affiliation`) */
export interface Affiliation {
  code: string
  name: string
}

/** 所属未確定の理由 (book.rs `Reason`) */
export type Reason = 'mismatch' | 'ichiban_missing' | 'dtako_missing' | 'unmapped'

export interface OfficeBook {
  office_id: string
  office_name: string
  /** 会社名 (worker が返さない版もある) */
  company_name?: string | null
  rows: Row[]
}

export interface Unassigned {
  row: Row
  ichiban_dept: Affiliation | null
  dtako_office: Affiliation | null
  reason: Reason
}

/** `GET /api/tenko-book/book` の応答 */
export interface Book {
  date: string
  offices: OfficeBook[]
  unassigned: Unassigned[]
  ichiban: { ok: boolean, truncated: boolean }
}

/** 表の 1 欄 (点呼 1 件) */
export interface TenkoCell {
  /** JST HH:MM */
  time: string
  method: string
  alcohol: string
  manager: string
}

/** 表の 1 行 */
export interface BookRow {
  employee_id: string
  name: string
  pre: TenkoCell | null
  post: TenkoCell | null
  normal: TenkoCell | null
  /** 出庫 (デジタコの壁時計そのまま。選んだ日と違えば日付つき) */
  garageOut: string
  /** 帰庫 (同上) */
  garageIn: string
  /** 運行の様子 (「発地→着地」を 1 行ずつ。無ければ「—」1 行) */
  trips: string[]
}

export interface OfficeSection {
  key: string
  heading: string
  rows: BookRow[]
}

export interface UnassignedRow extends BookRow {
  ichibanDept: string
  dtakoOffice: string
  reason: string
}

export interface BookView {
  offices: OfficeSection[]
  unassigned: UnassignedRow[]
  /** `normal` (区別なし) の点呼がその日に 1 件でもあるか (無ければ列ごと出さない) */
  hasNormal: boolean
  /** 表の上に出す注意 */
  notices: string[]
  /** 対応表に未登録の人がいる (登録画面へのリンクを出す) */
  needsMapping: boolean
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

/** now の JST での前日 (YYYY-MM-DD)。画面の既定 */
export function yesterdayJst(now: Date): string {
  const today = toDateString(now.getTime() + JST_OFFSET_MS)
  return shiftDate(today, -1)
}

const WALL_CLOCK_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/

/**
 * デジタコの出庫・帰庫の時刻 (HH:MM)。
 * 末尾に `Z` が付くが中身は日本時間の壁時計なので、時差を足さず文字列の日付・時刻をそのまま使う
 * (点呼の `recorded_at` は本物の UTC なので `formatJstClock` で JST に直す。取り違えないこと)。
 * 文字列の日付が date (YYYY-MM-DD) と違えば「12/08 03:10」のように日付も。
 * 無ければ「—」、形が読めなければ文字列のまま
 */
export function formatDtakoWallClock(wallClock: string | null, date: string): string {
  if (!wallClock) return EMPTY
  const m = WALL_CLOCK_RE.exec(wallClock)
  if (!m) return wallClock
  const [, y, mo, d, clock] = m
  if (`${y}-${mo}-${d}` === date) return clock!
  return `${mo}/${d} ${clock}`
}

const ALCOHOL_LABELS: Record<string, string> = {
  pass: '正常',
  fail: '検出',
  over: '超過',
  error: '測定エラー',
}

/** アルコールの結果と値 (例「正常 0.00」)。どちらも無ければ「—」 */
export function formatAlcohol(result: string | null, value: number | null): string {
  const parts: string[] = []
  if (result) {
    if (result === 'normal') parts.push(value != null && value > 0 ? '検知' : '正常')
    else parts.push(ALCOHOL_LABELS[result] ?? result)
  }
  if (value != null) parts.push(value.toFixed(2))
  return parts.length ? parts.join(' ') : EMPTY
}

/** 点呼 1 件 → 表の欄 (無ければ null) */
export function toCell(t: Tenko | null): TenkoCell | null {
  if (!t) return null
  return {
    time: formatJstClock(t.recorded_at),
    method: t.tenko_method || EMPTY,
    alcohol: formatAlcohol(t.alcohol_result, t.alcohol_value),
    manager: t.manager_name || EMPTY,
  }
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

/** 応答の 1 行 → 表の 1 行 (date は選んだ日 YYYY-MM-DD) */
export function toBookRow(row: Row, date: string): BookRow {
  return {
    employee_id: row.employee_id,
    name: row.name,
    pre: toCell(row.pre),
    post: toCell(row.post),
    normal: toCell(row.normal),
    garageOut: formatDtakoWallClock(row.garage_out_at, date),
    garageIn: formatDtakoWallClock(row.garage_in_at, date),
    trips: formatTrips(row.trips),
  }
}

/** 営業所の見出し (「会社名 営業所名」。会社名が無ければ営業所名だけ) */
export function officeHeading(officeName: string, companyName?: string | null): string {
  return companyName ? `${companyName} ${officeName}` : officeName
}

export const REASON_LABELS: Record<Reason, string> = {
  mismatch: '所属が食い違い',
  ichiban_missing: '一番星の所属なし',
  dtako_missing: 'デジタコの運行なし',
  unmapped: '対応表に未登録',
}

/** 所属未確定の理由の文言 (知らない理由はそのまま) */
export function reasonLabel(reason: string): string {
  return REASON_LABELS[reason as Reason] ?? reason
}

/** 対応表の登録 1 件 (`GET /api/tenko-book/office-sources` の `sources`) */
export interface OfficeSourceEntry {
  source: string
  code: string
  office_id: string
}

/**
 * 「対応表に未登録」を、どちら側が未登録かで分けた文言。
 * 突き合わせられない (両方とも登録済み・所属が無い) ときは今の「対応表に未登録」のまま
 */
export function unmappedLabel(u: Unassigned, sources: OfficeSourceEntry[]): string {
  const registered = new Set(sources.map(s => `${s.source}/${s.code}`))
  const missing = (source: string, a: Affiliation | null) => a != null && !registered.has(`${source}/${a.code}`)
  const ichiban = missing('ichiban_dept', u.ichiban_dept)
  const dtako = missing('dtako_office', u.dtako_office)
  if (ichiban && dtako) return '一番星の部門とデジタコの営業所が対応表に未登録'
  if (ichiban) return '一番星の部門が対応表に未登録'
  if (dtako) return 'デジタコの営業所が対応表に未登録'
  return REASON_LABELS.unmapped
}

/** 所属未確定 1 件の理由の文言 (sources が無ければ未登録の側は分けない) */
export function unassignedReason(u: Unassigned, sources: OfficeSourceEntry[] | null): string {
  if (u.reason === 'unmapped' && sources) return unmappedLabel(u, sources)
  return reasonLabel(u.reason)
}

/**
 * 応答 → 画面 (営業所ごとの表 + 所属未確定の表 + 注意)。
 * sources は対応表の登録 (取れなかったら null。そのときは「対応表に未登録」を分けない)
 */
export function buildBookView(book: Book, date: string, sources: OfficeSourceEntry[] | null = null): BookView {
  const offices = book.offices.map(o => ({
    key: o.office_id,
    heading: officeHeading(o.office_name, o.company_name),
    rows: o.rows.map(r => toBookRow(r, date)),
  }))
  const unassigned = book.unassigned.map(u => ({
    ...toBookRow(u.row, date),
    ichibanDept: u.ichiban_dept?.name || EMPTY,
    dtakoOffice: u.dtako_office?.name || EMPTY,
    reason: unassignedReason(u, sources),
  }))
  const allRows = [...book.offices.flatMap(o => o.rows), ...book.unassigned.map(u => u.row)]
  const notices: string[] = []
  if (!book.ichiban.ok) notices.push('一番星から運行の様子を取れませんでした')
  else if (book.ichiban.truncated) notices.push('一番星の運行が多すぎて一部しか取れていません')
  return {
    offices,
    unassigned,
    hasNormal: allRows.some(r => r.normal != null),
    notices,
    needsMapping: book.unassigned.some(u => u.reason === 'unmapped'),
  }
}
