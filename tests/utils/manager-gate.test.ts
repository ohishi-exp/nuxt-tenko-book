import { describe, it, expect } from 'vitest'
import { LOGOUT_HINT, NOT_MANAGER_DENIAL, NOT_MANAGER_TITLE, managerDenial } from '~/utils/manager-gate'

const base = { tenant_id: 't1', email: 'a@example.com' }

describe('managerDenial', () => {
  it('allowed が true なら開ける (null)', () => {
    expect(managerDenial({ ...base, allowed: true, employee: { name: '花田 和夫', role: ['manager'] } })).toBeNull()
  })

  it('allowed が無い古い worker は開けるとみなす', () => {
    expect(managerDenial(base)).toBeNull()
  })

  it('社員に結び付いていなければ、いまのログインとログアウトの案内', () => {
    expect(managerDenial({ ...base, allowed: false, employee: null })).toEqual({
      title: '点呼簿を開けるのは運行管理者だけです',
      detail: 'LINE WORKS でログインし、社員に結び付いている運行管理者だけが開けます (いまのログイン: a@example.com)',
      showLogout: true,
    })
    expect(managerDenial({ ...base, allowed: false })?.showLogout).toBe(true)
  })

  it('結び付いた社員に manager / admin が無ければ氏名で', () => {
    expect(managerDenial({ ...base, allowed: false, employee: { name: '花田 和夫', role: ['driver'] } })).toEqual({
      title: NOT_MANAGER_TITLE,
      detail: '花田 和夫さんには運行管理者の権限がありません',
      showLogout: false,
    })
  })
})

describe('NOT_MANAGER_DENIAL', () => {
  it('/me より先に 403 not_manager が来たときも同じ見出しでログアウトの案内付き', () => {
    expect(NOT_MANAGER_DENIAL.title).toBe(NOT_MANAGER_TITLE)
    expect(NOT_MANAGER_DENIAL.showLogout).toBe(true)
    expect(LOGOUT_HINT).toContain('LINE WORKS')
  })
})
