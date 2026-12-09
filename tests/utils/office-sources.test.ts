import { describe, it, expect } from 'vitest'
import {
  UNSET,
  buildSourceTables,
  describeSaveFailure,
  planSave,
  unsetCountLabel,
  type OfficeSources,
} from '~/utils/office-sources'

function res(over: Partial<OfficeSources> = {}): OfficeSources {
  return {
    offices: [
      { id: 'o1', name: '本社', company_name: '大石運輸倉庫' },
      { id: 'o2', name: '旭川' },
    ],
    ichiban_depts: [{ code: '10', name: '第一部' }, { code: '20', name: '第二部' }],
    dtako_offices: [{ code: '3', name: '本社営業所' }],
    sources: [
      { source: 'ichiban_dept', code: '10', office_id: 'o1' },
      { source: 'dtako_office', code: '3', office_id: 'o2' },
    ],
    ichiban_ok: true,
    ...over,
  }
}

describe('buildSourceTables', () => {
  it('選択肢は「(未設定)」+ 営業所 (「会社名 営業所名」、会社名が無ければ営業所名)', () => {
    expect(buildSourceTables(res()).options).toEqual([
      { label: '(未設定)', value: UNSET },
      { label: '大石運輸倉庫 本社', value: 'o1' },
      { label: '旭川', value: 'o2' },
    ])
  })

  it('一番星の部門・デジタコの営業所に今の登録を載せる (無ければ未設定)', () => {
    const t = buildSourceTables(res())
    expect(t.ichiban).toEqual([
      { key: 'ichiban_dept/10', source: 'ichiban_dept', code: '10', name: '第一部', officeId: 'o1' },
      { key: 'ichiban_dept/20', source: 'ichiban_dept', code: '20', name: '第二部', officeId: UNSET },
    ])
    expect(t.dtako).toEqual([
      { key: 'dtako_office/3', source: 'dtako_office', code: '3', name: '本社営業所', officeId: 'o2' },
    ])
    expect(t.ichibanOk).toBe(true)
  })

  it('同じコードでも source が違えば別の行', () => {
    const t = buildSourceTables(res({
      ichiban_depts: [{ code: '3', name: '第三部' }],
      sources: [{ source: 'dtako_office', code: '3', office_id: 'o2' }],
    }))
    expect(t.ichiban[0]!.officeId).toBe(UNSET)
    expect(t.dtako[0]!.officeId).toBe('o2')
  })

  it('一番星に届かなければ ichibanOk は false', () => {
    expect(buildSourceTables(res({ ichiban_depts: [], ichiban_ok: false })).ichibanOk).toBe(false)
  })
})

describe('unsetCountLabel', () => {
  it('営業所を選んでいない行の数', () => {
    expect(unsetCountLabel(buildSourceTables(res()).ichiban)).toBe('未登録 1 件')
  })

  it('0 件なら空', () => {
    const t = buildSourceTables(res())
    expect(unsetCountLabel(t.dtako)).toBe('')
    expect(unsetCountLabel([])).toBe('')
  })
})

describe('planSave', () => {
  it('同じなら何もしない', () => {
    expect(planSave('o1', 'o1')).toBeNull()
    expect(planSave(UNSET, UNSET)).toBeNull()
  })

  it('未設定に戻したら DELETE', () => {
    expect(planSave('o1', UNSET)).toEqual({ kind: 'delete' })
  })

  it('営業所を選んだら PUT', () => {
    expect(planSave(UNSET, 'o1')).toEqual({ kind: 'put', officeId: 'o1' })
    expect(planSave('o1', 'o2')).toEqual({ kind: 'put', officeId: 'o2' })
  })
})

describe('describeSaveFailure', () => {
  it('403 は運行管理者だけ', () => {
    expect(describeSaveFailure({ statusCode: 403 })).toBe('この操作は運行管理者だけができます')
  })

  it('それ以外は保存できなかった', () => {
    expect(describeSaveFailure({ statusCode: 500 })).toBe('保存できませんでした。もう一度選んでください')
    expect(describeSaveFailure(new Error('network'))).toBe('保存できませんでした。もう一度選んでください')
  })
})
