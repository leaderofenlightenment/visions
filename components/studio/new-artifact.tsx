'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { knowledgeDomains } from '@/lib/knowledge-domains'
import type { ItemCard } from '@/lib/cognitive'
import { readWorkspace, type WorkspaceIndex } from '../knowledge/client'

import type { InspirationChoice } from '@/lib/studio/types'

export function NewArtifact({ captures, busy, onCreate, onPick }: {
  captures: ItemCard[]
  busy: boolean
  onPick: (picker?: (source: InspirationChoice) => void) => void
  onCreate: (title: string, direction: string, sources: string[], id: string) => void
}) {
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<ItemCard[]>([])
  const [searchError, setSearchError] = useState('')
  const [selected, setSelected] = useState<InspirationChoice[]>([])
  const [picking, setPicking] = useState(false)
  const id = useRef<string | undefined>(undefined)
  const trimmed = query.trim()
  useEffect(() => {
    if (!trimmed) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      void readWorkspace<WorkspaceIndex>('?q=' + encodeURIComponent(trimmed), { signal: controller.signal })
        .then(result => { setMatches(result.items); setSearchError('') })
        .catch(() => { if (!controller.signal.aborted) { setMatches([]); setSearchError('Could not search your captures.') } })
    }, 220)
    return () => { clearTimeout(timer); controller.abort() }
  }, [trimmed])

  const toggle = useCallback((option: InspirationChoice) => {
    setSelected(current => current.some(source => source.id === option.id)
      ? current.filter(source => source.id !== option.id)
      : current.length < 6 ? [...current, option] : current)
  }, [])
  useEffect(() => {
    if (!picking) return
    onPick(toggle)
    return () => onPick(undefined)
  }, [picking, onPick, toggle])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    id.current ??= crypto.randomUUID()
    onCreate(String(form.get('title')), String(form.get('direction')), selected.map(source => source.id), id.current)
  }

  const domains = knowledgeDomains.filter(domain => !trimmed || domain.name.toLowerCase().includes(trimmed.toLowerCase()))
    .map(domain => ({ id: 'catalog:' + domain.id, label: domain.name }))
  const notes = (trimmed ? matches : captures).map(item => ({ id: 'capture:' + item.id, label: item.title }))
  return <form className="studio-form" onSubmit={submit}>
    <label>Artifact title<input name="title" maxLength={120} required/></label>
    <label>Creative direction<textarea name="direction" rows={3} maxLength={3000} required
      placeholder="Describe the idea, audience or feeling you want to explore."/></label>
    <details className="studio-inspirations" open={picking || selected.length > 0 || undefined}>
      <summary>Inspiration from the network · {selected.length}/6 selected</summary>
      <p className="muted">A domain adds its name. Select captures individually to include their excerpts.</p>
      <button className="secondary-button" type="button" aria-pressed={picking} onClick={() => setPicking(value => !value)}>
        {picking ? 'Finish choosing on the network' : 'Choose on the network'}
      </button>
      {picking && <p className="muted" role="status">Select a capture or knowledge domain in the graph to toggle it here.</p>}
      <label>Find captures or domains<input value={query} onChange={event => setQuery(event.target.value)} maxLength={120}/></label>
      {selected.length > 0 && <div className="studio-actions">{selected.map(option =>
        <button type="button" className="secondary-button" key={option.id} onClick={() => toggle(option)} aria-label={'Remove ' + option.label}>{option.label} ×</button>)}</div>}
      {searchError && trimmed && <p role="alert">{searchError}</p>}
      <fieldset className="studio-source-list"><legend>Available inspiration</legend>
        {[...domains, ...notes].map(option => {
          const checked = selected.some(source => source.id === option.id)
          return <label className="studio-check" key={option.id}>
            <input type="checkbox" checked={checked} disabled={selected.length >= 6 && !checked}
              onChange={() => toggle(option)}/>{option.label}
          </label>
        })}
      </fieldset>
    </details>
    <button className="primary-button" type="submit" disabled={busy}>Create private draft</button>
  </form>
}
