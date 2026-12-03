'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { Dialog } from '../dialog'
import { WorkspaceError, writeWorkspace } from './client'

export function QuickCapture({ onCaptured }: { onCaptured?: () => void }) {
  const [open, setOpen] = useState(false)
  const [body, setBody] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [needsAccess, setNeedsAccess] = useState(false)

  useEffect(() => {
    const activate = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key === 'Enter') {
        event.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', activate)
    return () => window.removeEventListener('keydown', activate)
  }, [])

  async function capture(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setStatus('')
    try {
      await writeWorkspace('', { action: 'capture', body })
      setBody('')
      setNeedsAccess(false)
      setStatus('Saved to your Inbox.')
      onCaptured?.()
    } catch (error) {
      setNeedsAccess(error instanceof WorkspaceError && [401, 409].includes(error.status))
      setStatus(error instanceof Error ? error.message : 'Could not capture the note.')
    } finally { setBusy(false) }
  }

  return <>
    <button type="button" className="secondary-button quick-capture" title="Ctrl or ⌘ + Shift + Enter" onClick={() => setOpen(true)}>
      <Plus size={16} aria-hidden="true"/> Capture
    </button>
    {open && <Dialog title="Quick capture" onClose={() => setOpen(false)}>
      <form className="personal-form" onSubmit={capture}>
        <label htmlFor="capture-body">What do you want to keep?</label>
        <textarea id="capture-body" data-dialog-focus rows={5} value={body} onChange={event => setBody(event.target.value)} maxLength={100_000} required/>
        <button type="submit" className="primary-button" disabled={busy || !body.trim()}>{busy ? 'Saving…' : 'Save to Inbox'}</button>
        {status && <p role={status === 'Saved to your Inbox.' ? 'status' : 'alert'}>{status}</p>}
        {needsAccess && <Link href="/knowledge">Open your workspace</Link>}
      </form>
    </Dialog>}
  </>
}
