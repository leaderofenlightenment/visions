'use client'

import { useEffect, useState, type FormEvent } from 'react'
import type { FrameworkStore } from './use-framework'

export function AccountAccess({ mode }: { mode: FrameworkStore['mode'] }) {
  const [busy, setBusy] = useState(false)
  const [feedback] = useState(() => typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('auth'))
  const [error, setError] = useState(feedback === 'reset-error'
    ? 'This reset link is invalid or expired. Request another and open the latest email in the same browser.'
    : feedback === 'confirm-error' ? 'Confirmation could not be completed. Try signing in or resend the link and open it in this browser.' : '')
  const [action, setAction] = useState<'signin' | 'signup' | 'recover' | 'resend'>(feedback === 'reset-error' ? 'recover' : 'signin')
  const register = action === 'signup'
  const emailOnly = action === 'recover' || action === 'resend'
  const [notice, setNotice] = useState(feedback === 'confirmed' ? 'Email confirmed.' : feedback === 'updated' ? 'Password updated.' : '')
  const signedIn = mode === 'account'

  useEffect(() => {
    if (!feedback) return
    const url = new URL(window.location.href)
    url.searchParams.delete('auth')
    window.history.replaceState(window.history.state, '', url)
  }, [feedback])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/account', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signedIn ? { action: 'signout' } : { action, ...(register ? { terms: 'v1' } : {}), email: fields.get('email'), password: emailOnly ? undefined : fields.get('password') }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not change account access.')
      if (result.requested) {
        setNotice(action === 'recover'
          ? 'If the account exists, check your email for a reset link. Open it in this browser.'
          : 'If confirmation is needed, check your email and open the latest link in this browser.')
        return
      }
      if (result.verifyEmail) setAction('signin')
      if (result.verifyEmail) setNotice('Check your email for a confirmation link, and open it in this browser.')
      window.dispatchEvent(new Event('visions-account'))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not change account access.')
    } finally { setBusy(false) }
  }

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const code = new FormData(form).get('code')
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/account', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'redeem-tester', code }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not apply the referral code.')
      form.reset()
      setNotice(result.message)
      window.dispatchEvent(new Event('visions-account'))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not apply the referral code.')
    } finally { setBusy(false) }
  }

  return <section className="panel workspace-surface">
    <h2>Account</h2>
    <form className="personal-form" method="post" autoComplete="on" onSubmit={submit}>
      {!signedIn && <>
        <label>Email <input name="email" type="email" autoComplete="username" maxLength={254} required/></label>
        {!emailOnly && <label>{register ? 'Password (12 characters minimum)' : 'Password'} <input key={action} name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : undefined} maxLength={1024} required/></label>}
      </>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {!signedIn && register && <label><input type="checkbox" required/> I am at least 18 and accept the <a href="/legal#terms" target="_blank" rel="noreferrer">terms</a>. I have read the <a href="/legal#privacy" target="_blank" rel="noreferrer">privacy notice</a>.</label>}
      <button className="primary-button" disabled={busy || mode === 'loading'}>{signedIn ? 'Sign out' : register ? 'Create account' : action === 'recover' ? 'Send reset link' : action === 'resend' ? 'Send confirmation link' : 'Sign in'}</button>
      {!signedIn && ([
        ['signin', 'Back to sign in'], ['recover', 'Forgot password?'],
        ['resend', 'Resend confirmation email'], ['signup', 'Create an account'],
      ] as const).map(([target, label]) => target !== action && (action === 'signin' || target === 'signin') &&
        <button key={target} className="secondary-button" type="button" disabled={busy}
          onClick={() => { setAction(target); setError(''); setNotice('') }}>{label}</button>)}
    </form>
    {signedIn && <details>
      <summary>Referral code</summary>
      <form className="personal-form" onSubmit={redeem}>
        <label>Enter referral code <input name="code" type="password" autoComplete="off" maxLength={128} required/></label>
        <button className="primary-button" disabled={busy}>Apply code</button>
      </form>
    </details>}
  </section>
}
