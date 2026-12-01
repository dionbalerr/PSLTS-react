const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'


export class DashboardApiError extends Error
{
  constructor(response, payload)
  {
    super(payload?.error?.message || 'Dashboard request failed.')
    this.name = 'DashboardApiError'
    this.status = response.status
    this.code = payload?.error?.code
  }
}


export async function getDashboard({ signal } = {})
{
  const response = await fetch(`${API_BASE_URL}/v1/dashboard`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    signal,
  })
  if (response.status === 401 && typeof window !== 'undefined')
  {
    window.dispatchEvent(new Event('auth:expired'))
  }
  let payload = {}
  try
  {
    payload = await response.json()
  }
  catch (error)
  {
    if (error.name === 'AbortError')
    {
      throw error
    }
    throw new DashboardApiError(response, {
      error: {
        code: 'invalid_response',
        message: 'Server returned an invalid response.',
      },
    })
  }
  if (!response.ok)
  {
    throw new DashboardApiError(response, payload)
  }
  return payload
}
