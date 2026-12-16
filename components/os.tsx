'use client'

import { useEffect, useState, useRef } from 'react'
import { actions, briefs, questions, started, type Skill } from '@/lib/os'
import { domains, frameworkFields, type Answers } from '@/lib/examination'
import type { guides } from '@/lib/writing-guides'
import type { FrameworkStore } from './use-framework'
import { studioRequest } from './studio/client'
import { downloadMarkdown } from './knowledge/client'
import { monthWeeks, planForDay } from '@/lib/calendar-plan'
import { Image as ImageIcon, Music, Maximize2, Orbit } from 'lucide-react'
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
    if (!entry || busy || (remove && !confirm(slot.startsWith('month-')?'Delete this month and its weekly plans? Saved days will remain.':'Permanently delete this saved entry?'))) return
    working(true)
    try {
      const content=journal?Object.fromEntries(Object.entries(value).filter(([,text])=>text)):value
      const saved = await agentFetch<{revision:number}>('/api/os',{slot, revision: entry.revision, value: remove ? null : content})
      set({revision: saved.revision, value: remove ? {} : content})
      change({})
      status(remove ? 'Deleted.' : 'Saved privately.')
    } catch (error) { status((error as Error).message) }
    finally { working(false) }
  }
  const journal=slot==='journal-relationships'
  const controls = <div className="agent-actions">
    <button type="button" className="primary-button" disabled={!entry || busy} onClick={() => void save()}>Save privately</button>
    {!!entry?.revision && !journal && <button type="button" className="secondary-button" disabled={busy} onClick={() => void save(true)}>{slot.startsWith('month-')?'Delete month':'Delete entry'}</button>}
    <small role="status">{note || (dirty ? 'Unsaved changes' : '')}</small>
  </div>
  return {value,edit,controls,busy,dirty}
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
type PlannerProps={store:FrameworkStore;ask:Ask}
export function LifestylePlanner(props:PlannerProps) {
  const [month,setMonth]=useState(localDay().slice(0,7))
  return <MonthPlan key={month} {...props} month={month} changeMonth={setMonth}/>
}

const pillars=['Habits','Fitness','Nutrition']
function HealthFields({value,prefix='',edit,busy}:{value:RecordData;prefix?:string;edit:(key:string,text:string)=>void;busy:boolean}){
  return <div className="plan-fields">{pillars.map((name,i)=><label key={name}>{name}
    <textarea rows={2} value={value[prefix+name]??''} disabled={busy} maxLength={600}
      placeholder={(prefix&&value[name])||['A habit to repeat','Movement and recovery','A way to nourish yourself'][i]}
      onChange={e=>edit(prefix+name,e.target.value)}/>
  </label>)}</div>
}
function MonthPlan({store,ask,month,changeMonth}:PlannerProps & {month:string;changeMonth:(month:string)=>void}){
  const [day,setDay]=useState(localDay().startsWith(month)?localDay():month+'-01')
  const [view,choose]=useState<'Monthly'|'Weekly'|'Daily'>('Monthly')
  const weeks=monthWeeks(month)
  const week=weeks.find(item=>day>=item.start&&day<=item.end)!
  const {value,edit,busy,controls,dirty}=useEntry('month-'+month)
  const monthLabel=new Date(month+'-01T12:00:00').toLocaleDateString('en',{month:'long',year:'numeric'})
  const weekly=view==='Weekly'
  const prefix=weekly?week.start+'-':''
  const [changedDay,mark]=useState(false)
  function leave(){
    return !changedDay||confirm('Leave this day without saving the changes?')
  }
  return <section className="panel workspace-surface neon-card agent-form planner">
    <div className="plan-heading">
      <h2>{monthLabel}</h2>
      <input type="month" aria-label="Plan month" value={month} min="1000-01" max="9999-12" onChange={e=>{
        const next=e.target.value
        if(/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(next)&&e.target.validity.valid&&leave()&&(!dirty||confirm('Leave this month without saving the plan?')))changeMonth(next)
      }}/>
    </div>
    <div role="group" aria-label="Planning view" className="plan-tabs">
      {(['Monthly','Weekly','Daily'] as const).map(tab=><button key={tab} className="secondary-button" aria-pressed={tab===view}
        onClick={()=>{if(view!==tab&&leave()){mark(false);choose(tab)}}}>{tab}</button>)}
    </div>
    {view==='Daily'?<>
      <label>Day<input type="date" value={day} min={month+'-01'} max={weeks[weeks.length-1].end} onChange={e=>{
        if(e.target.value&&e.target.validity.valid&&leave()){mark(false);setDay(e.target.value)}
      }}/></label>
      <p>Week of {week.label} · {planForDay(day,value)('priority')||'Choose a priority for the month or week.'}</p>
      {dirty&&<p>Save your changes in Monthly or Weekly to update the dashboard defaults.</p>}
      <Practice key={day} day={day} store={store} ask={ask} plan={value} onDirty={mark}/>
    </>:<>
      {weekly&&<label>Week<select value={week.start} onChange={e=>setDay(e.target.value)}>
        {weeks.map(w=><option key={w.start} value={w.start}>{monthLabel.split(' ')[0]} {w.label}</option>)}
      </select></label>}
      <p>{weekly?'Adjust the monthly plan for this week. Leave a field empty to keep its monthly value.':'Start with the month. Each week inherits this plan, and each day uses its week until you save individual changes.'}</p>
      <label>{weekly?'Weekly':'Monthly'} priority<input value={value[prefix+'priority']??''} placeholder={weekly?value.priority:'What matters most?'} maxLength={300} disabled={busy} onChange={e=>edit(prefix+'priority',e.target.value)}/></label>
      <div className="plan-fields">{domains.map((d,i)=><label key={d.name}>
        <strong>{practices[i]} · {d.name}</strong>
        <small>{store.saved[d.vision]}</small>
        <textarea rows={4} maxLength={1200} value={value[prefix+d.name]??''} disabled={busy}
          placeholder={(weekly&&value[d.name])||actions(store.saved)[i]} onChange={e=>edit(prefix+d.name,e.target.value)}/>
      </label>)}</div>
      <HealthFields value={value} prefix={prefix} edit={edit} busy={busy}/>
      {controls}
      {!weekly?<div className="week-list">{weeks.map((w,i)=><button className="secondary-button" key={w.start} onClick={()=>{setDay(w.start);choose('Weekly')}}>
        <strong>Week {i+1}</strong><span>{w.label}</span><small>{value[w.start+'-priority']||value.priority||'Plan week'}</small>
      </button>)}</div>:<button className="primary-button" onClick={()=>choose('Daily')}>Plan a day</button>}
    </>}
  </section>
}

