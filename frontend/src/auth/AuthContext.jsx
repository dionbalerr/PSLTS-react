import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { getCsrfToken, getSession, login, logout } from '../api/authApi'

const AuthContext = createContext(null)

export function AuthProvider({ children })
{
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() =>
    {
      getSession()
        .then(async (payload) =>
          {
            if (payload.user)
            {
              await getCsrfToken()
            }
            setUser(payload.user)
          })
        .catch(() => setUser(null))
        .finally(() => setLoading(false))
    }, [])

  useEffect(() =>
    {
      function handleExpired()
      {
        setUser(null)
      }
      window.addEventListener('auth:expired', handleExpired)
      return () => window.removeEventListener('auth:expired', handleExpired)
    }, [])

  const value = useMemo(() => ({
    user,
    loading,
    signIn: async (email, password) =>
      {
        const nextUser = await login(email, password)
        setUser(nextUser)
      },
    signOut: async () =>
      {
        try
        {
          await logout()
          setUser(null)
        }
        catch (error)
        {
          if (error.status === 401)
          {
            setUser(null)
          }
          throw error
        }
      },
  }), [loading, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth()
{
  return useContext(AuthContext)
}
