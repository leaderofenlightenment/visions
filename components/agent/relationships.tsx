'use client'

import { SkillDesk } from '../os'
import { CardDither } from '../ambient-background'
import { useEffect, useState } from 'react'
import { roles } from '@/lib/ai/journey'
import { agentFetch } from './client'
import { AgentResult } from './result'

const tools = { roleplay: 'Emotional Mastery', romance: 'Presence', reframe: 'Communication' } as const
type Skill = keyof typeof tools | 'vault'
type Mode = typeof roles[number]
type SpeakerTurn = { user: string; partner: string }
type Contact = { id: string; revision: number; value: Record<string, unknown> }
type Reflection = { date: string; reflection: string }

export function RelationshipsWorkbench({paid=false}:{paid?:boolean} = {}) {
  const [tool, setTool] = useState<Skill>('roleplay')
  const [people, setPeople] = useState<Contact[]>([])
  const [reflections, setReflections] = useState<Reflection[]>([])
  const [selected, setSelected] = useState<Contact>()
  const [mode, setMode] = useState<Mode>('boundaries')
  const [turns, setTurns] = useState<SpeakerTurn[]>([])
  const [scenario, setScenario] = useState('')
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<Record<string, unknown>>()
  const [edited, setEdited] = useState('')
  const [edit, setEdit] = useState(false)
  const [brief, setBrief] = useState(false)
  const [consent, setConsent] = useState(false)
  const [includeCodex, setIncludeCodex] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [journal, setJournal] = useState('')
  const [date, setDate] = useState('')
  const [manual, setManual] = useState(false)
  const [voiceNotes, setVoiceNotes] = useState<{ id: string; transcript: string }[]>([])

  useEffect(() => {
    let alive = true
    if (tool === 'vault') void agentFetch<{ records: Contact[] }>('/api/relationships/vault')
      .then(data => { if (alive) setPeople(data.records) }).catch(error => { if (alive) setStatus(error.message) })
    if (tool === 'romance') void agentFetch<{ records: Reflection[] }>('/api/relationships/romance')
      .then(data => { if (alive) setReflections(data.records) }).catch(error => { if (alive) setStatus(error.message) })
    return () => { alive = false }
  }, [tool])

  async function perform(action: () => Promise<void>) {
    setBusy(true); setStatus('')
    try { await action() }
    catch (error) { setStatus((error as Error).message) }
    finally { setBusy(false) }
  }

  function change(next: Skill) {
    setConsent(false); setIncludeCodex(false); setTool(next); setSelected(undefined); setResult(undefined); setEdit(false); setTurns([]); setBrief(false)
    setMode('boundaries'); setStatus(''); setMessage(''); setVoiceNotes([]); setManual(false)
  }

  function show(value: Record<string, unknown>) { setResult(value); setEdited(JSON.stringify(value, null, 2)); setEdit(false) }
  const request = () => ({ requestId: crypto.randomUUID(), consent, includeCodex: tool !== 'vault' && includeCodex })

  async function generate(forBrief = false) {
    if (!forBrief && tool === 'vault') setSelected(undefined)
    await perform(async () => {
      show(await agentFetch<Record<string, unknown>>('/api/relationships/' + tool, {
        ...request(), prompt: forBrief ? 'Prepare the meeting from this saved contact.' : message,
        ...(forBrief && selected ? { recordId: selected.id } : {}),
      }))
      setBrief(forBrief)
    })
  }

  async function roleplay(finish = false) {
    await perform(async () => {
      const value = await agentFetch<Record<string, unknown>>('/api/relationships/roleplay', {
        ...request(), mode, scenario, turns, debrief: finish, ...(!finish ? { message } : {}),
      })
      if (finish) { show(value); return }
      setTurns([...turns, { user: message, partner: String(value.reply) }])
      setMessage('')
    })
  }

  async function saveResult() {
    if (!result) return
    if (tool === 'vault' && selected && !window.confirm('Replace this saved contact with the reviewed record?')) return
    await perform(async () => {
      const value = edit ? JSON.parse(edited) : result
      if (tool === 'vault') {
        await agentFetch('/api/relationships/vault', { confirmed: true, value, ...(selected ? { id: selected.id, revision: selected.revision } : {}) }, 'PUT')
        const list = await agentFetch<{ records: Contact[] }>('/api/relationships/vault')
        setPeople(list.records)
        setSelected(list.records.find(item => item.id === selected?.id))
      } else if (tool === 'roleplay') {
        await agentFetch('/api/relationships/roleplay', { confirmed: true, value, mode, turns }, 'PUT')
      }
      setStatus('Saved privately.')
    })
  }

  async function saveReflection() {
    await perform(async () => {
      await agentFetch('/api/relationships/romance', { confirmed: true, value: { date, reflection: journal } }, 'PUT')
      setReflections((await agentFetch<{ records: Reflection[] }>('/api/relationships/romance')).records)
      setJournal(''); setStatus('Reflection saved privately.')
    })
  }

  async function openVoiceNotes() {
    await perform(async () => {
      const data = await agentFetch<{ sessions: typeof voiceNotes }>('/api/voice/complete?framework=people_vault')
      setVoiceNotes(data.sessions)
      if (!data.sessions.length) setStatus('No saved People Vault voice notes. Enable transcript saving before your next call.')
    })
  }

  return <div className="agent-columns">
    <section className="panel agent-card">
      <CardDither/>
      <div className="agent-actions" role="group" aria-label="Relationship tools">{Object.entries(tools).map(([key,label]) =>
        <button type="button" key={key} className="secondary-button" aria-pressed={(tool === 'vault' ? 'romance' : tool) === key} disabled={busy}
          onClick={() => change(key as Skill)}>{label}</button>)}</div>
      {tool !== 'vault' && <SkillDesk key={tool} skill={tool} paid={paid}/>}
      {status && <p role="status">{status}</p>}
      {paid && tool === 'vault' && <div className="agent-actions">
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void openVoiceNotes()}>Open saved voice notes</button>
        {voiceNotes.map((note, index) => <button type="button" key={note.id} className="secondary-button"
          onClick={() => setMessage(note.transcript.slice(0, 5000))}>Use note {index + 1}</button>)}
      </div>}
      {tool === 'vault' && <button className="secondary-button" disabled={busy} onClick={() => change('romance')}>Return to Presence</button>}
      {tool === 'romance' ? <>
        <h2>Practise listening</h2>
        <p>Set aside distractions. Ask one open question, then listen without preparing a reply. Reflect back what you heard and leave space for correction.</p>
        <button className="secondary-button" disabled={busy} onClick={() => change('vault')}>Review private contacts</button>
      </> : paid && <form className="agent-form" onSubmit={event => { event.preventDefault(); void (tool === 'roleplay' ? roleplay() : generate()) }}>
        {tool === 'roleplay' && <>
          <p>Notice the emotion and the impulse it brings. Pause before answering. Practise naming a need and setting a boundary without assigning blame.</p>
          <label>Practice type<select value={mode} disabled={turns.length > 0} onChange={event => setMode(event.target.value as Mode)}>
            {roles.map(item => <option key={item}>{item}</option>)}
          </select></label>
          <label>Situation, feeling and boundary to practise<textarea required rows={3} maxLength={1800} disabled={turns.length > 0} value={scenario} onChange={event => setScenario(event.target.value)}/></label>
          <div className="agent-messages" aria-live="polite">{turns.map((item, index) => <article key={index}>
            <p><strong>You</strong> {item.user}</p><p><strong>Partner</strong> {item.partner}</p>
          </article>)}</div>
        </>}
        <label>{tool === 'vault' ? 'Contact or interaction notes' : tool === 'reframe' ? 'Message you’re considering sending'
          : 'Your next line'}
          <textarea rows={4} required maxLength={tool === 'roleplay' ? 900 : 5000} value={message} onChange={event => setMessage(event.target.value)}/>
        </label>
        <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/> Allow VISIONS to send these details and any selected history to an AI provider</label>
        {tool !== 'vault' && <label><input type="checkbox" checked={includeCodex} onChange={event => setIncludeCodex(event.target.checked)}/> Include my Personal Codex</label>}
        <button className="primary-button" disabled={!consent || busy || (tool === 'roleplay' && turns.length >= 5)}>
          {busy ? 'Working…' : tool === 'roleplay' ? 'Send practice turn' : 'Prepare draft'}
        </button>
      </form>}
      {tool === 'roleplay' && turns.length > 0 && <div className="agent-actions">
        <button type="button" className="secondary-button" disabled={busy || !consent || (mode === 'banter' && turns.length < 5)}
          onClick={() => void roleplay(true)}>Debrief {turns.length}/5</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => { setTurns([]); setResult(undefined) }}>Clear practice</button>
      </div>}
      {result && <section className="agent-result">
        <h2>{brief ? 'Pre-conversation brief' : 'Review'}</h2>
        {edit ? <label className="agent-form">Editable record<textarea rows={12} value={edited} onChange={event => setEdited(event.target.value)}/></label> : <AgentResult value={result}/>}
        {((tool === 'vault' && !brief) || tool === 'roleplay') && <div className="agent-actions">
          <button type="button" className="secondary-button" onClick={() => setEdit(value => !value)}>{edit ? 'View draft' : 'Edit record'}</button>
          <button type="button" className="primary-button" disabled={busy} onClick={() => void saveResult()}>
            {tool === 'vault' ? selected ? 'Confirm contact replacement' : 'Save reviewed contact' : 'Save debrief'}
          </button>
        </div>}
      </section>}
    </section>
    <section className="panel agent-card">
      <CardDither/>
      {tool === 'vault' ? <>
        <h2>Private contacts</h2>
        <button className="secondary-button" type="button" onClick={() => setManual(value => !value)}>{manual ? 'Close manual contact form' : 'Add a contact manually'}</button>
        {manual && <form className="agent-form" onSubmit={event => {
          event.preventDefault()
          const fields = new FormData(event.currentTarget)
          const entry = (name: string) => String(fields.get(name) ?? '').trim()
          const list = (name: string) => entry(name).split(/\r?\n/).map(line => line.trim()).filter(Boolean)
          const value = {
            name: entry('name'), context: entry('context'), followUp: entry('followUp') || null,
            interests: list('interests'), openLoops: list('openLoops'), promises: list('promises'), history: list('history'),
          }
          void perform(async () => {
            await agentFetch('/api/relationships/vault', { confirmed: true, value }, 'PUT')
            setPeople((await agentFetch<{ records: Contact[] }>('/api/relationships/vault')).records)
            setManual(false)
            setStatus('Contact saved privately.')
          })
        }}>
          <label>Name<input name="name" maxLength={140} required/></label>
          <label>How you know them<textarea name="context" maxLength={1400} required/></label>
          <label>Interests, one per line<textarea name="interests" maxLength={2400}/></label>
          <label>Open topics, one per line<textarea name="openLoops" maxLength={2500}/></label>
          <label>Commitments, one per line<textarea name="promises" maxLength={2500}/></label>
          <label>Interaction history, one entry per line<textarea name="history" maxLength={9000}/></label>
          <label>Follow-up date<input name="followUp" type="date"/></label>
          <button className="primary-button" disabled={busy}>Save new contact</button>
        </form>}
        {people.map(item => <article className="agent-result" key={item.id}>
          <strong>{String(item.value.name)}</strong>
          <button type="button" className="secondary-button" onClick={() => { setSelected(item); setBrief(false); show(item.value) }}>Open contact</button>
        </article>)}
        {paid && selected && <button type="button" className="primary-button" disabled={busy || !consent}
          onClick={() => void generate(true)}>Generate pre-conversation brief</button>}
      </> : tool === 'romance' ? <>
        <h2>Listening journal</h2>
        <form className="agent-form" onSubmit={event => { event.preventDefault(); void saveReflection() }}>
          <label>Date<input type="date" required value={date} onChange={event => setDate(event.target.value)}/></label>
          <label>What did you hear? Where did your attention drift, and what deserves a follow-up?<textarea rows={5} required maxLength={2800} value={journal} onChange={event => setJournal(event.target.value)}/></label>
          <button className="secondary-button" disabled={busy}>Save private reflection</button>
        </form>
        {reflections.map((item,index) => <article className="agent-result" key={index}><strong>{item.date}</strong><p>{item.reflection}</p></article>)}
      </> : <><h2>Communication practice</h2><p>Separate observation from interpretation. Compare your original words with the draft and choose one clear request. Nothing is sent to the recipient.</p></>}
    </section>
  </div>
}
