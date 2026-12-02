'use client'

import { useState } from 'react'
import type { WorksheetPrompt } from '@/lib/course-worksheet'
import { courseAnswerLimit } from '@/lib/course-limits'

export function CourseAnswer({ materialId, prompt, initial, writable }: {
  materialId: string; prompt: WorksheetPrompt; initial: string; writable: boolean
}) {
  const [answer, setAnswer] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const id = 'course-answer-' + prompt.id
  const changed = answer.trim() !== saved

  async function save() {
    if (busy || !writable || !changed) return
    setBusy(true)
    setMessage(null)
    try {
      const response = await fetch('/api/course/' + materialId, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ promptId: prompt.id, answer }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not save your answer.')
      setSaved(result.answer)
      setMessage({ text: result.answer ? 'Answer saved in the course.' : 'Saved answer cleared.' })
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Could not save your answer.', error: true })
    } finally {
      setBusy(false)
    }
  }

  return <fieldset className="guide-prompt course-answer">
    <legend>Response {prompt.number}</legend>
    <label htmlFor={id}>Your answer {prompt.number}</label>
    <textarea id={id} rows={3} maxLength={courseAnswerLimit} value={answer} disabled={busy || !writable}
      onChange={event => setAnswer(event.target.value)}/>
    <div className="personal-actions">
      <button type="button" className="secondary-button" disabled={busy || !changed || !writable} onClick={() => void save()}>
        {busy ? 'Saving…' : 'Save answer'}
      </button>
    </div>
    {message && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
  </fieldset>
}
