/**
 * 点呼簿に手で書き足す欄 (手書き) の組み立て。
 *
 * - 口は rust-tenko-book-worker の `POST /api/tenko-book/entries` (1 行足すだけ。`content: null` は手書きを消す) と
 *   `GET /api/tenko-book/entries?date&row_key&slot&entry_key` (その欄の履歴。新しい順)。形は crates/tenko-book/src/entry.rs
 * - `/vehicle-book` の各行の `row_key` と `entries` (効いている手書き) を使う。表示 (手書きを優先) は `tenko-book-table.ts` の `bookRow`
 * - 手書きの時刻は JST の「HH:MM」(点呼の recorded_at の UTC とは違う)
 * - 同じ口で営業所の「本日の伝達事項」(`notice:<office_id>`) と、手で足す車両の行
 *   (定義 = 車番 `added-row:<office_id>:<uuid>`、欄 = `added:<office_id>:<uuid>`) も書く。どちらも slot は status・中身は `{text}`
 */

import {
  EMPTY,
  MERGE_TEXT,
  formatTenkoTime,
  manualBookCell,
  mergeRowKey,
  previousLabel,
  shownReason,
  vehicleNumber,
  type BookCell,
  type BookRow,
  type Choice,
  type MergeAction,
} from './tenko-book-table'

/** 欄 (entry.rs `EntrySlot`) */
export type EntrySlot = 'crew' | 'status' | 'pre' | 'mid' | 'post'

/** 点呼の欄 */
export type TenkoSlot = 'pre' | 'mid' | 'post'

/** crew の中身 */
export interface CrewContent {
  name: string
}

/** status の中身 */
export interface StatusContent {
  text: string
}

/** pre・mid・post の中身 (time だけ必須。無い項目は送らない) */
export interface TenkoContent {
  /** JST の「HH:MM」 */
  time: string
  location?: string
  /** 対面 1 / 電話 2 / 遠隔 3 */
  method?: number
  detector_used?: boolean
  drunk?: boolean
  checks?: string
  manager_name?: string
  note?: string
}

export type EntryContent = CrewContent | StatusContent | TenkoContent

/** 効いている手書き 1 つ (entry.rs `EntryValue`) */
export interface EntryValue<C = EntryContent> {
  /** 中間の鍵 (ほかの欄では無い) */
  entry_key?: string
  content: C
  reason: string
  changed_by_name: string
  created_at: string
}

/** 行 1 つの手書き (entry.rs `RowEntries`。無い欄は出ない。mid は時刻順) */
export interface RowEntries {
  crew?: EntryValue<CrewContent>
  status?: EntryValue<StatusContent>
  pre?: EntryValue<TenkoContent>
  post?: EntryValue<TenkoContent>
  mid: EntryValue<TenkoContent>[]
}

/** `POST /api/tenko-book/entries` の body */
export interface EntryBody {
  work_date: string
  row_key: string
  slot: EntrySlot
  entry_key: string
  /** null = 手書きを消す */
  content: EntryContent | null
  reason: string
  previous_label: string
  changed_by_name: string
}

/** 履歴 1 行 (pg.rs `EntryHistory`) */
export interface EntryHistory {
  content: EntryContent | null
  reason: string
  previous_label: string
  changed_by_name: string
  created_at: string
}

/** `GET /api/tenko-book/entries` の応答 */
export interface EntriesResponse {
  entries: EntryHistory[]
}

export const ENTRY_SLOT_LABELS: Record<EntrySlot, string> = {
  crew: '乗務員',
  status: '運行状況',
  pre: '乗務前',
  mid: '中間',
  post: '乗務後',
}

/** 書く欄 1 つ */
export interface EntryTarget {
  rowKey: string
  slot: EntrySlot
  /** 中間の鍵 (ほかの欄は空) */
  entryKey: string
  /** 今その欄に出ている文字 (保存の previous_label。空なら「空欄」) */
  previousLabel: string
  /** 今の手書き (直すときの初期値。まだ書いていなければ null) */
  content: EntryContent | null
}

const NOTICE_PREFIX = 'notice:'
const ADDED_PREFIX = 'added:'
const ADDED_ROW_PREFIX = 'added-row:'

/** 本日の伝達事項の行の鍵 */
export function noticeRowKey(officeId: string): string {
  return `${NOTICE_PREFIX}${officeId}`
}

/** 手で足す行の定義 (車番) の鍵。uuid は画面が振る */
export function addedRowDefinitionKey(officeId: string, uuid: string): string {
  return `${ADDED_ROW_PREFIX}${officeId}:${uuid}`
}

