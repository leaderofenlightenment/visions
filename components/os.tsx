'use client'

import { useEffect, useState, useRef } from 'react'
import { actions, briefs, questions, started, type Skill } from '@/lib/os'
import { domains, frameworkFields, type Answers } from '@/lib/examination'
import type { guides } from '@/lib/writing-guides'
import type { FrameworkStore } from './use-framework'
import { studioRequest } from './studio/client'
import { downloadMarkdown } from './knowledge/client'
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
    if (!entry || busy || (remove && !confirm(journal?'Permanently delete all saved relationship reflections?':'Permanently delete this saved entry?'))) return
    working(true)
    try {
      const saved = await agentFetch<{revision:number}>('/api/os',{slot, revision: entry.revision, value: remove ? null : value})
      set({revision: saved.revision, value: remove ? {} : value})
      change({})
      status(remove ? 'Deleted.' : 'Saved privately.')
    } catch (error) { status((error as Error).message) }
    finally { working(false) }
  }
  const journal=slot==='journal-relationships'
  const controls = <div className="agent-actions">
    <button type="button" className="primary-button" disabled={!entry || busy} onClick={() => void save()}>Save privately</button>
    {!!entry?.revision && <button type="button" className="secondary-button" disabled={busy} onClick={() => void save(true)}>{journal?'Delete entire journal':'Delete entry'}</button>}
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
type Ask = (prompt:string)=>void
const practices = ['Task','Routine','Ritual']
export function Daily({store,compact,ask}:{store:FrameworkStore;compact?:boolean;ask?:Ask}) {
  const [day,choose] = useState(localDay)
  return <section className="panel workspace-surface neon-card agent-form">
    <h2>{compact?'Today':ask?'Lifestyle audit':'Daily roadmap'}</h2>
    {!compact && <label>Review a day<input type="date" max={localDay()} value={day} onChange={e=>{if(e.target.value)choose(e.target.value)}}/></label>}
    <Practice key={day} day={day} store={store} compact={compact} ask={ask}/>
  </section>
}
function Practice({day,store,compact,ask}:{day:string;store:FrameworkStore;compact?:boolean;ask?:Ask}) {
  const suggestions = actions(store.saved)
  const {value,edit,controls,busy} = useEntry('day-'+day, Object.fromEntries(domains.map((d,i)=>[d.name,suggestions[i]])))
  const plan=domains.map((d,i)=>practices[i]+' · '+value[d.name]).join('\n')
  const [creating,create]=useState(false)
  const [created,setCreated]=useState('')
  const [problem,report]=useState('')
  const title='Lifestyle audit · '+day
  const audit=[title,value.priority,...domains.map((d,i)=>[
    '## '+practices[i],store.saved[d.vision],
    ...['O','N','SYS'].map(code=>{const id=code+'-'+d.name.toUpperCase()+'-1';return store.saved[id]&&frameworkFields.find(f=>f.id===id)?.prompt+' '+store.saved[id]}),
    '- ['+(value['done'+i]==='yes'?'x':' ')+'] '+value[d.name]
  ].filter(Boolean).join('\n')),value.reflection].filter(Boolean).join('\n\n')
  async function saveArtifact(){
    create(true);report('')
    try{
      const result=await studioRequest<{artifact:{id:string}}>('',{action:'create',id:crypto.randomUUID(),title,direction:audit,sources:[]})
      setCreated(result.artifact.id)
    }catch(error){report((error as Error).message)}
    finally{create(false)}
  }
  if(compact)return <>
    {value.priority&&<strong>{value.priority}</strong>}
    {domains.map((d,i)=><label key={d.name} className="today-row">
      <input type="checkbox" disabled={busy} checked={value['done'+i]==='yes'} onChange={e=>edit('done'+i,e.target.checked?'yes':'no')}/>
      <span><strong>{practices[i]}</strong>{value[d.name]||'Set a next step'}</span>
    </label>)}
    {controls}<a href="#studio/lifestyle">Edit today’s plan</a>
  </>
  return <>
    {ask&&<p>Compare your goals with what you have time for. Save this plan to update the checklist for the selected day.</p>}
    <label>My priority<input disabled={busy} maxLength={300} value={value.priority ?? ''} onChange={e=>edit('priority',e.target.value)}/></label>
    <p>Use your first Outcome action or adapt the suggested step beneath your vision. Save before leaving.</p>
    {domains.map((d,i)=><div key={d.name} className="agent-result agent-form">
      <strong>{practices[i]} · {d.name}</strong><p>{store.saved[d.vision]||'Add your Vision in the Framework.'}</p>
      {ask&&['O','N','SYS'].map(code=>{const id=code+'-'+d.name.toUpperCase()+'-1';return store.saved[id]&&<p key={id}>{frameworkFields.find(f=>f.id===id)?.prompt} {store.saved[id]}</p>})}
      <label>Next step<textarea rows={2} disabled={busy} maxLength={1200} value={value[d.name] ?? suggestions[i]} onChange={e=>edit(d.name,e.target.value)}/></label>
      <label><input type="checkbox" disabled={busy} checked={value['done'+i]==='yes'} onChange={e=>{edit(d.name,value[d.name] ?? suggestions[i]);edit('done'+i,e.target.checked?'yes':'no')}}/> Done</label>
      <a href={['#studio','#studio/lifestyle','#studio/relationships'][i]}>Open {['Artifact Studio','Lifestyle Design','Relationship Mastery'][i]}</a>
    </div>)}
    <label>Evening reflection · What deserves to change tomorrow?<textarea rows={2} disabled={busy} maxLength={2400} value={value.reflection ?? ''} onChange={e=>edit('reflection',e.target.value)}/></label>
    {controls}
    {ask&&<details className="studio-more">
      <summary>Review lifestyle artifact</summary>
      <p style={{whiteSpace:'pre-wrap'}}>{audit}</p>
      <div className="agent-actions">
        <button className="secondary-button" onClick={()=>downloadMarkdown(title,audit)}>Download plan</button>
        <button className="secondary-button" disabled={creating||busy||audit.length>3000} onClick={()=>void saveArtifact()}>Save a copy to Library</button>
      </div>
      {audit.length>3000&&<p>This plan exceeds the library’s 3,000 character brief limit. Download the full plan instead.</p>}
      {created&&<a href={'#studio/'+created}>Open saved artifact</a>}
      {problem&&<p role="alert">{problem} <a href="#studio/library">Open Library</a></p>}
    </details>}
    {ask&&<button disabled={busy} className="secondary-button" onClick={()=>ask('Help me adjust this plan to my available energy.\n'+plan)}>Review plan with Nexus</button>}
  </>
}

