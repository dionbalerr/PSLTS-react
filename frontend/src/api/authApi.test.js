import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getCsrfToken, getSession } from './authApi'


describe('authApi response handling', () =>
{
  beforeEach(() =>
  {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('converts an empty response into a usable authentication error', async () =>
  {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => { throw new SyntaxError('JSON.parse: unexpected end of data') },
    })

    await expect(getSession()).rejects.toMatchObject({
      code: 'invalid_response',
      message: 'An error occurred. Please try again later.',
    })
  })

  it('converts network failures into a usable authentication error', async () =>
  {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(getSession()).rejects.toMatchObject({
      code: 'network_error',
      message: 'An error occurred. Please try again later.',
    })
  })

  it('shares concurrent CSRF requests', async () =>
  {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ csrf_token: 'csrf-token' }),
    })

    await Promise.all([getCsrfToken(), getCsrfToken()])

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('expires the session on an empty 401 response', async () =>
  {
    const dispatchEvent = vi.fn()
    vi.stubGlobal('window', { dispatchEvent })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      status: 401,
      json: async () => { throw new SyntaxError('Empty response') },
    }))

    await expect(getSession()).rejects.toMatchObject({ status: 401 })
    expect(dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'auth:expired' }))
  })
})