/** 足した行の欄の鍵 `added:<office_id>:<uuid>` → 定義の鍵 `added-row:<office_id>:<uuid>` (足した行でなければ null) */
export function addedDefinitionKey(rowKey: string): string | null {
  return rowKey.startsWith(ADDED_PREFIX) ? `${ADDED_ROW_PREFIX}${rowKey.slice(ADDED_PREFIX.length)}` : null
}

/** 入力欄の名前と形 (rows が 0 なら 1 行の入力。点呼の欄は様式の項目なので使わない) */
export interface EntryField {
  label: string
  rows: number
}

/** 欄の名前 (伝達事項は「本日の伝達事項」、足した行の定義は「車番」) と入力の形 */
export function entryField(target: EntryTarget): EntryField {
  if (target.rowKey.startsWith(NOTICE_PREFIX)) return { label: '本日の伝達事項', rows: 4 }
  if (target.rowKey.startsWith(ADDED_ROW_PREFIX)) return { label: '車番', rows: 0 }
  return { label: ENTRY_SLOT_LABELS[target.slot], rows: target.slot === 'status' ? 2 : 0 }
}

/** 本日の伝達事項の欄 (書いていなければ notice は null) */
export function noticeTarget(officeId: string, notice: EntryValue<StatusContent> | null): EntryTarget {
  return {
    rowKey: noticeRowKey(officeId),
    slot: 'status',
    entryKey: '',
    previousLabel: previousLabel(notice?.content.text ?? ''),
    content: notice?.content ?? null,
  }
}

/** 行を追加する (車番を書く。uuid は画面が振る) */
export function newAddedRowTarget(officeId: string, uuid: string): EntryTarget {
  return { rowKey: addedRowDefinitionKey(officeId, uuid), slot: 'status', entryKey: '', previousLabel: previousLabel(''), content: null }
}

/** 足した行の車番の欄 (直す = 車番を直す、消す = 行を消す)。足した行でなければ null */
export function vehicleTarget(row: BookRow): EntryTarget | null {
  const e = row.addedEntry
  if (!e || !row.rowKey) return null
  const rowKey = addedDefinitionKey(row.rowKey)
  if (!rowKey) return null
  return { rowKey, slot: 'status', entryKey: '', previousLabel: previousLabel(row.vehicle), content: e.content }
}

/**
 * モーダルの見出しに使う欄の名前。行の欄は「3834 山田 の乗務前」、
 * 行の無いもの (伝達事項・行の追加) は「本社 の本日の伝達事項」(officeName は営業所の見出し)
 */
export function entryCellName(row: BookRow | null, target: EntryTarget, officeName: string): string {
  const field = `の${entryField(target).label}`
  if (!row) return `${officeName} ${field}`
  return [vehicleNumber(row.vehicle), row.crew, field].filter(Boolean).join(' ')
}

/** 書く / 直す のモーダルの見出し (行の追加は「行を追加 (本社 の車番)」) */
export function writeTitle(name: string, target: EntryTarget): string {
  if (target.rowKey.startsWith(ADDED_ROW_PREFIX) && !target.content) return `行を追加 (${name})`
  return `${name}を${target.content ? '直す' : '手で書く'}`
}

/** 丸の付いた選択肢 (無ければ空) */
function circled(choices: Choice[]): string {
  return choices.find(c => c.circled)?.label ?? ''
}

/** 点呼の欄に出ている文字 (時刻・場所・方法・検知器・酒気帯び・確認事項・点呼者を空白でつなぐ。空なら空) */
export function cellLabel(c: BookCell): string {
  const method = circled(c.method)
  const detector = circled(c.detector)
  const drunk = circled(c.drunk)
  return [
    c.time,
    c.location,
    method && `方法${method}`,
    detector && `検知器${detector}`,
    drunk && `酒気帯び${drunk}`,
    c.checks,
    c.manager,
  ].filter(Boolean).join(' ')
}

/** 乗務員の欄 (所属未確定の行は書けないので null) */
export function crewTarget(row: BookRow): EntryTarget | null {
  if (!row.rowKey) return null
  return { rowKey: row.rowKey, slot: 'crew', entryKey: '', previousLabel: previousLabel(row.crew), content: row.crewEntry?.content ?? null }
}

/** 運行状況の欄 */
export function statusTarget(row: BookRow): EntryTarget | null {
  if (!row.rowKey) return null
  return { rowKey: row.rowKey, slot: 'status', entryKey: '', previousLabel: previousLabel(row.trips.join(' / ')), content: row.statusEntry?.content ?? null }
}

