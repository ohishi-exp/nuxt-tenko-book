import { describe, it, expect, vi } from 'vitest'
import {
  API_BASE,
  RECORDS_PER_PAGE,
  TENKO_BOOK_BASE,
  TENKO_RECORDS_URL,
  createAuthedFetcher,
  createTenkoBookApi,
  errorStatus,
  type AuthedFetcherDeps,
  type Fetcher,
} from '~/utils/tenko-book-api'

function fakeFetcher(result: unknown) {
  const calls: { url: string, options: unknown }[] = []
  const fetcher = vi.fn(async (url: string, options?: unknown) => {
    calls.push({ url, options })
    return result
  }) as unknown as Fetcher
  return { fetcher, calls }
}

describe('URL', () => {
  it('base は /api/proxy/api/tenko-book', () => {
    expect(API_BASE).toBe('/api/proxy/api')
    expect(TENKO_BOOK_BASE).toBe('/api/proxy/api/tenko-book')
  })
})

describe('createTenkoBookApi', () => {
  it('health は /health を叩いて応答を返す', async () => {
    const { fetcher, calls } = fakeFetcher({ ok: true })
    await expect(createTenkoBookApi(fetcher).health()).resolves.toEqual({ ok: true })
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/health', options: undefined }])
  })

  it('me は /me を叩いて tenant_id と email を返す', async () => {
    const me = { tenant_id: 't1', email: 'a@example.com' }
    const { fetcher, calls } = fakeFetcher(me)
    await expect(createTenkoBookApi(fetcher).me()).resolves.toEqual(me)
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/me', options: undefined }])
  })
})

describe('errorStatus', () => {
  it('status を先に、無ければ statusCode を読む', () => {
    expect(errorStatus({ status: 401, statusCode: 500 })).toBe(401)
    expect(errorStatus({ statusCode: 403 })).toBe(403)
  })

  it('object でなければ・status が無ければ undefined', () => {
    expect(errorStatus(null)).toBeUndefined()
    expect(errorStatus('x')).toBeUndefined()
    expect(errorStatus({})).toBeUndefined()
  })
})

describe('createAuthedFetcher', () => {
  function deps(over: Partial<AuthedFetcherDeps> = {}) {
    const d = {
      token: vi.fn(() => null as string | null),
      clearAuth: vi.fn(),
      toLogin: vi.fn(async () => undefined),
      request: vi.fn(async () => ({ ok: true }) as unknown),
      ...over,
    }
    return d
  }

  it('token があれば Bearer を載せ、既定は GET', async () => {
    const d = deps({ token: vi.fn(() => 'jwt') })
    await expect(createAuthedFetcher(d)('/u')).resolves.toEqual({ ok: true })
    expect(d.request).toHaveBeenCalledWith('/u', {
      method: 'GET',
      body: undefined,
      query: undefined,
      headers: { Authorization: 'Bearer jwt' },
    })
  })

  it('token が無ければ Authorization を付けず、渡した method / body / query / headers をそのまま渡す', async () => {
    const d = deps()
    await createAuthedFetcher(d)('/u', { method: 'POST', body: { a: 1 }, query: { q: 'x' }, headers: { 'X-A': 'b' } })
    expect(d.request).toHaveBeenCalledWith('/u', {
      method: 'POST',
      body: { a: 1 },
      query: { q: 'x' },
      headers: { 'X-A': 'b' },
    })
  })

  it('401 なら認証状態を捨てて /login へ戻し、エラーは投げ直す', async () => {
    const err = { statusCode: 401 }
    const d = deps({ request: vi.fn(async () => { throw err }) })
    await expect(createAuthedFetcher(d)('/u')).rejects.toBe(err)
    expect(d.clearAuth).toHaveBeenCalledOnce()
    expect(d.toLogin).toHaveBeenCalledOnce()
  })

  it('401 以外は /login へ戻さずに投げ直す', async () => {
    const err = { statusCode: 500 }
    const d = deps({ request: vi.fn(async () => { throw err }) })
    await expect(createAuthedFetcher(d)('/u')).rejects.toBe(err)
    expect(d.clearAuth).not.toHaveBeenCalled()
    expect(d.toLogin).not.toHaveBeenCalled()
  })
})

describe('dayRecords', () => {
  function pagedFetcher(pages: { records: { id: string }[], total: number }[]) {
    const calls: { url: string, options: unknown }[] = []
    const fetcher = vi.fn(async (url: string, options?: unknown) => {
      calls.push({ url, options })
      const p = pages[calls.length - 1]!
      return { ...p, page: calls.length, per_page: RECORDS_PER_PAGE }
    }) as unknown as Fetcher
    return { fetcher, calls }
  }
  const range = { date_from: '2026-12-06T15:00:00.000Z', date_to: '2026-12-07T14:59:59.999Z' }

  it('JST の 1 日を日時の形で渡し、1 ページで揃えば 1 回だけ叩く', async () => {
    const { fetcher, calls } = pagedFetcher([{ records: [{ id: 'a' }], total: 1 }])
    await expect(createTenkoBookApi(fetcher).dayRecords('2026-12-07')).resolves.toEqual([{ id: 'a' }])
    expect(TENKO_RECORDS_URL).toBe('/api/proxy/api/tenko/records')
    expect(calls).toEqual([{ url: TENKO_RECORDS_URL, options: { query: { ...range, page: 1, per_page: 100 } } }])
  })

  it('total に届くまでページを回す', async () => {
    const { fetcher, calls } = pagedFetcher([
      { records: [{ id: 'a' }, { id: 'b' }], total: 3 },
      { records: [{ id: 'c' }], total: 3 },
    ])
    await expect(createTenkoBookApi(fetcher).dayRecords('2026-12-07')).resolves.toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
    expect(calls.map(c => (c.options as { query: { page: number } }).query.page)).toEqual([1, 2])
  })

  it('total に届かなくても空のページが来たら止める (途中で件数が減った等)', async () => {
    const { fetcher, calls } = pagedFetcher([
      { records: [{ id: 'a' }], total: 5 },
      { records: [], total: 5 },
    ])
    await expect(createTenkoBookApi(fetcher).dayRecords('2026-12-07')).resolves.toEqual([{ id: 'a' }])
    expect(calls).toHaveLength(2)
  })
})
