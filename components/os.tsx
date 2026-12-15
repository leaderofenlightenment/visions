'use client'

import { useEffect, useState } from 'react'
import { actions, briefs, questions, started, type Skill } from '@/lib/os'
import { domains } from '@/lib/examination'
import type { guides } from '@/lib/writing-guides'
import type { FrameworkStore } from './use-framework'
import { agentFetch } from './agent/client'

type RecordData = Record<string,string>
type Entry = { revision: number; value: RecordData }

function useEntry(slot: string, defaults: RecordData = {}) {
  const [entry,set] = useState<Entry>()
  const [note,status] = useState('Opening…')
  const [busy,working] = useState(false)
  useEffect(() => {
    let live = true
    agentFetch<Entry>('/api/os?slot='+slot).then(data => {
      if (live && data.value) { set(data); status('') }
    }).catch(() => { if (live) status('Could not open this record. You can work here, but changes will not be saved.') })
    return () => { live = false }
  },[slot])
  const [edits,change] = useState<RecordData>({})
  const dirty = Object.keys(edits).length > 0
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload',warn)
    return () => window.removeEventListener('beforeunload',warn)
  },[dirty])
  const value = { ...defaults, ...entry?.value, ...edits }
  function edit(key: string, text: string) {
    change(old => ({ ...old, [key]: text }))
    if (entry) status('Unsaved changes')
  }
  async function save(remove = false) {
    if (!entry || busy || (remove && !confirm('Permanently delete this saved entry?'))) return
    working(true)
    try {
      const saved = await agentFetch<{revision:number}>('/api/os',{slot, revision: entry.revision, value: remove ? null : value})
      set({revision: saved.revision, value: remove ? {} : value})
      change({})
      status(remove ? 'Deleted.' : 'Saved privately.')
    } catch (error) { status((error as Error).message) }
    finally { working(false) }
  }
  const controls = <div className="agent-actions">
    <button type="button" className="primary-button" disabled={!entry || busy} onClick={() => void save()}>Save privately</button>
    {!!entry?.revision && <button type="button" className="secondary-button" disabled={busy} onClick={() => void save(true)}>Delete entry</button>}
    <small role="status">{note || (dirty ? 'Unsaved changes' : '')}</small>
  </div>
  return {value,edit,controls,busy}
}

export function Begin({store}:{store:FrameworkStore}) {
  if (!store.editable) return <section className="panel workspace-surface neon-card">
    <h2>Three questions to begin</h2>
    <ol>{questions.map(q=><li key={q}>{q}</li>)}</ol>
    <p>Open a free account to keep your roadmap and drafts. No card required.</p>
    <a className="primary-button" href="#account">Sign in or create an account</a>
  </section>
  return <section className="panel workspace-surface neon-card agent-form">
    <h2>Three questions to begin</h2>
    <p>A sentence for each is enough. These are your first three Framework answers. Change them whenever your direction changes.</p>
    {domains.map((d,i)=><label key={d.name}>{d.name} · {questions[i]}
      <textarea rows={2} maxLength={1200} value={store.answers[d.vision] ?? ''} onChange={e=>store.edit(d.vision,e.target.value)}/>
    </label>)}
    {started(store.saved) && !store.dirty ? <div className="agent-actions">
      <a className="primary-button" href="#roadmap">Open my roadmap</a>
      <a className="secondary-button" href="#studio">Start a skill</a>
    </div> : <button type="button" className="primary-button" disabled={store.busy || !started(store.answers)} onClick={()=>void store.save()}>Save my direction</button>}
    <small role="status">{store.status?.text}</small>
  </section>
}

function localDay() {
  const now = new Date()
  return new Date(now.getTime()-now.getTimezoneOffset()*60000).toISOString().slice(0,10)
}
export function Daily({store}:{store:FrameworkStore}) {
  const [day,choose] = useState(localDay)
  return <section className="panel workspace-surface neon-card agent-form">
    <h2>Daily roadmap</h2>
    <label>Review a day<input type="date" max={localDay()} value={day} onChange={e=>{if(e.target.value)choose(e.target.value)}}/></label>
    <Practice key={day} day={day} store={store}/>
  </section>
}
function Practice({day,store}:{day:string;store:FrameworkStore}) {
  const suggestions = actions(store.saved)
  const {value,edit,controls,busy} = useEntry('day-'+day, Object.fromEntries(domains.map((d,i)=>[d.name,suggestions[i]])))
  return <>
    <label>My priority<input disabled={busy} maxLength={300} value={value.priority ?? ''} onChange={e=>edit('priority',e.target.value)}/></label>
    <p>Use your first Outcome action or adapt the suggested step beneath your vision. Save before leaving.</p>
    {domains.map((d,i)=><div key={d.name} className="agent-result agent-form">
      <strong>{d.name}</strong><p>{store.saved[d.vision]}</p>
      <label>Next step<textarea rows={2} disabled={busy} maxLength={1200} value={value[d.name] ?? suggestions[i]} onChange={e=>edit(d.name,e.target.value)}/></label>
      <label><input type="checkbox" disabled={busy} checked={value['done'+i]==='yes'} onChange={e=>{edit(d.name,value[d.name] ?? suggestions[i]);edit('done'+i,e.target.checked?'yes':'no')}}/> Done</label>
      <a href={['#studio','#studio/lifestyle','#studio/relationships'][i]}>Open {['Artifact Studio','Lifestyle Design','Relationship Mastery'][i]}</a>
    </div>)}
    <label>Evening reflection · What deserves to change tomorrow?<textarea rows={2} disabled={busy} maxLength={2400} value={value.reflection ?? ''} onChange={e=>edit('reflection',e.target.value)}/></label>
    {controls}
  </>
}

