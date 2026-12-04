'use client'

import { useState, type FormEvent } from 'react'
import { Sparkles } from 'lucide-react'
import { providers, type GuidanceResponse, type Provider } from '@/supabase/functions/course-assistant/guidance'

export function CourseAssistant({ onOpen }: { onOpen: (id: string) => void }) {
  const [provider, setProvider] = useState<Provider>('openai')
  const [model, setModel] = useState<string>(providers.openai.exampleModel)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<GuidanceResponse | null>(null)
  const [error, setError] = useState('')
  const label = providers[provider].label

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const response = await fetch('/api/course/assistant', {
        method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, model, apiKey: fields.get('apiKey'), question: fields.get('question'), consent: fields.has('consent') }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'The assistant is temporarily unavailable.')
      setResult(data)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not reach the course assistant.')
    } finally { setBusy(false) }
  }

  return <section className="panel workspace-surface course-assistant" aria-labelledby="course-assistant-title">
    <div className="course-assistant-heading">
      <Sparkles size={18} aria-hidden="true"/>
      <div><h2 id="course-assistant-title">Course assistant</h2>
        <p className="muted">Use your own API key to ask how the course and VISIONS framework apply to your question.</p></div>
    </div>
    <form className="personal-form" onSubmit={ask}>
      <div className="course-assistant-connection">
        <label>AI provider<select disabled={busy} value={provider} onChange={event => {
          const next = event.target.value as Provider
          setProvider(next)
          setModel(providers[next].exampleModel)
          setResult(null)
          setError('')
        }}>{Object.entries(providers).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}</select></label>
        <label>Model ID<input value={model} maxLength={100} onChange={event => setModel(event.target.value)} disabled={busy} required/></label>
      </div>
      <label>{label} API key<input key={provider} name="apiKey" type="password" autoComplete="off" minLength={12} maxLength={512} disabled={busy} required/></label>
      <label>Question<textarea name="question" rows={4} maxLength={2400} placeholder="What would you like to apply or understand?" disabled={busy} required/></label>
      <label className="course-assistant-consent">
        <input key={provider} name="consent" type="checkbox" disabled={busy} required/>
        <span>Send my question and relevant lesson excerpts to {label}. Usage is billed to my API account.</span>
      </label>
      <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Asking…' : 'Ask with my AI'}</button>
      {error && <p role="alert">{error}</p>}
    </form>
    {result && <div className="course-assistant-result" aria-live="polite">
      <h3>Answer</h3>
      <div className="course-assistant-answer">{result.answer}</div>
      {result.sources.length > 0 && <div className="personal-actions" aria-label="Referenced lessons">
        {result.sources.map(source => <button className="secondary-button" type="button" key={source.id} onClick={() => onOpen(source.id)}>
          {source.title}
        </button>)}
      </div>}
    </div>}
  </section>
}
