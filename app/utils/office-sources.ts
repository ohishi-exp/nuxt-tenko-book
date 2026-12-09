/**
 * 営業所の対応表 (一番星の部門・デジタコの営業所 → 点呼の営業所) の画面の組み立て。
 *
 * - 応答は rust-tenko-book-worker の `GET /api/tenko-book/office-sources`
 * - 登録は `PUT /office-sources/{source}/{code}` body `{office_id}`、未設定に戻すのは `DELETE` 同じ path
 */
import { errorStatus } from './tenko-book-api'
import { officeHeading } from './tenko-book-table'

export type SourceKind = 'ichiban_dept' | 'dtako_office'

export interface CodeName {
  code: string
  name: string
}

/** 対応表の登録 1 件 */
export interface OfficeSourceEntry {
  source: string
  code: string
  office_id: string
}

export interface OfficeSources {
  offices: { id: string, name: string, company_name?: string | null }[]
  ichiban_depts: CodeName[]
  dtako_offices: CodeName[]
  sources: OfficeSourceEntry[]
  ichiban_ok: boolean
}

/** 選択肢の「(未設定)」の値 (USelect は空文字を値にできない) */
export const UNSET = '__unset__'

export interface OfficeOption {
  label: string
  value: string
}

/** 表の 1 行 */
export interface SourceRow {
  /** 画面の行のキー (`<source>/<code>`) */
  key: string
  source: SourceKind
  code: string
  name: string
  /** 今の登録 (無ければ UNSET) */
  officeId: string
}

export interface SourceTables {
  options: OfficeOption[]
  ichiban: SourceRow[]
  dtako: SourceRow[]
  ichibanOk: boolean
}

function toRows(source: SourceKind, items: CodeName[], mapped: Map<string, string>): SourceRow[] {
  return items.map((i) => {
    const key = `${source}/${i.code}`
    return { key, source, code: i.code, name: i.name, officeId: mapped.get(key) ?? UNSET }
  })
}

/** 応答 → 選択肢と 2 つの表 */
export function buildSourceTables(res: OfficeSources): SourceTables {
  const mapped = new Map(res.sources.map(s => [`${s.source}/${s.code}`, s.office_id]))
  return {
    options: [
      { label: '(未設定)', value: UNSET },
      ...res.offices.map(o => ({ label: officeHeading(o.name, o.company_name), value: o.id })),
    ],
    ichiban: toRows('ichiban_dept', res.ichiban_depts, mapped),
    dtako: toRows('dtako_office', res.dtako_offices, mapped),
    ichibanOk: res.ichiban_ok,
  }
}

/** 表の見出しの横の「未登録 N 件」(営業所を選んでいない行の数。0 件なら空) */
export function unsetCountLabel(rows: SourceRow[]): string {
  const n = rows.filter(r => r.officeId === UNSET).length
  return n > 0 ? `未登録 ${n} 件` : ''
}

export type SaveAction = { kind: 'put', officeId: string } | { kind: 'delete' } | null

/** 選び直し → 何を送るか (同じなら何もしない・未設定なら DELETE・それ以外は PUT) */
export function planSave(current: string, next: string): SaveAction {
  if (current === next) return null
  if (next === UNSET) return { kind: 'delete' }
  return { kind: 'put', officeId: next }
}

/** 保存の失敗の文言 */
export function describeSaveFailure(e: unknown): string {
  if (errorStatus(e) === 403) return 'この操作は運行管理者だけができます'
  return '保存できませんでした。もう一度選んでください'
}
