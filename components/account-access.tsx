'use client'

import { useState, type FormEvent } from 'react'
import type { FrameworkStore } from './use-framework'

export function AccountAccess({ mode }: { mode: FrameworkStore['mode'] }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [register, setRegister] = useState(false)
  const [notice, setNotice] = useState('')
  const signedIn = mode === 'account'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/account', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signedIn ? { action: 'signout' } : { action: register ? 'signup' : 'signin', email: fields.get('email'), password: fields.get('password') }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not change account access.')
      if (result.verifyEmail) setNotice('Check your email for a confirmation link, then sign in.')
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
      if (!response.ok) throw new Error(result.error ?? 'Could not redeem tester access.')
      form.reset()
      setNotice(result.message)
      window.dispatchEvent(new Event('visions-account'))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not redeem tester access.')
    } finally { setBusy(false) }
  }

  return <section className="panel workspace-surface">
    <h2>Account</h2>
    <form className="personal-form" onSubmit={submit}>
      {!signedIn && <>
        <label>Email <input name="email" type="email" autoComplete="username" maxLength={254} required/></label>
        <label>Password <input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 12 : undefined} maxLength={1024} required/></label>
      </>}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      <button className="primary-button" disabled={busy || mode === 'loading'}>{signedIn ? 'Sign out' : register ? 'Create account' : 'Sign in'}</button>
      {!signedIn && <button className="secondary-button" type="button" disabled={busy}
        onClick={() => { setRegister(value => !value); setError(''); setNotice('') }}>{register ? 'Back to sign in' : 'Create an account'}</button>}
    </form>
    {signedIn && <details>
      <summary>Redeem tester access</summary>
      <form className="personal-form" onSubmit={redeem}>
        <label>Tester access code <input name="code" type="password" autoComplete="off" maxLength={128} required/></label>
        <button className="primary-button" disabled={busy}>Redeem access code</button>
      </form>
    </details>}
  </section>
}
