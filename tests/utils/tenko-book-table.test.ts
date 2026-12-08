import { describe, it, expect } from 'vitest'
import {
  EMPTY,
  buildBookTable,
  formatAlcohol,
  jstDayRange,
  shiftDate,
  yesterdayJst,
  type TenkoRecord,
} from '~/utils/tenko-book-table'

function rec(over: Partial<TenkoRecord>): TenkoRecord {
  return {
    id: 'r1',
    employee_id: 'e1',
    employee_name: '山田',
    tenko_type: 'pre_operation',
    tenko_method: '対面点呼',
    responsible_manager_name: '管理者A',
    alcohol_result: 'normal',
    alcohol_value: 0,
    recorded_at: '2026-12-06T22:05:00Z', // JST 12/07 07:05
    ...over,
  }
}

describe('jstDayRange', () => {
  it('JST の 1 日は前日 15:00Z から当日 14:59:59.999Z まで (worker は両端を含む)', () => {
    expect(jstDayRange('2026-12-07')).toEqual({
      date_from: '2026-12-06T15:00:00.000Z',
      date_to: '2026-12-07T14:59:59.999Z',
    })
  })

  it('月・年をまたぐ', () => {
    expect(jstDayRange('2027-01-01').date_from).toBe('2026-12-31T15:00:00.000Z')
  })

  it('日付の形でなければ投げる', () => {
    expect(() => jstDayRange('2026/12/07')).toThrow('日付の形が違います')
  })
})

describe('shiftDate', () => {
  it('前日・翌日 (月をまたぐ)', () => {
    expect(shiftDate('2026-12-01', -1)).toBe('2026-11-30')
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01')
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

describe('buildBookTable', () => {
  it('0 件なら行なし・区別なしの列なし', () => {
    expect(buildBookTable([])).toEqual({ rows: [], hasNormal: false })
  })

  it('乗務前と乗務後を同じ人の 1 行にまとめ、時刻は JST の HH:MM', () => {
    const t = buildBookTable([
      rec({ id: 'a', tenko_type: 'pre_operation', recorded_at: '2026-12-06T22:05:00Z' }),
      rec({ id: 'b', tenko_type: 'post_operation', recorded_at: '2026-12-07T09:30:00Z', tenko_method: 'IT点呼', responsible_manager_name: '管理者B', alcohol_value: 0.01 }),
    ])
    expect(t.hasNormal).toBe(false)
    expect(t.rows).toEqual([{
      employee_id: 'e1',
      employee_name: '山田',
      pre: { time: '07:05', method: '対面点呼', alcohol: '正常 0.00', manager: '管理者A' },
      post: { time: '18:30', method: 'IT点呼', alcohol: '検知 0.01', manager: '管理者B' },
      normal: null,
    }])
  })

  it('同じ人・同じ種別が 2 件以上なら recorded_at が最も新しい 1 件 (並びの順によらない)', () => {
    const t = buildBookTable([
      rec({ id: 'new', recorded_at: '2026-12-06T23:00:00Z', responsible_manager_name: '新' }),
      rec({ id: 'old', recorded_at: '2026-12-06T22:00:00Z', responsible_manager_name: '旧' }),
      rec({ id: 'mid', recorded_at: '2026-12-06T22:30:00Z', responsible_manager_name: '中' }),
    ])
    expect(t.rows).toHaveLength(1)
    expect(t.rows[0]!.pre).toMatchObject({ time: '08:00', manager: '新' })
  })

  it('氏名は最も新しい記録のものを使う', () => {
    const t = buildBookTable([
      rec({ employee_name: '旧姓', recorded_at: '2026-12-06T22:00:00Z' }),
      rec({ employee_name: '新姓', recorded_at: '2026-12-06T23:00:00Z' }),
    ])
    expect(t.rows[0]!.employee_name).toBe('新姓')
  })

  it('normal は区別なしの欄に入り、hasNormal が立つ', () => {
    const t = buildBookTable([rec({ tenko_type: 'normal' })])
    expect(t.hasNormal).toBe(true)
    expect(t.rows[0]).toMatchObject({ pre: null, post: null, normal: { time: '07:05' } })
  })

  it('知らない種別は捨てる (その人の行も作らない)', () => {
    expect(buildBookTable([rec({ tenko_type: 'mid_operation' })])).toEqual({ rows: [], hasNormal: false })
  })

  it('方法・点呼者が空なら「—」', () => {
    const t = buildBookTable([rec({ tenko_method: '', responsible_manager_name: null, alcohol_result: null, alcohol_value: null })])
    expect(t.rows[0]!.pre).toEqual({ time: '07:05', method: EMPTY, alcohol: EMPTY, manager: EMPTY })
  })

  it('行は氏名の順、同名は employee_id の順', () => {
    const t = buildBookTable([
      rec({ employee_id: 'e3', employee_name: '佐藤' }),
      rec({ employee_id: 'e2', employee_name: '伊藤' }),
      rec({ employee_id: 'e1', employee_name: '佐藤' }),
    ])
    expect(t.rows.map(r => r.employee_id)).toEqual(['e2', 'e1', 'e3'])
  })
})
