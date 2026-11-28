import { useState } from 'react'
import { requestPasswordReset, resetPassword } from '../api/authApi'

function PasswordResetPage()
{
  const token = new URLSearchParams(window.location.search).get('token')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event)
  {
    event.preventDefault()
    setError('')
    setMessage('')
    if (token && password !== confirmation)
    {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try
    {
      if (token)
      {
        await resetPassword(token, password)
        setMessage('Password reset. You can sign in now.')
      }
      else
      {
        await requestPasswordReset(email)
        setMessage('If the account exists, reset instructions will be sent.')
      }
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
        <h1>{token ? 'Set a new password' : 'Reset password'}</h1>
        <p className="subtitle">{token ? 'Choose a new password for your account.' : 'Enter your email to request reset instructions.'}</p>
        <form onSubmit={submit}>
          {!token && <label>Email<input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>}
          {token && <label>New password<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength="12" required /></label>}
          {token && <label>Confirm password<input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength="12" required /></label>}
          {error && <p className="form-error" role="alert">{error}</p>}
          {message && <p className="form-success" role="status">{message}</p>}
          <button className="primary-button" type="submit" disabled={submitting}>{submitting ? 'Submitting...' : token ? 'Reset password' : 'Send reset link'}</button>
          <a className="text-button auth-link" href="/">Back to sign in</a>
        </form>
      </section>
    </main>
  )
}

export default PasswordResetPage
