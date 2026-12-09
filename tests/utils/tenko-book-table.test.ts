import { describe, it, expect } from 'vitest'
import {
  EMPTY,
  FIELD_HEADING_LINES,
  FIELD_LABELS,
  PHASES,
  REASON_LABELS,
  buildKirokuView,
  collectTenkos,
  formatDrunk,
  formatDtakoWallClock,
  formatHealth,
  formatInspection,
  formatOther,
  formatReport,
  formatSleep,
  formatTenkoTime,
  formatTrips,
  officeHeading,
  otherTenkos,
  printDateLabel,
  othersLabel,
  reasonLabel,
  shiftDate,
  toKirokuCell,
  unplacedNotice,
  vehicleKirokuRows,
  yesterdayJst,
  type CrewRow,
  type KirokuCell,
  type Row,
  type Tenko,
  type VehicleBook,
  type VehicleRow,
} from '~/utils/tenko-book-table'

const DATE = '2026-12-07'

function tenko(over: Partial<Tenko> = {}): Tenko {
  return {
    recorded_at: '2026-12-06T22:05:00Z', // JST 12/07 07:05
    tenko_method: '対面点呼',
    alcohol_result: 'normal',
    alcohol_value: 0,
    manager_name: '管理者A',
    self_declaration: { illness: false, fatigue: false, sleep_deprivation: false },
    daily_inspection: 'ok',
    instruction: '安全運転',
    report_vehicle_road_status: null,
    report_driver_alternation: null,
    report_no_report: null,
    temperature: 36.5,
    systolic: 120,
    diastolic: 80,
    location: null,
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

function crew(over: Partial<CrewRow> = {}): CrewRow {
  return { ...row(), operations: [], ...over }
}

function vehicle(over: Partial<VehicleRow> = {}): VehicleRow {
  return { vehicle_cd: '0101', vehicle_name: '札幌 100 あ 1234', operated: false, crews: [], ...over }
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

const BLANK: KirokuCell = {
  time: EMPTY,
  method: EMPTY,
  detector: EMPTY,
  drunk: EMPTY,
  health: EMPTY,
  sleep: EMPTY,
  inspection: EMPTY,
  vehicleRoad: EMPTY,
  alternation: EMPTY,
  instruction: EMPTY,
  other: EMPTY,
  manager: EMPTY,
}

describe('shiftDate', () => {
  it('前日・翌日 (月をまたぐ)', () => {
    expect(shiftDate('2026-12-01', -1)).toBe('2026-11-30')
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('日付の形でなければ投げる', () => {
    expect(() => shiftDate('2026/12/07', 1)).toThrow('日付の形が違います')
  })
})

describe('printDateLabel', () => {
  it('「2026年12月7日」の形に', () => {
    expect(printDateLabel('2026-12-07')).toBe('2026年12月7日')
  })

  it('形が違えばそのまま', () => {
    expect(printDateLabel('')).toBe('')
  })
})

describe('yesterdayJst', () => {
  it('UTC では前日でも JST で日付が変わっていれば JST の前日', () => {
    // 2026-12-07T16:00Z = JST 12/08 01:00 → 昨日は 12/07
    expect(yesterdayJst(new Date('2026-12-07T16:00:00Z'))).toBe('2026-12-07')
  })

  it('JST の 0 時前は JST の前日のまま', () => {
    // 2026-12-07T14:59Z = JST 12/07 23:59 → 昨日は 12/06
    expect(yesterdayJst(new Date('2026-12-07T14:59:00Z'))).toBe('2026-12-06')
  })
})

describe('formatDtakoWallClock', () => {
  it('Z 付きでも中身は日本時間の壁時計: 時差を足さずそのまま HH:MM', () => {
    expect(formatDtakoWallClock('2026-12-07T06:30:00Z', DATE)).toBe('06:30')
  })

  it('2026-12-08T13:22:34Z は 13:22 と出る (22:22 ではない)', () => {
    expect(formatDtakoWallClock('2026-12-08T13:22:34Z', '2026-12-08')).toBe('13:22')
  })

  it('文字列の日付が選んだ日と違えば日付つき (時差で日をまたがせない)', () => {
    expect(formatDtakoWallClock('2026-12-08T03:10:00Z', DATE)).toBe('12/08 03:10')
    expect(formatDtakoWallClock('2026-12-06T23:00:00Z', DATE)).toBe('12/06 23:00')
    expect(formatDtakoWallClock('2026-12-07T20:00:00Z', DATE)).toBe('20:00')
  })

  it('無ければ「—」', () => {
    expect(formatDtakoWallClock(null, DATE)).toBe(EMPTY)
  })

  it('形が読めなければ文字列のまま', () => {
    expect(formatDtakoWallClock('不明', DATE)).toBe('不明')
  })
})

describe('formatTenkoTime', () => {
  it('本物の UTC を JST の HH:MM に (時差を足す)', () => {
    expect(formatTenkoTime('2026-12-06T22:05:00Z', DATE)).toBe('07:05')
  })

  it('JST の日付が選んだ日と違えば日付つき', () => {
    // 2026-12-07T18:10Z = JST 12/08 03:10
    expect(formatTenkoTime('2026-12-07T18:10:00Z', DATE)).toBe('12/08 03:10')
  })

  it('読めなければ文字列のまま', () => {
    expect(formatTenkoTime('不明', DATE)).toBe('不明')
  })
})

describe('formatTrips', () => {
  it('得意先は出さず「発地→着地」を 1 行ずつ', () => {
    expect(formatTrips([
      { customer_name: 'A 商事', origin: '札幌', dest: '旭川' },
      { customer_name: 'B 物流', origin: '旭川', dest: '札幌' },
    ])).toEqual(['札幌→旭川', '旭川→札幌'])
  })

  it('発地・着地の片方が空ならそこを「—」', () => {
    expect(formatTrips([{ customer_name: '', origin: '', dest: '函館' }])).toEqual(['—→函館'])
    expect(formatTrips([{ customer_name: 'C 運送', origin: '函館', dest: '' }])).toEqual(['函館→—'])
  })

  it('発地も着地も空の明細は出さない', () => {
    expect(formatTrips([
      { customer_name: '運行記録簿用', origin: '', dest: '' },
      { customer_name: 'A 商事', origin: '札幌', dest: '旭川' },
    ])).toEqual(['札幌→旭川'])
  })

  it('同じ「発地→着地」は最初に出た順で 1 行にまとめる (回数は付けない)', () => {
    expect(formatTrips([
      { customer_name: 'A 商事', origin: '札幌', dest: '旭川' },
      { customer_name: 'B 物流', origin: '旭川', dest: '札幌' },
      { customer_name: 'C 運送', origin: '札幌', dest: '旭川' },
      { customer_name: 'A 商事', origin: '旭川', dest: '札幌' },
    ])).toEqual(['札幌→旭川', '旭川→札幌'])
  })

  it('全部消えたら「—」1 行', () => {
    expect(formatTrips([{ customer_name: '運行記録簿用', origin: '', dest: '' }])).toEqual([EMPTY])
  })

  it('無ければ「—」1 行', () => {
    expect(formatTrips([])).toEqual([EMPTY])
  })
})

describe('officeHeading', () => {
  it('会社名があれば「会社名 営業所名」', () => {
    expect(officeHeading('本社', '大石運輸倉庫')).toBe('大石運輸倉庫 本社')
  })

  it('会社名が無ければ営業所名だけ', () => {
    expect(officeHeading('本社')).toBe('本社')
    expect(officeHeading('本社', null)).toBe('本社')
    expect(officeHeading('本社', '')).toBe('本社')
  })
})

describe('PHASES', () => {
  it('記入例の 3 つの点呼と欄の順', () => {
    expect(PHASES.map(p => [p.key, p.label, p.fields.map(f => FIELD_LABELS[f])])).toEqual([
      ['pre', '乗務前点呼', [
        '点呼日時', '点呼方法', 'アルコール検知器の使用の有無', '酒気帯びの有無', '疾病・疲労等の状況',
        '睡眠の状況', '日常点検の状況', '指示事項', 'その他必要な事項', '点呼執行者',
      ]],
      ['mid', '乗務途中点呼 (中間点呼)', [
        '点呼日時', '点呼方法', 'アルコール検知器の使用の有無', '酒気帯びの有無', '疾病・疲労等の状況',
        '睡眠の状況', '指示事項', 'その他必要な事項', '点呼執行者',
      ]],
      ['post', '乗務後点呼', [
        '点呼日時', '点呼方法', 'アルコール検知器の使用の有無', '酒気帯びの有無', '自動車・道路及び運行の状況',
        '交替運転者に対する通知', '指示事項', 'その他必要な事項', '点呼執行者',
      ]],
    ])
  })
})

describe('FIELD_HEADING_LINES', () => {
  it('見出しは語の切れ目で 2 行に分け、つなげると欄の名前になる', () => {
    for (const [field, label] of Object.entries(FIELD_LABELS)) {
      const lines = FIELD_HEADING_LINES[field as keyof typeof FIELD_LABELS]
      expect(lines).toHaveLength(2)
      expect(lines.join('')).toBe(label)
    }
    expect(FIELD_HEADING_LINES.time).toEqual(['点呼', '日時'])
    expect(FIELD_HEADING_LINES.detector).toEqual(['アルコール検知器の', '使用の有無'])
  })
})

describe('formatDrunk', () => {
  it('normal で値 0・値なし・pass は「無」', () => {
    expect(formatDrunk('normal', 0)).toBe('無')
    expect(formatDrunk('normal', null)).toBe('無')
    expect(formatDrunk('pass', 0)).toBe('無')
  })

  it('normal で値が 0 より大きい (検知) は「有 (値)」', () => {
    expect(formatDrunk('normal', 0.05)).toBe('有 (0.05)')
  })

  it('fail / over は「有 (値)」、値が無ければ「有」', () => {
    expect(formatDrunk('fail', 0.2)).toBe('有 (0.20)')
    expect(formatDrunk('over', 0.3)).toBe('有 (0.30)')
    expect(formatDrunk('over', null)).toBe('有')
  })

  it('error は「測定エラー」', () => {
    expect(formatDrunk('error', null)).toBe('測定エラー')
  })

  it('結果が無ければ「—」', () => {
    expect(formatDrunk(null, 0)).toBe(EMPTY)
  })

  it('知らない結果はそのまま', () => {
    expect(formatDrunk('unknown_x', null)).toBe('unknown_x')
  })
})

describe('formatHealth', () => {
  it('疾病・疲労のどちらかが true なら「有」', () => {
    expect(formatHealth({ illness: true, fatigue: null, sleep_deprivation: null })).toBe('有')
    expect(formatHealth({ illness: false, fatigue: true, sleep_deprivation: null })).toBe('有')
  })

  it('両方 false なら「無」', () => {
    expect(formatHealth({ illness: false, fatigue: false, sleep_deprivation: null })).toBe('無')
  })

  it('分からなければ「—」', () => {
    expect(formatHealth({ illness: null, fatigue: null, sleep_deprivation: null })).toBe(EMPTY)
    expect(formatHealth({ illness: false, fatigue: null, sleep_deprivation: null })).toBe(EMPTY)
  })
})

describe('formatSleep', () => {
  it('不足 / 良 / —', () => {
    expect(formatSleep({ illness: null, fatigue: null, sleep_deprivation: true })).toBe('不足')
    expect(formatSleep({ illness: null, fatigue: null, sleep_deprivation: false })).toBe('良')
    expect(formatSleep({ illness: null, fatigue: null, sleep_deprivation: null })).toBe(EMPTY)
  })
})

describe('formatInspection', () => {
  it('ok は「良」、ng は「否」、null は「—」', () => {
    expect(formatInspection('ok')).toBe('良')
    expect(formatInspection('ng')).toBe('否')
    expect(formatInspection(null)).toBe(EMPTY)
  })
})

describe('formatOther', () => {
  it('体温と血圧', () => {
    expect(formatOther({ temperature: 36.5, systolic: 120, diastolic: 80 })).toBe('体温 36.5 / 血圧 120/80')
  })

  it('片方だけ', () => {
    expect(formatOther({ temperature: 36, systolic: null, diastolic: null })).toBe('体温 36.0')
    expect(formatOther({ temperature: null, systolic: 130, diastolic: 85 })).toBe('血圧 130/85')
  })

  it('血圧が片方しか無ければ出さない。何も無ければ「—」', () => {
    expect(formatOther({ temperature: null, systolic: 120, diastolic: null })).toBe(EMPTY)
  })
})

describe('formatReport', () => {
  it('報告なしなら「異常なし」', () => {
    expect(formatReport('パンク', true)).toBe('異常なし')
  })

  it('報告があればそのまま、空なら「—」', () => {
    expect(formatReport('積雪で渋滞', false)).toBe('積雪で渋滞')
    expect(formatReport('', null)).toBe(EMPTY)
    expect(formatReport(null, null)).toBe(EMPTY)
  })
})

describe('toKirokuCell', () => {
  it('点呼 1 件を記録簿の欄に', () => {
    expect(toKirokuCell(tenko({
      report_vehicle_road_status: '積雪で渋滞',
      report_driver_alternation: '交替なし',
    }), DATE)).toEqual({
      time: '07:05',
      method: '対面点呼',
      detector: '有',
      drunk: '無',
      health: '無',
      sleep: '良',
      inspection: '良',
      vehicleRoad: '積雪で渋滞',
      alternation: '交替なし',
      instruction: '安全運転',
      other: '体温 36.5 / 血圧 120/80',
      manager: '管理者A',
    })
  })

  it('検知器の結果が無ければ使用「無」。方法・指示・執行者が空なら「—」', () => {
    expect(toKirokuCell(tenko({
      alcohol_result: null,
      tenko_method: '',
      instruction: '',
      manager_name: null,
      report_no_report: true,
    }), DATE)).toMatchObject({
      detector: '無',
      drunk: EMPTY,
      method: EMPTY,
      instruction: EMPTY,
      manager: EMPTY,
      vehicleRoad: '異常なし',
      alternation: '異常なし',
    })
  })

  it('点呼が無ければ全部「—」', () => {
    expect(toKirokuCell(null, DATE)).toEqual(BLANK)
  })
})

describe('otherTenkos', () => {
  it('others があれば others を全部 (空でも others を使う)', () => {
    const a = tenko({ recorded_at: '2026-12-06T20:01:00Z' })
    expect(otherTenkos(row({ normal: tenko(), others: [a] }))).toEqual([a])
    expect(otherTenkos(row({ normal: tenko(), others: [] }))).toEqual([])
  })

  it('others が無ければ normal の 1 件', () => {
    const n = tenko()
    expect(otherTenkos(row({ normal: n }))).toEqual([n])
  })

  it('どちらも無ければ空', () => {
    expect(otherTenkos(row())).toEqual([])
  })
})

describe('othersLabel', () => {
  it('0 件なら空、あれば「他 N 件」', () => {
    expect(othersLabel(0)).toBe('')
    expect(othersLabel(3)).toBe('他 3 件')
  })
})

describe('collectTenkos', () => {
  it('乗務前・乗務後・その他を全部、時刻順に (どこに入ったかを付ける)', () => {
    const items = collectTenkos([{
      vehicle: '札幌 100 あ 1234',
      row: row({
        pre: tenko({ recorded_at: '2026-12-06T20:01:00Z' }),
        post: tenko({ recorded_at: '2026-12-07T10:00:00Z', alcohol_result: 'over', alcohol_value: 0.3, manager_name: null, tenko_method: '' }),
        others: [tenko({ recorded_at: '2026-12-07T04:56:00Z' })],
      }),
    }], DATE)
    expect(items).toEqual([
      { key: 'e1/2026-12-06T20:01:00Z', time: '05:01', crew: '山田', vehicle: '札幌 100 あ 1234', kind: '乗務前', method: '対面点呼', drunk: '無', manager: '管理者A' },
      { key: 'e1/2026-12-07T04:56:00Z', time: '13:56', crew: '山田', vehicle: '札幌 100 あ 1234', kind: 'その他', method: '対面点呼', drunk: '無', manager: '管理者A' },
      { key: 'e1/2026-12-07T10:00:00Z', time: '19:00', crew: '山田', vehicle: '札幌 100 あ 1234', kind: '乗務後', method: EMPTY, drunk: '有 (0.30)', manager: EMPTY },
    ])
  })

  it('others が無ければ normal を「その他」に', () => {
    const items = collectTenkos([{ vehicle: '', row: row({ normal: tenko() }) }], DATE)
    expect(items.map(i => [i.kind, i.vehicle])).toEqual([['その他', EMPTY]])
  })

  it('同じ乗務員が 2 台に乗っても同じ点呼は 1 件 (車両はつなぐ)。別の乗務員は別に数える', () => {
    const shared = row({ pre: tenko() })
    const items = collectTenkos([
      { vehicle: 'A 号', row: shared },
      { vehicle: 'B 号', row: shared },
      { vehicle: 'B 号', row: shared },
      { vehicle: '', row: shared },
      { vehicle: 'A 号', row: row({ employee_id: 'e2', name: '鈴木', pre: tenko() }) },
    ], DATE)
    expect(items.map(i => [i.crew, i.vehicle])).toEqual([['山田', 'A 号 / B 号'], ['鈴木', 'A 号']])
  })

  it('点呼が無ければ空', () => {
    expect(collectTenkos([{ vehicle: 'A 号', row: row() }], DATE)).toEqual([])
  })
})

describe('reasonLabel / unplacedNotice', () => {
  it('理由の文言', () => {
    expect(reasonLabel('no_vehicle')).toBe(REASON_LABELS.no_vehicle)
    expect(reasonLabel('no_vehicle')).toBe('デジタコの運行なし')
    expect(reasonLabel('vehicle_unmapped')).toBe('車両の営業所が対応表に未登録')
  })

  it('知らない理由は内部値を出さず「—」', () => {
    expect(reasonLabel('unknown_x')).toBe(EMPTY)
  })

  it('営業所が決まらない車両の台数', () => {
    expect(unplacedNotice(0)).toBeNull()
    expect(unplacedNotice(3)).toBe('営業所が決まらない車両が 3 台あります (営業所の対応表を登録してください)')
  })
})

describe('vehicleKirokuRows', () => {
  it('運行の無い車両は運転者名を「—」にして車両だけの 1 行 (点呼は全部「—」)', () => {
    expect(vehicleKirokuRows(vehicle(), DATE)).toEqual([
      { key: '0101', driver: EMPTY, vehicle: '札幌 100 あ 1234', pre: [BLANK], mid: [BLANK], post: [BLANK], othersLabel: '' },
    ])
  })

  it('中間点呼は others を 1 件ずつ縦に並べ、件数を印に (others があれば normal は使わない)', () => {
    const rows = vehicleKirokuRows(vehicle({
      crews: [crew({
        normal: tenko({ recorded_at: '2026-12-07T09:00:00Z' }),
        others: [tenko({ recorded_at: '2026-12-06T20:01:00Z' }), tenko({ recorded_at: '2026-12-07T04:56:00Z' })],
      })],
    }), DATE)
    expect(rows[0]!.othersLabel).toBe('他 2 件')
    expect(rows[0]!.mid.map(c => c.time)).toEqual(['05:01', '13:56'])
  })

  it('乗務員が 2 人なら乗務員ごとに行 (車両名は各行に)', () => {
    const rows = vehicleKirokuRows(vehicle({
      operated: true,
      crews: [
        crew({ employee_id: 'e1', name: '山田', pre: tenko() }),
        crew({ employee_id: 'e2', name: '鈴木', normal: tenko({ recorded_at: '2026-12-07T03:00:00Z' }) }),
      ],
    }), DATE)
    expect(rows.map(r => [r.key, r.driver, r.vehicle])).toEqual([
      ['0101/e1', '山田', '札幌 100 あ 1234'],
      ['0101/e2', '鈴木', '札幌 100 あ 1234'],
    ])
    expect(rows[0]!.pre[0]!.time).toBe('07:05')
    expect(rows[0]!.mid).toEqual([BLANK])
    expect(rows[0]!.othersLabel).toBe('')
    expect(rows[1]!.mid.map(c => c.time)).toEqual(['12:00'])
    expect(rows[1]!.othersLabel).toBe('他 1 件')
    expect(rows[1]!.post).toEqual([BLANK])
  })
})

describe('buildKirokuView', () => {
  it('営業所ごとの表・所属未確定・注意', () => {
    const view = buildKirokuView(book({
      offices: [{
        office_id: 'o1',
        office_name: '本社',
        company_name: '大石運輸倉庫',
        vehicles: [vehicle({ crews: [crew({ post: tenko() })] }), vehicle({ vehicle_cd: '0102', vehicle_name: '札幌 100 あ 5678' })],
      }],
      unassigned: [
        { row: row({ employee_id: 'e9', name: '佐藤', pre: tenko() }), ichiban_dept: null, dtako_office: null, reason: 'no_vehicle' },
      ],
      unplaced_vehicle_count: 2,
    }), DATE)
    expect(view.offices.map(o => [o.key, o.heading, o.rows.map(r => r.key)])).toEqual([
      ['o1', '大石運輸倉庫 本社', ['0101/e1', '0102']],
    ])
    expect(view.offices[0]!.rows[0]!.post[0]!.manager).toBe('管理者A')
    expect(view.offices[0]!.tenkos.map(t => [t.kind, t.crew, t.vehicle])).toEqual([['乗務後', '山田', '札幌 100 あ 1234']])
    expect(view.unassignedTenkos.map(t => [t.kind, t.crew, t.vehicle])).toEqual([['乗務前', '佐藤', EMPTY]])
    expect(view.unassigned).toEqual([{
      key: 'e9',
      driver: '佐藤',
      vehicle: EMPTY,
      pre: [toKirokuCell(tenko(), DATE)],
      mid: [BLANK],
      post: [BLANK],
      othersLabel: '',
      reason: 'デジタコの運行なし',
    }])
    expect(view.unplacedNotice).toBe('営業所が決まらない車両が 2 台あります (営業所の対応表を登録してください)')
  })

  it('空の日', () => {
    expect(buildKirokuView(book(), DATE)).toEqual({ offices: [], unassigned: [], unassignedTenkos: [], unplacedNotice: null })
  })
})
