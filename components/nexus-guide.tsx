'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Mic, Network, Orbit, Plus, Square } from 'lucide-react'
import { Dialog } from './dialog'
import Markdown from 'react-markdown'
import { agentFetch, ManagedError } from './agent/client'
import { useCatalog } from './ai-database'
import { providerIds,providers,type Provider } from '@/lib/ai/models'
import { writeWorkspace } from './knowledge/client'
type Message = { role:'user'|'assistant'; text:string }
type Dictation = {
  start():void; stop():void; abort():void
  onresult:(e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void
  onerror:()=>void; onend:()=>void
}
type SpeechWindow = Window & {SpeechRecognition?:new()=>Dictation; webkitSpeechRecognition?:new()=>Dictation}
const database='/#learn/ai'
const signIn='/#account'
const selectionKey='visions-nexus-model'
function rememberModel(id:string){
  try{sessionStorage.setItem(selectionKey,id)}catch{}
}

export function NexusGuide({signedIn,signal,network,showGraph,initial,openChat,embedded=false}:{
  signedIn:boolean; signal:ReactNode; network:ReactNode; embedded?:boolean; showGraph:boolean; initial:string; openChat:()=>void
}) {
  const {catalog,error}=useCatalog(signedIn)
  const [choice,pick]=useState(()=>{
    try{return sessionStorage.getItem(selectionKey)||''}catch{return ''}
  })
  const [blocked,block]=useState<string[]>([])
  const options=[
    {id:'managed',name:catalog.managed?'VISIONS · '+catalog.managed:'VISIONS · Gemini',ready:!!catalog.managed},
    ...providerIds.flatMap(p=>catalog.connected[p]?.map(m=>({id:p+':'+m,name:m,ready:true}))??[{id:p,name:providers[p],ready:false}])
  ]
  const available=options.filter(o=>o.ready&&!blocked.includes(o.id))
  const model=available.find(o=>o.id===choice)||(!choice?available[0]:undefined)
  const key='visions-active-conversation'+(model&&model.id!=='managed'?':'+model.id:'')
  const [share,setShare]=useState(false)
  const menu=useRef<HTMLDetailsElement>(null)
  const [conversation,setId]=useState('')
  const [messages,setMessages]=useState<Message[]>([])
  const [message,setMessage]=useState(initial)
  const [status,notify]=useState('')
  const [busy,setBusy]=useState(false)
  const [listening,listen]=useState(false)
  const mic=useRef<Dictation|null>(null)
  const input=useRef<HTMLTextAreaElement>(null)
  const log=useRef<HTMLDivElement>(null)
  const serial=useRef(0)
  useEffect(()=>{
    if(!signedIn||!model?.id)return
    let active=true
    const token=++serial.current
    let id=crypto.randomUUID() as string
    if(embedded&&initial){queueMicrotask(()=>{if(active)setId(id)});return ()=>{active=false}}
    try { id=localStorage.getItem(key)||id; localStorage.setItem(key,id) } catch {}
    agentFetch<{messages:Message[]}>('/api/agent/chat?conversation='+encodeURIComponent(id))
      .then(data=>{if(active&&token===serial.current)setMessages(data.messages??[])})
      .catch(()=>{if(active&&token===serial.current)notify('Could not load chat history. Start a new chat or try again.')})
      .finally(()=>{if(active&&token===serial.current)setId(id)})
    return ()=>{active=false}
  },[signedIn,embedded,initial,key,model?.id])
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[messages,showGraph])
  useEffect(()=>()=>{const speech=mic.current;mic.current=null;speech?.abort()},[showGraph])
  function reset() {
    serial.current++
    const id=crypto.randomUUID()
    if(!embedded||!initial)try {localStorage.setItem(key,id)} catch {}
    setId(id); setMessages([]);setMessage('');setShare(false);notify('');input.current?.focus()
  }
  function dictate() {
    if(mic.current){mic.current.stop();return}
    const browser=window as SpeechWindow
    const Speech=browser.SpeechRecognition??browser.webkitSpeechRecognition
    if(!Speech){notify('Use the microphone on your keyboard to dictate in this browser.');return}
    if(!confirm('Your browser may send audio to its speech service. Transcribe one voice note for review?')) return
    const speech=new Speech()
    mic.current=speech
    speech.onresult=e=>{
      if(mic.current===speech)setMessage(old=>[old,e.results[0][0].transcript].filter(Boolean).join(' ').slice(0,6000))
    }
    speech.onerror=()=>{if(mic.current===speech)notify('Dictation unavailable. Check microphone access or use keyboard dictation.')}
    speech.onend=()=>{if(mic.current===speech){mic.current=null;listen(false)}}
    try {speech.start();listen(true);notify('')} catch {speech.onerror();speech.onend()}
  }
  async function send(){
    const text=message.trim()
    if(!text||busy||!conversation||!model||listening)return
    rememberModel(model.id);setBusy(true);notify('')
    try{
      const [provider,id]=model.id.split(':')
      const result=await agentFetch<{answer:string}>('/api/agent/chat',{
        conversation,message:text,framework:'general',consent:true,includeCodex:false,requestId:crypto.randomUUID(),
        context:share,...(id?{personal:{provider:provider as Provider,model:id}}:{})
      })
      setMessages(old=>[...old,{role:'user',text},{role:'assistant',text:result.answer}])
      setMessage('')
    }catch(error){
      if(error instanceof ManagedError&&[402,422].includes(error.status)){
        block(prev=>[...prev,model.id]);pick(model.id)
        notify('Model unavailable. Choose another or reconnect in AI Database.')
      }else notify((error as Error).message)
    }
    finally{setBusy(false)}
  }
  async function save(text:string){
    setBusy(true)
    try{await writeWorkspace('',{action:'capture',body:text});notify('Saved in your Inbox.')}
    catch(error){notify((error as Error).message)}
    finally{setBusy(false)}
  }
  return <section className={embedded?'guide-shell mini-guide':'guide-shell panel workspace-surface neon-card'} aria-label="Nexus philosophical guide">
    {!embedded&&<div className="guide-switch">
      <button aria-pressed={!showGraph} onClick={openChat}><Orbit size={16}/>Guide</button>
      <a href="#dashboard/network" aria-current={showGraph?'page':undefined} onClick={()=>{listen(false)}}><Network size={16}/>Neural network</a>
    </div>}
    {!embedded&&<hr/>}
    {showGraph ? <>{network}<p className="muted">Select VISIONS Core to talk with Nexus.</p></> : <>
      {!embedded&&<div className={'guide-signal'+(messages.length||embedded?' compact':'')} data-active={busy||listening}>
        {signal}
      </div>}
      {!embedded&&<><h1>Nexus</h1><p className="guide-sub">Philosophical guide</p><hr/></>}
      {!!messages.length && <div className="guide-log" ref={log} role="log">{messages.map((m,i)=><article key={i}>
        <strong>{m.role==='user'?'You':'Nexus'}</strong>
        <Markdown skipHtml disallowedElements={['img']}>{m.text}</Markdown>
        {m.role==='assistant'&&<button disabled={busy} onClick={()=>void save(m.text)}>Save to Inbox</button>}
      </article>)}</div>}
      <form className="guide-box" onSubmit={e=>{e.preventDefault();void send()}}>
        <textarea rows={2} ref={input} aria-label="Message Nexus" placeholder="What’s on your mind?" maxLength={6000} disabled={busy}
          value={message} onChange={e=>setMessage(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia?.('(pointer:fine)').matches){e.preventDefault();void send()}}}/>
        <div className="guide-tools">
          <button type="button" onClick={reset} disabled={busy||listening} aria-label="New chat" title="New chat"><Plus size={19}/></button>
          <details ref={menu} className="model-menu">
            <summary aria-label="Choose model"><span className={model?'model-on':''}>{model?.name||'Models'}</span> ▾</summary>
            <div>
              {options.map(o=><button key={o.id} type="button" className="model-option" aria-pressed={model?.id===o.id}
                disabled={busy||listening||!o.ready||blocked.includes(o.id)} onClick={()=>{
                  if(menu.current)menu.current.open=false
                  if(model?.id!==o.id){
                    serial.current++;setId('');setMessages([]);rememberModel(o.id)
                    pick(o.id);setShare(false);notify('')
                  }
                }}><span>{o.name}</span></button>)}
              <a href={database}>AI Database ↗</a>
            </div>
          </details>
          <button type="button" title="Dictate a voice note" disabled={busy} aria-label={listening?'Stop dictation':'Dictate voice note'} onClick={dictate}>{listening?<Square size={17}/>:<Mic size={19}/>}</button>
          <button className="send-guide" aria-label="Send message" disabled={!message.trim()||busy||listening||!conversation||!model}><ArrowUp size={21}/></button>
        </div>
        <label className="memory-toggle">VISIONS Context Database
          <input type="checkbox" role="switch" disabled={!signedIn||busy} checked={share} onChange={e=>setShare(e.target.checked)}/>
        </label>
        {share&&<small>Each send includes saved VISIONS answers and relevant or recent notes. Earlier turns remain in chat until you start a new one.</small>}
      </form>
      <div role="status">{listening?'Listening…':busy?'Working…':status}</div>
      {!signedIn?<a className="secondary-button" href={signIn}>Sign in to chat</a>:model?
        <small>Sending shares this message and recent turns with {model.id==='managed'?'Gemini':providers[model.id.split(':')[0] as Provider]}. Chats are saved privately.</small>:
        <a className="muted" href={database}>{error||(available.length?'Choose a model':'Connect a model')} · AI Database ↗</a>}
    </>}
  </section>
}

export function FloatingNexus({initial='',signedIn=true,inline=false}:{initial?:string;signedIn?:boolean;inline?:boolean}){
  const [open,show]=useState(false)
  useEffect(()=>{
    if(!open)return
    function close(){show(false)}
    window.addEventListener('hashchange',close)
    return ()=>window.removeEventListener('hashchange',close)
  },[open])
  return <>
    <button type="button" className={inline?'secondary-button':'floating-nexus'} title="Ask Nexus" aria-label="Ask Nexus" onClick={()=>show(true)}>
      <Orbit size={22}/>{inline&&' Ask Nexus'}
    </button>
    {open&&<Dialog title="Nexus" onClose={()=>show(false)}>
      <NexusGuide signedIn={signedIn} embedded initial={initial} signal={null} network={null} showGraph={false} openChat={()=>{}}/>
    </Dialog>}
  </>
}
