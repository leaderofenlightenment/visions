'use client'

import { useState, useSyncExternalStore } from 'react'
import { geminiKeyPattern } from '@/lib/ai/hybrid'

const storageKey = 'visions.gemini.byok'
const changeEvent = 'visions-gemini-key'
const empty = () => ''
function read() {
  try { return sessionStorage.getItem(storageKey) ?? '' } catch { return '' }
}
function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify)
  return () => window.removeEventListener(changeEvent, notify)
}

export function clearGeminiConnection() {
  try { sessionStorage.removeItem(storageKey) } catch {}
  window.dispatchEvent(new Event(changeEvent))
}

export function useGeminiConnection() {
  return useSyncExternalStore(subscribe, read, empty)
}

export function GeminiConnection({ upgrade }: { upgrade?: string }) {
  const key = useGeminiConnection()
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')
  function update(value: string) {
    if (value && !geminiKeyPattern.test(value)) { setStatus('Enter a Gemini API key.'); return }
    try {
      if (value) sessionStorage.setItem(storageKey, value)
      else sessionStorage.removeItem(storageKey)
      window.dispatchEvent(new Event(changeEvent))
      setDraft('')
      setStatus(value ? 'Gemini key connected for this tab.' : 'Gemini key removed.')
    } catch { setStatus('This browser has blocked session storage.') }
  }
  return <section className="panel agent-key">
    <h3>Your Gemini access</h3>
    <p className="muted">Connect a key for Nexus and Writing. Requests using it count against your Google account.</p>
    {key ? <button type="button" className="secondary-button" onClick={() => update('')}>Remove Gemini key</button>
      : <form className="agent-form" onSubmit={event => { event.preventDefault(); update(draft.trim()) }}>
        <label>Gemini API key<input type="password" value={draft} autoComplete="off" spellCheck={false} maxLength={39}
          onChange={event => setDraft(event.target.value)}/></label>
        <button className="secondary-button" disabled={!draft.trim()}>Connect your own Gemini key</button>
      </form>}
    {upgrade && <p><a href={upgrade}>Upgrade to VISIONS Expansion Codex · $333/year</a></p>}
    {status && <p role="status">{status}</p>}
  </section>
}
