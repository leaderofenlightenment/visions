'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'

export function PasswordForm({ email, userId }: { email: string; userId: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const password = fields.get('password')
    if (password !== fields.get('repeat')) return setError('Passwords do not match.')
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/account', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'password', userId, password }),
      })
      const result = await response.json()
      if (response.ok && result.updated) return window.location.replace('/?auth=updated#account')
      setError(result.error ?? 'Could not save your password.')
    } catch {
      setError('Check your connection and try again.')
    }
    setBusy(false)
  }
  return <form method="post" className="personal-form" onSubmit={save}>
    <label>Email<input name="email" type="email" autoComplete="username" value={email} readOnly/></label>
    <label>New password (12 characters minimum)<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={1024}/></label>
    <label>Confirm new password<input name="repeat" type="password" autoComplete="new-password" required minLength={12} maxLength={1024}/></label>
    {error && <p role="alert">{error}</p>}
    <button className="primary-button" disabled={busy}>Save new password</button>
    <Link href="/#account">Back to account</Link>
  </form>
}
