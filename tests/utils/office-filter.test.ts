import { describe, it, expect } from 'vitest'
import {
  ALL_OFFICES,
  OFFICE_STORAGE_KEY,
  UNASSIGNED_OFFICE,
  filterByOffice,
  officeOptions,
  officeQuery,
  queryOffice,
  resolveOffice,
  unplacedNoticeFor,
} from '~/utils/office-filter'
import type { VehicleBook } from '~/utils/tenko-book-table'

const book: VehicleBook = {
  date: '2026-12-07',
  offices: [
    { office_id: 'o1', office_name: '本社営業所', company_name: '大石運輸倉庫', vehicles: [] },
    { office_id: 'o2', office_name: '釧路営業所', company_name: null, vehicles: [] },
  ],
  unassigned: [],
  unplaced_vehicle_count: 0,
  ichiban: { ok: true, truncated: false },
}

describe('officeOptions', () => {
  it('すべて + 各営業所「会社名 営業所名」+ 所属未確定', () => {
    expect(officeOptions(book)).toEqual([
      { value: 'all', label: 'すべて' },
      { value: 'o1', label: '大石運輸倉庫 本社営業所' },
      { value: 'o2', label: '釧路営業所' },
      { value: 'unassigned', label: '所属未確定' },
    ])
  })

  it('応答がまだ無ければすべてと所属未確定だけ', () => {
    expect(officeOptions(null).map(o => o.value)).toEqual([ALL_OFFICES, UNASSIGNED_OFFICE])
  })

  it('覚えるキー', () => {
    expect(OFFICE_STORAGE_KEY).toBe('tenko-book:office')
  })
})

describe('queryOffice / officeQuery', () => {
  it('query は文字列だけ', () => {
    expect(queryOffice('o1')).toBe('o1')
    expect(queryOffice(['o1'])).toBe('')
    expect(queryOffice(undefined)).toBe('')
  })

  it('すべては query を外す', () => {
    expect(officeQuery(ALL_OFFICES)).toBeUndefined()
    expect(officeQuery('o1')).toBe('o1')
    expect(officeQuery(UNASSIGNED_OFFICE)).toBe('unassigned')
  })
})

describe('resolveOffice', () => {
  const options = officeOptions(book)

  it('query を先に、無ければ覚えたもの、どちらも無ければすべて', () => {
    expect(resolveOffice('o1', 'o2', options)).toBe('o1')
    expect(resolveOffice('', 'o2', options)).toBe('o2')
    expect(resolveOffice('', null, options)).toBe(ALL_OFFICES)
  })

  it('選択肢に無い値は飛ばす', () => {
    expect(resolveOffice('gone', 'o2', options)).toBe('o2')
    expect(resolveOffice('gone', 'gone2', options)).toBe(ALL_OFFICES)
  })
})

describe('filterByOffice / unplacedNoticeFor', () => {
  const view = {
    offices: [{ key: 'o1', n: 1 }, { key: 'o2', n: 2 }],
    unassigned: ['u'],
    extra: 'x',
  }

  it('すべてはそのまま', () => {
    expect(filterByOffice(view, ALL_OFFICES)).toBe(view)
  })

  it('営業所 1 つはその表だけ (所属未確定は出さない)', () => {
    expect(filterByOffice(view, 'o2')).toEqual({ offices: [{ key: 'o2', n: 2 }], unassigned: [], extra: 'x' })
  })

  it('所属未確定は営業所の表を出さない', () => {
    expect(filterByOffice(view, UNASSIGNED_OFFICE)).toEqual({ offices: [], unassigned: ['u'], extra: 'x' })
  })

  it('営業所が決まらない車両の注意はすべてのときだけ', () => {
    expect(unplacedNoticeFor('注意', ALL_OFFICES)).toBe('注意')
    expect(unplacedNoticeFor('注意', 'o1')).toBeNull()
    expect(unplacedNoticeFor(null, ALL_OFFICES)).toBeNull()
  })
})