function PlannedDay({day,store,compact,ask}:{day:string;store:FrameworkStore;compact?:boolean;ask?:Ask}){
  const {value}=useEntry('month-'+day.slice(0,7))
  return <Practice day={day} store={store} compact={compact} ask={ask} plan={value}/>
}

export function Daily({store,compact,ask}:{store:FrameworkStore;compact?:boolean;ask?:Ask}) {
  const [day,choose] = useState(localDay)
  return <section className="panel workspace-surface neon-card agent-form">
    <h2>{compact?'Today':ask?'Lifestyle audit':'Daily roadmap'}</h2>
    {!compact && <label>Review a day<input type="date" max={localDay()} value={day} onChange={e=>{if(e.target.value)choose(e.target.value)}}/></label>}
    <PlannedDay key={day} day={day} store={store} compact={compact} ask={ask}/>
  </section>
}
function Practice({day,store,compact,ask,plan:parent,onDirty}:{day:string;store:FrameworkStore;compact?:boolean;ask?:Ask;plan:RecordData;onDirty?:(value:boolean)=>void}) {
  const inherit=planForDay(day,parent)
  const suggestions = actions(store.saved)
  const {value,edit,controls,busy,dirty} = useEntry('day-'+day, {
    priority:inherit('priority'),...Object.fromEntries(pillars.map(k=>[k,inherit(k)])),...Object.fromEntries(domains.map((d,i)=>[d.name,inherit(d.name)||suggestions[i]]))
  })
  useEffect(()=>{onDirty?.(dirty)},[onDirty,dirty])
  const health=pillars.filter(k=>value[k]).map(k=>k+' · '+value[k])
  const plan=[...domains.map((d,i)=>practices[i]+' · '+value[d.name]),...health].join('\n')
  const [creating,create]=useState(false)
  const [created,setCreated]=useState('')
  const [problem,report]=useState('')
  const title='Lifestyle audit · '+day
  const audit=[title,value.priority,...domains.map((d,i)=>[
    '## '+practices[i],store.saved[d.vision],
    ...['O','N','SYS'].map(code=>{const id=code+'-'+d.name.toUpperCase()+'-1';return store.saved[id]&&frameworkFields.find(f=>f.id===id)?.prompt+' '+store.saved[id]}),
    '- ['+(value['done'+i]==='yes'?'x':' ')+'] '+value[d.name]
  ].filter(Boolean).join('\n')),...health,value.reflection].filter(Boolean).join('\n\n')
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
    {pillars.filter(k=>value[k]).map(k=><label key={k} className="today-row">
      <input type="checkbox" disabled={busy} checked={value['done'+k]==='yes'} onChange={e=>edit('done'+k,e.target.checked?'yes':'no')}/>
      <span><strong>{k}</strong>{value[k]}</span>
    </label>)}
    {controls}<a href="#studio/lifestyle">Edit today’s plan</a>
  </>
  return <>
    {ask&&<p>Compare your goals with what you have time for. Save this plan to update the checklist for the selected day.</p>}
    <label>My priority<input disabled={busy} maxLength={300} value={value.priority ?? ''} onChange={e=>edit('priority',e.target.value)}/></label>
    <p>Adapt the inherited steps for this day. Save before leaving.</p>
    {domains.map((d,i)=><div key={d.name} className="agent-result agent-form">
      <strong>{practices[i]} · {d.name}</strong><p>{store.saved[d.vision]||'Add your Vision in the Framework.'}</p>
      {ask&&['O','N','SYS'].map(code=>{const id=code+'-'+d.name.toUpperCase()+'-1';return store.saved[id]&&<p key={id}>{frameworkFields.find(f=>f.id===id)?.prompt} {store.saved[id]}</p>})}
      <label>Next step<textarea rows={2} disabled={busy} maxLength={1200} value={value[d.name] ?? suggestions[i]} onChange={e=>edit(d.name,e.target.value)}/></label>
      <label><input type="checkbox" disabled={busy} checked={value['done'+i]==='yes'} onChange={e=>{edit(d.name,value[d.name] ?? suggestions[i]);edit('done'+i,e.target.checked?'yes':'no')}}/> Done</label>

    </div>)}
    <HealthFields value={value} edit={edit} busy={busy}/>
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

const circles=[
  {id:'close',label:'Close',hint:'Friend, courtship partner',color:'var(--theme-a)'},
  {id:'family',label:'Family',hint:'Spouse, child, relative',color:'var(--theme-c)'},
  {id:'network',label:'Network',hint:'Colleague, event contact',color:'color-mix(in srgb,var(--theme-b),white 36%)'},
]

export function RelationshipJournal({ask}:{ask:Ask}){
  const {value,edit,controls,busy,dirty}=useEntry('journal-relationships')
  const [current,select]=useState('')
  const [alias,name]=useState('')
  const [group,assign]=useState('close')
  const [role,describe]=useState('')
  const [style,setStyle]=useState('')
  const topics=[
    ['style','Personality style · What have I actually observed?'],
    ['emotions','Emotional mastery · How do I want to respond under pressure?'],
    ['presence','Presence · What helps them feel heard?'],
    ['communication','Communication · What pace and tone work for us?'],
    ['humour','Humour · What makes us laugh? Where are the boundaries?'],
    ['accountability','Accountability · What did I promise and when will I follow up?'],
    ['compatibility','Compatibility · Which values do we share? Where do our needs differ?'],
    ['next','Next conversation · What could I ask instead of assuming?'],
  ]
  const ids=Array.from(new Set(Object.keys(value).filter(k=>value[k]).map(k=>k.match(/\d+$/)?.[0]).filter((id):id is string=>!!id)))
  const person=(id:string)=>value['alias'+id]||'Reflection '+id
  const groups=circles.map(c=>({...c,people:ids.filter(id=>value['circle'+id]===c.id)}))
  const selected=ids.includes(current)?current:''
  const add=()=>{
    if(!alias.trim()||busy)return
    const id=String(Math.max(0,...ids.map(Number))+1)
    edit('alias'+id,alias.trim());edit('circle'+id,group);edit('role'+id,role.trim())
    edit('style'+id,style.trim());setStyle('');select(id);name('');describe('')
  }
  return <section className="panel workspace-surface neon-card people">
    <div className="people-grid">
      <div>
        <h2>Relationship circles</h2>
        <div className="circle-map" role="group" aria-label="Relationship circles">
          <svg viewBox="0 0 400 400" aria-hidden="true">
            {groups.map((c,i)=><circle key={c.id} cx="200" cy="200" r={72+50*i} fill="none" stroke={c.color} opacity=".65"/>)}
          </svg>
          <span className="person-center">You</span>
          {groups.map((c,i)=>c.people.map((id,j)=>{
            const angle=j*2*Math.PI/c.people.length+i*2-.86
            const radius=18+12.5*i
            return <button type="button" key={id} aria-pressed={id===selected} onClick={()=>select(id)}
              title={person(id)} aria-label={c.label+' · '+person(id)}
              style={{left:(50+Math.cos(angle)*radius).toFixed(3)+'%',top:(50+Math.sin(angle)*radius).toFixed(3)+'%',borderColor:c.color,color:c.color}}>
              {person(id).split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()}
            </button>
          }))}
        </div>
        <div className="circle-key">{groups.map(c=><span key={c.id} style={{color:c.color}}>{c.label} · {c.people.length}</span>)}</div>
      </div>
      <div className="agent-form">
        <h2>People</h2>
        <form className="agent-form" onSubmit={e=>{e.preventDefault();add()}}>
          <label>Name or initials<input maxLength={60} value={alias} onChange={e=>name(e.target.value)} required/></label>
          <label>Circle<select value={group} onChange={e=>assign(e.target.value)}>{groups.map(c=><option key={c.id} value={c.id}>{c.label} circle</option>)}</select></label>
          <label>Relationship<input maxLength={90} placeholder={groups.find(c=>c.id===group)?.hint} value={role} onChange={e=>describe(e.target.value)}/></label>
          <label>Personality style (optional)<input value={style} maxLength={650} placeholder="Prefers time to think before replying" onChange={e=>setStyle(e.target.value)}/></label>
          <button className="primary-button" disabled={busy||!alias.trim()}>Add person</button>
        </form>
        <div className="people-list">
          {!ids.length&&<p>Add someone to see them in your circles.</p>}
          {ids.map(id=><button key={id} onClick={()=>select(id)} aria-pressed={id===selected} className="secondary-button">
            <strong>{person(id)}</strong><small>{[groups.find(c=>c.id===value['circle'+id])?.label||'Choose circle',value['role'+id]].filter(Boolean).join(' · ')}</small>
          </button>)}
        </div>
      </div>
    </div>
    {selected&&<div className="agent-form person-details">
      <h3>{person(selected)}</h3>
      <div className="plan-fields">
        <label>Name or initials<input disabled={busy} value={value['alias'+selected]??''} maxLength={60} onChange={e=>edit('alias'+selected,e.target.value)}/></label>
        <label>Circle<select disabled={busy} value={value['circle'+selected]??''} onChange={e=>edit('circle'+selected,e.target.value)}>
          <option value="" disabled>Choose circle</option>{groups.map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
        </select></label>
        <label>Relationship<input disabled={busy} value={value['role'+selected]??''} maxLength={90} onChange={e=>edit('role'+selected,e.target.value)}/></label>
      </div>
      <button className="secondary-button" onClick={()=>ask('Help me explore possible personality styles from these observations. Ask clarifying questions, avoid fixed labels and suggest how to manage my emotions, listen and communicate. '+(value['style'+selected]||''))}>Explore style with Nexus</button>
      {topics.map(([id,title])=><label key={id}>{title}<textarea rows={2} disabled={busy} maxLength={650}
        value={value[id+selected]??''} onChange={e=>edit(id+selected,e.target.value)}/></label>)}
      <button className="secondary-button" disabled={!value['next'+selected]} onClick={()=>ask('Help me prepare to listen and speak honestly. '+value['next'+selected])}>Review next conversation with Nexus</button>
      <button className="secondary-button" disabled={busy} onClick={()=>{
        if(confirm('Remove '+person(selected)+' and their reflections when you next save?')){
          for(const k of ['alias','role','circle',...topics.map(t=>t[0])])edit(k+selected,'')
          select('')
        }
      }}>Remove person</button>
    </div>}
    {dirty&&<small>Save privately to keep changes across visits.</small>}
    {controls}
  </section>
}

type Creative = {social?:(text:string)=>void;answers?:Answers;ask?:Ask;media?:(tool:'music'|'thumbnail',text:string)=>void}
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
  return <section className={creative.media?'document-sheet':'agent-result agent-form'}>
    {!creative.media&&<h3>{skill==='write'?'Writing studio':'Work with your own AI'}</h3>}
    {skill==='write' && (paid ? <>
      {error && <p role="alert">Writing frameworks could not be loaded.</p>}
      {creative.media?<details className="templates"><summary>{guide?.name||'Templates'}</summary>
        {format&&<button className="secondary-button" onClick={()=>choose(undefined)}>Return to document</button>}
        {Object.entries(formats??{}).map(([key,g])=><button key={key} className="secondary-button" onClick={()=>choose(key as keyof Guides)}>{g.name}</button>)}
      </details>:<label>Writing format<select value={format ?? ''} onChange={e=>choose(e.target.value as keyof Guides)}>
        <option value="">Free writing</option>
        {Object.entries(formats ?? {}).map(([id,g])=><option key={id} value={id}>{g.name}</option>)}
      </select></label>}
    </> : !creative.media && <a href="/start#plans">Newsletter, landing page and thread frameworks · Expansion Codex</a>)}
    <Draft {...creative} key={skill+(format ?? '')} skill={skill} guide={guide} slot={'draft-'+(format || skill)}/>
  </section>
}

function Draft({skill,guide,slot,answers,media,social,ask:creativeAsk}:{skill:Skill;guide?:Guides[keyof Guides];slot:string}&Creative) {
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
  const writing=!!media && skill==='write'
  const text=value.draft??''
  const page=<textarea aria-label="Working draft" placeholder="Start writing…" rows={writing?16:5} disabled={busy||generating} maxLength={24000} value={text} onChange={e=>edit('draft',e.target.value)}/>
  return <>
    {writing && <div className="document-page">
      <div role="group" aria-label="Business tools" className="media-rail">
        <button title="Create thumbnail" aria-label="Create thumbnail" onClick={()=>media('thumbnail',text||value.brief||'')}><ImageIcon/></button>
        <button title="Create track" aria-label="Create track" onClick={()=>media('music',text||value.brief||'')}><Music/></button>
        <button title="Review draft with Nexus" aria-label="Review draft with Nexus" disabled={!text.trim()} onClick={()=>creativeAsk?.('Help me edit this draft.\n'+text.slice(0,5900))}><Orbit/></button>
        <button title="Full-screen writing" aria-label="Full-screen writing" onClick={()=>editor.current?.showModal()}><Maximize2/></button>
      </div>
      <div className="document-paper">
        <input aria-label="Document title" placeholder="Untitled" maxLength={140} disabled={busy} value={value.title??''} onChange={e=>edit('title',e.target.value)}/>
        {page}
        <small>{text.trim()?text.trim().split(/\s+/).length:0} words</small>
      </div>
    </div>}
    {writing && !generating && controls}
    {(!writing||guide)&&<details className="writing-help" open><summary>{guide?.name||'Prompt and brief'}</summary>
    {skill==='write'&&answers&&<details><summary>Bring in a VISIONS answer</summary>
      <p>Choose a line to add to your brief. Review the brief before sharing.</p>
      {frameworkFields.filter(f=>answers[f.id]&&f.domain==='Mind').map(f=><button key={f.id} className="secondary-button" disabled={busy||generating} onClick={()=>edit('brief',[value.brief,answers[f.id]].filter(Boolean).join('\n').slice(0,6000))}>{f.prompt} · {answers[f.id]}</button>)}
      <a href="#framework">Open framework</a>
    </details>}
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
    </details>}
    {!writing&&<label>Working draft · paste or write your result{page}</label>}
    {skill==='write'&&media&&<>
      {social&&<button className="secondary-button" disabled={busy||!text.trim()} onClick={()=>social(text)}>Adapt for social</button>}
      <dialog ref={editor} className="focus-writing" aria-label="Full-screen writing">
        <div>
          <div className="agent-actions"><button className="primary-button" onClick={()=>{editor.current?.close();media('thumbnail',value.draft||value.brief||'')}}>Create thumbnail</button>
          <button className="primary-button" onClick={()=>{editor.current?.close();media('music',value.draft||value.brief||'')}}>Create track</button>
          <button className="secondary-button" onClick={()=>editor.current?.close()}>Exit full screen</button></div>
          <textarea aria-label="Full-screen draft" placeholder="Begin writing…" value={value.draft??''} maxLength={24000} disabled={busy} onChange={e=>edit('draft',e.target.value)}/>
          <div className="focus-save">{controls}</div>
        </div>
      </dialog>
    </>}
    {guide && <p>{guide.review}</p>}
    {!writing&&!generating && controls}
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
