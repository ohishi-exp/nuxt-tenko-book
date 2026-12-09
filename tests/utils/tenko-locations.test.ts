import { describe, it, expect } from 'vitest'
import {
  blankLocationCount,
  blankLocationNotice,
  bulkLocationBody,
  bulkLocationMessage,
  locationBody,
  locationHistoryItems,
  locationOfficeOptions,
  type LocationHistory,
} from '~/utils/tenko-locations'
import { EMPTY, type CrewRow, type Row, type Tenko, type VehicleBook } from '~/utils/tenko-book-table'

const DATE = '2026-12-07'

function tenko(id: string, over: Partial<Tenko> = {}): Tenko {
  return {
    id,
    recorded_at: '2026-12-06T22:05:00Z',
    tenko_method: '対面点呼',
    alcohol_result: 'normal',
    alcohol_value: 0,
    manager_name: '管理者A',
    self_declaration: { illness: false, fatigue: false, sleep_deprivation: false },
    daily_inspection: 'ok',
    instruction: null,
    report_vehicle_road_status: null,
    report_driver_alternation: null,
    report_no_report: null,
    temperature: null,
    systolic: null,
    diastolic: null,
    location: null,
    location_registered: false,
    location_derived: false,
    ...over,
  }
}

function row(over: Partial<Row> = {}): Row {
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
    ...over,
  }
}

function crew(over: Partial<Row> = {}): CrewRow {
  return { ...row(over), source: 'dtako', operations: [], pre_link: null, post_link: null, row_key: 'U1', entries: { mid: [] } }
}

function book(over: Partial<VehicleBook> = {}): VehicleBook {
  return { date: DATE, offices: [], unassigned: [], unplaced_vehicle_count: 0, ichiban: { ok: true, truncated: false }, ...over }
}

describe('locationBody', () => {
  it('前の値は今の場所 (「—」なら「空欄」)。理由は前後の空白を除く。null は登録をやめる', () => {
    expect(locationBody({ id: 't1', location: '本社' }, 'o1', ' 端末 ', '管理者甲')).toEqual({
      tenko_record_id: 't1',
      office_id: 'o1',
      reason: '端末',
      previous_label: '本社',
      changed_by_name: '管理者甲',
    })
    expect(locationBody({ id: 't1', location: EMPTY }, null, 'やめる', '管理者甲')).toMatchObject({ office_id: null, previous_label: '空欄' })
  })
})

describe('まとめて登録', () => {
  it('body は日付・理由 (空白を除く)・変えた人', () => {
    expect(bulkLocationBody(DATE, ' 端末の営業所 ', '管理者甲')).toEqual({ date: DATE, reason: '端末の営業所', changed_by_name: '管理者甲' })
  })

  it('結果の文言 (飛ばした件数があれば添える)', () => {
    expect(bulkLocationMessage({ registered: 3, skipped_ambiguous: 0 })).toBe('3 件を登録しました')
    expect(bulkLocationMessage({ registered: 3, skipped_ambiguous: 2 })).toBe('3 件を登録しました (営業所が決まらない 2 件は飛ばしました)')
  })
})

describe('locationHistoryItems', () => {
  it('新しい順。やめた行は「登録をやめた」、営業所名・変えた人・前の値が空なら「—」、未記入の理由は空', () => {
    const list: LocationHistory[] = [
      { office_id: 'o1', office_name: '本社', reason: '登録', previous_label: '空欄', changed_by_name: '管理者甲', created_at: '2026-12-08T01:00:00Z' },
      { office_id: null, office_name: null, reason: '（未記入）', previous_label: '', changed_by_name: '', created_at: '2026-12-08T03:00:00Z' },
      { office_id: 'o2', office_name: null, reason: '変更', previous_label: '本社', changed_by_name: '管理者乙', created_at: '2026-12-08T02:00:00Z' },
    ]
    expect(locationHistoryItems(list)).toEqual([
      { key: '2026-12-08T03:00:00Z/0', changedAt: '12/08 12:00', changedBy: '—', previous: '—', office: '登録をやめた', reason: '' },
      { key: '2026-12-08T02:00:00Z/1', changedAt: '12/08 11:00', changedBy: '管理者乙', previous: '本社', office: '—', reason: '変更' },
      { key: '2026-12-08T01:00:00Z/2', changedAt: '12/08 10:00', changedBy: '管理者甲', previous: '空欄', office: '本社', reason: '登録' },
    ])
  })
})

describe('locationOfficeOptions', () => {
  it('点呼簿の営業所を「会社名 営業所名」で', () => {
    const b = book({
      offices: [
        { office_id: 'o1', office_name: '本社', company_name: '大石運輸倉庫', vehicles: [] },
        { office_id: 'o2', office_name: '釧路', company_name: null, vehicles: [] },
      ],
    })
    expect(locationOfficeOptions(b)).toEqual([
      { label: '大石運輸倉庫 本社', value: 'o1' },
      { label: '釧路', value: 'o2' },
    ])
  })
})

describe('blankLocationCount / blankLocationNotice', () => {
  it('営業所の行と所属未確定の、乗務前・乗務後・その他から場所が空 (補った値を含む) の点呼を数える。同じ点呼は 1 件', () => {
    const blank = tenko('a')
    const b = book({
      offices: [{
        office_id: 'o1',
        office_name: '本社',
        company_name: null,
        vehicles: [
          {
            vehicle_cd: '1',
            vehicle_name: 'A',
            operated: true,
            row_key: 'vehicle:1',
            entries: { mid: [] },
            crews: [
              crew({ pre: blank, post: tenko('b', { location: '本社' }), others: [tenko('c', { location: '本社', location_derived: true })] }),
            ],
          },
          // 同じ点呼が別の車両の行にも入っている
          { vehicle_cd: '2', vehicle_name: 'B', operated: true, row_key: 'vehicle:2', entries: { mid: [] }, crews: [crew({ pre: blank })] },
        ],
      }],
      unassigned: [
        { row: row({ normal: tenko('d', { location: ' ' }), post: tenko('e', { location: '本社', location_registered: true }) }), ichiban_dept: null, dtako_office: null, reason: 'no_vehicle' },
      ],
    })
    expect(blankLocationCount(b)).toBe(3)
    expect(blankLocationNotice(3)).toBe('場所が空の点呼が 3 件あります')
  })

  it('0 件なら注意を出さない', () => {
    expect(blankLocationCount(book())).toBe(0)
    expect(blankLocationNotice(0)).toBeNull()
  })
})
