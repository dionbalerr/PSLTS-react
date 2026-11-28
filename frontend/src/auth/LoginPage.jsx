import { useState } from 'react'
import { useAuth } from './AuthContext'

function LoginPage()
{
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event)
  {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try
    {
      await signIn(email, password)
    }
    catch (requestError)
    {
      setError(requestError.message)
    }
    finally
    {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark">PS</div>
        <p className="eyebrow">PSLTS</p>
        <h1>Sign in</h1>
        <p className="subtitle">Access logistics master data.</p>
        <form onSubmit={submit}>
          <label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Signing in...' : 'Sign in'}</button>
          <a className="text-button auth-link" href="/forgot-password">Forgot password?</a>
        </form>
      </section>
    </main>
  )
}

export default LoginPage