/** 乗務前・乗務後の欄、または中間の手書き 1 件 (cell はその欄) */
export function tenkoTarget(row: BookRow, slot: TenkoSlot, cell: BookCell): EntryTarget | null {
  if (!row.rowKey) return null
  return {
    rowKey: row.rowKey,
    slot,
    entryKey: cell.entry?.entry_key ?? '',
    previousLabel: previousLabel(cellLabel(cell)),
    content: cell.entry?.content ?? null,
  }
}

/** 中間に 1 件足す (entryKey は画面が振る UUID) */
export function newMidTarget(row: BookRow, entryKey: string): EntryTarget | null {
  if (!row.rowKey) return null
  return { rowKey: row.rowKey, slot: 'mid', entryKey, previousLabel: previousLabel(''), content: null }
}

/** 表の欄を押したときに開くもの (書く / 手書きの履歴) と、その読み上げの名前 */
export interface CellClick {
  open: 'write' | 'history'
  target: EntryTarget
  /** aria-label (「乗務前を書く」「乗務前の手書きの履歴」、中間に足すときは「中間を追加」) */
  label: string
}

/**
 * 欄を押したら何を開くか。手書きがある欄 (manual) は履歴、無ければ書く。
 * 書けない欄 (所属未確定の行: target が null) は何も開かない
 */
export function cellClick(target: EntryTarget | null, manual: boolean): CellClick | null {
  if (!target) return null
  const name = entryField(target).label
  if (manual) return { open: 'history', target, label: `${name}の手書きの履歴` }
  return { open: 'write', target, label: target.slot === 'mid' ? '中間を追加' : `${name}を書く` }
}

/** 保存の body。content が null なら手書きを消す。理由は前後の空白を除く */
export function entryBody(target: EntryTarget, date: string, content: EntryContent | null, reason: string, changedBy: string): EntryBody {
  return {
    work_date: date,
    row_key: target.rowKey,
    slot: target.slot,
    entry_key: target.entryKey,
    content,
    reason: reason.trim(),
    previous_label: target.previousLabel,
    changed_by_name: changedBy,
  }
}

/** 選択肢の「未記入」の値 (USelect / URadioGroup は空文字を値にできない) */
export const UNSET = 'unset'

export const METHOD_ITEMS = [
  { label: '未記入', value: UNSET },
  { label: '① 対面', value: '1' },
  { label: '② 電話', value: '2' },
  { label: '③ 遠隔', value: '3' },
]

export const PRESENCE_ITEMS = [
  { label: '未記入', value: UNSET },
  { label: '有', value: '有' },
  { label: '無', value: '無' },
]

/** 乗務前・中間・乗務後の入力欄 (様式どおり) */
export interface TenkoForm {
  time: string
  location: string
  /** UNSET / '1' / '2' / '3' */
  method: string
  /** UNSET / '有' / '無' */
  detector: string
  drunk: string
  checks: string
  manager: string
  note: string
}

function presenceValue(v: boolean | undefined): string {
  return v == null ? UNSET : v ? '有' : '無'
}

/** 入力欄の初期値 (直すときは今の手書き、新しく書くときは空) */
export function tenkoForm(c: TenkoContent | null): TenkoForm {
  return {
    time: c?.time ?? '',
    location: c?.location ?? '',
    method: c?.method == null ? UNSET : String(c.method),
    detector: presenceValue(c?.detector_used),
    drunk: presenceValue(c?.drunk),
    checks: c?.checks ?? '',
    manager: c?.manager_name ?? '',
    note: c?.note ?? '',
  }
}

/** 時刻の入力 (「7:05」「07:05」「0705」) → 「HH:MM」(読めなければ null) */
export function normalizeTime(text: string): string | null {
  const m = /^(\d{1,2}):?(\d{2})$/.exec(text.trim())
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return null
  return `${String(h).padStart(2, '0')}:${m[2]}`
}

function presenceOf(v: string): boolean | undefined {
  return v === UNSET ? undefined : v === '有'
}

/** 入力欄 → 送る中身 (時刻が読めなければ null。空の項目は送らない) */
export function tenkoContent(f: TenkoForm): TenkoContent | null {
  const time = normalizeTime(f.time)
  if (!time) return null
  const c: TenkoContent = { time }
  const location = f.location.trim()
  if (location) c.location = location
  if (f.method !== UNSET) c.method = Number(f.method)
  const detector = presenceOf(f.detector)
  if (detector != null) c.detector_used = detector
  const drunk = presenceOf(f.drunk)
  if (drunk != null) c.drunk = drunk
  const checks = f.checks.trim()
  if (checks) c.checks = checks
  const manager = f.manager.trim()
  if (manager) c.manager_name = manager
  const note = f.note.trim()
  if (note) c.note = note
  return c
}

