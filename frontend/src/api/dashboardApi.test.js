import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDashboard } from './dashboardApi'


describe('dashboardApi', () =>
{
  beforeEach(() =>
  {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('requests the dashboard with credentials', async () =>
  {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ data: { counts: { drivers: 2 } } }),
    })

    const response = await getDashboard()

    expect(response.data.counts.drivers).toBe(2)
    expect(fetch).toHaveBeenCalledWith('/api/v1/dashboard', expect.objectContaining({ credentials: 'include' }))
  })

  it('returns API errors without fabricating dashboard data', async () =>
  {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: { code: 'dashboard_unavailable', message: 'Dashboard data is unavailable.' } }),
    })

    await expect(getDashboard()).rejects.toMatchObject({
      code: 'dashboard_unavailable',
      status: 503,
    })
  })

  it('preserves abort errors from response parsing', async () =>
  {
    const abortError = new DOMException('Aborted', 'AbortError')
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => { throw abortError },
    })

    await expect(getDashboard()).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('expires the session on an empty 401 response', async () =>
  {
    const dispatchEvent = vi.fn()
    vi.stubGlobal('window', { dispatchEvent })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      status: 401,
      json: async () => { throw new SyntaxError('Empty response') },
    }))

    await expect(getDashboard()).rejects.toMatchObject({ status: 401 })
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'auth:expired' }))
  })
})
