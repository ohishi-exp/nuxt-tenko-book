import { describe, it, expect } from 'vitest'
import {
  ENTRY_SLOT_LABELS,
  METHOD_ITEMS,
  PRESENCE_ITEMS,
  PRINT_MANUAL_COLOR_KEY,
  UNSET,
  cellClick,
  cellLabel,
  contentLabel,
  crewTarget,
  entryBody,
  entryHistoryItems,
  newMidTarget,
  normalizeTime,
  parsePrintManualColor,
  statusTarget,
  tenkoContent,
  tenkoForm,
  tenkoTarget,
  textContent,
  textOf,
  type EntryHistory,
  type EntryValue,
  type TenkoContent,
  type TenkoForm,
} from '~/utils/tenko-book-entries'
import { manualBookCell, toBookCell, type BookRow } from '~/utils/tenko-book-table'

const DATE = '2026-12-07'

function entry<C>(content: C, over: Partial<EntryValue<C>> = {}): EntryValue<C> {
  return { content, reason: '電話点呼', changed_by_name: '管理者甲', created_at: '2026-12-08T01:00:00Z', ...over }
}

function bookRow(over: Partial<BookRow> = {}): BookRow {
  const blank = toBookCell(null, DATE)
  return {
    key: 'k',
    vehicle: '札幌 100 あ 3834',
    crew: '山田',
    trips: ['札幌→旭川', '旭川→札幌'],
    pre: [blank],
    mid: [blank],
    post: [blank],
    othersLabel: '',
    slots: null,
    rowKey: 'U1',
    crewEntry: null,
    statusEntry: null,
    ...over,
  }
}

const FULL: TenkoContent = { time: '07:05', location: '釧路', method: 2, detector_used: true, drunk: false, checks: '良', manager_name: '管理者甲', note: '携帯で' }

describe('ENTRY_SLOT_LABELS', () => {
  it('5 つの欄の名前', () => {
    expect(ENTRY_SLOT_LABELS).toEqual({ crew: '乗務員', status: '運行状況', pre: '乗務前', mid: '中間', post: '乗務後' })
  })
})

describe('cellLabel', () => {
  it('点呼の欄に出ている文字を空白でつなぐ (丸の付いたものは「方法2」「検知器有」「酒気帯び無」)', () => {
    expect(cellLabel(manualBookCell(entry(FULL)))).toBe('7:05 釧路 方法2 検知器有 酒気帯び無 良 (備考: 携帯で) 管理者甲')
  })

  it('空欄は空', () => {
    expect(cellLabel(toBookCell(null, DATE))).toBe('')
  })
})

describe('欄を押したら (cellClick)', () => {
  it('手書きが無ければ書く、あれば履歴。中間に足すときは「中間を追加」', () => {
    const pre = tenkoTarget(bookRow(), 'pre', toBookCell(null, DATE))!
    expect(cellClick(pre, false)).toEqual({ open: 'write', target: pre, label: '乗務前を書く' })
    expect(cellClick(pre, true)).toEqual({ open: 'history', target: pre, label: '乗務前の手書きの履歴' })
    const mid = newMidTarget(bookRow(), 'u1')!
    expect(cellClick(mid, false)!.label).toBe('中間を追加')
    expect(cellClick(mid, true)!.label).toBe('中間の手書きの履歴')
  })

  it('書けない欄 (所属未確定) は何も開かない', () => {
    expect(cellClick(null, false)).toBeNull()
  })
})

describe('書く欄 (target)', () => {
  it('乗務員・運行状況: 今の文字が前の値 (空なら「空欄」)、手書きがあれば中身', () => {
    const crew = entry({ name: '佐藤' })
    expect(crewTarget(bookRow({ crewEntry: crew, crew: '佐藤' }))).toEqual({ rowKey: 'U1', slot: 'crew', entryKey: '', previousLabel: '佐藤', content: { name: '佐藤' } })
    expect(crewTarget(bookRow({ crew: '' }))!.previousLabel).toBe('空欄')
    expect(crewTarget(bookRow())!.content).toBeNull()
    expect(statusTarget(bookRow())).toEqual({ rowKey: 'U1', slot: 'status', entryKey: '', previousLabel: '札幌→旭川 / 旭川→札幌', content: null })
    const status = entry({ text: '休車' })
    expect(statusTarget(bookRow({ statusEntry: status, trips: ['休車'] }))!.content).toEqual({ text: '休車' })
  })

  it('点呼の欄: 前の値は欄の文字、中間の手書きは entry_key を持つ', () => {
    const blank = toBookCell(null, DATE)
    expect(tenkoTarget(bookRow(), 'pre', blank)).toEqual({ rowKey: 'U1', slot: 'pre', entryKey: '', previousLabel: '空欄', content: null })
    const mid = manualBookCell(entry<TenkoContent>({ time: '12:00' }, { entry_key: 'm1' }))
    expect(tenkoTarget(bookRow(), 'mid', mid)).toEqual({ rowKey: 'U1', slot: 'mid', entryKey: 'm1', previousLabel: '12:00', content: { time: '12:00' } })
  })

  it('中間に足す: 鍵は渡したもの、前の値は「空欄」', () => {
    expect(newMidTarget(bookRow(), 'uuid-1')).toEqual({ rowKey: 'U1', slot: 'mid', entryKey: 'uuid-1', previousLabel: '空欄', content: null })
  })

  it('所属未確定の行 (rowKey が null) は書けない', () => {
    const r = bookRow({ rowKey: null })
    const blank = toBookCell(null, DATE)
    expect([crewTarget(r), statusTarget(r), tenkoTarget(r, 'post', blank), newMidTarget(r, 'x')]).toEqual([null, null, null, null])
  })
})

