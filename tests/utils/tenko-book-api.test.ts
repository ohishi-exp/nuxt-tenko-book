import { describe, it, expect, vi } from 'vitest'
import {
  API_BASE,
  MAIL_GROUP,
  MAIL_RECIPIENTS_BASE,
  TENKO_BOOK_BASE,
  createAuthedFetcher,
  createTenkoBookApi,
  errorStatus,
  isNotManagerError,
  officeSourceUrl,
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

describe('isNotManagerError', () => {
  it('403 で error が not_manager のときだけ', () => {
    expect(isNotManagerError({ status: 403, data: { error: 'not_manager' } })).toBe(true)
    expect(isNotManagerError({ statusCode: 403, data: { error: 'not_manager' } })).toBe(true)
    expect(isNotManagerError({ status: 403, data: { error: 'forbidden' } })).toBe(false)
    expect(isNotManagerError({ status: 403 })).toBe(false)
    expect(isNotManagerError({ status: 400, data: { error: 'not_manager' } })).toBe(false)
    expect(isNotManagerError(null)).toBe(false)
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

  it('403 not_manager なら onNotManager を呼んで投げ直す (/login へは戻さない)', async () => {
    const err = { status: 403, data: { error: 'not_manager' } }
    const onNotManager = vi.fn()
    const d = deps({ request: vi.fn(async () => { throw err }), onNotManager })
    await expect(createAuthedFetcher(d)('/u')).rejects.toBe(err)
    expect(onNotManager).toHaveBeenCalledOnce()
    expect(d.toLogin).not.toHaveBeenCalled()
  })

  it('403 not_manager で onNotManager が無くても投げ直す', async () => {
    const err = { status: 403, data: { error: 'not_manager' } }
    const d = deps({ request: vi.fn(async () => { throw err }) })
    await expect(createAuthedFetcher(d)('/u')).rejects.toBe(err)
  })

  it('ほかの 403 では onNotManager を呼ばない', async () => {
    const err = { status: 403, data: { error: 'forbidden' } }
    const onNotManager = vi.fn()
    const d = deps({ request: vi.fn(async () => { throw err }), onNotManager })
    await expect(createAuthedFetcher(d)('/u')).rejects.toBe(err)
    expect(onNotManager).not.toHaveBeenCalled()
  })

  it('401 以外は /login へ戻さずに投げ直す', async () => {
    const err = { statusCode: 500 }
    const d = deps({ request: vi.fn(async () => { throw err }) })
    await expect(createAuthedFetcher(d)('/u')).rejects.toBe(err)
    expect(d.clearAuth).not.toHaveBeenCalled()
    expect(d.toLogin).not.toHaveBeenCalled()
  })
})

describe('vehicle-book / office-sources', () => {
  it('vehicleBook は /vehicle-book に date を query で渡す', async () => {
    const book = { date: '2026-12-07', offices: [], unassigned: [], unplaced_vehicle_count: 0, ichiban: { ok: true, truncated: false } }
    const { fetcher, calls } = fakeFetcher(book)
    await expect(createTenkoBookApi(fetcher).vehicleBook('2026-12-07')).resolves.toEqual(book)
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/vehicle-book', options: { query: { date: '2026-12-07' } } }])
  })

  it('officeSources は /office-sources を叩く', async () => {
    const res = { offices: [], ichiban_depts: [], dtako_offices: [], sources: [], ichiban_ok: true }
    const { fetcher, calls } = fakeFetcher(res)
    await expect(createTenkoBookApi(fetcher).officeSources()).resolves.toEqual(res)
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/office-sources', options: undefined }])
  })

  it('putOfficeSource は PUT で office_id を送る', async () => {
    const { fetcher, calls } = fakeFetcher(null)
    await expect(createTenkoBookApi(fetcher).putOfficeSource('ichiban_dept', '10', 'o1')).resolves.toBeUndefined()
    expect(calls).toEqual([{
      url: '/api/proxy/api/tenko-book/office-sources/ichiban_dept/10',
      options: { method: 'PUT', body: { office_id: 'o1' } },
    }])
  })

  it('deleteOfficeSource は DELETE', async () => {
    const { fetcher, calls } = fakeFetcher(null)
    await expect(createTenkoBookApi(fetcher).deleteOfficeSource('dtako_office', '3')).resolves.toBeUndefined()
    expect(calls).toEqual([{
      url: '/api/proxy/api/tenko-book/office-sources/dtako_office/3',
      options: { method: 'DELETE' },
    }])
  })

  it('postTenkoLink は /tenko-links に POST', async () => {
    const { fetcher, calls } = fakeFetcher({})
    const body = {
      work_date: '2026-12-07',
      unko_no: 'U1',
      employee_id: 'e1',
      kind: 'pre' as const,
      tenko_record_id: 't1',
      reason: '乗り換え',
      previous_label: '空欄',
      changed_by_name: '本田',
    }
    await expect(createTenkoBookApi(fetcher).postTenkoLink(body)).resolves.toBeUndefined()
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/tenko-links', options: { method: 'POST', body } }])
  })

  it('tenkoLinks は日付・運行NO・乗務員で /tenko-links を叩き links を返す', async () => {
    const links = [{ kind: 'pre' }]
    const { fetcher, calls } = fakeFetcher({ links })
    await expect(createTenkoBookApi(fetcher).tenkoLinks('2026-12-07', 'U1', 'e1')).resolves.toEqual(links)
    expect(calls).toEqual([{
      url: '/api/proxy/api/tenko-book/tenko-links',
      options: { query: { date: '2026-12-07', unko_no: 'U1', employee_id: 'e1' } },
    }])
  })

  it('postTenkoLocation は /tenko-locations に POST', async () => {
    const { fetcher, calls } = fakeFetcher({})
    const body = { tenko_record_id: 't1', office_id: 'o1', reason: '端末', previous_label: '空欄', changed_by_name: '本田' }
    await expect(createTenkoBookApi(fetcher).postTenkoLocation(body)).resolves.toBeUndefined()
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/tenko-locations', options: { method: 'POST', body } }])
  })

  it('postTenkoLocationsBulk は /tenko-locations/bulk に POST して件数を返す', async () => {
    const res = { registered: 2, skipped_ambiguous: 1 }
    const { fetcher, calls } = fakeFetcher(res)
    const body = { date: '2026-12-07', reason: '端末', changed_by_name: '本田' }
    await expect(createTenkoBookApi(fetcher).postTenkoLocationsBulk(body)).resolves.toEqual(res)
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/tenko-locations/bulk', options: { method: 'POST', body } }])
  })

  it('tenkoLocations は点呼の ID で /tenko-locations を叩き locations を返す', async () => {
    const locations = [{ office_id: 'o1' }]
    const { fetcher, calls } = fakeFetcher({ locations })
    await expect(createTenkoBookApi(fetcher).tenkoLocations('t1')).resolves.toEqual(locations)
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/tenko-locations', options: { query: { tenko_record_id: 't1' } } }])
  })

  it('postEntry は /entries に POST', async () => {
    const { fetcher, calls } = fakeFetcher({})
    const body = {
      work_date: '2026-12-07',
      row_key: 'U1',
      slot: 'crew' as const,
      entry_key: '',
      content: { name: '佐藤' },
      reason: '交代',
      previous_label: '山田',
      changed_by_name: '本田',
    }
    await expect(createTenkoBookApi(fetcher).postEntry(body)).resolves.toBeUndefined()
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/entries', options: { method: 'POST', body } }])
  })

  it('entries は日付・行・欄 (中間だけ鍵も) で /entries を叩き entries を返す', async () => {
    const entries = [{ content: null }]
    const { fetcher, calls } = fakeFetcher({ entries })
    const api = createTenkoBookApi(fetcher)
    await expect(api.entries('2026-12-07', 'U1', 'pre', '')).resolves.toEqual(entries)
    await api.entries('2026-12-07', 'vehicle:7', 'mid', 'm1')
    expect(calls).toEqual([
      { url: '/api/proxy/api/tenko-book/entries', options: { query: { date: '2026-12-07', row_key: 'U1', slot: 'pre' } } },
      { url: '/api/proxy/api/tenko-book/entries', options: { query: { date: '2026-12-07', row_key: 'vehicle:7', slot: 'mid', entry_key: 'm1' } } },
    ])
  })

  it('officeSourceUrl はコードを path 用に encode する', () => {
    expect(officeSourceUrl('dtako_office', 'a/b c')).toBe('/api/proxy/api/tenko-book/office-sources/dtako_office/a%2Fb%20c')
  })
})

describe('メールの見本と宛先', () => {
  it('mailPreview は日付で /mail-preview を叩いて件名と HTML を返す', async () => {
    const preview = { subject: '件名', html: '<p>x</p>' }
    const { fetcher, calls } = fakeFetcher(preview)
    await expect(createTenkoBookApi(fetcher).mailPreview('2026-12-08')).resolves.toEqual(preview)
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/mail-preview', options: { query: { date: '2026-12-08' } } }])
  })

  it('mailSend は日付で /mail-send に POST して送れた人数を返す', async () => {
    const res = { sent: 2, failed: 1 }
    const { fetcher, calls } = fakeFetcher(res)
    await expect(createTenkoBookApi(fetcher).mailSend('2026-12-08')).resolves.toEqual(res)
    expect(calls).toEqual([{ url: '/api/proxy/api/tenko-book/mail-send', options: { method: 'POST', query: { date: '2026-12-08' } } }])
  })

  it('mailRecipients は notify の alert-mail を group=tenko-book で叩く', async () => {
    const res = { group_exists: true, recipients: [] }
    const { fetcher, calls } = fakeFetcher(res)
    expect(MAIL_RECIPIENTS_BASE).toBe('/api/proxy/api/notify/alert-mail')
    expect(MAIL_GROUP).toBe('tenko-book')
    await expect(createTenkoBookApi(fetcher).mailRecipients()).resolves.toEqual(res)
    expect(calls).toEqual([{ url: '/api/proxy/api/notify/alert-mail', options: { query: { group: 'tenko-book' } } }])
  })

  it('postMailRecipient は名前とメールを POST して 1 件を返す', async () => {
    const one = { id: 'r1', name: '本多', email: 'a@b.jp', member: true, enabled: true }
    const { fetcher, calls } = fakeFetcher(one)
    await expect(createTenkoBookApi(fetcher).postMailRecipient({ name: '本多', email: 'a@b.jp' })).resolves.toEqual(one)
    expect(calls).toEqual([{
      url: '/api/proxy/api/notify/alert-mail',
      options: { method: 'POST', body: { name: '本多', email: 'a@b.jp' }, query: { group: 'tenko-book' } },
    }])
  })

  it('putMailRecipientMember は宛先の id を encode して member を PUT する', async () => {
    const { fetcher, calls } = fakeFetcher(undefined)
    await expect(createTenkoBookApi(fetcher).putMailRecipientMember('a/b', false)).resolves.toBeUndefined()
    expect(calls).toEqual([{
      url: '/api/proxy/api/notify/alert-mail/a%2Fb',
      options: { method: 'PUT', body: { member: false }, query: { group: 'tenko-book' } },
    }])
  })
})