export function RelationshipJournal({ask}:{ask:Ask}){
  const {value,edit,controls,busy}=useEntry('journal-relationships')
  const [current,select]=useState('1')
  const topics=[
    ['alias','Initials or nickname'],
    ['humour','Humour · What makes us laugh? Where are the boundaries?'],
    ['accountability','Accountability · What did I promise and when will I follow up?'],
    ['compatibility','Compatibility · Which values do we share? Where do our needs differ?'],
    ['next','Next conversation · What could I ask instead of assuming?'],
  ]
  const ids=Object.keys(value).filter(k=>k.startsWith('alias')).map(k=>k.slice(5))
  const choices=Array.from(new Set(['1',...ids,current]))
  return <section className="panel workspace-surface neon-card agent-form">
    <h2>Relationship journal</h2>
    <p>Keep your own observations here. Only the next conversation prompt can be brought into Nexus for review.</p>
    <div className="agent-actions">
      <select aria-label="Relationship" value={current} onChange={e=>select(e.target.value)}>
        {choices.map(id=><option key={id} value={id}>{value['alias'+id]||'Reflection '+id}</option>)}
      </select>
      <button className="secondary-button" disabled={busy||!value['alias'+current]?.trim()} onClick={()=>select(String(Math.max(...choices.map(Number))+1))}>New reflection</button>
    </div>
    {topics.map(([id,title])=><label key={id}>{title}<textarea rows={id==='alias'?1:2} disabled={busy} maxLength={id==='alias'?60:650}
      value={value[id+current]??''} onChange={e=>edit(id+current,e.target.value)}/></label>)}
    {controls}
    <button className="secondary-button" disabled={!value['next'+current]} onClick={()=>ask('Help me prepare to listen and speak honestly. '+value['next'+current])}>Review next conversation with Nexus</button>
  </section>
}

type Creative = {answers?:Answers;ask?:Ask;media?:(tool:'music'|'thumbnail',text:string)=>void}
type Guides = typeof guides
export function SkillDesk({skill,paid,...creative}:{skill:Skill;paid:boolean}&Creative) {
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
    <h3>{skill==='write'?'Writing studio':'Work with your own AI'}</h3>
    {skill==='write' && (paid ? <>
      {error && <p role="alert">Writing frameworks could not be loaded.</p>}
      <label>Writing format<select value={format ?? ''} onChange={e=>choose(e.target.value as keyof Guides)}>
        <option value="">Free writing</option>
        {Object.entries(formats ?? {}).map(([id,g])=><option key={id} value={id}>{g.name}</option>)}
      </select></label>
    </> : <a href="/start#plans">Newsletter, landing page and thread frameworks · Expansion Codex</a>)}
    <Draft {...creative} key={skill+(format ?? '')} skill={skill} guide={guide} slot={'draft-'+(format || skill)}/>
  </section>
}

