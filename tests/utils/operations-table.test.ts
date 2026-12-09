import { describe, it, expect } from 'vitest'
import {
  buildOperationsView,
  ichibanNotices,
  operationSpans,
  vehicleOperationRows,
} from '~/utils/operations-table'
import { EMPTY, type CrewRow, type Operation, type VehicleBook, type VehicleRow } from '~/utils/tenko-book-table'

const DATE = '2026-12-08'

function op(out: string | null, inAt: string | null, unko = '1'): Operation {
  return { unko_no: unko, garage_out_at: out, garage_in_at: inAt, departure_at: null, return_at: null }
}

function crew(over: Partial<CrewRow> = {}): CrewRow {
  return {
    employee_id: 'e1',
    name: '山田',
    driver_cd: '101',
    pre: null,
    post: null,
    normal: null,
    garage_out_at: null,
    garage_in_at: null,
    trips: [],
    source: 'dtako',
    operations: [],
    pre_link: null,
    post_link: null,
    row_key: 'U0',
    entries: { mid: [] },
    ...over,
  }
}

function vehicle(over: Partial<VehicleRow> = {}): VehicleRow {
  return { vehicle_cd: '0101', vehicle_name: '札幌 100 あ 1234', operated: false, crews: [], row_key: 'vehicle:0101', entries: { mid: [] }, ...over }
}

function book(over: Partial<VehicleBook> = {}): VehicleBook {
  return {
    date: DATE,
    offices: [],
    unassigned: [],
    unplaced_vehicle_count: 0,
    ichiban: { ok: true, truncated: false },
    ...over,
  }
}

describe('operationSpans', () => {
  it('運行が 1 つ以下なら並べない', () => {
    expect(operationSpans([], DATE)).toEqual([])
    expect(operationSpans([op('2026-12-08T13:22:00Z', '2026-12-08T13:41:00Z')], DATE)).toEqual([])
  })

  it('2 つ以上なら「出庫〜帰庫」を 1 行ずつ (壁時計のまま、時差を足さない)', () => {
    expect(operationSpans([
      op('2026-12-08T06:00:00Z', '2026-12-08T12:10:00Z', '1'),
      op('2026-12-08T13:22:00Z', '2026-12-08T13:41:00Z', '2'),
      op('2026-12-08T20:00:00Z', null, '3'),
    ], DATE)).toEqual(['06:00〜12:10', '13:22〜13:41', '20:00〜—'])
  })
})

describe('vehicleOperationRows', () => {
  it('運行の無い車両も「—」で 1 行', () => {
    expect(vehicleOperationRows(vehicle(), DATE)).toEqual([{
      key: '0101',
      vehicle: '札幌 100 あ 1234',
      crew: EMPTY,
      garageOut: EMPTY,
      garageIn: EMPTY,
      spans: [],
      trips: [EMPTY],
      links: [{ label: '位置情報', icon: 'i-lucide-map-pin', url: 'https://dtako.ippoan.org/dvr-map?vehicle=101&at=2026-12-08T00%3A00' }],
    }])
  })

  it('乗務員ごとに出庫・帰庫 (壁時計)・運行の様子', () => {
    expect(vehicleOperationRows(vehicle({
      operated: true,
      crews: [crew({
        garage_out_at: '2026-12-08T06:00:00Z',
        garage_in_at: '2026-12-09T01:30:00Z',
        trips: [{ customer_name: 'A 商事', origin: '札幌', dest: '旭川' }],
        operations: [op('2026-12-08T06:00:00Z', '2026-12-09T01:30:00Z')],
      })],
    }), DATE)).toEqual([{
      key: '0101/e1',
      vehicle: '札幌 100 あ 1234',
      crew: '山田',
      garageOut: '06:00',
      garageIn: '12/09 01:30',
      spans: [],
      trips: ['札幌→旭川'],
      links: [
        { label: 'デジタコの日報', icon: 'i-lucide-file-text', url: 'https://dtako.ippoan.org/operations/1' },
        { label: '位置情報', icon: 'i-lucide-map-pin', url: 'https://dtako.ippoan.org/dvr-map?vehicle=101&at=2026-12-08T06%3A00' },
        { label: '日報を直す', icon: 'i-lucide-pencil', url: 'https://dtako.ippoan.org/daily-report-edit?from=2026-12-08T00%3A00&to=2026-12-10T23%3A59&driver=%E5%B1%B1%E7%94%B0&vehicleCd=101' },
      ],
    }])
  })
})

describe('ichibanNotices', () => {
  it('取れない・一部だけ・問題なし', () => {
    expect(ichibanNotices({ ok: false, truncated: false })).toEqual(['一番星から運行の様子を取れませんでした'])
    expect(ichibanNotices({ ok: true, truncated: true })).toEqual(['一番星の運行が多すぎて一部しか取れていません'])
    expect(ichibanNotices({ ok: true, truncated: false })).toEqual([])
  })
})

describe('buildOperationsView', () => {
  it('営業所ごと・車両ごと + 所属未確定 + 注意', () => {
    const view = buildOperationsView(book({
      offices: [{
        office_id: 'o1',
        office_name: '本社',
        company_name: null,
        vehicles: [vehicle({ crews: [crew({ operations: [op(null, null, '1'), op(null, null, '2')] })] })],
      }],
      unassigned: [{
        row: { ...crew({ employee_id: 'e9', name: '佐藤', garage_out_at: '2026-12-08T07:00:00Z' }) },
        ichiban_dept: null,
        dtako_office: null,
        reason: 'vehicle_unmapped',
      }],
      ichiban: { ok: false, truncated: false },
    }), DATE)
    expect(view.offices).toEqual([{
      key: 'o1',
      heading: '本社',
      rows: [{ key: '0101/e1', vehicle: '札幌 100 あ 1234', crew: '山田', garageOut: EMPTY, garageIn: EMPTY, spans: ['—〜—', '—〜—'], trips: [EMPTY], links: expect.any(Array) }],
    }])
    expect(view.unassigned).toEqual([{
      key: 'e9',
      vehicle: EMPTY,
      crew: '佐藤',
      garageOut: '07:00',
      garageIn: EMPTY,
      spans: [],
      trips: [EMPTY],
      links: [{ label: '日報を直す', icon: 'i-lucide-pencil', url: expect.stringContaining('/daily-report-edit?from=2026-12-08T00%3A00&to=2026-12-09T23%3A59') }],
      reason: '車両の営業所が対応表に未登録',
    }])
    expect(view.offices[0]!.rows[0]!.links.map(l => l.label)).toEqual(['デジタコの日報', '位置情報', '日報を直す'])
    expect(view.notices).toEqual(['一番星から運行の様子を取れませんでした'])
  })
})