/** 乗務員・運行状況の入力 → 送る中身 (空なら null) */
export function textContent(slot: 'crew' | 'status', text: string): CrewContent | StatusContent | null {
  const v = text.trim()
  if (!v) return null
  return slot === 'crew' ? { name: v } : { text: v }
}

/** 乗務員・運行状況の今の手書きの文字 (入力の初期値。無ければ空) */
export function textOf(content: EntryContent | null): string {
  if (!content) return ''
  if ('name' in content) return content.name
  if ('text' in content) return content.text
  return ''
}

/** 手書きの中身の文字 (履歴の「中身」。消した行は「消した (自動の値に戻す)」) */
export function contentLabel(content: EntryContent | null): string {
  if (!content) return '消した (自動の値に戻す)'
  if ('time' in content) return cellLabel(manualBookCell({ content, reason: '', changed_by_name: '', created_at: '' }))
  return textOf(content) || EMPTY
}

/** 履歴の 1 行 (画面の文言) */
export interface EntryHistoryItem {
  key: string
  /** 変えた日時 (JST) */
  changedAt: string
  changedBy: string
  previous: string
  content: string
  reason: string
}

/** 履歴を新しい順に */
export function entryHistoryItems(entries: EntryHistory[]): EntryHistoryItem[] {
  return [...entries]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((e, i) => ({
      key: `${e.created_at}/${i}`,
      // 日付を必ず出す (date に空を渡して「MM/DD HH:MM」に)
      changedAt: formatTenkoTime(e.created_at, ''),
      changedBy: e.changed_by_name || EMPTY,
      previous: e.previous_label || EMPTY,
      content: contentLabel(e.content),
      reason: shownReason(e.reason),
    }))
}

/** 運行をまとめる / 分けるモーダルの見出し (「3829 花田 和夫 の運行状況 ※2」) */
export function mergeTitle(row: BookRow): string {
  return [vehicleNumber(row.vehicle), row.crew, `の運行状況 ${row.tripsMark}`].filter(Boolean).join(' ')
}

/** まとめる / 分けるの前の値 (まとめるときは今は分かれている、分けるときは今はまとめている) */
function mergePreviousLabel(action: MergeAction): string {
  return action.merge ? '分けている' : 'まとめている'
}

/**
 * まとめる / 分けるの保存の body (運行 1 件ごとに 1 つ)。
 * row_key `merge:<運行NO>`・slot `status`・entry_key 空、中身はまとめる `{"text":"merge"}` / 分ける `null`
 */
export function mergeBodies(action: MergeAction, date: string, reason: string, changedBy: string): EntryBody[] {
  const content = action.merge ? { text: MERGE_TEXT } : null
  return action.unkoNos.map(unkoNo => entryBody(
    { rowKey: mergeRowKey(unkoNo), slot: 'status', entryKey: '', previousLabel: mergePreviousLabel(action), content: null },
    date,
    content,
    reason,
    changedBy,
  ))
}

/** 履歴を見る運行 (選べることに出てくる運行NO を重ねずに) */
export function mergeUnkoNos(actions: MergeAction[]): string[] {
  return [...new Set(actions.flatMap(a => a.unkoNos))]
}

/** 運行をまとめる / 分ける履歴の 1 行 (画面の文言) */
export interface MergeHistoryItem {
  key: string
  /** 変えた日時 (JST) */
  changedAt: string
  changedBy: string
  unkoNo: string
  /** 「まとめた」/「分けた」 */
  action: string
  reason: string
}

/** 運行ごとの履歴 → 新しい順の 1 本 */
export function mergeHistoryItems(histories: { unkoNo: string, entries: EntryHistory[] }[]): MergeHistoryItem[] {
  return histories
    .flatMap(h => h.entries.map(e => ({ unkoNo: h.unkoNo, e })))
    .sort((a, b) => Date.parse(b.e.created_at) - Date.parse(a.e.created_at))
    .map(({ unkoNo, e }, i) => ({
      key: `${unkoNo}/${e.created_at}/${i}`,
      changedAt: formatTenkoTime(e.created_at, ''),
      changedBy: e.changed_by_name || EMPTY,
      unkoNo,
      action: e.content ? 'まとめた' : '分けた',
      reason: shownReason(e.reason),
    }))
}

/** 印刷で手書きの欄に色を付けるか (localStorage の鍵) */
export const PRINT_MANUAL_COLOR_KEY = 'tenko-book:print-manual-color'

/** localStorage の値 → 印刷で色を付けるか (既定は付けない) */
export function parsePrintManualColor(stored: string | null): boolean {
  return stored === '1'
}
