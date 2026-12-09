import { describe, it, expect } from 'vitest'
import {
  compactVehicleName,
  crewLinkTarget,
  dailyReportEditUrl,
  dtakoLinks,
  dtakoReportUrl,
  dvrMapUrl,
  normalizeVehicleCd,
  unassignedLinkRows,
  unassignedLinkTarget,
  vehicleLinkRows,
  vehicleLinkTarget,
  type DtakoLinkTarget,
} from '~/utils/dtako-links'
import type { CrewRow, Operation, Unassigned, VehicleRow } from '~/utils/tenko-book-table'

const DATE = '2026-12-08'
const BASE = 'https://dtako.ippoan.org'

function target(over: Partial<DtakoLinkTarget> = {}): DtakoLinkTarget {
  return {
    vehicleCd: '0000002158',
    vehicleName: '札幌 100 あ 2158',
    driver: '山田 太郎',
    unkoNo: '2512080001',
    garageOutAt: '2026-12-08T06:05:00Z',
    garageInAt: '2026-12-09T01:30:00Z',
    ...over,
  }
}

function op(unko_no: string): Operation {
  return { unko_no, garage_out_at: null, garage_in_at: null, departure_at: null, return_at: null }
}

function crew(over: Partial<CrewRow> = {}): CrewRow {
  return {
    employee_id: 'e1',
    name: '山田',
    driver_cd: '101',
    pre: null,
    post: null,
    normal: null,
    garage_out_at: '2026-12-08T06:00:00Z',
    garage_in_at: '2026-12-08T18:00:00Z',
    trips: [],
    source: 'dtako',
    operations: [op('U1')],
    pre_link: null,
    post_link: null,
    row_key: 'U0',
    entries: { mid: [] },
    ...over,
  }
}

function vehicle(over: Partial<VehicleRow> = {}): VehicleRow {
  return { vehicle_cd: '0000000101', vehicle_name: '札幌 100 あ 101', operated: true, crews: [], row_key: 'vehicle:0000000101', entries: { mid: [] }, ...over }
}

function query(url: string | null): Record<string, string> {
  return Object.fromEntries(new URL(url!).searchParams)
}

describe('normalizeVehicleCd', () => {
  it('数字だけなら先頭ゼロを落とす (全部 0 は "0")、それ以外は null', () => {
    expect(normalizeVehicleCd('0000002158')).toBe('2158')
    expect(normalizeVehicleCd('000')).toBe('0')
    expect(normalizeVehicleCd('12a')).toBeNull()
    expect(normalizeVehicleCd('')).toBeNull()
    expect(normalizeVehicleCd(null)).toBeNull()
    expect(normalizeVehicleCd(undefined)).toBeNull()
  })
})

describe('compactVehicleName', () => {
  it('空白を詰める。空なら null', () => {
    expect(compactVehicleName('札幌 100 あ 2158')).toBe('札幌100あ2158')
    expect(compactVehicleName('  ')).toBeNull()
    expect(compactVehicleName(null)).toBeNull()
  })
})

describe('dtakoReportUrl', () => {
  it('運行の詳細 /operations/<運行NO>', () => {
    expect(dtakoReportUrl('2512080001')).toBe(`${BASE}/operations/2512080001`)
    expect(dtakoReportUrl('a/b')).toBe(`${BASE}/operations/a%2Fb`)
  })
})

describe('dvrMapUrl', () => {
  it('車輌CD (先頭ゼロなし) と出庫の壁時計 (時差を足さない)', () => {
    const url = dvrMapUrl(target(), DATE)
    expect(url!.startsWith(`${BASE}/dvr-map?`)).toBe(true)
    expect(query(url)).toEqual({ vehicle: '2158', at: '2026-12-08T06:05' })
  })

  it('出庫が無ければ選んだ日の 0:00。空白区切りの日時も T に', () => {
    expect(query(dvrMapUrl(target({ garageOutAt: null }), DATE))).toEqual({ vehicle: '2158', at: '2026-12-08T00:00' })
    expect(query(dvrMapUrl(target({ garageOutAt: '2026-12-08 07:10:00' }), DATE))).toEqual({ vehicle: '2158', at: '2026-12-08T07:10' })
  })

  it('車輌CD が無ければ車番 (空白を詰める)、どちらも無ければ null', () => {
    expect(query(dvrMapUrl(target({ vehicleCd: null }), DATE))).toEqual({ vehicle_name: '札幌100あ2158', at: '2026-12-08T06:05' })
    expect(dvrMapUrl(target({ vehicleCd: 'x', vehicleName: ' ' }), DATE)).toBeNull()
  })
})

