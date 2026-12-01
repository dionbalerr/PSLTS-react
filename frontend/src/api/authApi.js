const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api'

let csrfToken = null
let csrfRequest = null

async function request(path, options = {})
{
  let response
  try
  {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    })
  }
  catch (networkError)
  {
    if (networkError.name === 'AbortError')
    {
      throw networkError
    }
    const error = new Error('An error occurred. Please try again later.')
    error.code = 'network_error'
    throw error
  }
  if (response.status === 401 && typeof window !== 'undefined')
  {
    window.dispatchEvent(new Event('auth:expired'))
  }
  let payload = {}
  try
  {
    payload = await response.json()
  }
  catch (parseError)
  {
    if (parseError.name === 'AbortError')
    {
      throw parseError
    }
    const error = new Error('An error occurred. Please try again later.')
    error.code = 'invalid_response'
    error.status = response.status
    throw error
  }
  if (!response.ok)
  {
    const error = new Error(payload?.error?.message || 'Authentication request failed.')
    error.code = payload?.error?.code
    error.status = response.status
    throw error
  }
  return payload
}

export async function getCsrfToken()
{
  if (csrfRequest)
  {
    return csrfRequest
  }
  csrfRequest = request('/v1/auth/csrf')
    .then((payload) =>
      {
        csrfToken = payload.csrf_token
        return csrfToken
      })
    .finally(() =>
      {
        csrfRequest = null
      })
  return csrfRequest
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
