'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { modules } from '@/lib/codex'
import { guideMovements } from '@/lib/codex-guide'
import { applyMap, previewMap, type GuideAnswers, type MapChange } from '@/lib/codex-map'
import type { Framework } from '@/lib/framework'
import { guideAnswerLimit } from '@/lib/guided'

const endpoint = '/api/eden/guide'
type Access = { configured: boolean; signedIn?: boolean; connected?: boolean }
const movementCount = guideMovements.length

export function EdenGuide({ graph, busy, dirty, onSave, onActive }: {
  graph: Framework; busy: boolean; dirty: boolean; onSave: (next: Framework) => Promise<void>; onActive: (active: boolean) => void
}) {
  const details = useRef<HTMLDetailsElement>(null)
  const [opened, setOpened] = useState(false)
  const [access, setAccess] = useState<Access | null>(null)
  const [step, setStep] = useState<number | null>(null)
  const [questions, setQuestions] = useState<Record<number, string>>({})
  const [answers, setAnswers] = useState<GuideAnswers>({})
  const [review, setReview] = useState<MapChange[] | null>(null)
  const [replace, setReplace] = useState(false)
  const [useWorkbook, setUseWorkbook] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const movement = step === null ? undefined : guideMovements[step]
  const question = step === null ? '' : questions[step] ?? ''
  const entries = movement ? answers[movement.id] ?? {} : {}
  const replacing = review?.filter(change => change.previous).length ?? 0

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('eden') && details.current) details.current.open = true
  }, [])

  useEffect(() => {
    if (!opened) return
    const control = new AbortController()
    const url = new URL(window.location.href)
    const failed = url.searchParams.get('eden') === 'failed'
    if (url.searchParams.has('eden')) {
      url.searchParams.delete('eden')
      window.history.replaceState(window.history.state, '', url)
    }
    fetch(endpoint, { cache: 'no-store', signal: control.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Could not check Eden access.')
        const result = await response.json()
        if (!control.signal.aborted) {
          setAccess(result)
          if (failed) setError('Eden could not connect. Try connecting again.')
        }
      })
      .catch(() => { if (!control.signal.aborted) setError('Could not check Eden access. Reopen the Core to try again.') })
    return () => control.abort()
  }, [opened])

  async function updateConnection(connect: boolean) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const response = await fetch(connect ? endpoint + '/connect' : endpoint, {
        method: connect ? 'POST' : 'DELETE', headers: { 'Content-Type': 'application/json' }, body: '{}',
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not update your Eden connection.')
      if (connect) window.location.assign(result.url)
      else setAccess(previous => previous ? { ...previous, connected: false } : previous)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update your Eden connection.')
    } finally { setPending(false) }
  }

  async function openQuestion(index: number) {
    if (pending) return
    onActive(true)
    setStep(index)
    setError('')
    setMessage('')
    if (questions[index]) return
    if (!access?.connected || useWorkbook) {
      setQuestions(previous => ({ ...previous, [index]: guideMovements[index].question }))
      return
    }
    setPending(true)
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ movement: guideMovements[index].id }),
      })
      const result = await response.json()
      if (result.code === 'reconnect') setAccess(previous => previous ? { ...previous, connected: false } : previous)
      if (!response.ok || typeof result.text !== 'string') throw new Error(result.error ?? 'Could not load the Eden question.')
      setQuestions(previous => ({ ...previous, [index]: result.text }))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not load the Eden question.')
    } finally { setPending(false) }
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step === null || pending || !question) return
    if (step === movementCount - 1) setReview(previewMap(graph, answers))
    else void openQuestion(step + 1)
  }

  async function save() {
    if (!review?.length || busy || dirty || (replacing > 0 && !replace)) return
    setError('')
    try {
      await onSave(applyMap(graph, review, () => crypto.randomUUID()))
      setMessage('Codex saved. Your three workspace documents have been updated.')
      setAnswers({})
      setReview(null)
      setReplace(false)
      setUseWorkbook(false)
      setStep(null)
      onActive(false)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save your Codex.')
    }
  }

  return <details ref={details} className="codex-reading eden-guide" onToggle={event => {
    if (event.target !== event.currentTarget) return
    if (event.currentTarget.open) setOpened(true)
    onActive(event.currentTarget.open && step !== null)
  }}>
    <summary>Guide me with Eden</summary>
    {opened && !access && !error && <p role="status">Checking Eden guide access…</p>}
    {access && !access.configured && <p>The Eden guide is currently unavailable. You can start with the free workbook below.</p>}
    {access?.configured && !access.signedIn && <p><a className="text-link" href="#settings">Sign in to VISIONS</a> to connect your Eden account.</p>}
    {access?.configured && access.signedIn && step === null && <>
      <p>Eden provides one question per movement. Your answers are saved in VISIONS. The guide uses your Eden AI credits.</p>
      <div className="personal-actions">
        {access.connected ? <>
          <button className="primary-button" type="button" disabled={pending || busy} onClick={() => void openQuestion(0)}>Start guided Codex</button>
          <button className="secondary-button" type="button" disabled={pending} onClick={() => void updateConnection(false)}>Disconnect Eden</button>
        </> : <button className="primary-button" type="button" disabled={pending} onClick={() => void updateConnection(true)}>Connect Eden</button>}
      </div>
    </>}
    {pending && <p role="status">{movement ? 'Opening the question…' : 'Updating your Eden connection…'}</p>}
    {error && <p role="alert">{error}</p>}
    {message && <><p role="status">{message}</p><div className="personal-actions" aria-label="Open an updated document">
      {modules.map(({ id, name }) => <a className="text-link" key={id} href={'#' + id}>{name}</a>)}
    </div></>}
    {step !== null && movement && !review && <section className="guide-prompt">
      <h3>{movement.name} <small>{step + 1}/{movementCount}</small></h3>
      {question && <form className="personal-form" onSubmit={advance}>
        <p id="eden-movement-question">{question}</p>
        {modules.map(({ id, name }) => <label key={id}>{name}
          <textarea rows={2} maxLength={guideAnswerLimit} aria-describedby="eden-movement-question"
            value={entries[id] ?? ''} onChange={event => {
              const value = event.target.value
              setAnswers(current => ({ ...current, [movement.id]: { ...current[movement.id], [id]: value } }))
            }}/>
        </label>)}
        <div className="personal-actions">
          {step > 0 && <button className="secondary-button" type="button" onClick={() => void openQuestion(step - 1)}>Previous movement</button>}
          <button className="primary-button">{step === movementCount - 1 ? 'Review your Codex'
            : Object.values(entries).some(answer => answer.trim()) ? 'Next guided movement' : 'Skip movement'}</button>
        </div>
      </form>}
      {!pending && !question && <button className="secondary-button" type="button" onClick={() => {
        setQuestions(previous => ({ ...previous, [step]: movement.question }))
        setUseWorkbook(true)
        setError('')
      }}>Continue with workbook questions</button>}
    </section>}
    {review && <section className="map-review" aria-labelledby="eden-review-heading">
      <h3 id="eden-review-heading">Review your Codex</h3>
      <ul>{guideMovements.map((item, index) => <li key={item.id}>
        <strong>{item.name}</strong>
        {modules.map(({ id, name }) => {
          const answer = answers[item.id]?.[id]?.trim()
          const previous = review.find(change => change.movement === item.id && change.realm === id)?.previous
          return answer ? <div key={id}>
            <p><b>{name}</b> {answer}</p>
            {previous && <p className="muted">Currently saved: {previous}</p>}
          </div> : null
        })}
        <button className="secondary-button" type="button" disabled={busy} onClick={() => {
          setReview(null)
          setReplace(false)
          void openQuestion(index)
        }}>Edit {item.name}</button>
      </li>)}</ul>
      {!review.length && <p>No new or changed answers to save.</p>}
      {replacing > 0 && <label className="map-replace"><input type="checkbox" checked={replace} disabled={busy} onChange={event => setReplace(event.target.checked)}/>
        Replace {replacing} saved {replacing === 1 ? 'answer' : 'answers'} shown above.
      </label>}
      {dirty && <p className="muted">Save any edits in the workbook below before saving the guided answers.</p>}
      <div className="personal-actions">
        <button className="primary-button" type="button" onClick={() => void save()}
          disabled={!review.length || busy || dirty || (replacing > 0 && !replace)}>{busy ? 'Saving…' : 'Save Codex answers'}</button>
        <button className="secondary-button" type="button" disabled={busy} onClick={() => {
          setReview(null)
          setReplace(false)
        }}>Back to last movement</button>
      </div>
    </section>}
  </details>
}
