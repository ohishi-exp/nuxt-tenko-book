import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockToken = { value: null as string | null }
const clearAuth = vi.fn()

vi.mock('@ippoan/auth-client', () => ({
  useAuth: () => ({ token: mockToken, clearAuth }),
}))

vi.mock('#app/composables/router', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>()
  return {
    ...actual,
    navigateTo: vi.fn(async () => undefined),
  }
})

import { useTenkoBookApi } from '~/composables/useTenkoBookApi'
import { navigateTo } from '#app/composables/router'

const navigateToMock = vi.mocked(navigateTo)
const fetchMock = vi.fn()
vi.stubGlobal('$fetch', fetchMock)

describe('useTenkoBookApi', () => {
  beforeEach(() => {
    mockToken.value = null
    clearAuth.mockClear()
    navigateToMock.mockClear()
    fetchMock.mockReset()
  })

  it('token があれば Bearer を載せて GET する', async () => {
    mockToken.value = 'jwt'
    fetchMock.mockResolvedValue({ tenant_id: 't1', email: 'a@example.com' })
    await expect(useTenkoBookApi().me()).resolves.toEqual({ tenant_id: 't1', email: 'a@example.com' })
    expect(fetchMock).toHaveBeenCalledWith('/api/proxy/api/tenko-book/me', {
      method: 'GET',
      body: undefined,
      query: undefined,
      headers: { Authorization: 'Bearer jwt' },
    })
  })

  it('token が無ければ Authorization を付けない', async () => {
    fetchMock.mockResolvedValue({ ok: true })
    await useTenkoBookApi().health()
    expect(fetchMock.mock.calls[0]![1].headers).toEqual({})
  })

  it('401 なら認証状態を捨てて /login へ戻し、エラーは投げ直す', async () => {
    const err = { statusCode: 401 }
    fetchMock.mockRejectedValue(err)
    await expect(useTenkoBookApi().me()).rejects.toBe(err)
    expect(clearAuth).toHaveBeenCalledOnce()
    expect(navigateToMock).toHaveBeenCalledWith('/login')
  })

  it('401 以外は /login へ戻さずに投げ直す', async () => {
    const err = { statusCode: 500 }
    fetchMock.mockRejectedValue(err)
    await expect(useTenkoBookApi().me()).rejects.toBe(err)
    expect(clearAuth).not.toHaveBeenCalled()
    expect(navigateToMock).not.toHaveBeenCalled()
  })
})
