import { describe, it, expect } from 'vitest'
import {
  BOOK_PHASES,
  COLUMN_HEADING_LINES,
  DETECTOR_NOTE,
  EMPTY,
  REASON_LABELS,
  LINK_KIND_LABELS,
  LINK_KINDS,
  bookDateLabel,
  addedBookRow,
  buildBookView,
  crewSlots,
  dtakoShift,
  dtakoShiftNote,
  mergeActions,
  mergeRowKey,
  formatDtakoBookTime,
  isItTenko,
  isLocationBlank,
  linkNote,
  shownReason,
  manualBookCell,
  midCells,
  markRows,
  methodLabel,
  previousLabel,
  vehicleNumber,
  cellText,
  collectTenkos,
  detectorChoices,
  drunkChoices,
  drunkNote,
  formatBookTime,
  formatChecks,
  formatDrunk,
  formatDtakoWallClock,
  formatTenkoTime,
  formatTrips,
  methodChoices,
  methodNumber,
  midTenkos,
  officeHeading,
  otherTenkos,
  othersLabel,
  phaseSpan,
  reasonLabel,
  shiftDate,
  toBookCell,
  unplacedNotice,
  vehicleBookRows,
  yesterdayJst,
  type BookCell,
  type Choice,
  type CrewRow,
  type DtakoShift,
  type LinkInfo,
  type Row,
  type Tenko,
  type VehicleBook,
  type VehicleRow,
  type AddedRow,
} from '~/utils/tenko-book-table'
import type { EntryValue, StatusContent, TenkoContent } from '~/utils/tenko-book-entries'

const DATE = '2026-12-07'