describe('entryBody', () => {
  it('理由は前後の空白を除き、content が null なら消す', () => {
    const t = { rowKey: 'U1', slot: 'mid' as const, entryKey: 'm1', previousLabel: '12:00', content: null }
    expect(entryBody(t, DATE, { time: '12:30' }, ' 直す ', '管理者甲')).toEqual({
      work_date: DATE,
      row_key: 'U1',
      slot: 'mid',
      entry_key: 'm1',
      content: { time: '12:30' },
      reason: '直す',
      previous_label: '12:00',
      changed_by_name: '管理者甲',
    })
    expect(entryBody(t, DATE, null, '消す', '管理者甲').content).toBeNull()
  })
})

describe('入力欄 (tenkoForm / tenkoContent)', () => {
  it('選択肢は「未記入」から', () => {
    expect(METHOD_ITEMS.map(i => i.value)).toEqual([UNSET, '1', '2', '3'])
    expect(PRESENCE_ITEMS.map(i => i.value)).toEqual([UNSET, '有', '無'])
  })

  it('新しく書くときは空、直すときは今の中身', () => {
    expect(tenkoForm(null)).toEqual({ time: '', location: '', method: UNSET, detector: UNSET, drunk: UNSET, checks: '', manager: '', note: '' })
    expect(tenkoForm(FULL)).toEqual({ time: '07:05', location: '釧路', method: '2', detector: '有', drunk: '無', checks: '良', manager: '管理者甲', note: '携帯で' })
  })

  it('全部入れれば全部送り、往復で元に戻る', () => {
    expect(tenkoContent(tenkoForm(FULL))).toEqual(FULL)
  })

  it('時刻だけなら時刻だけ (空白だけの項目・未記入は送らない)', () => {
    const f: TenkoForm = { ...tenkoForm(null), time: '7:05', location: ' ', checks: ' ', manager: '', note: '' }
    expect(tenkoContent(f)).toEqual({ time: '07:05' })
  })

  it('時刻が読めなければ null', () => {
    expect(tenkoContent(tenkoForm(null))).toBeNull()
  })
})

describe('normalizeTime', () => {
  it('「7:05」「07:05」「0705」「 23:59 」を「HH:MM」に', () => {
    expect(['7:05', '07:05', '0705', ' 23:59 ', '0:00'].map(normalizeTime)).toEqual(['07:05', '07:05', '07:05', '23:59', '00:00'])
  })

  it('範囲外・形違いは null', () => {
    expect(['24:00', '07:60', '7:5', 'ab', '', '123:00'].map(normalizeTime)).toEqual([null, null, null, null, null, null])
  })
})

describe('乗務員・運行状況の文字', () => {
  it('textContent: 前後の空白を除き、空なら null', () => {
    expect(textContent('crew', ' 佐藤 ')).toEqual({ name: '佐藤' })
    expect(textContent('status', '休車')).toEqual({ text: '休車' })
    expect(textContent('crew', ' ')).toBeNull()
  })

  it('textOf: 今の手書きの文字 (無ければ・点呼の中身なら空)', () => {
    expect(textOf({ name: '佐藤' })).toBe('佐藤')
    expect(textOf({ text: '休車' })).toBe('休車')
    expect(textOf(null)).toBe('')
    expect(textOf({ time: '07:00' })).toBe('')
  })
})

describe('contentLabel / entryHistoryItems', () => {
  it('中身の文字 (点呼は欄の文字、消した行は「消した」)', () => {
    expect(contentLabel(null)).toBe('消した (自動の値に戻す)')
    expect(contentLabel({ name: '佐藤' })).toBe('佐藤')
    expect(contentLabel({ text: '' })).toBe('—')
    expect(contentLabel({ time: '07:05', method: 1 })).toBe('7:05 方法1')
  })

  it('新しい順。日時は JST の「MM/DD HH:MM」、空の変えた人・前の値は「—」、未記入の理由は空', () => {
    const list: EntryHistory[] = [
      { content: { time: '07:05' }, reason: '書く', previous_label: '空欄', changed_by_name: '管理者甲', created_at: '2026-12-08T01:00:00Z' },
      { content: null, reason: '（未記入）', previous_label: '', changed_by_name: '', created_at: '2026-12-08T02:30:00Z' },
    ]
    expect(entryHistoryItems(list)).toEqual([
      { key: '2026-12-08T02:30:00Z/0', changedAt: '12/08 11:30', changedBy: '—', previous: '—', content: '消した (自動の値に戻す)', reason: '' },
      { key: '2026-12-08T01:00:00Z/1', changedAt: '12/08 10:00', changedBy: '管理者甲', previous: '空欄', content: '7:05', reason: '書く' },
    ])
    // 元の配列は並べ替えない
    expect(list[0]!.reason).toBe('書く')
  })
})

describe('印刷の色付け', () => {
  it('既定は付けない。覚えた「1」だけ付ける', () => {
    expect(PRINT_MANUAL_COLOR_KEY).toBe('tenko-book:print-manual-color')
    expect([parsePrintManualColor(null), parsePrintManualColor('0'), parsePrintManualColor('1')]).toEqual([false, false, true])
  })
})
