import { describe, it, expect } from 'vitest'
import {
  HISTORY_FAILED,
  LINK_ERROR_MESSAGES,
  SAVE_FAILED,
  borrowCandidates,
  linkBody,
  changedByName,
  linkErrorMessage,
  linkHistoryItems,
  type TenkoLinkHistory,
} from '~/utils/tenko-links'
import type { CrewRow, Row, Tenko, VehicleBook } from '~/utils/tenko-book-table'

const DATE = '2026-12-07'

function tenko(id: string, recorded_at: string, over: Partial<Tenko> = {}): Tenko {
  return {
    id,
    recorded_at,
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
    others: [],
    garage_out_at: null,
    garage_in_at: null,
    trips: [],
    ...over,
  }
}

function crew(over: Partial<CrewRow> = {}): CrewRow {
  return { ...row(), source: 'dtako', operations: [], pre_link: null, post_link: null, row_key: 'U0', entries: { mid: [] }, ...over }
}

describe('borrowCandidates', () => {
  const A = tenko('a', '2026-12-06T22:05:00Z') // 7:05
  const B = tenko('b', '2026-12-07T10:00:00Z') // 19:00
  const C = tenko('c', '2026-12-07T03:00:00Z', { tenko_method: 'IT点呼' }) // 12:00
  const book: VehicleBook = {
    date: DATE,
    offices: [{
      office_id: 'o1',
      office_name: '本社',
      company_name: null,
      vehicles: [
        { vehicle_cd: '0101', vehicle_name: '札幌 100 あ 3829', operated: true, row_key: 'vehicle:0101', entries: { mid: [] }, crews: [crew({ pre: A }), crew({ employee_id: 'e2', name: '鈴木', pre: tenko('x', '2026-12-06T21:00:00Z') })] },
        { vehicle_cd: '0102', vehicle_name: '札幌 100 あ 3834', operated: true, row_key: 'vehicle:0102', entries: { mid: [] }, crews: [crew({ post: B, others: [A] })] },
      ],
    }, {
      office_id: 'o2',
      office_name: '北九州',
      company_name: null,
      vehicles: [{ vehicle_cd: '0201', vehicle_name: '北九州 1', operated: true, row_key: 'vehicle:0201', entries: { mid: [] }, crews: [crew({ pre: tenko('z', '2026-12-06T23:00:00Z') })] }],
    }],
    unassigned: [{ row: row({ others: [C] }), ichiban_dept: null, dtako_office: null, reason: 'no_vehicle' }],
    unplaced_vehicle_count: 0,
    ichiban: { ok: true, truncated: false },
  }

  it('その営業所の全行と所属未確定から、その乗務員の点呼を ID で 1 件にまとめて時刻順 (ほかの営業所・ほかの乗務員は入れない)', () => {
    const items = borrowCandidates(book, 'o1', 'e1', DATE)
    expect(items.map(i => [i.id, i.time, i.kind, i.vehicle, i.method])).toEqual([
      ['a', '07:05', '乗務前', '札幌 100 あ 3829 / 札幌 100 あ 3834', '対面点呼'],
      ['c', '12:00', 'その他', '—', '対面'],
      ['b', '19:00', '乗務後', '札幌 100 あ 3834', '対面点呼'],
    ])
  })

  it('営業所が見つからなければ所属未確定だけ', () => {
    expect(borrowCandidates(book, 'none', 'e1', DATE).map(i => i.id)).toEqual(['c'])
  })
})

describe('linkHistoryItems', () => {
  const links: TenkoLinkHistory[] = [
    { kind: 'pre', tenko_record_id: 'a', recorded_at: '2026-12-06T22:05:00Z', reason: '乗り換え', previous_label: '空欄', changed_by_name: '本田', created_at: '2026-12-08T01:00:00Z' },
    { kind: 'post', tenko_record_id: 'b', recorded_at: '2026-12-07T10:00:00Z', reason: 'x', previous_label: '空欄', changed_by_name: '本田', created_at: '2026-12-08T01:30:00Z' },
    { kind: 'pre', tenko_record_id: null, recorded_at: null, reason: '（未記入）', previous_label: '7:05', changed_by_name: '', created_at: '2026-12-08T02:00:00Z' },
    { kind: 'pre', tenko_record_id: 'a', recorded_at: '2026-12-06T22:05:00Z', reason: 'もう一度', previous_label: '', changed_by_name: '鈴木', created_at: '2026-12-08T03:00:00Z' },
  ]

  it('その欄の行だけを新しい順に (日時は JST で日付つき、やめた行は「借りるのをやめた」、未記入の理由は空)', () => {
    expect(linkHistoryItems(links, 'pre', DATE)).toEqual([
      { key: '2026-12-08T03:00:00Z/0', changedAt: '12/08 12:00', changedBy: '鈴木', previous: '—', tenkoTime: '7:05', reason: 'もう一度' },
      { key: '2026-12-08T02:00:00Z/1', changedAt: '12/08 11:00', changedBy: '—', previous: '7:05', tenkoTime: '借りるのをやめた', reason: '' },
      { key: '2026-12-08T01:00:00Z/2', changedAt: '12/08 10:00', changedBy: '本田', previous: '空欄', tenkoTime: '7:05', reason: '乗り換え' },
    ])
    expect(linkHistoryItems(links, 'post', DATE).map(i => i.tenkoTime)).toEqual(['19:00'])
  })
})

