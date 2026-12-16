'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, Mic, Network, Orbit, Plus, Square } from 'lucide-react'
import Markdown from 'react-markdown'
import { agentFetch } from './agent/client'
import { GeminiConnection, useGeminiConnection } from './agent/gemini-connection'
import { VoiceAgent } from './agent/voice'
import { domains, frameworkFields, type Answers } from '@/lib/examination'
import { writeWorkspace } from './knowledge/client'
import type { Framework } from '@/lib/ai/journey'

type Message = { role:'user'|'assistant'; text:string }
type Dictation = {
  start():void; stop():void; abort():void
  onresult:(e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void
  onerror:()=>void; onend:()=>void
}
type SpeechWindow = Window & {SpeechRecognition?:new()=>Dictation; webkitSpeechRecognition?:new()=>Dictation}
const key = 'visions-active-conversation'

function Waves() {
  return <svg viewBox="0 -42 1000 300" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="nexus-wave"><stop stopColor="var(--theme-a)" stopOpacity="0"/><stop offset=".2" stopColor="var(--theme-a)"/><stop offset=".52" stopColor="var(--theme-b)"/><stop offset=".8" stopColor="var(--theme-c)"/><stop offset="1" stopColor="var(--theme-c)" stopOpacity="0"/></linearGradient></defs>
    {Array.from({length:32},(_,i)=><path key={i} fill="none" stroke="url(#nexus-wave)" strokeWidth=".85" opacity=".55"
      d={`M0 ${106+i*.6} C180 ${-45+i*8} 258 ${310-i*5} 480 ${102-i} S770 ${-66+i*10} 1000 ${122-i}`}/>)}
  </svg>
}

export function NexusGuide({paid,signedIn,answers,network,showGraph,initial,openChat,embedded=false}:{
  paid:boolean; signedIn:boolean; answers:Answers; network:ReactNode; embedded?:boolean; showGraph:boolean; initial:string; openChat:()=>void
}) {
  const apiKey=useGeminiConnection()
  const [conversation,setId]=useState('')
  const [messages,setMessages]=useState<Message[]>([])
  const [message,setMessage]=useState(initial)
  const [mode,setMode]=useState<Framework>('general')
  const [share,setShare]=useState<string[]>([])
  const [template,setTemplate]=useState('')
  const [status,notify]=useState('')
  const [busy,setBusy]=useState(false)
  const [listening,listen]=useState(false)
  const [voice,setVoice]=useState(false)
  const mic=useRef<Dictation|null>(null)
  const input=useRef<HTMLTextAreaElement>(null)
  const log=useRef<HTMLDivElement>(null)
  const serial=useRef(0)
  useEffect(()=>{
    if(!signedIn) return
    let active=true
    const token=++serial.current
    let id=crypto.randomUUID() as string
    if(embedded){queueMicrotask(()=>{if(active)setId(id)});return ()=>{active=false}}
    try { id=localStorage.getItem(key)||id; localStorage.setItem(key,id) } catch {}
    agentFetch<{messages:Message[]}>('/api/agent/chat?conversation='+encodeURIComponent(id))
      .then(data=>{if(active&&token===serial.current)setMessages(data.messages??[])})
      .catch(()=>{if(active&&token===serial.current)notify('Could not load chat history. Start a new chat or try again.')})
      .finally(()=>{if(active&&token===serial.current)setId(id)})
    return ()=>{active=false}
  },[signedIn,embedded])
  useEffect(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight},[messages,showGraph])
  useEffect(()=>()=>{const speech=mic.current;mic.current=null;speech?.abort()},[showGraph])
  function reset() {
    serial.current++
    const id=crypto.randomUUID()
    if(!embedded)try {localStorage.setItem(key,id)} catch {}
    setId(id); setMessages([]);setMessage('');setShare([]);setTemplate('');notify('');setMode('general');input.current?.focus()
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
    if(!text||busy||!conversation||(!paid&&!apiKey)||listening)return
    setBusy(true);notify('')
    try{
      const result=await agentFetch<{answer:string}>('/api/agent/chat',{
        conversation,message:text,framework:mode,consent:true,includeCodex:false,requestId:crypto.randomUUID(),
        fields:share,...(paid&&template?{template}:{})
      },'POST',paid?undefined:apiKey)
      setMessages(old=>[...old,{role:'user',text},{role:'assistant',text:result.answer}])
      setMessage('');setShare([])
    }catch(error){notify((error as Error).message)}
    finally{setBusy(false)}
  }
  async function save(text:string){
    setBusy(true)
    try{await writeWorkspace('',{action:'capture',body:text});notify('Saved in your Inbox.')}
    catch(error){notify((error as Error).message)}
    finally{setBusy(false)}
  }
  return <section className="guide-shell" aria-label="Nexus philosophical guide">
    {!embedded&&<div className="guide-switch">
      <button aria-pressed={!showGraph} onClick={openChat}><Orbit size={16}/>Guide</button>
      <a href="#dashboard/network" aria-current={showGraph?'page':undefined} onClick={()=>{listen(false);setVoice(false)}}><Network size={16}/>Neural network</a>
    </div>}
    {showGraph ? <>{network}<p className="muted">Select VISIONS Core to talk with Nexus.</p></> : <>
      <div className={'guide-signal'+(messages.length||embedded?' compact':'')} data-active={busy||listening}>
        <Waves/><button className="guide-orb" aria-label="Talk with Nexus" onClick={()=>input.current?.focus()}/>
      </div>
      <h1>Nexus</h1><p className="guide-sub">Philosophical guide</p>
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
          <select aria-label="Conversation focus" value={mode} disabled={busy} onChange={e=>setMode(e.target.value as Framework)}>
            <option value="general">General</option><option value="business">Business</option><option value="lifestyle">Lifestyle</option><option value="relationships">Relationships</option>
          </select>
          <button type="button" title="Dictate a voice note" disabled={busy} aria-label={listening?'Stop dictation':'Dictate voice note'} onClick={dictate}>{listening?<Square size={17}/>:<Mic size={19}/>}</button>
          <button className="send-guide" aria-label="Send message" disabled={!message.trim()||busy||listening||!conversation||(!paid&&!apiKey)}><ArrowUp size={21}/></button>
        </div>
      </form>
      <div role="status">{listening?'Listening…':busy?'Working…':status}</div>
      {!signedIn?<a className="secondary-button" href="#account">Sign in to chat</a>:<>
        <details className="guide-context">
          <summary>Context · {share.length} selected{template?' · '+template:''}</summary>
          <p>Choose answers to send once. Shared details may appear in later turns. Start a new chat to change topics privately.</p>
          {domains.map(d=><details key={d.name}><summary>{d.name}</summary>
            {frameworkFields.filter(f=>f.domain===d.name&&answers[f.id]&&(paid||f.core)).map(f=><label key={f.id}>
              <input type="checkbox" disabled={busy} checked={share.includes(f.id)} onChange={e=>setShare(e.target.checked?[...share,f.id]:share.filter(id=>id!==f.id))}/>
              {f.prompt} <strong>{answers[f.id]}</strong></label>)}
            <a href="#framework">Edit framework</a>
          </details>)}
          {paid&&<label>Writing template <select value={template} onChange={e=>setTemplate(e.target.value)}>
            <option value="">None</option><option value="newsletter">Newsletter</option><option value="landing">Landing page</option><option value="thread">Thread</option></select></label>}
        </details>
        <small>Sending shares your message, recent turns and selected answers with Gemini. Chats are saved privately.</small>
        {!paid&&<details className="key-link"><summary>{apiKey?'Your Gemini key':'Connect Gemini to chat'}</summary><GeminiConnection/></details>}
        {paid&&<><button className="secondary-button" disabled={listening} onClick={()=>setVoice(!voice)}>{voice?'Close voice':'Live voice'}</button>{voice&&<VoiceAgent embedded/>}</>}
      </>}
    </>}
  </section>
}
