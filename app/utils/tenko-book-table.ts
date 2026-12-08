/**
 * 1 日分の点呼簿の表を組み立てる (点呼記録 → 1 乗務員 1 行)。
 *
 * - 点呼記録は alc-tenko-worker の `GET /api/tenko/records` (画面からは `/api/proxy/api/tenko/records`)
 * - 日付の境目は JST。JST の 1 日 = 前日 15:00Z 〜 当日 15:00Z
 * - 行のキーは `employee_id` (alc の employees.id。デジタコの `driver_id` と同じ id なので、
 *   次の段で出庫・帰庫を同じキーで足す)
 */
import { formatJstClock } from '@ohishi-exp/dtako-kit'

/** 表に使う欄だけ (alc-tenko-worker models.rs の `TenkoRecord`) */
export interface TenkoRecord {
  id: string
  employee_id: string
  employee_name: string
  /** `pre_operation` (乗務前) / `post_operation` (乗務後) / `normal` (区別なし) */
  tenko_type: string
  tenko_method: string
  responsible_manager_name: string | null
  alcohol_result: string | null
  alcohol_value: number | null
  /** UTC の ISO 時刻 */
  recorded_at: string
}

export interface TenkoRecordsResponse {
  records: TenkoRecord[]
  total: number
  page: number
  per_page: number
}

/** 表の 1 欄 (点呼 1 件) */
export interface TenkoCell {
  /** JST HH:MM */
  time: string
  method: string
  alcohol: string
  manager: string
}

export interface BookRow {
  employee_id: string
  employee_name: string
  pre: TenkoCell | null
  post: TenkoCell | null
  normal: TenkoCell | null
}

export interface BookTable {
  rows: BookRow[]
  /** `normal` (区別なし) の点呼がその日に 1 件でもあるか (無ければ列ごと出さない) */
  hasNormal: boolean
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

/** JST の日付 (YYYY-MM-DD) の 1 日を UTC の日時で。worker は両端を含むので終わりは翌日 0 時 JST の 1ms 前 */
export function jstDayRange(date: string): { date_from: string, date_to: string } {
  const start = parseDate(date) - JST_OFFSET_MS
  return {
    date_from: new Date(start).toISOString(),
    date_to: new Date(start + DAY_MS - 1).toISOString(),
  }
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

function toCell(r: TenkoRecord): TenkoCell {
  return {
    time: formatJstClock(r.recorded_at),
    method: r.tenko_method || EMPTY,
    alcohol: formatAlcohol(r.alcohol_result, r.alcohol_value),
    manager: r.responsible_manager_name || EMPTY,
  }
}

type Slot = 'pre' | 'post' | 'normal'
const SLOT_OF: Record<string, Slot> = {
  pre_operation: 'pre',
  post_operation: 'post',
  normal: 'normal',
}

/**
 * 点呼記録 → 1 乗務員 1 行。同じ人・同じ種別が 2 件以上なら recorded_at が最も新しい 1 件。
 * 知らない種別は捨てる。行は氏名の順 (同名は employee_id の順)
 */
export function buildBookTable(records: TenkoRecord[]): BookTable {
  const latest = new Map<string, { name: string, slots: Partial<Record<Slot, TenkoRecord>> }>()
  let hasNormal = false
  for (const r of records) {
    const slot = SLOT_OF[r.tenko_type]
    if (!slot) continue
    if (slot === 'normal') hasNormal = true
    let person = latest.get(r.employee_id)
    if (!person) {
      person = { name: r.employee_name, slots: {} }
      latest.set(r.employee_id, person)
    }
    const prev = person.slots[slot]
    if (!prev || Date.parse(r.recorded_at) > Date.parse(prev.recorded_at)) {
      person.slots[slot] = r
      person.name = r.employee_name
    }
  }
  const rows: BookRow[] = [...latest].map(([employee_id, p]) => ({
    employee_id,
    employee_name: p.name,
    pre: p.slots.pre ? toCell(p.slots.pre) : null,
    post: p.slots.post ? toCell(p.slots.post) : null,
    normal: p.slots.normal ? toCell(p.slots.normal) : null,
  }))
  rows.sort((a, b) => a.employee_name.localeCompare(b.employee_name, 'ja') || a.employee_id.localeCompare(b.employee_id))
  return { rows, hasNormal }
}
