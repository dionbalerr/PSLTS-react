const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

let csrfToken = null

async function request(path, options = {})
{
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })
  const payload = await response.json()
  if (!response.ok)
  {
    if (response.status === 401 && typeof window !== 'undefined')
    {
      window.dispatchEvent(new Event('auth:expired'))
    }
    const error = new Error(payload?.error?.message || 'Authentication request failed.')
    error.code = payload?.error?.code
    error.status = response.status
    throw error
  }
  return payload
}

export async function getCsrfToken()
{
  const payload = await request('/v1/auth/csrf')
  csrfToken = payload.csrf_token
  return csrfToken
}

function csrfHeaders()
{
  return csrfToken ? { 'X-CSRF-Token': csrfToken } : {}
}

export function getMutationAuthHeaders()
{
  return csrfHeaders()
}

export async function getSession()
{
  return request('/v1/auth/session')
}

export async function login(email, password)
{
  await getCsrfToken()
  const payload = await request('/v1/auth/login', {
    method: 'POST',
    headers: csrfHeaders(),
    body: JSON.stringify({ email, password }),
  })
  csrfToken = payload.csrf_token
  return payload.user
}

export async function logout()
{
  await request('/v1/auth/logout', {
    method: 'POST',
    headers: csrfHeaders(),
  })
  csrfToken = null
}

export async function resetPassword(token, password)
{
  await getCsrfToken()
  return request('/v1/auth/reset-password', {
    method: 'POST',
    headers: csrfHeaders(),
    body: JSON.stringify({ token, password }),
  })
}

export async function requestPasswordReset(email)
{
  await getCsrfToken()
  return request('/v1/auth/reset-request', {
    method: 'POST',
    headers: csrfHeaders(),
    body: JSON.stringify({ email }),
  })
}