function tenko(over: Partial<Tenko> = {}): Tenko {
  return {
    // 点呼の ID は時刻から作る (同じ時刻の別の点呼を作るときは id を渡す)
    id: `t-${over.recorded_at ?? '2026-12-06T22:05:00Z'}`,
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

function crew(over: Partial<CrewRow> = {}): CrewRow {
  return { ...row(), source: 'ichiban', operations: [], pre_link: null, post_link: null, row_key: 'U0', entries: { mid: [] }, ...over }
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

/** 丸を付けた位置 (丸の無い選択肢は除く) */
function circled(cs: Choice[]): string[] {
  return cs.filter(c => c.circled).map(c => c.label)
}

const BLANK: BookCell = {
  time: '',
  location: '',
  method: [{ label: '1', circled: false }, { label: '2', circled: false }, { label: '3', circled: false }],
  detector: [{ label: '有', circled: false }, { label: '無', circled: false }],
  drunk: [{ label: '有', circled: false }, { label: '無', circled: false }],
  drunkNote: '',
  checks: '',
  manager: '',
  manual: false,
  entry: null,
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


describe('bookDateLabel', () => {
  it('「2026 年 12 月 7 日 ( 月 )」の形に (曜日つき)', () => {
    expect(bookDateLabel('2026-12-07')).toBe('2026 年 12 月 7 日 ( 月 )')
    expect(bookDateLabel('2021-02-01')).toBe('2021 年 2 月 1 日 ( 月 )')
    expect(bookDateLabel('2026-12-13')).toBe('2026 年 12 月 13 日 ( 日 )')
  })

  it('形が違えばそのまま', () => {
    expect(bookDateLabel('')).toBe('')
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

  it('kind が load なら kind が無い (古い worker) のと同じ「発地→着地」', () => {
    expect(formatTrips([{ customer_name: 'A 商事', origin: '札幌', dest: '福岡', kind: 'load' }])).toEqual(['札幌→福岡'])
  })

  it('積みと降しの間の日は「<着地>向走行中」(着地が空なら「走行中」)', () => {
    expect(formatTrips([{ customer_name: 'A 商事', origin: '札幌', dest: '福岡', kind: 'transit' }])).toEqual(['福岡向走行中'])
    expect(formatTrips([{ customer_name: 'A 商事', origin: '札幌', dest: '', kind: 'transit' }])).toEqual(['走行中'])
  })

  it('降しの日は「<着地>降し」(着地が空なら「降し」)', () => {
    expect(formatTrips([{ customer_name: 'A 商事', origin: '札幌', dest: '福岡', kind: 'unload' }])).toEqual(['福岡降し'])
    expect(formatTrips([{ customer_name: 'A 商事', origin: '', dest: '', kind: 'unload' }])).toEqual(['降し'])
  })

  it('同じ日に降しと積みがあれば最初の積みと組にして全角空白でつなぐ 1 行、残りの積みは別の行', () => {
    expect(formatTrips([
      { customer_name: 'A 商事', origin: '福岡', dest: '大阪', kind: 'load' },
      { customer_name: 'B 物流', origin: '札幌', dest: '福岡', kind: 'unload' },
      { customer_name: 'C 運送', origin: '福岡', dest: '広島' },
    ])).toEqual(['福岡降し\u3000福岡→大阪', '福岡→広島'])
  })

  it('並びは降し → 積み → 走行中。降しが 2 件なら 2 件目は単独の行', () => {
    expect(formatTrips([
      { customer_name: 'A 商事', origin: '札幌', dest: '東京', kind: 'transit' },
      { customer_name: 'B 物流', origin: '函館', dest: '仙台', kind: 'unload' },
      { customer_name: 'C 運送', origin: '仙台', dest: '東京', kind: 'load' },
      { customer_name: 'D 商事', origin: '旭川', dest: '盛岡', kind: 'unload' },
    ])).toEqual(['仙台降し\u3000仙台→東京', '盛岡降し', '東京向走行中'])
  })

  it('降しと走行中だけ (積みが無い) なら降しを単独で先に。同じ文言はまとめる', () => {
    expect(formatTrips([
      { customer_name: 'A 商事', origin: '札幌', dest: '東京', kind: 'transit' },
      { customer_name: 'B 物流', origin: '函館', dest: '福岡', kind: 'unload' },
      { customer_name: 'C 運送', origin: '旭川', dest: '東京', kind: 'transit' },
      { customer_name: 'D 運送', origin: '', dest: '', kind: 'load' },
    ])).toEqual(['福岡降し', '東京向走行中'])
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


describe('BOOK_PHASES / COLUMN_HEADING_LINES / DETECTOR_NOTE', () => {
  it('様式の 3 つの点呼と列の順', () => {
    expect(BOOK_PHASES.map(p => [p.key, p.label, p.columns])).toEqual([
      ['pre', '乗務前始業点呼', ['time', 'location', 'method', 'license', 'certificate', 'alcohol', 'checks', 'manager']],
      ['mid', '中間電話 (乗務途中) 点呼', ['time', 'location', 'alcohol', 'checks', 'manager']],
      ['post', '乗務後終業点呼', ['time', 'location', 'method', 'alcohol', 'checks', 'manager']],
    ])
  })

  it('大見出しの下の箇条書き', () => {
    expect(BOOK_PHASES.map(p => p.notes)).toEqual([
      ['日常点検 (異常の有無・備品等)', '健康状態 (疾病・疲労・睡眠不足等)', 'チャート紙・服装'],
      ['健康状態 (疾病・疲労等・睡眠不足等)', '積載品・車輌・道路・天候等の状況'],
      ['健康状態 (疾病・疲労)', '車輌・道路及び運行の状況・その他異常の有無', '交代運転者に対する通告'],
    ])
  })

  it('列の見出しは語の切れ目で改行した行の並び', () => {
    expect(Object.fromEntries(Object.entries(COLUMN_HEADING_LINES).map(([k, v]) => [k, v.join('')]))).toEqual({
      time: '点呼時刻',
      location: '場所',
      method: '対面①電話②遠隔③',
      license: '免許証',
      certificate: '車検証',
      alcohol: 'アルコール',
      detector: '検知器使用',
      drunk: '酒気帯び',
      checks: '確認事項',
      manager: '点呼者',
    })
  })

  it('左端の 3 列の上の注意書き', () => {
    expect(DETECTOR_NOTE.join('')).toBe('検知器の記入は、対面での始業前点呼時に携帯用検知器の動作確認結果を記録する電話点呼の場合は携帯用検知器を使用したかの確認を行なう。')
  })
})

describe('phaseSpan', () => {
  it('アルコールは 2 列ぶん', () => {
    expect(BOOK_PHASES.map(phaseSpan)).toEqual([9, 6, 7])
  })
})

describe('methodNumber / methodChoices', () => {
  it('対面 1 / 電話 2 / 遠隔 3', () => {
    expect(methodNumber('通常点呼')).toBe('1')
    expect(methodNumber('対面点呼')).toBe('1')
    expect(methodNumber('電話点呼')).toBe('2')
    expect(methodNumber('遠隔点呼')).toBe('3')
  })

  it('IT 点呼は対面と同じ 1 に丸', () => {
    expect(methodNumber('IT点呼')).toBe('1')
    expect(isItTenko('IT点呼')).toBe(true)
    expect(isItTenko('対面点呼')).toBe(false)
    expect(isItTenko(null)).toBe(false)
  })

  it('点呼一覧の方法: IT 点呼は「対面」、無ければ「—」、他はそのまま', () => {
    expect(methodLabel('IT点呼')).toBe('対面')
    expect(methodLabel('電話点呼')).toBe('電話点呼')
    expect(methodLabel('')).toBe(EMPTY)
    expect(methodLabel(null)).toBe(EMPTY)
  })

  it('知らない値・無しは丸なし', () => {
    expect(methodNumber('その他')).toBeNull()
    expect(methodNumber(null)).toBeNull()
    expect(methodChoices('不明')).toEqual(BLANK.method)
  })

  it('「1・2・3」を並べ、該当だけ丸', () => {
    expect(methodChoices('電話点呼')).toEqual([
      { label: '1', circled: false },
      { label: '2', circled: true },
      { label: '3', circled: false },
    ])
  })
})

describe('detectorChoices', () => {
  it('検知器の結果があれば「有」を丸、無ければ丸なし', () => {
    expect(circled(detectorChoices('normal'))).toEqual(['有'])
    expect(circled(detectorChoices('error'))).toEqual(['有'])
    expect(detectorChoices(null)).toEqual(BLANK.detector)
  })
})

describe('drunkChoices / drunkNote', () => {
  it('正常 (normal で値 0・値なし / pass) は「無」を丸、添える文字なし', () => {
    expect(circled(drunkChoices('normal', 0))).toEqual(['無'])
    expect(circled(drunkChoices('normal', null))).toEqual(['無'])
    expect(circled(drunkChoices('pass', 0))).toEqual(['無'])
    expect(drunkNote('normal', 0)).toBe('')
    expect(drunkNote('pass', null)).toBe('')
  })

  it('検知 (normal で値 > 0)・fail・over は「有」を丸、値を添える (値が無ければ添えない)', () => {
    expect(circled(drunkChoices('normal', 0.05))).toEqual(['有'])
    expect(circled(drunkChoices('fail', 0.2))).toEqual(['有'])
    expect(circled(drunkChoices('over', null))).toEqual(['有'])
    expect(drunkNote('normal', 0.05)).toBe('0.05')
    expect(drunkNote('over', 0.3)).toBe('0.30')
    expect(drunkNote('over', null)).toBe('')
  })

  it('測定エラー・知らない結果は丸なしで文字を添える。結果が無ければ丸なし・空', () => {
    expect(drunkChoices('error', null)).toEqual(BLANK.drunk)
    expect(drunkNote('error', null)).toBe('測定エラー')
    expect(drunkChoices('unknown_x', null)).toEqual(BLANK.drunk)
    expect(drunkNote('unknown_x', null)).toBe('unknown_x')
    expect(drunkChoices(null, null)).toEqual(BLANK.drunk)
    expect(drunkNote(null, null)).toBe('')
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

describe('formatChecks', () => {
  it('問題が無ければ「良」', () => {
    expect(formatChecks(tenko({ instruction: null }))).toBe('良')
    expect(formatChecks(tenko({ instruction: null, self_declaration: { illness: null, fatigue: null, sleep_deprivation: null }, daily_inspection: null }))).toBe('良')
  })

  it('疾病/疲労・睡眠不足・点検否を短く', () => {
    expect(formatChecks(tenko({
      instruction: null,
      self_declaration: { illness: true, fatigue: false, sleep_deprivation: true },
      daily_inspection: 'ng',
    }))).toBe('疾病・疲労・睡眠不足・点検否')
    expect(formatChecks(tenko({ instruction: null, self_declaration: { illness: false, fatigue: true, sleep_deprivation: false } }))).toBe('疾病・疲労')
  })

  it('乗務後の報告 (車輌・道路 / 交代運転者) があれば出す', () => {
    expect(formatChecks(tenko({
      instruction: null,
      report_vehicle_road_status: '渋滞',
      report_driver_alternation: '引継ぎ済',
    }))).toBe('渋滞・引継ぎ済')
  })

  it('指示事項は末尾に', () => {
    expect(formatChecks(tenko())).toBe('良 (指示: 安全運転)')
    expect(formatChecks(tenko({ daily_inspection: 'ng' }))).toBe('点検否 (指示: 安全運転)')
  })
})

describe('formatBookTime', () => {
  it('JST の「H:MM」(時の先頭の 0 は落とす)', () => {
    expect(formatBookTime('2026-12-06T22:05:00Z', DATE)).toBe('7:05')
    expect(formatBookTime('2026-12-07T03:00:00Z', DATE)).toBe('12:00')
    expect(formatBookTime('2026-12-06T15:00:00Z', DATE)).toBe('0:00')
  })

  it('日が違えば「12/08 3:10」', () => {
    expect(formatBookTime('2026-12-07T18:10:00Z', DATE)).toBe('12/08 3:10')
    expect(formatBookTime('2026-12-07T23:10:00Z', DATE)).toBe('12/08 8:10')
  })

  it('読めなければ文字列のまま', () => {
    expect(formatBookTime('x', DATE)).toBe('x')
  })
})

describe('toBookCell / cellText', () => {
  it('点呼 1 件を様式の欄に', () => {
    const c = toBookCell(tenko({ location: '本社', alcohol_result: 'over', alcohol_value: 0.3, tenko_method: '遠隔点呼' }), DATE)
    expect(c.time).toBe('7:05')
    expect(c.location).toBe('本社')
    expect(circled(c.method)).toEqual(['3'])
    expect(circled(c.detector)).toEqual(['有'])
    expect(circled(c.drunk)).toEqual(['有'])
    expect(c.drunkNote).toBe('0.30')
    expect(c.checks).toBe('良 (指示: 安全運転)')
    expect(c.manager).toBe('管理者A')
  })

  it('IT 点呼は対面 (1) に丸、点呼者は空欄', () => {
    const c = toBookCell(tenko({ tenko_method: 'IT点呼' }), DATE)
    expect(circled(c.method)).toEqual(['1'])
    expect(c.manager).toBe('')
  })

  it('場所・点呼者が無ければ空', () => {
    const c = toBookCell(tenko({ location: null, manager_name: null }), DATE)
    expect([c.location, c.manager]).toEqual(['', ''])
  })

  it('点呼が無ければ空欄 (選択肢は丸なしで並べる)', () => {
    expect(toBookCell(null, DATE)).toEqual(BLANK)
  })

  it('文字の列だけ中身を返し、丸の列・手書きの列は空', () => {
    const c = toBookCell(tenko({ location: '本社' }), DATE)
    expect(BOOK_PHASES[0]!.columns.map(col => cellText(c, col))).toEqual([
      '7:05', '本社', '', '', '', '', '良 (指示: 安全運転)', '管理者A',
    ])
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
      { key: 't-2026-12-06T20:01:00Z', id: 't-2026-12-06T20:01:00Z', time: '05:01', crew: '山田', vehicle: '札幌 100 あ 1234', kind: '乗務前', method: '対面点呼', drunk: '無', manager: '管理者A', location: EMPTY, locationRegistered: false, locationBlank: true },
      { key: 't-2026-12-07T04:56:00Z', id: 't-2026-12-07T04:56:00Z', time: '13:56', crew: '山田', vehicle: '札幌 100 あ 1234', kind: 'その他', method: '対面点呼', drunk: '無', manager: '管理者A', location: EMPTY, locationRegistered: false, locationBlank: true },
      { key: 't-2026-12-07T10:00:00Z', id: 't-2026-12-07T10:00:00Z', time: '19:00', crew: '山田', vehicle: '札幌 100 あ 1234', kind: '乗務後', method: EMPTY, drunk: '有 (0.30)', manager: EMPTY, location: EMPTY, locationRegistered: false, locationBlank: true },
    ])
  })

  it('IT 点呼の方法は「対面」と出す', () => {
    const items = collectTenkos([{ vehicle: '', row: row({ pre: tenko({ tenko_method: 'IT点呼' }) }) }], DATE)
    expect(items.map(i => i.method)).toEqual(['対面'])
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
      { vehicle: 'A 号', row: row({ employee_id: 'e2', name: '鈴木', pre: tenko({ id: 't-e2' }) }) },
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

describe('midTenkos', () => {
  it('乗務前・乗務後に入らなかった点呼のうち電話点呼だけ (時刻順のまま)', () => {
    const a = tenko({ recorded_at: '2026-12-07T01:00:00Z', tenko_method: '電話点呼' })
    const b = tenko({ recorded_at: '2026-12-07T02:00:00Z' })
    const c = tenko({ recorded_at: '2026-12-07T03:00:00Z', tenko_method: '電話点呼' })
    expect(midTenkos(row({ others: [a, b, c] }))).toEqual([a, c])
  })

  it('others が無い版は normal が電話点呼なら入れる', () => {
    const n = tenko({ tenko_method: '電話点呼' })
    expect(midTenkos(row({ normal: n }))).toEqual([n])
    expect(midTenkos(row({ normal: tenko() }))).toEqual([])
  })
})

describe('vehicleBookRows', () => {
  it('運行の無い車両は乗務員を空にした車両だけの 1 行 (点呼の欄は全部空欄)', () => {
    expect(vehicleBookRows(vehicle(), DATE)).toEqual([
      { key: '0101', vehicle: '札幌 100 あ 1234', crew: '', trips: [], pre: [BLANK], mid: [BLANK], post: [BLANK], othersLabel: '', slots: null, rowKey: 'vehicle:0101', crewEntry: null, statusEntry: null, addedEntry: null, shift: null, tripsMark: '', mergeActions: [] },
    ])
  })

  it('中間は電話点呼だけを 1 件ずつ縦に並べ、表に出ない点呼の件数を印に', () => {
    const rows = vehicleBookRows(vehicle({
      crews: [crew({
        normal: tenko({ recorded_at: '2026-12-07T09:00:00Z', tenko_method: '電話点呼' }),
        others: [
          tenko({ recorded_at: '2026-12-06T20:01:00Z', tenko_method: '電話点呼' }),
          tenko({ recorded_at: '2026-12-07T02:00:00Z' }),
          tenko({ recorded_at: '2026-12-07T04:56:00Z', tenko_method: '電話点呼' }),
        ],
      })],
    }), DATE)
    expect(rows[0]!.mid.map(c => c.time)).toEqual(['5:01', '13:56'])
    expect(rows[0]!.othersLabel).toBe('他 1 件')
  })

  it('電話点呼が無ければ中間は空欄 1 件、残りは全部「他 N 件」に', () => {
    const rows = vehicleBookRows(vehicle({ crews: [crew({ others: [tenko(), tenko({ recorded_at: '2026-12-07T02:00:00Z' })] })] }), DATE)
    expect(rows[0]!.mid).toEqual([BLANK])
    expect(rows[0]!.othersLabel).toBe('他 2 件')
  })

  it('乗務員が 2 人なら乗務員ごとに行 (車番は各行に)。運行状況は「発地→着地」', () => {
    const rows = vehicleBookRows(vehicle({
      operated: true,
      crews: [
        crew({ employee_id: 'e1', name: '山田', pre: tenko(), trips: [{ customer_name: '得意先', origin: '札幌', dest: '旭川' }] }),
        crew({ employee_id: 'e2', name: '鈴木', post: tenko({ recorded_at: '2026-12-07T10:00:00Z' }) }),
      ],
    }), DATE)
    expect(rows.map(r => [r.key, r.vehicle, r.crew, r.trips])).toEqual([
      ['0101/e1', '札幌 100 あ 1234', '山田', ['札幌→旭川']],
      ['0101/e2', '札幌 100 あ 1234', '鈴木', []],
    ])
    expect(rows[0]!.pre[0]!.time).toBe('7:05')
    expect(rows[0]!.post).toEqual([BLANK])
    expect(rows[1]!.pre).toEqual([BLANK])
    expect(rows[1]!.post[0]!.time).toBe('19:00')
  })
})

describe('buildBookView', () => {
  it('営業所ごとの表 (会社名・営業所名)・所属未確定・注意', () => {
    const view = buildBookView(book({
      offices: [{
        office_id: 'o1',
        office_name: '本社',
        company_name: '大石運輸倉庫',
        vehicles: [vehicle({ crews: [crew({ post: tenko() })] }), vehicle({ vehicle_cd: '0102', vehicle_name: '札幌 100 あ 5678' })],
      }, {
        office_id: 'o2',
        office_name: '北九州営業所',
        company_name: null,
        vehicles: [],
      }],
      unassigned: [
        { row: row({ employee_id: 'e9', name: '佐藤', pre: tenko() }), ichiban_dept: null, dtako_office: null, reason: 'no_vehicle' },
      ],
      unplaced_vehicle_count: 2,
    }), DATE)
    expect(view.offices.map(o => [o.key, o.heading, o.companyName, o.officeName, o.rows.map(r => r.key)])).toEqual([
      ['o1', '大石運輸倉庫 本社', '大石運輸倉庫', '本社', ['0101/e1', '0102']],
      ['o2', '北九州営業所', '', '北九州営業所', []],
    ])
    expect(view.offices[0]!.rows[0]!.post[0]!.manager).toBe('管理者A')
    expect(view.offices[0]!.tenkos.map(t => [t.kind, t.crew, t.vehicle])).toEqual([['乗務後', '山田', '札幌 100 あ 1234']])
    expect(view.unassignedTenkos.map(t => [t.kind, t.crew, t.vehicle])).toEqual([['乗務前', '佐藤', EMPTY]])
    expect(view.offices[0]!.links.map(l => [l.key, l.crew, l.links.map(x => x.label)])).toEqual([
      ['0101/e1', '山田', ['位置情報', '日報を直す']],
      ['0102', '', ['位置情報']],
    ])
    expect(view.unassignedLinks.map(l => [l.key, l.crew, l.links.map(x => x.label)])).toEqual([['e9', '佐藤', ['日報を直す']]])
    expect(view.unassigned).toEqual([{
      key: 'e9',
      vehicle: '',
      crew: '佐藤',
      trips: [],
      pre: [toBookCell(tenko(), DATE)],
      mid: [BLANK],
      post: [BLANK],
      othersLabel: '',
      slots: null,
      rowKey: null,
      crewEntry: null,
      statusEntry: null,
      addedEntry: null,
      shift: null,
      tripsMark: '',
      mergeActions: [],
      reason: 'デジタコの運行なし',
    }])
    expect(view.unplacedNotice).toBe('営業所が決まらない車両が 2 台あります (営業所の対応表を登録してください)')
  })

  it('空の日', () => {
    expect(buildBookView(book(), DATE)).toEqual({ offices: [], unassigned: [], unassignedTenkos: [], unassignedLinks: [], unplacedNotice: null })
  })
})

function link(over: Partial<LinkInfo> = {}): LinkInfo {
  return {
    source_vehicle_cd: '0201',
    source_unko_no: 'U9',
    reason: '乗り換え',
    changed_by_name: '本田',
    created_at: '2026-12-08T01:00:00Z',
    ...over,
  }
}

function op(unko_no: string) {
  return { unko_no, garage_out_at: null, garage_in_at: null, departure_at: null, return_at: null }
}

describe('previousLabel / LINK_KINDS', () => {
  it('欄の文字、空なら「空欄」', () => {
    expect(previousLabel('7:05')).toBe('7:05')
    expect(previousLabel('')).toBe('空欄')
  })

  it('欄の並びと名前', () => {
    expect(LINK_KINDS).toEqual(['pre', 'post'])
    expect(LINK_KIND_LABELS).toEqual({ pre: '乗務前', post: '乗務後' })
  })
})

describe('vehicleNumber', () => {
  it('末尾の数字 4 桁 (ハイフン区切りもつなぐ)', () => {
    expect(vehicleNumber('札幌 100 あ 3834')).toBe('3834')
    expect(vehicleNumber('札幌100か38-34')).toBe('3834')
    expect(vehicleNumber('3834 号車')).toBe('3834')
    expect(vehicleNumber('123456')).toBe('3456')
  })

  it('4 桁に満たない・数字が無ければ車両名のまま', () => {
    expect(vehicleNumber('2 号車')).toBe('2 号車')
    expect(vehicleNumber('トレーラー')).toBe('トレーラー')
  })
})

describe('linkNote', () => {
  it('印・車番・欄・元の車番・時刻・理由', () => {
    expect(linkNote('※1', '札幌 100 あ 3834', 'pre', '札幌 100 あ 3829', '7:05', '乗り換え'))
      .toBe('※1 3834 乗務前: 3829 の 7:05 の点呼を参照 (理由: 乗り換え)')
  })

  it('元の車両が分からなければ「—」', () => {
    expect(linkNote('※2', '3834', 'post', null, '19:00', 'x')).toBe('※2 3834 乗務後: — の 19:00 の点呼を参照 (理由: x)')
  })

  it('理由が空か「（未記入）」なら「(理由: …)」を付けない', () => {
    expect(linkNote('※1', '3834', 'pre', null, '7:05', '')).toBe('※1 3834 乗務前: — の 7:05 の点呼を参照')
    expect(linkNote('※1', '3834', 'pre', null, '7:05', '（未記入）')).toBe('※1 3834 乗務前: — の 7:05 の点呼を参照')
  })
})

describe('shownReason', () => {
  it('空で保存した「（未記入）」は空、それ以外はそのまま', () => {
    expect(shownReason('（未記入）')).toBe('')
    expect(shownReason('乗り換え')).toBe('乗り換え')
    expect(shownReason('')).toBe('')
  })
})

describe('crewSlots', () => {
  it('一番星だけの行・運行NO の無い行は null', () => {
    expect(crewSlots(crew({ operations: [op('U1')] }), DATE)).toBeNull()
    expect(crewSlots(crew({ source: 'dtako' }), DATE)).toBeNull()
  })

  it('デジタコの行: 空欄なら借りられる (前の値は「空欄」)、点呼があれば借りられない (前の値は時刻)', () => {
    const slots = crewSlots(crew({ source: 'dtako', operations: [op('U1')], pre: tenko() }), DATE)
    expect(slots).toEqual({
      pre: { kind: 'pre', unkoNo: 'U1', employeeId: 'e1', link: null, mark: '', canBorrow: false, previousLabel: '7:05' },
      post: { kind: 'post', unkoNo: 'U1', employeeId: 'e1', link: null, mark: '', canBorrow: true, previousLabel: '空欄' },
    })
  })

  it('まとめた行 (運行が 2 件以上) は乗務前 = 先頭・乗務後 = 最後の運行NO で借りる・履歴を引く', () => {
    const slots = crewSlots(crew({ source: 'dtako', operations: [op('U1'), op('U2'), op('U3')] }), DATE)
    expect([slots!.pre.unkoNo, slots!.post.unkoNo]).toEqual(['U1', 'U3'])
  })

  it('借りた欄は記録を持ち、借りられない', () => {
    const l = link()
    const slots = crewSlots(crew({ source: 'dtako', operations: [op('U1')], post: tenko(), post_link: l }), DATE)
    expect(slots!.post.link).toBe(l)
    expect(slots!.post.canBorrow).toBe(false)
    expect(slots!.pre.link).toBeNull()
  })
})

describe('markRows / buildBookView の備考', () => {
  it('営業所の表の中で上から順 (同じ行は乗務前→乗務後) に ※ の通し番号、備考を 1 行ずつ', () => {
    const view = buildBookView(book({
      offices: [{
        office_id: 'o1',
        office_name: '本社',
        company_name: null,
        vehicles: [
          vehicle({
            vehicle_cd: '0101',
            vehicle_name: '札幌 100 あ 3834',
            crews: [crew({
              source: 'dtako',
              operations: [op('U1')],
              pre: tenko(),
              pre_link: link({ reason: '理由A' }),
              post: tenko({ recorded_at: '2026-12-07T10:00:00Z' }),
              post_link: link({ source_vehicle_cd: null, reason: '理由B' }),
            })],
          }),
          vehicle({ vehicle_cd: '0102', vehicle_name: '札幌 100 あ 5555', crews: [crew({ employee_id: 'e2', source: 'dtako', operations: [op('U2')] })] }),
        ],
      }, {
        office_id: 'o2',
        office_name: '北九州',
        company_name: null,
        vehicles: [
          vehicle({ vehicle_cd: '0201', vehicle_name: '北九州 100 あ 3829' }),
          vehicle({
            vehicle_cd: '0202',
            vehicle_name: '北九州 100 あ 7777',
            crews: [crew({ source: 'dtako', operations: [op('U3')], pre: tenko(), pre_link: link({ source_vehicle_cd: '9999', reason: '理由C' }) })],
          }),
        ],
      }],
    }), DATE)
    const [o1, o2] = view.offices
    expect(o1!.notes).toEqual([
      '※1 3834 乗務前: 3829 の 7:05 の点呼を参照 (理由: 理由A)',
      '※2 3834 乗務後: — の 19:00 の点呼を参照 (理由: 理由B)',
    ])
    expect(o1!.rows.map(r => [r.slots?.pre.mark, r.slots?.post.mark])).toEqual([['※1', '※2'], ['', '']])
    expect(o1!.rows[1]!.slots!.pre.canBorrow).toBe(true)
    // 番号は営業所ごとに 1 から。元の車両がどの営業所にも無ければ「—」
    expect(o2!.notes).toEqual(['※1 7777 乗務前: — の 7:05 の点呼を参照 (理由: 理由C)'])
  })

  it('借りた欄が無ければ備考は空', () => {
    expect(markRows([], new Map(), DATE)).toEqual([])
  })
})

function dtakoOp(unko_no: string, garage_out_at: string | null, garage_in_at: string | null) {
  return { unko_no, garage_out_at, garage_in_at, departure_at: null, return_at: null }
}

describe('formatDtakoBookTime', () => {
  it('壁時計のまま「H:MM」、日が違えば日付つき、無ければ「—」', () => {
    expect(formatDtakoBookTime('2026-12-07T04:18:00Z', DATE)).toBe('4:18')
    expect(formatDtakoBookTime('2026-12-07T16:49:00Z', DATE)).toBe('16:49')
    expect(formatDtakoBookTime('2026-12-08T03:10:00Z', DATE)).toBe('12/08 3:10')
    expect(formatDtakoBookTime(null, DATE)).toBe(EMPTY)
  })
})

function shiftOf(name: string, vehicle: string, ...spans: [string, string | null, string | null][]): DtakoShift {
  return { employeeId: 'e1', name, vehicle, spans: spans.map(([unkoNo, out, inAt]) => ({ unkoNo, out, in: inAt })) }
}

describe('dtakoShift / dtakoShiftNote', () => {
  it('デジタコの行で運行があるときだけ運行 1 件 (一番星だけ・運行の無い行は null)', () => {
    expect(dtakoShift(crew({ source: 'dtako', operations: [dtakoOp('U1', '2026-12-07T04:18:00Z', null)] }), '札幌 100 あ 1926'))
      .toEqual({ employeeId: 'e1', name: '山田', vehicle: '札幌 100 あ 1926', spans: [{ unkoNo: 'U1', out: '2026-12-07T04:18:00Z', in: null }] })
    expect(dtakoShift(crew({ operations: [dtakoOp('U1', null, null)] }), 'x')).toBeNull()
    expect(dtakoShift(crew({ source: 'dtako' }), 'x')).toBeNull()
  })

  it('「※N 氏名: デジタコ 車番 出庫〜帰庫」。帰庫が無ければ「〜」まで、出庫が無ければ「—」、日が違えば日付つき', () => {
    const s = shiftOf('岸上 勝吉', '札幌 100 あ 1926', ['U1', '2026-12-07T04:18:00Z', '2026-12-07T16:49:00Z'])
    expect(dtakoShiftNote('※1', s, DATE)).toBe('※1 岸上 勝吉: デジタコ 1926 4:18〜16:49')
    expect(dtakoShiftNote('※2', shiftOf('岸上 勝吉', '札幌 100 あ 1926', ['U1', '2026-12-08T03:10:00Z', null]), DATE)).toBe('※2 岸上 勝吉: デジタコ 1926 12/08 3:10〜')
    expect(dtakoShiftNote('※3', shiftOf('岸上 勝吉', '札幌 100 あ 1926', ['U1', null, null]), DATE)).toBe('※3 岸上 勝吉: デジタコ 1926 —〜')
  })

  it('出庫か帰庫のどちらかが点呼簿の日と違えば両方に日付 (両方その日なら時刻だけ)', () => {
    const v = '札幌 100 あ 3829'
    expect(dtakoShiftNote('※1', shiftOf('大石 一郎', v, ['U1', '2026-12-07T13:08:00Z', '2026-12-07T13:27:00Z']), DATE)).toBe('※1 大石 一郎: デジタコ 3829 13:08〜13:27')
    // 出庫だけ前の日
    expect(dtakoShiftNote('※1', shiftOf('大石 一郎', v, ['U1', '2026-12-05T13:38:00Z', '2026-12-07T12:37:00Z']), DATE))
      .toBe('※1 大石 一郎: デジタコ 3829 12/05 13:38〜12/07 12:37')
    // 帰庫だけ次の日
    expect(dtakoShiftNote('※2', shiftOf('大石 一郎', v, ['U1', '2026-12-07T22:10:00Z', '2026-12-08T03:05:00Z']), DATE))
      .toBe('※2 大石 一郎: デジタコ 3829 12/07 22:10〜12/08 3:05')
  })

  it('まとめた行は運行を「 + 」でつなぐ (日付は運行ごと)', () => {
    const s = shiftOf('大石 一郎', '札幌 100 あ 3829', ['U1', '2026-12-06T13:38:00Z', '2026-12-08T12:37:00Z'], ['U2', '2026-12-07T13:08:00Z', '2026-12-07T13:27:00Z'])
    expect(dtakoShiftNote('※2', s, DATE)).toBe('※2 大石 一郎: デジタコ 3829 12/06 13:38〜12/08 12:37 + 13:08〜13:27')
  })

  it('運行が 2 件の行は運行をそのまま並べる', () => {
    expect(dtakoShift(crew({ source: 'dtako', operations: [dtakoOp('U1', null, null), dtakoOp('U2', '2026-12-07T13:08:00Z', null)] }), 'x')?.spans)
      .toEqual([{ unkoNo: 'U1', out: null, in: null }, { unkoNo: 'U2', out: '2026-12-07T13:08:00Z', in: null }])
  })
})

describe('markRows (同じ乗務員のデジタコの行が 2 行以上)', () => {
  function officeView(vehicles: VehicleRow[], added_rows: AddedRow[] = []) {
    return buildBookView(book({ offices: [{ office_id: 'o1', office_name: '本社', company_name: null, vehicles, added_rows }] }), DATE).offices[0]!
  }

  it('2 行あればその 2 行の運行状況に ※、備考は 1 運行 1 行 (表の上から順。一番星だけの行・運行の無い行には付けない)', () => {
    const o = officeView([vehicle({
      vehicle_cd: '0101',
      vehicle_name: '札幌 100 あ 3829',
      crews: [
        crew({ name: '大石 一郎', source: 'dtako', operations: [dtakoOp('U1', '2026-12-06T13:38:00Z', '2026-12-07T12:37:00Z')], trips: [] }),
        crew({ name: '大石 一郎', source: 'dtako', operations: [dtakoOp('U2', '2026-12-07T13:08:00Z', '2026-12-07T13:27:00Z')] }),
        crew({ name: '大石 一郎' }),
        crew({ name: '大石 一郎', source: 'dtako' }),
      ],
    })])
    expect(o.rows.map(r => r.tripsMark)).toEqual(['※1', '※2', '', ''])
    expect(o.notes).toEqual([
      '※1 大石 一郎: デジタコ 3829 12/06 13:38〜12/07 12:37',
      '※2 大石 一郎: デジタコ 3829 13:08〜13:27',
    ])
  })

  it('デジタコの行が 1 つだけの乗務員には付けない (別の乗務員の行とは数えない)', () => {
    const o = officeView([vehicle({
      crews: [
        crew({ source: 'dtako', operations: [dtakoOp('U1', '2026-12-07T04:18:00Z', null)] }),
        crew({ employee_id: 'e2', name: '鈴木', source: 'dtako', operations: [dtakoOp('U2', '2026-12-07T05:00:00Z', null)] }),
      ],
    })])
    expect(o.rows.map(r => r.tripsMark)).toEqual(['', ''])
    expect(o.notes).toEqual([])
  })

  it('手書きの運行状況でも付ける。借りた点呼の ※ と表の上から順に 1 本の番号 (行の中は運行状況 → 乗務前 → 乗務後)', () => {
    const o = officeView([
      vehicle({
        vehicle_cd: '0101',
        vehicle_name: '札幌 100 あ 3834',
        crews: [crew({ employee_id: 'e9', source: 'dtako', operations: [dtakoOp('U0', null, null)], pre: tenko(), pre_link: link({ source_vehicle_cd: '0102', reason: '理由A' }) })],
      }),
      vehicle({
        vehicle_cd: '0102',
        vehicle_name: '札幌 100 あ 1926',
        crews: [
          crew({
            source: 'dtako',
            operations: [dtakoOp('U1', '2026-12-07T04:18:00Z', '2026-12-07T16:49:00Z')],
            post: tenko({ recorded_at: '2026-12-07T10:00:00Z' }),
            post_link: link({ source_vehicle_cd: null, reason: '理由B' }),
            entries: { mid: [], status: entry<StatusContent>({ text: '札幌→釧路' }) },
          }),
          crew({ source: 'dtako', operations: [dtakoOp('U2', '2026-12-07T16:50:00Z', '2026-12-07T16:51:00Z')] }),
        ],
      }),
    ], [{ row_key: 'added:o1:a', vehicle_label: '9999', definition: entry<StatusContent>({ text: '9999' }), entries: { mid: [] } }])
    expect(o.rows.map(r => [r.tripsMark, r.slots?.pre.mark ?? '', r.slots?.post.mark ?? ''])).toEqual([
      ['', '※1', ''],
      ['※2', '', '※3'],
      ['※4', '', ''],
      ['', '', ''],
    ])
    expect(o.rows[1]!.trips).toEqual(['札幌→釧路'])
    expect(o.notes).toEqual([
      '※1 3834 乗務前: 1926 の 7:05 の点呼を参照 (理由: 理由A)',
      '※2 山田: デジタコ 1926 4:18〜16:49',
      '※3 1926 乗務後: — の 19:00 の点呼を参照 (理由: 理由B)',
      '※4 山田: デジタコ 1926 16:50〜16:51',
    ])
  })
})

describe('mergeActions (運行状況の ※ から運行をまとめる / 分ける)', () => {
  function officeRows(vehicles: VehicleRow[]) {
    return buildBookView(book({ offices: [{ office_id: 'o1', office_name: '本社', company_name: null, vehicles }] }), DATE).offices[0]!
  }
  const op = (no: string) => dtakoOp(no, '2026-12-07T04:00:00Z', '2026-12-07T05:00:00Z')

  it('同じ乗務員・同じ車両: 1 行目は次の行とまとめる、2 行目以降は前の行とまとめる (書く運行はまとめられる側の最初の運行)', () => {
    const o = officeRows([vehicle({
      vehicle_name: '札幌 100 あ 3829',
      crews: [
        crew({ source: 'dtako', operations: [op('U1')] }),
        crew({ source: 'dtako', operations: [op('U2')] }),
        crew({ source: 'dtako', operations: [op('U3')] }),
      ],
    })])
    expect(o.rows.map(r => r.mergeActions)).toEqual([
      [{ kind: 'next', label: '次の行とまとめる', unkoNos: ['U2'], merge: true }],
      [{ kind: 'prev', label: '前の行とまとめる', unkoNos: ['U2'], merge: true }],
      [{ kind: 'prev', label: '前の行とまとめる', unkoNos: ['U3'], merge: true }],
    ])
  })

  it('まとめた行は 1 行だけでも ※ を付けて「分ける」(2 つ目以降の運行それぞれ)。備考は運行を「 + 」で 1 行', () => {
    const o = officeRows([vehicle({
      vehicle_name: '札幌 100 あ 3829',
      crews: [
        crew({ name: '大石 一郎', source: 'dtako', operations: [op('U1'), dtakoOp('U2', '2026-12-07T13:08:00Z', '2026-12-07T13:27:00Z'), op('U3')] }),
        crew({ employee_id: 'e2', name: '鈴木', source: 'dtako', operations: [op('U9')] }),
      ],
    })])
    expect(o.rows.map(r => r.tripsMark)).toEqual(['※1', ''])
    expect(o.rows[0]!.mergeActions).toEqual([{ kind: 'split', label: '分ける', unkoNos: ['U2', 'U3'], merge: false }])
    expect(o.rows[1]!.mergeActions).toEqual([])
    expect(o.notes).toEqual(['※1 大石 一郎: デジタコ 3829 4:00〜5:00 + 13:08〜13:27 + 4:00〜5:00'])
  })

  it('まとめた行の後ろに分かれた行があれば、まとめた行は「次の行とまとめる」と「分ける」、後ろの行は「前の行とまとめる」', () => {
    const o = officeRows([vehicle({
      crews: [
        crew({ source: 'dtako', operations: [op('U1'), op('U2')] }),
        crew({ source: 'dtako', operations: [op('U3')] }),
      ],
    })])
    expect(o.rows.map(r => r.mergeActions.map(a => [a.kind, a.unkoNos]))).toEqual([
      [['next', ['U3']], ['split', ['U2']]],
      [['prev', ['U3']]],
    ])
  })

  it('同じ乗務員でも車両が違う行とはまとめない (※ は付くが選べることは無い)', () => {
    const o = officeRows([
      vehicle({ vehicle_cd: '0101', vehicle_name: '札幌 100 あ 3829', crews: [crew({ source: 'dtako', operations: [op('U1')] })] }),
      vehicle({ vehicle_cd: '0102', vehicle_name: '札幌 100 あ 1926', crews: [crew({ source: 'dtako', operations: [op('U2')] })] }),
    ])
    expect(o.rows.map(r => [r.tripsMark, r.mergeActions])).toEqual([['※1', []], ['※2', []]])
  })

  it('運行の無い行 (shift が無い) は選べることが無い', () => {
    const o = officeRows([vehicle({ crews: [crew()] })])
    expect(mergeActions(o.rows, 0)).toEqual([])
    expect(mergeActions(o.rows, 5)).toEqual([])
  })

  it('鍵は merge:<運行NO>', () => {
    expect(mergeRowKey('U2')).toBe('merge:U2')
  })
})

function entry<C>(content: C, over: Partial<EntryValue<C>> = {}): EntryValue<C> {
  return { content, reason: '電話点呼', changed_by_name: '管理者甲', created_at: '2026-12-08T01:00:00Z', ...over }
}

describe('manualBookCell', () => {
  it('全部の項目: 時刻の先頭の 0 を落とし、方法・検知器・酒気帯びに丸、備考は確認事項の後ろ', () => {
    const e = entry<TenkoContent>({ time: '07:05', location: '釧路', method: 2, detector_used: true, drunk: false, checks: '良', manager_name: '管理者甲', note: '携帯で' })
    const c = manualBookCell(e)
    expect([c.time, c.location, c.checks, c.manager, c.drunkNote, c.manual, c.entry]).toEqual(['7:05', '釧路', '良 (備考: 携帯で)', '管理者甲', '', true, e])
    expect([circled(c.method), circled(c.detector), circled(c.drunk)]).toEqual([['2'], ['有'], ['無']])
  })

  it('時刻だけ: ほかは空・丸なし。備考だけなら「(備考: …)」', () => {
    const c = manualBookCell(entry<TenkoContent>({ time: '12:30' }))
    expect([c.time, c.location, c.checks, c.manager]).toEqual(['12:30', '', '', ''])
    expect([circled(c.method), circled(c.detector), circled(c.drunk)]).toEqual([[], [], []])
    expect(manualBookCell(entry<TenkoContent>({ time: '12:30', note: 'メモ', drunk: true })).checks).toBe('(備考: メモ)')
    expect(circled(manualBookCell(entry<TenkoContent>({ time: '12:30', drunk: true })).drunk)).toEqual(['有'])
  })
})

describe('midCells', () => {
  it('自動 (電話点呼。JST) と手書き (HH:MM) を時刻順に混ぜる', () => {
    const auto = [tenko({ recorded_at: '2026-12-07T03:00:00Z', tenko_method: '電話点呼' })] // 12:00
    const manual = [entry<TenkoContent>({ time: '15:00' }, { entry_key: 'b' }), entry<TenkoContent>({ time: '09:30' }, { entry_key: 'a' })]
    const cells = midCells(auto, manual, DATE)
    expect(cells.map(c => [c.time, c.manual])).toEqual([['9:30', true], ['12:00', false], ['15:00', true]])
  })

  it('どちらも無ければ空欄の 1 件', () => {
    expect(midCells([], [], DATE)).toEqual([BLANK])
  })
})

describe('手書きを優先して出す (vehicleBookRows)', () => {
  it('乗務員・運行状況・乗務前・乗務後・中間の手書きは自動の値の代わりに出す', () => {
    const entries = {
      crew: entry({ name: '佐藤' }),
      status: entry({ text: '休車' }),
      pre: entry<TenkoContent>({ time: '06:00', method: 2 }),
      post: entry<TenkoContent>({ time: '18:00' }),
      mid: [entry<TenkoContent>({ time: '12:00' }, { entry_key: 'm1' })],
    }
    const [r] = vehicleBookRows(vehicle({
      crews: [crew({
        source: 'dtako',
        operations: [op('U1')],
        row_key: 'U1',
        entries,
        pre: tenko(),
        pre_link: link(),
        trips: [{ customer_name: '', origin: '札幌', dest: '旭川' }],
      })],
    }), DATE)
    expect([r!.rowKey, r!.crew, r!.trips, r!.crewEntry, r!.statusEntry]).toEqual(['U1', '佐藤', ['休車'], entries.crew, entries.status])
    expect([r!.pre[0]!.time, r!.pre[0]!.manual, r!.post[0]!.time, r!.mid.map(c => c.entry?.entry_key)]).toEqual(['6:00', true, '18:00', ['m1']])
    // 手書きの欄には借りない (post は点呼も借りた記録も無いが、手書きがあるので借りられない)
    expect([r!.slots!.pre.canBorrow, r!.slots!.post.canBorrow]).toEqual([false, false])
  })

  it('運行の無い車両の行は車両の row_key と手書き', () => {
    const [r] = vehicleBookRows(vehicle({ entries: { crew: entry({ name: '鈴木' }), mid: [] } }), DATE)
    expect([r!.rowKey, r!.crew]).toEqual(['vehicle:0101', '鈴木'])
  })

  it('手書きの欄は借りた点呼の印 (※) も備考も付けない', () => {
    const view = buildBookView(book({
      offices: [{
        office_id: 'o1',
        office_name: '本社',
        company_name: null,
        vehicles: [vehicle({
          crews: [crew({
            source: 'dtako',
            operations: [op('U1')],
            pre: tenko(),
            pre_link: link(),
            entries: { pre: entry<TenkoContent>({ time: '06:00' }), mid: [] },
          })],
        })],
      }],
    }), DATE)
    expect(view.offices[0]!.notes).toEqual([])
    expect(view.offices[0]!.rows[0]!.slots!.pre.mark).toBe('')
  })
})

describe('本日の伝達事項と手で足した行', () => {
  const definition = entry({ text: '3900' })
  const added = {
    row_key: 'added:o1:u1',
    vehicle_label: '3900',
    definition,
    entries: { crew: entry({ name: '高橋' }), pre: entry<TenkoContent>({ time: '06:00' }), mid: [] },
  }

  it('足した行は運行の無い車両の行と同じ形で、欄は手書きだけ (借りるは無い)', () => {
    const r = addedBookRow(added, DATE)
    expect([r.key, r.vehicle, r.crew, r.trips, r.rowKey, r.slots, r.othersLabel, r.addedEntry]).toEqual(['added:o1:u1', '3900', '高橋', [], 'added:o1:u1', null, '', definition])
    expect([r.pre[0]!.time, r.pre[0]!.manual, r.post, r.mid]).toEqual(['6:00', true, [BLANK], [BLANK]])
  })

  it('営業所の表は車両の行の後ろに足した順。伝達事項を出し、※ の番号付けには数えない', () => {
    const notice = entry({ text: '雪のため\n早めに出庫' })
    const view = buildBookView(book({
      offices: [{
        office_id: 'o1',
        office_name: '本社',
        company_name: null,
        vehicles: [vehicle({ crews: [crew({ source: 'dtako', operations: [op('U1')], pre_link: link() })] })],
        notice,
        added_rows: [added, { ...added, row_key: 'added:o1:u2', vehicle_label: '3901' }],
      }],
    }), DATE)
    const o = view.offices[0]!
    expect(o.rows.map(r => [r.key, r.addedEntry != null])).toEqual([['0101/e1', false], ['added:o1:u1', true], ['added:o1:u2', true]])
    expect(o.notice).toBe(notice)
    expect(o.notes.map(n => n.slice(0, 2))).toEqual(['※1'])
  })

  it('古い worker (notice・added_rows が無い) でも落ちない', () => {
    const view = buildBookView(book({ offices: [{ office_id: 'o1', office_name: '本社', company_name: null, vehicles: [vehicle()] }] }), DATE)
    expect([view.offices[0]!.notice, view.offices[0]!.rows.map(r => r.key)]).toEqual([null, ['0101']])
  })
})

describe('isLocationBlank / 点呼一覧の場所', () => {
  it('登録済みは空ではない。補った値・空・空白だけは空。記録の場所があれば空ではない', () => {
    expect(isLocationBlank(tenko({ location: '本社', location_registered: true }))).toBe(false)
    expect(isLocationBlank(tenko({ location: '本社', location_derived: true }))).toBe(true)
    expect(isLocationBlank(tenko({ location: null }))).toBe(true)
    expect(isLocationBlank(tenko({ location: ' ' }))).toBe(true)
    expect(isLocationBlank(tenko({ location: '釧路' }))).toBe(false)
  })

  it('点呼一覧に場所 (無ければ「—」) と、登録済み・空の印', () => {
    const items = collectTenkos([{
      vehicle: '',
      row: row({
        pre: tenko({ location: '本社', location_registered: true }),
        post: tenko({ recorded_at: '2026-12-07T10:00:00Z', location: '釧路', location_derived: true }),
      }),
    }], DATE)
    expect(items.map(i => [i.location, i.locationRegistered, i.locationBlank])).toEqual([
      ['本社', true, false],
      ['釧路', false, true],
    ])
  })
})
