/**
 * 点呼簿・運行の確認の営業所の絞り込み (「すべて」/ 営業所 1 つ / 所属未確定)。
 *
 * - 選択は URL の query `?office=<office_id>` (すべては query なし、所属未確定は `unassigned`) に持つ。
 *   query が無いときは最後に選んだもの (localStorage) を使う。どちらも今の選択肢に無ければ「すべて」
 */

import { officeHeading, type VehicleBook } from './tenko-book-table'

export const ALL_OFFICES = 'all'
export const UNASSIGNED_OFFICE = 'unassigned'
/** 最後に選んだ営業所を覚える localStorage のキー */
export const OFFICE_STORAGE_KEY = 'tenko-book:office'

export interface OfficeOption {
  value: string
  label: string
}

/** 選択肢 (すべて + 各営業所「会社名 営業所名」+ 所属未確定)。応答がまだ無ければすべてと所属未確定だけ */
export function officeOptions(book: VehicleBook | null): OfficeOption[] {
  return [
    { value: ALL_OFFICES, label: 'すべて' },
    ...(book?.offices ?? []).map(o => ({ value: o.office_id, label: officeHeading(o.office_name, o.company_name) })),
    { value: UNASSIGNED_OFFICE, label: '所属未確定' },
  ]
}

/** query の値 (文字列だけ。配列・無しは空) */
export function queryOffice(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** 今の選択: query → 覚えたもの → すべて。選択肢に無い値は飛ばす */
export function resolveOffice(query: string, stored: string | null, options: OfficeOption[]): string {
  const known = (v: string | null): v is string => !!v && options.some(o => o.value === v)
  if (known(query)) return query
  if (known(stored)) return stored
  return ALL_OFFICES
}

/** 選んだ営業所 → URL の query の値 (すべては query を外す = undefined) */
export function officeQuery(office: string): string | undefined {
  return office === ALL_OFFICES ? undefined : office
}

interface OfficeSections {
  offices: { key: string }[]
  unassigned: unknown[]
}

/** 画面の営業所の表を選んだものだけに (すべてならそのまま。所属未確定なら営業所の表を出さない) */
export function filterByOffice<V extends OfficeSections>(view: V, office: string): V {
  if (office === ALL_OFFICES) return view
  if (office === UNASSIGNED_OFFICE) return { ...view, offices: [] }
  return { ...view, offices: view.offices.filter(o => o.key === office), unassigned: [] }
}

/** 営業所が決まらない車両の注意は「すべて」のときだけ */
export function unplacedNoticeFor(notice: string | null, office: string): string | null {
  return office === ALL_OFFICES ? notice : null
}
