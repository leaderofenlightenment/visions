'use client'

import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Coach } from './coach'
import { clearGeminiConnection } from './gemini-connection'
import { agentFetch } from './client'
import { VoiceAgent } from './voice'

function VoicePanel({ upgrade }: { upgrade?: string }) {
  const [state, setState] = useState('Checking voice access…')
  const [annual, setAnnual] = useState(false)
  useEffect(() => {
    let live = true
    void agentFetch<{ tier: string }>('/api/voice/token').then(result => {
      if (live) { setAnnual(result.tier === 'annual_333'); setState('') }
    }).catch(error => { if (live) setState(error.message) })
    return () => { live = false }
  }, [])
  if (state) return <p role="status">{state}</p>
  if (annual) return <VoiceAgent embedded/>
  return <div><p>Live voice is part of VISIONS Expansion Codex.</p>{upgrade && <a href={upgrade}>Explore Annual · $333/year</a>}</div>
}

export function CoachLauncher({ upgrade }: { upgrade?: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [activated, setActivated] = useState(false)
  const [panel, setPanel] = useState<'chat' | 'voice' | 'codex'>('chat')

  function show() {
    if (!ref.current?.open) ref.current?.showModal()
    setOpen(true)
    setActivated(true)
  }

  useEffect(() => {
    function fromHash() {
      if (window.location.hash === '#coach') show()
      if (window.location.hash === '#account') ref.current?.close()
    }
    function resetAccount() {
      clearGeminiConnection()
      ref.current?.close()
      setOpen(false)
      setActivated(false)
      setPanel('chat')
    }
    window.addEventListener('hashchange', fromHash)
    window.addEventListener('visions-account', resetAccount)
    if (window.location.hash === '#coach') queueMicrotask(fromHash)
    return () => {
      window.removeEventListener('hashchange', fromHash)
      window.removeEventListener('visions-account', resetAccount)
    }
  }, [])

  return <>
    <button type="button" className="agent-orb primary-button" aria-haspopup="dialog" aria-expanded={open} onClick={show}><Sparkles size={17}/> VISIONS Coach</button>
    <dialog className="workspace-dialog coach-drawer" ref={ref} aria-labelledby="coach-drawer-title" onClose={() => setOpen(false)}>
      <header className="coach-drawer-header"><h2 id="coach-drawer-title">VISIONS Coach</h2>
        <button type="button" className="secondary-button" onClick={() => ref.current?.close()}>Close</button>
      </header>
      <div className="studio-actions" role="group" aria-label="Coach mode">
        <button type="button" className="secondary-button" aria-pressed={panel === 'chat'} onClick={() => setPanel('chat')}>Chat</button>
        <button type="button" className="secondary-button" aria-pressed={panel === 'voice'} onClick={() => setPanel('voice')}>Voice</button>
        <button type="button" className="secondary-button" aria-pressed={panel === 'codex'} onClick={() => setPanel('codex')}>Personal Codex</button>
      </div>
      <div hidden={panel === 'voice'}>{activated && <Coach view={panel === 'codex' ? 'codex' : 'console'} upgrade={upgrade}
        onAccount={() => ref.current?.close()}/>}</div>
      {open && panel === 'voice' && <VoicePanel upgrade={upgrade}/>}
    </dialog>
  </>
}
