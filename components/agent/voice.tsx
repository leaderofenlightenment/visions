'use client'

import { useEffect, useRef, useState } from 'react'
import { Mic } from 'lucide-react'
import { voiceFrameworks, type VoiceFramework } from '@/lib/ai/journey'
import { ManagedError } from './client'

const modes = { general: 'Daily coach', fitness: 'Fitness check-in', people_vault: 'People Vault logger', roleplay: 'Boundary roleplay' }
const socketEndpoint = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained'

type Active = {
  audio: AudioContext; media: MediaStream; socket?: WebSocket; sessionId?: string; expires?: number
  nodes: Set<AudioBufferSourceNode>; playAt: number; ready: boolean; transcript: string
}

function packet(audio: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(audio)))
}

function stopPlayback(call: Active) {
  for (const node of call.nodes) { try { node.stop() } catch {} }
  call.nodes.clear()
  call.playAt = call.audio.currentTime
}

function play(call: Active, data: string) {
  if (data.length > 240000 || call.nodes.size > 60) return
  const decoded = atob(data)
  const buffer = call.audio.createBuffer(1, Math.floor(decoded.length / 2), 24000)
  const channel = buffer.getChannelData(0)
  for (let i = 0; i < channel.length; i++) {
    const value = decoded.charCodeAt(i * 2) | decoded.charCodeAt(i * 2 + 1) << 8
    channel[i] = (value > 32767 ? value - 65536 : value) / 32768
  }
  const node = call.audio.createBufferSource()
  node.buffer = buffer
  node.connect(call.audio.destination)
  const time = Math.max(call.playAt, call.audio.currentTime + .03)
  call.playAt = time + buffer.duration
  call.nodes.add(node)
  node.onended = () => { call.nodes.delete(node); node.disconnect() }
  node.start(time)
}

