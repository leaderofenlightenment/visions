'use client'

import { SkillDesk } from '../os'
import { CardDither } from '../ambient-background'
import { useEffect, useState } from 'react'
import { agentFetch } from './client'
import { uploadAgentPhoto } from './asset-client'
import { AgentResult } from './result'

const labels = { habits: 'Habits', fitness: 'Fitness', meal: 'Nutrition' } as const
type Skill = keyof typeof labels | 'habit-audit'
type RecordItem = { id: string; title: string; revision?: number; details?: Record<string, unknown> }
type Day = { habit_id: string; day: string; completed: boolean }
type Inventory = { records: RecordItem[]; days: Day[] }
const persistent = new Set<Skill>(['fitness','habits','habit-audit'])
const initial: Inventory = { records: [], days: [] }

export function LifestyleWorkbench({paid=false}:{paid?:boolean} = {}) {
  const [skill, setSkill] = useState<Skill>('habits')
  const [saved, setSaved] = useState<Inventory>(initial)
  const [selected, setSelected] = useState<RecordItem>()
  const [draft, setDraft] = useState<Record<string, unknown>>()
  const [edited, setEdited] = useState('')
  const [edit, setEdit] = useState(false)
  const [consent, setConsent] = useState(false)
  const [includeCodex, setIncludeCodex] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [photo, setPhoto] = useState('')
  const [day, setDay] = useState('')
  const [manual, setManual] = useState(false)
  const [loadEntry, setLoadEntry] = useState('')
  const collection = skill === 'habit-audit' ? 'habits' : skill
  const photoKind = skill === 'meal' ? 'meal_photo' : ''
  const misses = saved.days.filter(log => log.habit_id === selected?.id && !log.completed).length

  useEffect(() => {
    let alive = true
    if (persistent.has(skill)) {
      void agentFetch<Inventory>('/api/lifestyle/' + collection)
        .then(data => { if (alive) setSaved(data) })
        .catch(error => { if (alive) setStatus(error.message) })
    }
    return () => { alive = false }
  }, [collection, skill])

  function choose(next: Skill) {
    setConsent(false); setIncludeCodex(false); setSkill(next); setSelected(undefined); setDraft(undefined); setSaved(initial); setPhoto(''); setEdit(false); setManual(false); setStatus('')
  }

  function preview(value: Record<string, unknown>) { setDraft(value); setEdited(JSON.stringify(value, null, 2)); setEdit(false) }

  async function perform(action: () => Promise<void>) {
    setBusy(true); setStatus('')
    try { await action() } catch (error) { setStatus((error as Error).message) }
    finally { setBusy(false) }
  }

  async function run(form: FormData) {
    await perform(async () => {
      const result = await agentFetch<Record<string, unknown>>('/api/lifestyle/' + skill, {
        prompt: form.get('prompt'), requestId: crypto.randomUUID(), consent, includeCodex,
        ...(photoKind && photo ? { assetId: photo } : {}),
        ...(selected && ['fitness','habit-audit'].includes(skill) ? { recordId: selected.id } : {}),
      })
      preview(result)
    })
  }

  async function persist() {
    if ((skill === 'fitness' && selected) && !window.confirm('Replace this saved program with the reviewed version?')) return
    await perform(async () => {
      const value = edit ? JSON.parse(edited) : draft
      await agentFetch('/api/lifestyle/' + skill, { confirmed: true, value,
        ...(skill === 'fitness' && selected ? { id: selected.id, revision: selected.revision } : {}),
        ...(skill === 'habit-audit' && selected ? { id: selected.id } : {}),
      }, 'PUT')
      const current = await agentFetch<Inventory>('/api/lifestyle/' + collection)
      setSaved(current)
      setSelected(current.records.find(item => item.id === selected?.id))
      if (edit) preview(value)
      setStatus('Saved to your private workspace.')
    })
  }

  async function log(completed: boolean) {
    if (!selected || !day) return
    await perform(async () => {
      await agentFetch('/api/lifestyle/habits', { id: selected.id, day, completed, confirmed: true }, 'PUT')
      setSaved(await agentFetch<Inventory>('/api/lifestyle/habits'))
      setStatus('Habit day recorded.')
    })
  }

  return <div className="agent-columns">
    <section className="panel agent-card">
      <CardDither/>
      <div className="agent-actions" role="group" aria-label="Lifestyle tools">{Object.entries(labels).map(([key,label]) =>
        <button type="button" key={key} className="secondary-button" aria-pressed={key === collection} disabled={busy}
          onClick={() => choose(key as Skill)}>{label}</button>)}</div>
      {(skill === 'fitness' || skill === 'meal') && <p className="muted">General exercise and nutrition guidance. Seek professional advice for pain, injury, medical conditions or individual nutrition needs.</p>}
      {status && <p role="status">{status}</p>}
      <SkillDesk key={'desk-'+collection} skill={collection} paid={paid}/>
      {paid && <form key={skill} className="agent-form" onSubmit={event => { event.preventDefault(); void run(new FormData(event.target as HTMLFormElement)) }}>
        <label>{skill === 'fitness' ? 'Goals, experience, equipment, schedule and any adjustment'
          : skill === 'habits' ? 'Which daily cue could anchor a small, repeatable habit?'
          : skill === 'habit-audit' ? 'What gets in the way?'
          : 'Describe the portions and any ingredients hidden in your meal photo.'}<textarea name="prompt" required maxLength={5000} rows={4}/></label>
        {photoKind && <label>Private photo<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy}
          onChange={event => { const file = event.target.files?.[0]; if (file) void perform(async () => {
            setPhoto((await uploadAgentPhoto(file, photoKind)).id); setStatus('Photo ready.')
          }); event.target.value = '' }}/></label>}
        {skill === 'habit-audit' && <p className="muted">Select a habit with at least three recorded missed days. Selected misses: {misses}.</p>}
        <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/> Allow VISIONS to send these details and any selected record or photo to an AI provider</label>
        <label><input type="checkbox" checked={includeCodex} onChange={event => setIncludeCodex(event.target.checked)}/> Include my Personal Codex</label>
        <button className="primary-button" disabled={busy || !consent || Boolean(photoKind && !photo) || (skill === 'habit-audit' && misses < 3)}>
          {busy ? 'Working…' : skill === 'meal' ? 'Estimate meal nutrition' : skill === 'fitness' ? 'Build training plan' : skill === 'habits' ? 'Design habit loop' : 'Review missed days'}
        </button>
      </form>}
      {skill === 'habits' && <section className="agent-result">
        <button className="secondary-button" type="button" onClick={() => setManual(value => !value)}>{manual ? 'Close manual habit form' : 'Add a habit manually'}</button>
        {manual && <form className="agent-form" onSubmit={event => {
          event.preventDefault()
          const value = Object.fromEntries(new FormData(event.currentTarget))
          void perform(async () => {
            await agentFetch('/api/lifestyle/habits', { confirmed: true, value }, 'PUT')
            setSaved(await agentFetch<Inventory>('/api/lifestyle/habits'))
            setManual(false)
            setStatus('Habit saved.')
          })
        }}>
          <label>Name<input name="title" required maxLength={150}/></label>
          <label>Cue<input name="cue" required maxLength={450}/></label>
          <label>Routine<input name="routine" required maxLength={450}/></label>
          <label>Reward<input name="reward" required maxLength={450}/></label>
          <label>Remove friction<textarea name="friction_removal" required maxLength={550}/></label>
          <button className="primary-button" disabled={busy}>Save new habit</button>
        </form>}
      </section>}
      {draft && <section className="agent-result agent-print" aria-label="Lifestyle result">
        <h2>{skill === 'fitness' ? 'Personal Trainer Handoff' : skill === 'habit-audit' ? 'Habit review' : labels[skill]}</h2>
        {edit ? <label className="agent-form">Structured draft<textarea rows={14} value={edited} onChange={event => setEdited(event.target.value)}/></label> : <AgentResult value={draft}/>}
        {skill === 'fitness' && !edit && <form className="agent-form agent-no-print" onSubmit={event => {
          event.preventDefault()
          if (!loadEntry.trim()) return
          preview({ ...draft, loads: [...(Array.isArray(draft.loads) ? draft.loads : []), loadEntry].slice(-40) }); setLoadEntry('')
        }}><label>Training load to log<input value={loadEntry} maxLength={140} onChange={event => setLoadEntry(event.target.value)}/></label>
          <button className="secondary-button">Add logged load</button></form>}
        <div className="agent-actions agent-no-print">
          {persistent.has(skill) && <><button className="secondary-button" type="button" onClick={() => setEdit(value => !value)}>{edit ? 'View stored draft' : 'Edit structured draft'}</button>
            <button className="primary-button" type="button" disabled={busy} onClick={() => void persist()}>{skill === 'fitness' && selected ? 'Confirm replacement' : 'Save reviewed result'}</button></>}
          {skill === 'fitness' && <button className="secondary-button" type="button" onClick={() => window.print()}>Print or save as PDF</button>}
        </div>
      </section>}
    </section>
    <section className="panel agent-card">
      <CardDither/>
      <h2>Saved plans and habits</h2>
      {!persistent.has(skill) && <p className="muted">Photo guidance appears in the result alongside this workspace.</p>}
      {saved.records.map(item => <article className="agent-result" key={item.id}><strong>{item.title}</strong>
        <button type="button" className="secondary-button" onClick={() => {
          setSelected(item)
          if (item.details) preview(item.details)
          else if (skill === 'habits') {
            const { title, cue, routine, reward, friction_removal } = item as RecordItem & Record<string, string>
            preview({ title, cue, routine, reward, friction_removal })
          }
        }}>{selected?.id === item.id ? 'Selected' : 'Open'}</button>
      </article>)}
      {skill === 'habits' && selected && <section className="agent-result agent-form">
        <h3>Log a day</h3>
        <label>Date<input type="date" value={day} onChange={event => setDay(event.target.value)}/></label>
        <div className="agent-actions"><button type="button" className="secondary-button" disabled={!day || busy} onClick={() => void log(true)}>Completed</button>
          <button type="button" className="secondary-button" disabled={!day || busy} onClick={() => void log(false)}>Missed</button></div>
        <p>{misses} days marked missed.</p>
        {paid && misses >= 3 && <button type="button" className="secondary-button" onClick={() => {
          setConsent(false); setIncludeCodex(false); setSkill('habit-audit'); setDraft(undefined); setEdit(false)
        }}>Open Failure Audit</button>}
      </section>}
    </section>
  </div>
}
