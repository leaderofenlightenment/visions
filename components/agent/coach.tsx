'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Markdown from 'react-markdown'
import { emptyCodex, frameworks, pillars, type Codex, type Framework } from '@/lib/ai/journey'
import { GeminiConnection, useGeminiConnection } from './gemini-connection'
import { agentFetch } from './client'

type Account = { welcomeRemaining?: number | null; codex: Codex; revision: number; tier: string; usage: Record<string, number>; limits: Record<string, number> }
type Message = { role: 'user' | 'assistant'; text: string }
const conversationKey = 'visions-active-conversation'
const quotas = ['coach', 'voice', 'content', 'thumbnail', 'music']
const usageLabels = { coach: 'Coach messages today', voice: 'Voice seconds this month', content: 'Content runs this month', thumbnail: 'Thumbnails this month', music: 'Music credits this month' }

export function Coach({ view = 'full', upgrade, onAccount }: { view?: 'console' | 'codex' | 'full'; upgrade?: string; onAccount?: () => void }) {
  const userKey = useGeminiConnection()
  const [account, setAccount] = useState<Account>()
  const [codex, setCodex] = useState(emptyCodex)
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [conversation, setConversation] = useState('')
  const [framework, setFramework] = useState<Framework>('general')
  const [consent, setConsent] = useState(false)
  const [memory, setMemory] = useState(false)
  const [busy, setBusy] = useState(false)
  const needsKey = account?.tier === 'free' && account.welcomeRemaining === 0
  const requiresVerification = account?.tier === 'free' && account.welcomeRemaining === null
  const [status, setStatus] = useState('Opening your workspace…')

  useEffect(() => {
    let current = true
    void agentFetch<Account>('/api/agent/codex').then(async data => {
      if (!current) return
      const id = localStorage.getItem(conversationKey) || crypto.randomUUID()
      localStorage.setItem(conversationKey, id)
      setConversation(id)
      setAccount(data)
      setCodex(data.codex)
      setStatus('')
      const result = await agentFetch<{ messages: Message[] }>('/api/agent/chat?conversation=' + encodeURIComponent(id))
      if (current) setMessages(result.messages)
    }).catch(error => { if (current) setStatus(error.message) })
    return () => { current = false }
  }, [])

  async function saveCodex() {
    if (!account || busy) return
    setBusy(true)
    setStatus('')
    try {
      const result = await agentFetch<{ revision: number }>('/api/agent/codex', { codex, revision: account.revision }, 'PUT')
      setAccount({ ...account, revision: result.revision })
      setStatus('Personal Codex saved.')
    } catch (error) { setStatus((error as Error).message) }
    finally { setBusy(false) }
  }

  async function send() {
    if (!conversation || !consent || !message.trim() || busy) return
    setBusy(true)
    setStatus('')
    try {
      const userMessage = message.trim()
      const result = await agentFetch<{ answer: string }>('/api/agent/chat', {
        message: userMessage, conversation, framework, includeCodex: memory, consent, requestId: crypto.randomUUID(),
      }, 'POST', needsKey ? userKey || undefined : undefined)
      setMessages(current => [...current, { role: 'user', text: userMessage }, { role: 'assistant', text: result.answer }])
      setMessage('')
      const refreshed = await agentFetch<Account>('/api/agent/codex')
      setAccount(refreshed)
    } catch (error) { setStatus((error as Error).message) }
    finally { setBusy(false) }
  }

  function newConversation() {
    const id = crypto.randomUUID()
    localStorage.setItem(conversationKey, id)
    setConversation(id)
    setMessages([])
    setStatus('New conversation ready.')
  }

  return <>
    {status && <p role="status">{status}</p>}
    {!account && <Link href="/#account" onClick={onAccount}>Account and settings</Link>}
    {account && <div className={view === 'full' ? 'agent-columns' : ''}>
      {view !== 'codex' && <section className="panel agent-card">
        <h2>VISIONS Coach</h2>
        <p className="muted">Ask a question across business, lifestyle, or relationships.</p>
        <button className="secondary-button" type="button" disabled={busy} onClick={newConversation}>New conversation</button>
        <div className="agent-messages" aria-live="polite">{messages.map((entry, index) => <article key={index}>
          <strong>{entry.role === 'user' ? 'You' : 'VISIONS'}</strong>
          <Markdown skipHtml disallowedElements={['img']}>{entry.text}</Markdown>
        </article>)}</div>
        <form className="agent-form" onSubmit={event => { event.preventDefault(); void send() }}>
          <label>Framework<select value={framework} onChange={event => setFramework(event.target.value as Framework)}>
            {frameworks.map(key => <option key={key} value={key}>{key}</option>)}
          </select></label>
          <label>Message<textarea required rows={5} maxLength={6000} value={message} onChange={event => setMessage(event.target.value)}/></label>
          <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/> Allow VISIONS to send this message and recent turns to an AI provider</label>
          <label><input type="checkbox" checked={memory} onChange={event => setMemory(event.target.checked)}/> Include my saved Personal Codex</label>
          <button className="primary-button" disabled={busy || !consent || requiresVerification || (needsKey && !userKey)}>{busy ? 'Working…' : 'Send message'}</button>
        </form>
        {account.tier === 'free' && typeof account.welcomeRemaining === 'number' && <p>{account.welcomeRemaining} welcome messages remaining. The allowance is one-time.</p>}
        {requiresVerification && <p>Confirm your account email to unlock your welcome messages.</p>}
        {needsKey && <GeminiConnection upgrade={upgrade}/>}
      </section>}
      {view !== 'console' && <section className="panel agent-card">
        <h2>Personal Codex</h2>
        <form className="agent-form" onSubmit={event => { event.preventDefault(); void saveCodex() }}>
          {pillars.map(key => <label key={key}>{key === 'tone' ? 'Tone of voice' : key === 'wit' ? 'Wit and humour' : key[0].toUpperCase() + key.slice(1)}
            <textarea rows={2} maxLength={2400} value={codex[key]} onChange={event => setCodex(current => ({ ...current, [key]: event.target.value }))}/>
          </label>)}
          <button className="primary-button" disabled={busy}>Save private Codex</button>
        </form>
        <h3>{account.tier === 'annual_333' ? 'Annual allowance' : 'Free allowance'}</h3>
        {account.tier === 'free' && <p>Welcome messages remaining: {account.welcomeRemaining ?? 'Confirm your email'}</p>}
        {(account.tier === 'free' ? quotas.filter(key => key !== 'coach') : quotas).map(key => <div key={key} className="agent-quota">
          <span>{usageLabels[key as keyof typeof usageLabels]}</span>
          {account.limits[key] ? <><meter min={0} max={account.limits[key]} value={Math.min(account.limits[key], account.usage[key] ?? 0)}
            aria-label={usageLabels[key as keyof typeof usageLabels]}/><span>{account.usage[key] ?? 0}/{account.limits[key]}</span></> : <span>Annual</span>}
        </div>)}
      </section>}
    </div>}
  </>
}
