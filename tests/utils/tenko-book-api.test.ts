import { describe, it, expect, vi } from 'vitest'
import {
  API_BASE,
  TENKO_BOOK_BASE,
  createTenkoBookApi,
  errorStatus,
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
