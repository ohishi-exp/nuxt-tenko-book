import { describe, it, expect } from 'vitest'
import {
  ENTRY_SLOT_LABELS,
  METHOD_ITEMS,
  PRESENCE_ITEMS,
  PRINT_MANUAL_COLOR_KEY,
  UNSET,
  addedDefinitionKey,
  addedRowDefinitionKey,
  cellClick,
  cellLabel,
  contentLabel,
  crewTarget,
  entryBody,
  entryCellName,
  entryField,
  entryHistoryItems,
  mergeBodies,
  mergeHistoryItems,
  mergeTitle,
  mergeUnkoNos,
  newAddedRowTarget,
  newMidTarget,
  noticeRowKey,
  noticeTarget,
  normalizeTime,
  parsePrintManualColor,
  statusTarget,
  tenkoContent,
  tenkoForm,
  tenkoTarget,
  textContent,
  textOf,
  vehicleTarget,
  writeTitle,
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
    addedEntry: null,
    shift: null,
    tripsMark: '',
    mergeActions: [],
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

describe('本日の伝達事項と手で足す行', () => {
  it('鍵: 伝達事項 / 定義 / 欄 → 定義', () => {
    expect(noticeRowKey('o1')).toBe('notice:o1')
    expect(addedRowDefinitionKey('o1', 'u1')).toBe('added-row:o1:u1')
    expect(addedDefinitionKey('added:o1:u1')).toBe('added-row:o1:u1')
    expect(addedDefinitionKey('vehicle:0101')).toBeNull()
  })

  it('伝達事項の欄: 書いていなければ空欄、書いてあれば中身', () => {
    expect(noticeTarget('o1', null)).toEqual({ rowKey: 'notice:o1', slot: 'status', entryKey: '', previousLabel: '空欄', content: null })
    expect(noticeTarget('o1', entry({ text: '雪' }))).toEqual({ rowKey: 'notice:o1', slot: 'status', entryKey: '', previousLabel: '雪', content: { text: '雪' } })
  })

  it('行を追加: 定義の鍵に uuid、前の値は空欄', () => {
    expect(newAddedRowTarget('o1', 'u1')).toEqual({ rowKey: 'added-row:o1:u1', slot: 'status', entryKey: '', previousLabel: '空欄', content: null })
  })

  it('足した行の車番の欄: 定義の鍵と今の車番。足した行でなければ null', () => {
    const def = entry({ text: '3900' })
    expect(vehicleTarget(bookRow({ rowKey: 'added:o1:u1', vehicle: '3900', addedEntry: def }))).toEqual({
      rowKey: 'added-row:o1:u1', slot: 'status', entryKey: '', previousLabel: '3900', content: { text: '3900' },
    })
    expect(vehicleTarget(bookRow())).toBeNull()
    expect(vehicleTarget(bookRow({ rowKey: null, addedEntry: def }))).toBeNull()
    expect(vehicleTarget(bookRow({ rowKey: 'U1', addedEntry: def }))).toBeNull()
  })

  it('欄の名前と入力の形: 伝達事項・車番・運行状況・乗務員・点呼の欄', () => {
    expect(entryField(noticeTarget('o1', null))).toEqual({ label: '本日の伝達事項', rows: 4 })
    expect(entryField(newAddedRowTarget('o1', 'u1'))).toEqual({ label: '車番', rows: 0 })
    expect(entryField(statusTarget(bookRow())!)).toEqual({ label: '運行状況', rows: 2 })
    expect(entryField(crewTarget(bookRow())!)).toEqual({ label: '乗務員', rows: 0 })
    expect(entryField(newMidTarget(bookRow(), 'u')!)).toEqual({ label: '中間', rows: 0 })
    expect(cellClick(noticeTarget('o1', null), false)!.label).toBe('本日の伝達事項を書く')
  })

  it('見出し: 行の欄は車番・乗務員、行の無いものは営業所。行の追加は「行を追加」', () => {
    expect(entryCellName(bookRow(), crewTarget(bookRow())!, '本社')).toBe('3834 山田 の乗務員')
    expect(entryCellName(bookRow({ crew: '' }), statusTarget(bookRow())!, '本社')).toBe('3834 の運行状況')
    const notice = noticeTarget('o1', null)
    expect(entryCellName(null, notice, '本社')).toBe('本社 の本日の伝達事項')
    expect(writeTitle('本社 の本日の伝達事項', notice)).toBe('本社 の本日の伝達事項を手で書く')
    expect(writeTitle('本社 の本日の伝達事項', noticeTarget('o1', entry({ text: '雪' })))).toBe('本社 の本日の伝達事項を直す')
    expect(writeTitle('本社 の車番', newAddedRowTarget('o1', 'u1'))).toBe('行を追加 (本社 の車番)')
    const def = vehicleTarget(bookRow({ rowKey: 'added:o1:u1', addedEntry: entry({ text: '3834' }) }))!
    expect(writeTitle('3834 山田 の車番', def)).toBe('3834 山田 の車番を直す')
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

describe('運行をまとめる / 分ける', () => {
  const merge = { kind: 'prev' as const, label: '前の行とまとめる', unkoNos: ['U2'], merge: true }
  const split = { kind: 'split' as const, label: '分ける', unkoNos: ['U2', 'U3'], merge: false }

  it('見出しは「車番 乗務員 の運行状況 ※N」(乗務員が空なら詰める)', () => {
    expect(mergeTitle(bookRow({ tripsMark: '※2' }))).toBe('3834 山田 の運行状況 ※2')
    expect(mergeTitle(bookRow({ crew: '', tripsMark: '※1' }))).toBe('3834 の運行状況 ※1')
  })

  it('まとめるは merge:<運行NO> に {"text":"merge"}、分けるは 2 つ目以降の運行それぞれに null (理由は前後の空白を除く)', () => {
    expect(mergeBodies(merge, DATE, ' 同じ運行 ', '管理者甲')).toEqual([
      { work_date: DATE, row_key: 'merge:U2', slot: 'status', entry_key: '', content: { text: 'merge' }, reason: '同じ運行', previous_label: '分けている', changed_by_name: '管理者甲' },
    ])
    expect(mergeBodies(split, DATE, '', '管理者甲')).toEqual([
      { work_date: DATE, row_key: 'merge:U2', slot: 'status', entry_key: '', content: null, reason: '', previous_label: 'まとめている', changed_by_name: '管理者甲' },
      { work_date: DATE, row_key: 'merge:U3', slot: 'status', entry_key: '', content: null, reason: '', previous_label: 'まとめている', changed_by_name: '管理者甲' },
    ])
  })

  it('履歴を見る運行は重ねない', () => {
    expect(mergeUnkoNos([merge, split])).toEqual(['U2', 'U3'])
    expect(mergeUnkoNos([])).toEqual([])
  })

  it('履歴は運行をまたいで新しい順。まとめた / 分けた、空の名前は「—」、未記入の理由は空', () => {
    const h = (content: { text: string } | null, created_at: string, over = {}) => ({ content, reason: '理由', previous_label: '', changed_by_name: '管理者甲', created_at, ...over })
    expect(mergeHistoryItems([
      { unkoNo: 'U2', entries: [h({ text: 'merge' }, '2026-12-08T01:00:00Z')] },
      { unkoNo: 'U3', entries: [h(null, '2026-12-08T02:00:00Z', { changed_by_name: '', reason: '（未記入）' })] },
    ])).toEqual([
      { key: 'U3/2026-12-08T02:00:00Z/0', changedAt: '12/08 11:00', changedBy: '—', unkoNo: 'U3', action: '分けた', reason: '' },
      { key: 'U2/2026-12-08T01:00:00Z/1', changedAt: '12/08 10:00', changedBy: '管理者甲', unkoNo: 'U2', action: 'まとめた', reason: '理由' },
    ])
  })
})
