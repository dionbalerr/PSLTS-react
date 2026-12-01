import { beforeEach, expect, test, vi } from 'vitest'
import { createRecord, deleteRecord, listRecords, restoreRecord, updateRecord } from './masterDataApi'


beforeEach(() =>
  {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })


test('listRecords maps every master-data resource to its API path', async () =>
  {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: [], pagination: { total: 0, total_pages: 0 } }),
    })
    vi.stubGlobal('fetch', fetchMock)

    for (const resource of ['drivers', 'deliverySites', 'suppliers', 'clients'])
    {
      await listRecords(resource)
    }

    expect(fetchMock.mock.calls.map(([url]) => new URL(url, 'http://localhost').pathname)).toEqual([
      '/api/v1/drivers',
      '/api/v1/delivery-sites',
      '/api/v1/suppliers',
      '/api/v1/clients',
    ])
  })


test('createRecord filters metadata from non-Drivers payloads', async () =>
  {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { CLIENT_NO: 'CLI-001' } }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await createRecord('clients', { CLIENT_NO: 'CLI-001', NAME_CO: 'Client', deleted: false })

    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ CLIENT_NO: 'CLI-001', NAME_CO: 'Client' }))
  })


test('mutation helpers use resource paths and methods', async () =>
  {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: {} }),
    })
    vi.stubGlobal('fetch', fetchMock)

    await updateRecord('deliverySites', 'SITE-001', { SITE_NO: 'SITE-001', ORIGINATE: 'A', deleted: false })
    await deleteRecord('suppliers', 'SUP-001')
    await restoreRecord('clients', 'CLI-001')

    expect(fetchMock.mock.calls.map(([url, options]) => [
      new URL(url, 'http://localhost').pathname,
      options.method,
    ])).toEqual([
      ['/api/v1/delivery-sites/SITE-001', 'PATCH'],
      ['/api/v1/suppliers/SUP-001', 'DELETE'],
      ['/api/v1/clients/CLI-001/restore', 'POST'],
    ])
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ SITE_NO: 'SITE-001', ORIGINATE: 'A' })
    expect(fetchMock.mock.calls[1][1].body).toBeUndefined()
    expect(fetchMock.mock.calls[2][1].body).toBeUndefined()
  })


test('mutation retries once after a stale CSRF token', async () =>
  {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ error: { code: 'csrf_failed', message: 'CSRF validation failed.' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ csrf_token: 'refreshed-token' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: {} }),
      })
    vi.stubGlobal('fetch', fetchMock)

    await updateRecord('drivers', 'DRV-001', { DRIVER_NO: 'DRV-001', NAME: 'Updated' })

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/csrf')
    expect(fetchMock.mock.calls[2][1].method).toBe('PATCH')
  })


test('staggered CSRF failures reuse the refreshed token', async () =>
  {
    let releaseSecondFailure
    const secondFailure = new Promise((resolve) =>
      {
        releaseSecondFailure = resolve
      })
    let mutationCount = 0
    const fetchMock = vi.fn((url) =>
      {
        if (url === '/api/v1/auth/csrf')
        {
          return Promise.resolve({ ok: true, status: 200, json: async () => ({ csrf_token: 'new-token' }) })
        }
        mutationCount += 1
        if (mutationCount === 1)
        {
          return Promise.resolve({ ok: false, status: 403, json: async () => ({ error: { code: 'csrf_failed' } }) })
        }
        if (mutationCount === 2)
        {
          return Promise.resolve({ ok: false, status: 403, json: async () => secondFailure })
        }
        return Promise.resolve({ ok: true, status: 200, json: async () => ({ data: {} }) })
      })
    vi.stubGlobal('fetch', fetchMock)

    const first = updateRecord('drivers', 'DRV-001', { NAME: 'First' })
    const second = updateRecord('drivers', 'DRV-002', { NAME: 'Second' })
    await first
    releaseSecondFailure({ error: { code: 'csrf_failed' } })
    await second

    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/v1/auth/csrf')).toHaveLength(1)
    expect(fetchMock.mock.calls.at(-1)[1].headers['X-CSRF-Token']).toBe('new-token')
  })


test('empty 401 response expires the session', async () =>
  {
    const dispatchEvent = vi.fn()
    vi.stubGlobal('window', { dispatchEvent })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      status: 401,
      json: async () => { throw new SyntaxError('Empty response') },
    }))

    await expect(listRecords('drivers')).rejects.toMatchObject({ status: 401 })
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'auth:expired' }))
  })


test('listRecords uses a generic error for an invalid server response', async () =>
  {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      status: 500,
      json: async () => { throw new SyntaxError('Unexpected end of JSON input') },
    }))

    await expect(listRecords('drivers')).rejects.toMatchObject({
      code: 'invalid_response',
      status: 500,
      message: 'An error occurred. Please try again later.',
    })
  })


test('listRecords uses a generic error when the server cannot be reached', async () =>
  {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(listRecords('drivers')).rejects.toMatchObject({
      code: 'network_error',
      status: 0,
      message: 'An error occurred. Please try again later.',
    })
  })