describe('changedByName', () => {
  it('メールアドレスなら @ の前、そうでなければそのまま、無ければ空', () => {
    expect(changedByName('honda@example.com')).toBe('honda')
    expect(changedByName('本田')).toBe('本田')
    expect(changedByName('')).toBe('')
    expect(changedByName(null)).toBe('')
    expect(changedByName(undefined)).toBe('')
  })
})

describe('linkErrorMessage', () => {
  it('403 は運行管理者だけ', () => {
    expect(linkErrorMessage({ status: 403 })).toBe('この操作は運行管理者だけができます')
  })

  it('403 not_manager は開けない理由', () => {
    expect(linkErrorMessage({ status: 403, data: { error: 'not_manager' } })).toBe('点呼簿を開けるのは運行管理者だけです')
  })

  it('400 は worker の error を日本語に (知らない・無ければ一般の文)', () => {
    expect(linkErrorMessage({ status: 400, data: { error: 'employee_mismatch' } })).toBe('選んだ点呼は別の乗務員のものです')
    expect(linkErrorMessage({ statusCode: 400, data: { error: 'invalid_reason' } })).toBe(LINK_ERROR_MESSAGES.invalid_reason)
    expect(linkErrorMessage({ status: 400, data: { error: 'unknown_code' } })).toBe('入力が正しくありません')
    // 場所の登録・手書きの 400 も日本語に
    expect(linkErrorMessage({ status: 400, data: { error: 'invalid_office' } })).toBe('選んだ営業所が見つかりません')
    expect(linkErrorMessage({ status: 400, data: { error: 'invalid_content' } })).toBe('入力の形が正しくありません (時刻は HH:MM)')
    expect(linkErrorMessage({ status: 400, data: { error: 'invalid_row_key' } })).toBe('書く行が分かりません (行・伝達事項の鍵の形が正しくありません。点呼簿を読み直してください)')
    expect(linkErrorMessage({ status: 400, data: { error: 1 } })).toBe('入力が正しくありません')
    expect(linkErrorMessage({ status: 400 })).toBe('入力が正しくありません')
  })

  it('それ以外は時間をおいてやり直し', () => {
    expect(linkErrorMessage({ status: 500 })).toBe('保存できませんでした。時間をおいてやり直してください')
    expect(linkErrorMessage(new Error('x'))).toBe(SAVE_FAILED)
    expect(linkErrorMessage({ status: 500 }, HISTORY_FAILED)).toBe('履歴を取れませんでした。時間をおいてやり直してください')
    expect(linkErrorMessage({ status: 403 }, HISTORY_FAILED)).toBe('この操作は運行管理者だけができます')
  })

  it('400 の文言はどれも日本語 (英字の識別子を出さない)', () => {
    for (const m of Object.values(LINK_ERROR_MESSAGES)) expect(m).not.toMatch(/[a-z_]{4,}/)
  })
})

describe('linkBody', () => {
  const slot = { kind: 'post' as const, unkoNo: 'U1', employeeId: 'e1', previousLabel: '空欄' }

  it('借りる: 欄の材料・日付・点呼・理由 (前後の空白を除く)・変えた人', () => {
    expect(linkBody(slot, DATE, 't1', '  乗り換え \n', '本田')).toEqual({
      work_date: DATE,
      unko_no: 'U1',
      employee_id: 'e1',
      kind: 'post',
      tenko_record_id: 't1',
      reason: '乗り換え',
      previous_label: '空欄',
      changed_by_name: '本田',
    })
  })

  it('やめる: 点呼は null、前の値は今の欄の文字', () => {
    const b = linkBody({ ...slot, previousLabel: '19:00' }, DATE, null, '間違い', '本田')
    expect([b.tenko_record_id, b.previous_label]).toEqual([null, '19:00'])
  })

  it('理由は任意: 空白だけなら空のまま送る', () => {
    expect(linkBody(slot, DATE, 't1', ' \n', '本田').reason).toBe('')
  })
})