export function VoiceAgent({ initial = 'general', inline = false, embedded = false }: { initial?: VoiceFramework; inline?: boolean; embedded?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const mounted = useRef(false)
  const active = useRef<Active | null>(null)
  const mic = useRef(false)
  const hands = useRef(true)
  const save = useRef(false)
  const pending = useRef(false)
  const [framework, setFramework] = useState<VoiceFramework>(initial)
  const [handsFree, setHandsFree] = useState(true)
  const [consent, setConsent] = useState(false)
  const [includeCodex, setIncludeCodex] = useState(false)
  const [saveTranscript, setSaveTranscript] = useState(false)
  const [status, setStatus] = useState('')
  const [caption, setCaption] = useState('')
  const [remaining, setRemaining] = useState<number>()
  const [level, setLevel] = useState(0)
  const [live, setLive] = useState(false)
  const [activeFramework, setActiveFramework] = useState<VoiceFramework>(initial)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      const call = active.current
      active.current = null
      call?.socket?.close()
      call?.media.getTracks().forEach(track => track.stop())
      if (call) void call.audio.close().catch(() => undefined)
      if (call?.sessionId) {
        void fetch('/api/voice/complete', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: call.sessionId, transcript: save.current ? call.transcript : '' }),
        }).catch(() => undefined)
      }
    }
  }, [])

  function closeCall(message = '', publish = true) {
    const call = active.current
    active.current = null
    mic.current = false
    call?.socket?.close()
    call?.media.getTracks().forEach(track => track.stop())
    if (call) { stopPlayback(call); void call.audio.close().catch(() => undefined) }
    setLive(false)
    setRemaining(undefined)
    setLevel(0)
    if (message) setStatus(message)
    if (call?.sessionId) {
      void fetch('/api/voice/complete', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: call.sessionId, transcript: publish && save.current ? call.transcript : '' }),
      }).then(response => { if (!response.ok && publish && save.current) setStatus('The call ended. The transcript could not be saved.') })
        .catch(() => { if (publish && save.current) setStatus('The call ended. The transcript could not be saved.') })
    }
  }

  async function start(selected: VoiceFramework) {
    if (pending.current || active.current || !consent) return
    pending.current = true
    setActiveFramework(selected)
    setStatus('Requesting microphone access…')
    setCaption('')
    let audio: AudioContext | undefined
    let media: MediaStream | undefined
    try {
      audio = new AudioContext()
      await audio.resume()
      media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
      await audio.audioWorklet.addModule('/visions-pcm.js')
      if (!mounted.current || (!embedded && !dialog.current?.open)) { media.getTracks().forEach(track => track.stop()); await audio.close(); return }
      const call: Active = { audio, media, nodes: new Set(), playAt: 0, ready: false, transcript: '' }
      active.current = call
      save.current = saveTranscript
      setLive(true)
      setStatus('Connecting to VISIONS Voice…')
      const response = await fetch('/api/voice/token', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ framework: selected, consent: true, includeCodex }),
      })
      if (!response.ok) throw new ManagedError(response.status)
      const { token, sessionId } = await response.json()
      if (active.current !== call) return
      const model = response.headers.get('X-VISIONS-Live-Model')
      const expires = Date.parse(response.headers.get('X-VISIONS-Session-Expires') ?? '')
      if (!model || !Number.isFinite(expires) || typeof token !== 'string') throw new Error('The voice connection is unavailable.')
      call.sessionId = sessionId
      call.expires = expires
      const socket = new WebSocket(socketEndpoint + '?access_token=' + encodeURIComponent(token))
      call.socket = socket
      socket.onopen = () => socket.send(JSON.stringify({ setup: { model: 'models/' + model } }))
      socket.onclose = () => { if (active.current === call) closeCall(call.ready ? 'Voice session ended.' : 'The provider closed the voice connection.') }
      socket.onerror = () => { if (active.current === call) closeCall('The voice connection was interrupted.') }
      socket.onmessage = async event => {
        try {
          const data = JSON.parse(typeof event.data === 'string' ? event.data : await (event.data as Blob).text())
          if (active.current !== call) return
          if (data.setupComplete) { call.ready = true; setStatus('Voice connected.') }
          if (data.goAway) { closeCall('Voice session ended.'); return }
          const content = data.serverContent
          if (content?.interrupted) stopPlayback(call)
          for (const [speaker, transcription] of [['You', content?.inputTranscription], ['VISIONS', content?.outputTranscription]] as const) {
            const text = transcription?.text
            if (typeof text !== 'string' || !text) continue
            call.transcript = (call.transcript + '\n' + speaker + ': ' + text).slice(-14000)
            setCaption(call.transcript.slice(-1200))
          }
          for (const part of content?.modelTurn?.parts ?? []) {
            if (part.inlineData?.mimeType?.startsWith('audio/pcm') && typeof part.inlineData.data === 'string') play(call, part.inlineData.data)
          }
        } catch { closeCall('The provider returned invalid voice data.') }
      }
      const input = audio.createMediaStreamSource(media)
      const worklet = new AudioWorkletNode(audio, 'visions-pcm')
      const silence = audio.createGain()
      silence.gain.value = 0
      input.connect(worklet).connect(silence).connect(audio.destination)
      let frames = 0
      let interruptions = 0
      worklet.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        if (!call.ready || (!hands.current && !mic.current) || socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 64000) return
        if (++frames % 5 === 0) {
          const values = new Int16Array(event.data)
          const amplitude = Math.min(1, Math.sqrt(values.reduce((sum, value) => sum + (value / 32768) ** 2, 0) / values.length) * 5)
          setLevel(amplitude)
          interruptions = amplitude > .50 ? interruptions + 1 : 0
          if (hands.current && interruptions >= 2 && call.nodes.size) stopPlayback(call)
        }
        socket.send(JSON.stringify({ realtimeInput: { audio: { data: packet(event.data), mimeType: 'audio/pcm;rate=16000' } } }))
      }
    } catch (error) {
      if (active.current) closeCall(error instanceof ManagedError ? error.message : 'Voice could not connect. Check microphone access and try again.')
      else {
        media?.getTracks().forEach(track => track.stop())
        if (audio) void audio.close().catch(() => undefined)
        setStatus('Voice could not start. Allow microphone access in your browser.')
      }
    } finally { pending.current = false }
  }

  useEffect(() => {
    if (!live) return
    const timer = window.setInterval(() => {
      const expires = active.current?.expires
      if (!expires) return
      const seconds = Math.max(0, Math.ceil((expires - Date.now()) / 1000))
      setRemaining(seconds)
      if (seconds === 0) closeCall('The voice time limit was reached.')
    }, 250)
    return () => window.clearInterval(timer)
  // The close action reads the active call and consent from refs.
  }, [live])

  function hold(enabled: boolean) {
    const call = active.current
    if (!call?.ready || call.socket?.readyState !== WebSocket.OPEN) return
    if (mic.current === enabled) return
    mic.current = enabled
    if (enabled) stopPlayback(call)
    else {
      setLevel(0)
      call.socket.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }))
    }
  }

  const controls = <>
      <h2>VISIONS Voice</h2>
      <label>Framework<select value={framework} onChange={event => setFramework(event.target.value as VoiceFramework)}>
        {voiceFrameworks.map(key => <option key={key} value={key}>{modes[key]}</option>)}
      </select></label>
      <label><input type="checkbox" disabled={live} checked={consent} onChange={event => setConsent(event.target.checked)}/> Allow VISIONS to stream microphone audio to its live voice provider</label>
      <label><input type="checkbox" disabled={live} checked={includeCodex} onChange={event => setIncludeCodex(event.target.checked)}/> Include my Personal Codex</label>
      <label><input type="checkbox" disabled={live} checked={saveTranscript} onChange={event => setSaveTranscript(event.target.checked)}/> Save an encrypted transcript</label>
      <label><input type="checkbox" disabled={live} checked={handsFree} onChange={event => { hands.current = event.target.checked; setHandsFree(event.target.checked) }}/> Hands-free microphone</label>
      <p className="muted">Starting a call reserves its full duration. Switching frameworks starts a new call.</p>
      {live && <div className="agent-voice-meter"><meter aria-label="Microphone level" max={1} value={level}/>{remaining !== undefined && <span>{remaining}s left</span>}</div>}
      {live && !handsFree && <button className="primary-button" type="button"
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); hold(true) }}
        onLostPointerCapture={() => hold(false)} onPointerUp={() => hold(false)} onPointerCancel={() => hold(false)}
        onKeyDown={event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); hold(true) } }}
        onKeyUp={event => { if (event.key === ' ' || event.key === 'Enter') hold(false) }} onBlur={() => hold(false)}>Hold to talk</button>}
      {status && <p role="status">{status}</p>}
      {caption && <pre aria-label="Live captions">{caption}</pre>}
      <div className="studio-actions">
        {live ? <button className="secondary-button" type="button" onClick={() => closeCall('Voice session ended.')}>End call</button>
          : <button className="primary-button" type="button" disabled={!consent} onClick={() => void start(framework)}>Start call</button>}
        {live && framework !== activeFramework && <button className="secondary-button" type="button"
          onClick={() => { closeCall(); void start(framework) }}>Switch with a new call</button>}
        {!embedded && <button className="secondary-button" type="button" onClick={() => dialog.current?.close()}>Close</button>}
      </div>
  </>
  if (embedded) return <section className="agent-voice">{controls}</section>
  return <>
    <button className={inline ? 'secondary-button' : 'agent-orb primary-button'} onClick={() => dialog.current?.showModal()} type="button"><Mic size={17}/> VISIONS Voice</button>
    <dialog className="workspace-dialog agent-voice" ref={dialog} onClose={() => closeCall()}>{controls}</dialog>
  </>
}