function Draft({skill,guide,slot,answers,ask,media}:{skill:Skill;guide?:Guides[keyof Guides];slot:string}&Creative) {
  const editor=useRef<HTMLDialogElement>(null)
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
    {skill==='write'&&answers&&<details><summary>Bring in a VISIONS answer</summary>
      <p>Choose a line to add to your brief. Review the brief before sharing.</p>
      {frameworkFields.filter(f=>answers[f.id]&&f.domain==='Mind').map(f=><button key={f.id} className="secondary-button" disabled={busy||generating} onClick={()=>edit('brief',[value.brief,answers[f.id]].filter(Boolean).join('\n').slice(0,6000))}>{f.prompt} · {answers[f.id]}</button>)}
      <a href="#framework">Open framework</a>
    </details>}
    {skill==='write'&&media&&<button className="primary-button" disabled={busy||generating} onClick={()=>editor.current?.showModal()}>Full-screen writing</button>}
    <p>{guide?.brief ?? instruction}</p>
    <small>Save before changing skills or formats. Each has its own working draft.</small>
    {guide && <ol>{guide.steps.map(step=><li key={step}>{step}</li>)}</ol>}
    <label>Your brief<textarea disabled={busy} rows={3} maxLength={6000} value={value.brief ?? ''} onChange={e=>edit('brief',e.target.value)}/></label>
    <details><summary>Use another AI</summary><small>Only this brief and the instructions are copied. Remove identifying details before sharing with another service. Your provider’s own charges and privacy rules apply.</small>
    <details><summary>Review prompt</summary><textarea rows={7} readOnly value={prompt}/></details>
    <button type="button" className="secondary-button" onClick={async()=>{
      try {await navigator.clipboard.writeText(prompt);tell('Copied. Paste into your AI, then bring the result back here.')}
      catch {tell('Open Review prompt to select and copy the text.')}
    }}>Copy prompt</button></details>
    {guide && <>
      <label><input type="checkbox" checked={consent} onChange={e=>allow(e.target.checked)}/> Allow VISIONS to send this brief to Gemini for one managed writing run.</label>
      <button type="button" className="primary-button" disabled={!consent || !value.brief?.trim() || busy || generating} onClick={()=>void write()}>{generating?'Drafting…':'Draft '+guide.name}</button>
    </>}
    <small role="status">{notice}</small>
    <label>Working draft · paste or write your result<textarea rows={5} disabled={busy || generating} maxLength={24000} value={value.draft ?? ''} onChange={e=>edit('draft',e.target.value)}/></label>
    {skill==='write'&&media&&<>
      <div className="agent-actions">

        <button type="button" className="secondary-button" disabled={busy||generating} onClick={()=>ask?.([instruction,value.brief,value.draft].filter(Boolean).join('\n').slice(0,6000))}>Review with Nexus</button>
      </div>
      <dialog ref={editor} className="focus-writing" aria-label="Full-screen writing">
        <div>
          <div className="agent-actions"><button className="primary-button" onClick={()=>{editor.current?.close();media('thumbnail',value.draft||value.brief||'')}}>Create thumbnail</button>
          <button className="secondary-button" onClick={()=>editor.current?.close()}>Exit full screen</button></div>
          <textarea aria-label="Full-screen draft" placeholder="Begin writing…" value={value.draft??''} maxLength={24000} disabled={busy} onChange={e=>edit('draft',e.target.value)}/>
          {controls}
          <button className="primary-button" onClick={()=>{editor.current?.close();media('music',value.draft||value.brief||'')}}>Create track</button>
        </div>
      </dialog>
    </>}
    {guide && <p>{guide.review}</p>}
    {!generating && controls}
  </>
}

export function Requests({plan}:{plan?:string}) {
  const [status,notify] = useState('')
  const [busy,setBusy] = useState(false)
  return <section className="panel workspace-surface agent-form" id="requests">
    <h2>Support and privacy</h2>
    <a href="/api/os?slot=export" download>Download saved framework, daily plans, journal and skill drafts</a>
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
