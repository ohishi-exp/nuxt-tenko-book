import { describe, it, expect } from 'vitest'
import {
  EMPTY,
  REASON_LABELS,
  buildBookView,
  formatAlcohol,
  formatDtakoWallClock,
  formatTrips,
  officeHeading,
  reasonLabel,
  shiftDate,
  toBookRow,
  toCell,
  unassignedReason,
  unmappedLabel,
  yesterdayJst,
  type Book,
  type OfficeSourceEntry,
  type Unassigned,
  type Row,
  type Tenko,
} from '~/utils/tenko-book-table'

const DATE = '2026-12-07'

function tenko(over: Partial<Tenko> = {}): Tenko {
  return {
    recorded_at: '2026-12-06T22:05:00Z', // JST 12/07 07:05
    tenko_method: '対面点呼',
    alcohol_result: 'normal',
    alcohol_value: 0,
    manager_name: '管理者A',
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

function book(over: Partial<Book> = {}): Book {
  return { date: DATE, offices: [], unassigned: [], ichiban: { ok: true, truncated: false }, ...over }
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

describe('formatAlcohol', () => {
  it('normal で値 0 は「正常」と値', () => {
    expect(formatAlcohol('normal', 0)).toBe('正常 0.00')
  })

  it('normal で値が 0 より大きいと「検知」', () => {
    expect(formatAlcohol('normal', 0.05)).toBe('検知 0.05')
  })

  it('normal で値が無ければ「正常」だけ', () => {
    expect(formatAlcohol('normal', null)).toBe('正常')
  })

  it('pass / fail / over / error は日本語に', () => {
    expect(formatAlcohol('pass', null)).toBe('正常')
    expect(formatAlcohol('fail', 0.2)).toBe('検出 0.20')
    expect(formatAlcohol('over', 0.3)).toBe('超過 0.30')
    expect(formatAlcohol('error', null)).toBe('測定エラー')
  })

  it('知らない結果はそのまま', () => {
    expect(formatAlcohol('unknown_x', null)).toBe('unknown_x')
  })

  it('結果が無く値だけなら値だけ', () => {
    expect(formatAlcohol(null, 0)).toBe('0.00')
  })

  it('どちらも無ければ「—」', () => {
    expect(formatAlcohol(null, null)).toBe(EMPTY)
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

describe('toCell', () => {
  it('時刻 (JST)・方法・アルコール・点呼者', () => {
    expect(toCell(tenko())).toEqual({ time: '07:05', method: '対面点呼', alcohol: '正常 0.00', manager: '管理者A' })
  })

  it('方法・点呼者が空なら「—」', () => {
    expect(toCell(tenko({ tenko_method: '', manager_name: null }))).toMatchObject({ method: EMPTY, manager: EMPTY })
  })

  it('無ければ null', () => {
    expect(toCell(null)).toBeNull()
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

describe('toBookRow', () => {
  it('点呼・出庫帰庫・運行の様子を表の形に', () => {
    expect(toBookRow(row({
      pre: tenko(),
      post: tenko({ recorded_at: '2026-12-07T09:00:00Z', manager_name: '管理者B' }),
      garage_out_at: '2026-12-07T06:30:00Z',
      garage_in_at: '2026-12-08T03:10:00Z',
      trips: [{ customer_name: 'A 商事', origin: '札幌', dest: '旭川' }],
    }), DATE)).toEqual({
      employee_id: 'e1',
      name: '山田',
      pre: { time: '07:05', method: '対面点呼', alcohol: '正常 0.00', manager: '管理者A' },
      post: { time: '18:00', method: '対面点呼', alcohol: '正常 0.00', manager: '管理者B' },
      normal: null,
      garageOut: '06:30',
      garageIn: '12/08 03:10',
      trips: ['札幌→旭川'],
    })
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

describe('reasonLabel', () => {
  it('理由の文言', () => {
    expect(REASON_LABELS).toEqual({
      mismatch: '所属が食い違い',
      ichiban_missing: '一番星の所属なし',
      dtako_missing: 'デジタコの運行なし',
      unmapped: '対応表に未登録',
    })
    expect(reasonLabel('unmapped')).toBe('対応表に未登録')
  })

  it('知らない理由はそのまま', () => {
    expect(reasonLabel('other')).toBe('other')
  })
})

const ICHIBAN = { code: '10', name: '第一部' }
const DTAKO = { code: '3', name: '本社営業所' }
const ICHIBAN_SRC: OfficeSourceEntry = { source: 'ichiban_dept', code: '10', office_id: 'o1' }
const DTAKO_SRC: OfficeSourceEntry = { source: 'dtako_office', code: '3', office_id: 'o1' }

function unmapped(over: Partial<Unassigned> = {}): Unassigned {
  return { row: row(), ichiban_dept: ICHIBAN, dtako_office: DTAKO, reason: 'unmapped', ...over }
}

describe('unmappedLabel', () => {
  it('一番星の部門だけ未登録', () => {
    expect(unmappedLabel(unmapped(), [DTAKO_SRC])).toBe('一番星の部門が対応表に未登録')
  })

  it('デジタコの営業所だけ未登録', () => {
    expect(unmappedLabel(unmapped(), [ICHIBAN_SRC])).toBe('デジタコの営業所が対応表に未登録')
  })

  it('両方未登録', () => {
    expect(unmappedLabel(unmapped(), [])).toBe('一番星の部門とデジタコの営業所が対応表に未登録')
  })

  it('同じコードでも source が違えば登録とみなさない', () => {
    const swapped: OfficeSourceEntry[] = [
      { source: 'dtako_office', code: '10', office_id: 'o1' },
      { source: 'ichiban_dept', code: '3', office_id: 'o1' },
    ]
    expect(unmappedLabel(unmapped(), swapped)).toBe('一番星の部門とデジタコの営業所が対応表に未登録')
  })

  it('両方とも登録済み (応答と食い違う) なら今の文言のまま', () => {
    expect(unmappedLabel(unmapped(), [ICHIBAN_SRC, DTAKO_SRC])).toBe('対応表に未登録')
  })

  it('所属が無い側は未登録に数えない', () => {
    expect(unmappedLabel(unmapped({ ichiban_dept: null }), [])).toBe('デジタコの営業所が対応表に未登録')
    expect(unmappedLabel(unmapped({ dtako_office: null }), [])).toBe('一番星の部門が対応表に未登録')
    expect(unmappedLabel(unmapped({ ichiban_dept: null, dtako_office: null }), [])).toBe('対応表に未登録')
  })
})

describe('unassignedReason', () => {
  it('対応表が取れなければ「対応表に未登録」のまま', () => {
    expect(unassignedReason(unmapped(), null)).toBe('対応表に未登録')
  })

  it('対応表が取れていれば未登録の側を分ける', () => {
    expect(unassignedReason(unmapped(), [ICHIBAN_SRC])).toBe('デジタコの営業所が対応表に未登録')
  })

  it('unmapped 以外の理由は対応表があっても今の文言', () => {
    expect(unassignedReason(unmapped({ reason: 'mismatch' }), [])).toBe('所属が食い違い')
  })
})

describe('buildBookView', () => {
  it('空なら表なし・注意なし・区別なしの列なし', () => {
    expect(buildBookView(book(), DATE)).toEqual({
      offices: [], unassigned: [], hasNormal: false, notices: [], needsMapping: false,
    })
  })

  it('営業所ごとに見出しと行 (行の無い営業所も残す)', () => {
    const v = buildBookView(book({
      offices: [
        { office_id: 'o1', office_name: '本社', company_name: '大石運輸倉庫', rows: [row()] },
        { office_id: 'o2', office_name: '旭川', rows: [] },
      ],
    }), DATE)
    expect(v.offices.map(o => [o.key, o.heading, o.rows.length])).toEqual([
      ['o1', '大石運輸倉庫 本社', 1],
      ['o2', '旭川', 0],
    ])
    expect(v.offices[0]!.rows[0]!.name).toBe('山田')
  })

  it('所属未確定は部門・営業所の名前 (無ければ「—」) と理由の文言', () => {
    const v = buildBookView(book({
      unassigned: [
        { row: row(), ichiban_dept: { code: '10', name: '第一部' }, dtako_office: null, reason: 'mismatch' },
        { row: row({ employee_id: 'e2' }), ichiban_dept: null, dtako_office: { code: '3', name: '本社営業所' }, reason: 'ichiban_missing' },
      ],
    }), DATE)
    expect(v.unassigned.map(u => [u.employee_id, u.ichibanDept, u.dtakoOffice, u.reason])).toEqual([
      ['e1', '第一部', EMPTY, '所属が食い違い'],
      ['e2', EMPTY, '本社営業所', '一番星の所属なし'],
    ])
    expect(v.needsMapping).toBe(false)
  })

  it('対応表に未登録の人がいれば needsMapping', () => {
    const v = buildBookView(book({
      unassigned: [{ row: row(), ichiban_dept: null, dtako_office: null, reason: 'unmapped' }],
    }), DATE)
    expect(v.needsMapping).toBe(true)
  })

  it('対応表を渡せば「対応表に未登録」をどちら側かで分ける (渡さなければ分けない)', () => {
    const b = book({ unassigned: [unmapped()] })
    expect(buildBookView(b, DATE, [ICHIBAN_SRC]).unassigned[0]!.reason).toBe('デジタコの営業所が対応表に未登録')
    expect(buildBookView(b, DATE).unassigned[0]!.reason).toBe('対応表に未登録')
  })

  it('区別なしの点呼が営業所の表にあれば hasNormal', () => {
    const v = buildBookView(book({
      offices: [{ office_id: 'o1', office_name: '本社', rows: [row({ normal: tenko() })] }],
    }), DATE)
    expect(v.hasNormal).toBe(true)
  })

  it('区別なしの点呼が所属未確定にだけあっても hasNormal', () => {
    const v = buildBookView(book({
      unassigned: [{ row: row({ normal: tenko() }), ichiban_dept: null, dtako_office: null, reason: 'dtako_missing' }],
    }), DATE)
    expect(v.hasNormal).toBe(true)
  })

  it('一番星に届かなければその注意', () => {
    expect(buildBookView(book({ ichiban: { ok: false, truncated: false } }), DATE).notices)
      .toEqual(['一番星から運行の様子を取れませんでした'])
  })

  it('一番星の運行が打ち切られていればその注意', () => {
    expect(buildBookView(book({ ichiban: { ok: true, truncated: true } }), DATE).notices)
      .toEqual(['一番星の運行が多すぎて一部しか取れていません'])
  })
})