type Guides = typeof guides
export function SkillDesk({skill,paid}:{skill:Skill;paid:boolean}) {
  const [formats,setFormats] = useState<Guides>()
  const [format,choose] = useState<keyof Guides>()
  const [error,show] = useState(false)
  useEffect(()=>{
    let live=true
    if (skill==='write' && paid) agentFetch<Guides>('/api/writing-guides').then(data=>{if(live)setFormats(data)}).catch(()=>{if(live)show(true)})
    return ()=>{live=false}
  },[paid,skill])
  const guide=paid && format && formats ? formats[format] : undefined
  return <section className="agent-result agent-form">
    <h3>Work with your own AI</h3>
    {skill==='write' && (paid ? <>
      {error && <p role="alert">Writing frameworks could not be loaded.</p>}
      <label>Writing format<select value={format ?? ''} onChange={e=>choose(e.target.value as keyof Guides)}>
        <option value="">Free writing</option>
        {Object.entries(formats ?? {}).map(([id,g])=><option key={id} value={id}>{g.name}</option>)}
      </select></label>
    </> : <a href="/start#plans">Newsletter, landing page and thread frameworks · Expansion Codex</a>)}
    <Draft key={skill+(format ?? '')} skill={skill} guide={guide} slot={'draft-'+(format || skill)}/>
  </section>
}

function Draft({skill,guide,slot}:{skill:Skill;guide?:Guides[keyof Guides];slot:string}) {
  const {value,edit,controls,busy} = useEntry(slot)
  const [generating,generate] = useState(false)
  const [consent,allow] = useState(false)
  async function write() {
    if (!guide || !consent || !value.brief?.trim() || generating) return
    if (value.draft && !confirm('Replace the current working text with a new draft?')) return
    generate(true)
    try {
      const result = await agentFetch<{draft:string}>('/api/writing-guides',{
        format:slot.slice(6), brief:value.brief, requestId:crypto.randomUUID(), consent,
      })
      edit('draft', result.draft)
      tell('Review the draft and save it when you are ready.')
    } catch (error) {tell((error as Error).message)}
    finally {generate(false);allow(false)}
  }
  const [notice,tell] = useState('')
  const instruction = guide ? [guide.name,guide.brief,...guide.steps.map((s,i)=>(i+1)+'. '+s),guide.review].join('\n') : briefs[skill]
  const prompt = [instruction,'Use only facts I supply. Flag assumptions and missing evidence. Respect the reader’s freedom.',value.brief].join('\n\n')
  return <>
    <p>{guide?.brief ?? instruction}</p>
    <small>Save before changing skills or formats. Each has its own working draft.</small>
    {guide && <ol>{guide.steps.map(step=><li key={step}>{step}</li>)}</ol>}
    <label>Your brief<textarea disabled={busy} rows={3} maxLength={6000} value={value.brief ?? ''} onChange={e=>edit('brief',e.target.value)}/></label>
    <small>Only this brief and the instructions are copied. Remove identifying details before sharing with another service. Your provider’s own charges and privacy rules apply.</small>
    <details><summary>Review prompt</summary><textarea rows={7} readOnly value={prompt}/></details>
    <button type="button" className="secondary-button" onClick={async()=>{
      try {await navigator.clipboard.writeText(prompt);tell('Copied. Paste into your AI, then bring the result back here.')}
      catch {tell('Open Review prompt to select and copy the text.')}
    }}>Copy prompt</button>
    {guide && <>
      <label><input type="checkbox" checked={consent} onChange={e=>allow(e.target.checked)}/> Allow VISIONS to send this brief to Gemini for one managed writing run.</label>
      <button type="button" className="primary-button" disabled={!consent || !value.brief?.trim() || busy || generating} onClick={()=>void write()}>{generating?'Drafting…':'Draft '+guide.name}</button>
    </>}
    <small role="status">{notice}</small>
    <label>Working draft · paste or write your result<textarea rows={5} disabled={busy || generating} maxLength={24000} value={value.draft ?? ''} onChange={e=>edit('draft',e.target.value)}/></label>
    {guide && <p>{guide.review}</p>}
    {!generating && controls}
  </>
}

export function Requests({plan}:{plan?:string}) {
  const [status,notify] = useState('')
  const [busy,setBusy] = useState(false)
  return <section className="panel workspace-surface agent-form" id="requests">
    <h2>Support and privacy</h2>
    <a href="/api/os?slot=export" download>Download saved framework, daily plans and skill drafts</a>
    <a href="/legal">Read the privacy notice, terms and refund policy</a>
    <p>Send a request for manual review using your account email. Submitting a request does not complete a purchase, erase data or cancel billing.</p>
    <form className="agent-form" onSubmit={async e=>{
      e.preventDefault()
      const kind = new FormData(e.currentTarget).get('kind')
      setBusy(true)
      try {await agentFetch('/api/os',{kind}); notify('Request recorded for review.')}
      catch {notify('Could not record the request. See the contact details in the privacy notice.')}
      finally {setBusy(false)}
    }}>
      <label>Request<select name="kind" defaultValue={plan}>{Object.entries({access:'Get a copy of my data',correction:'Correct my data',deletion:'Delete my account and data',cancel:'Cancel billing',refund:'Request a refund',codex:'Expansion Codex details',ascension:'Ascension application',illumination:'Illumination enquiry'}).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <button className="secondary-button" disabled={busy}>Submit request</button>
      <small role="status">{status}</small>
    </form>
  </section>
}