describe('dailyReportEditUrl', () => {
  it('出庫の日 0:00 〜 帰庫の日の翌日 23:59・乗務員名・車輌CD', () => {
    const url = dailyReportEditUrl(target(), DATE)
    expect(url.startsWith(`${BASE}/daily-report-edit?`)).toBe(true)
    expect(query(url)).toEqual({ from: '2026-12-08T00:00', to: '2026-12-10T23:59', driver: '山田 太郎', vehicleCd: '2158' })
  })

  it('片方しか無ければもう片方の日、どちらも無ければ選んだ日 (to は翌日。月末・年末もまたぐ)', () => {
    expect(query(dailyReportEditUrl(target({ garageOutAt: null }), DATE))).toMatchObject({ from: '2026-12-09T00:00', to: '2026-12-10T23:59' })
    expect(query(dailyReportEditUrl(target({ garageInAt: null }), DATE))).toMatchObject({ from: '2026-12-08T00:00', to: '2026-12-09T23:59' })
    expect(query(dailyReportEditUrl(target({ garageOutAt: null, garageInAt: null }), '2026-12-07'))).toMatchObject({ from: '2026-12-07T00:00', to: '2026-12-08T23:59' })
    expect(query(dailyReportEditUrl(target({ garageOutAt: null, garageInAt: null }), '2026-12-31'))).toMatchObject({ from: '2026-12-31T00:00', to: '2027-01-01T23:59' })
  })

  it('乗務員名が空・車輌CD が無い / 9 桁以上なら付けない', () => {
    expect(query(dailyReportEditUrl(target({ driver: ' ', vehicleCd: null }), DATE))).toEqual({ from: '2026-12-08T00:00', to: '2026-12-10T23:59' })
    expect(query(dailyReportEditUrl(target({ driver: null, vehicleCd: '123456789' }), DATE))).toEqual({ from: '2026-12-08T00:00', to: '2026-12-10T23:59' })
    expect(query(dailyReportEditUrl(target({ vehicleCd: '0012345678' }), DATE)).vehicleCd).toBe('12345678')
  })
})

describe('dtakoLinks', () => {
  it('日報 → 位置情報 → 日報を直す', () => {
    expect(dtakoLinks(target(), DATE).map(l => [l.label, l.icon])).toEqual([
      ['デジタコの日報', 'i-lucide-file-text'],
      ['位置情報', 'i-lucide-map-pin'],
      ['日報を直す', 'i-lucide-pencil'],
    ])
  })

  it('運行NO・車・乗務員が無ければその分を出さない', () => {
    expect(dtakoLinks(target({ unkoNo: null, vehicleCd: null, vehicleName: null, driver: ' ' }), DATE)).toEqual([])
  })
})

describe('crewLinkTarget / vehicleLinkTarget / unassignedLinkTarget', () => {
  it('デジタコの行だけ運行NO (先頭の運行)', () => {
    const v = vehicle()
    expect(crewLinkTarget(v, crew())).toEqual({
      vehicleCd: '0000000101',
      vehicleName: '札幌 100 あ 101',
      driver: '山田',
      unkoNo: 'U1',
      garageOutAt: '2026-12-08T06:00:00Z',
      garageInAt: '2026-12-08T18:00:00Z',
    })
    expect(crewLinkTarget(v, crew({ operations: [] })).unkoNo).toBeNull()
    expect(crewLinkTarget(v, crew({ source: 'ichiban' })).unkoNo).toBeNull()
  })

  it('運行の無い車両は車だけ、所属未確定は乗務員だけ', () => {
    expect(vehicleLinkTarget(vehicle())).toEqual({
      vehicleCd: '0000000101', vehicleName: '札幌 100 あ 101', driver: null, unkoNo: null, garageOutAt: null, garageInAt: null,
    })
    const u: Unassigned = { row: crew({ name: '佐藤' }), ichiban_dept: null, dtako_office: null, reason: 'no_vehicle' }
    expect(unassignedLinkTarget(u)).toEqual({
      vehicleCd: null, vehicleName: null, driver: '佐藤', unkoNo: null, garageOutAt: '2026-12-08T06:00:00Z', garageInAt: '2026-12-08T18:00:00Z',
    })
  })
})

describe('vehicleLinkRows / unassignedLinkRows', () => {
  it('車両 × 乗務員ごとに 1 行。運行の無い車両は位置情報だけ', () => {
    const rows = vehicleLinkRows([
      vehicle({ crews: [crew(), crew({ employee_id: 'e2', name: '鈴木', source: 'ichiban' })] }),
      vehicle({ vehicle_cd: '0000000102', vehicle_name: '札幌 100 あ 102', operated: false }),
    ], DATE)
    expect(rows.map(r => [r.key, r.vehicle, r.crew, r.links.map(l => l.label)])).toEqual([
      ['0000000101/e1', '札幌 100 あ 101', '山田', ['デジタコの日報', '位置情報', '日報を直す']],
      ['0000000101/e2', '札幌 100 あ 101', '鈴木', ['位置情報', '日報を直す']],
      ['0000000102', '札幌 100 あ 102', '', ['位置情報']],
    ])
    expect(rows[0]!.links[0]!.url).toBe(`${BASE}/operations/U1`)
  })

  it('所属未確定は日報を直すだけ', () => {
    const rows = unassignedLinkRows([{ row: crew({ employee_id: 'e9', name: '佐藤' }), ichiban_dept: null, dtako_office: null, reason: 'vehicle_unmapped' }], DATE)
    expect(rows.map(r => [r.key, r.vehicle, r.crew, r.links.map(l => l.label)])).toEqual([['e9', '', '佐藤', ['日報を直す']]])
  })
})
