'use client'

import type { Answers } from '@/lib/examination'
import { SkillDesk } from '../os'
import { CardDither } from '../ambient-background'
import { useCallback, useEffect, useState } from 'react'
import { GeminiConnection, useGeminiConnection } from './gemini-connection'
import { agentFetch } from './client'
import { uploadAgentPhoto, type MediaAsset } from './asset-client'

const tabs = { write: 'Writing', thumbnail: 'Design', music: 'Music' } as const
type Tool = keyof typeof tabs
const consentLabels: Record<Tool, string> = {
  write: 'Allow VISIONS to send my source material and reflection to an AI provider.',
  thumbnail: 'Allow VISIONS to send my creative direction and selected reference images to an AI provider.',
  music: 'Allow VISIONS to send my music brief and selected mood image to an AI provider.',
}
type Copy = { x: string; threads: string; article: string }
const copyLabels = { x: 'X thread', threads: 'Threads post', article: 'Article / newsletter' }

export function BusinessWorkbench({ upgrade,answers,ask,paid }: { upgrade?: string;answers:Answers;ask:(text:string)=>void;paid:boolean }) {
  const userKey = useGeminiConnection()
  const [tool, setTool] = useState<Tool>('write')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [consent, setConsent] = useState(false)
  const [codex, setCodex] = useState(false)
  const [source, setSource] = useState('')
  const [writing, setWriting] = useState<Copy>()
  const [format, setFormat] = useState<keyof Copy>('x')
  const [direction, setDirection] = useState('')
  const [asset, setAsset] = useState<MediaAsset>()
  const [assets, setAssets] = useState<MediaAsset[]>([])
  const [tier, setTier] = useState('')
  const [refs, setRefs] = useState<string[]>([])
  const [refine, setRefine] = useState('')
  const [moodImage, setMoodImage] = useState('')
  const load = useCallback(async () => {
    const data = await agentFetch<{ assets: MediaAsset[]; tier: string }>('/api/business/assets')
    setAssets(data.assets)
    setTier(data.tier)
  }, [])
  useEffect(() => {
    let current = true
    void agentFetch<{ assets: MediaAsset[]; tier: string }>('/api/business/assets').then(data => {
      if (current) { setAssets(data.assets); setTier(data.tier) }
    }).catch(error => { if (current) setStatus(error.message) })
    return () => { current = false }
  }, [])

  function selectTool(next: Tool) {
    if (next === tool) return
    setTool(next)
    setConsent(false)
    setCodex(false)
  }

  async function run(form: FormData) {
    if (!consent || busy) return
    setBusy(true); setStatus('')
    const common = { consent: true, includeCodex: codex, requestId: crypto.randomUUID() }
    const fields = Object.fromEntries(form)
    try {
      if (tool === 'write') {
        setWriting(await agentFetch<Copy>('/api/business/write', { ...common, source, reflection: fields.reflection }, 'POST', tier === 'free' ? userKey || undefined : undefined))
      } else {
        const payload = tool === 'thumbnail'
          ? { direction, style: fields.style, ratio: fields.ratio, references: refs, ...(refine ? { previous: refine } : {}) }
          : { direction, genre: fields.genre, mood: fields.mood, vocals: fields.vocals === 'on', length: fields.length, ...(moodImage ? { image: moodImage } : {}) }
        const result = await agentFetch<{ asset: MediaAsset }>('/api/business/' + tool, { ...common, ...payload })
        setAsset(result.asset)
        await load()
      }
      setStatus('Ready.')
    } catch (error) { setStatus((error as Error).message) }
    finally { setBusy(false) }
  }

  async function upload(file: File, kind: string) {
    setBusy(true); setStatus('')
    try {
      const result = await uploadAgentPhoto(file, kind)
      if (kind === 'mood_photo') setMoodImage(result.id)
      await load()
      setStatus('Image stored privately.')
    } catch (error) { setStatus((error as Error).message) }
    finally { setBusy(false) }
  }

  async function openAsset(item: MediaAsset) {
    try {
      const { url } = await agentFetch<{ url: string }>('/api/business/assets?id=' + item.id)
      setAsset({ ...item, url })
    } catch (error) { setStatus((error as Error).message) }
  }

  async function removeAsset(item: MediaAsset) {
    if (!window.confirm('Remove this private asset?')) return
    try {
      await agentFetch('/api/business/assets', { id: item.id }, 'DELETE')
      if (asset?.id === item.id) setAsset(undefined)
      if (refine === item.id) setRefine('')
      if (moodImage === item.id) setMoodImage('')
      setRefs(current => current.filter(id => id !== item.id))
      await load()
    } catch (error) { setStatus((error as Error).message) }
  }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setStatus('Copied.') }
    catch { setStatus('Select the text and copy it manually.') }
  }

  const annualTool = tool !== 'write'
  const locked = tier === 'free' && (annualTool || !userKey)
  return <div className="agent-columns">
    <section className="panel agent-card">
      <CardDither/>
      <div className="agent-actions" role="group" aria-label="Business tools">
        {Object.entries(tabs).map(([key,label]) => <button key={key} className="secondary-button" type="button" aria-pressed={key === tool}
          disabled={busy} onClick={() => selectTool(key as Tool)}>{label}</button>)}
      </div>
      {status && <p role="status">{status}</p>}
      <div hidden={tool!=='write'}>
        <SkillDesk skill="write" paid={paid} answers={answers} ask={ask} media={(next,text)=>{setDirection(text.slice(0,next==='thumbnail'?3600:2200));selectTool(next)}}/>
      </div>
      {tool!=='write'&&<SkillDesk key={'desk-'+tool} skill={tool} paid={paid}/>}
      {tool!=='write'&&direction&&locked&&<label>Source for your media brief<textarea readOnly value={direction}/></label>}
      <details key={tool} open={annualTool} className="studio-more"><summary>{tool==='write'?'Generate social posts':tabs[tool]+' generator'}</summary>
      {!tier ? !status && <p role="status">Checking your studio access…</p>
        : locked ? annualTool ? <><p>{tabs[tool]} is available with VISIONS Expansion Codex.</p>
        {upgrade && <a className="primary-button" href={upgrade}>Explore Annual · $333/year</a>}</>
        : <GeminiConnection upgrade={upgrade}/> :
        <form key={tool} className="agent-form" onSubmit={event => { event.preventDefault(); void run(new FormData(event.target as HTMLFormElement)) }}>
          {tool === 'write' && <>
            <label>Source material and central argument<textarea rows={4} maxLength={6500} required value={source} onChange={event => setSource(event.target.value)}/></label>
            <label>What stood out to you or connects to your own story?<textarea name="reflection" rows={3} minLength={12} maxLength={700} required/></label>
          </>}
          {(tool === 'thumbnail' || tool === 'music') && <label>{tool === 'music' ? 'Mood, tempo, instrumentation and purpose' : 'Thumbnail subject, composition, lighting and colour'}<textarea required rows={4} maxLength={tool === 'music' ? 2200 : 3600} value={direction} onChange={event => setDirection(event.target.value)}/></label>}
          {tool === 'thumbnail' && <>
            <label>Style<select name="style">{['editorial','cinematic','minimal','VISIONS spectral'].map(style => <option key={style}>{style}</option>)}</select></label>
            <label>Ratio<select name="ratio"><option>16:9</option><option>9:16</option></select></label>
            {refine && <p>Refining a saved thumbnail. <button type="button" className="secondary-button" onClick={() => setRefine('')}>Clear reference</button></p>}
            {tier === 'annual_333' && <>
              <label>Upload Brand Kit reference<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
                onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file, 'brand_reference'); event.target.value = '' }}/></label>
              {assets.filter(item => item.kind === 'brand_reference').map(item => <label key={item.id}><input type="checkbox" checked={refs.includes(item.id)}
                onChange={event => setRefs(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id))}/> {item.title}</label>)}
            </>}
          </>}
          {tool === 'music' && <>
            <label>Genre<input name="genre" required maxLength={120}/></label><label>Mood<input name="mood" required maxLength={160}/></label>
            <label>Duration<select name="length"><option value="clip">30-second clip · 1 credit</option><option value="full">Full song · 2 credits</option></select></label>
            <label><input name="vocals" type="checkbox"/> Include vocals</label>
            <label>Mood image for a full song<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy}
              onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file, 'mood_photo'); event.target.value = '' }}/></label>
            {moodImage && <button type="button" className="secondary-button" onClick={() => setMoodImage('')}>Clear mood image selection</button>}
          </>}
          <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)}/> {consentLabels[tool]}</label>
          <details>
            <summary>How AI works</summary>
            <p>VISIONS uses Google’s AI API for these tools. With managed access, you use your VISIONS account and see your results here. If you connect your own Gemini API key, eligible requests count against your Google API usage.</p>
          </details>
          {(tool === 'write' || tool === 'thumbnail') && <label><input type="checkbox" checked={codex} onChange={event => setCodex(event.target.checked)}/> Include relevant Personal Codex details in the request</label>}
          <button className="primary-button" disabled={!consent || busy}>{busy ? 'Working…' : 'Generate'}</button>
        </form>}
      {tool === 'write' && writing && <div className="agent-result agent-form">
        <div className="agent-actions">{Object.entries(copyLabels).map(([key, label]) => <button type="button" className="secondary-button"
          key={key} aria-pressed={key === format} onClick={() => setFormat(key as keyof Copy)}>{label}</button>)}</div>
        <label>{copyLabels[format]}<textarea rows={14} value={writing[format]} onChange={event => setWriting({ ...writing, [format]: event.target.value })}/></label>
        <div className="agent-actions"><button type="button" className="secondary-button" onClick={() => void copy(writing[format])}>Copy writing</button>
          <button type="button" className="secondary-button" onClick={() => { setDirection(writing[format].slice(0, 3600)); selectTool('thumbnail') }}>Send to Design</button></div>
      </div>}
      </details>
    </section>
    <section className="panel agent-card">
      <CardDither/>
      <h2>Private assets</h2>
      {asset?.url && <article className="agent-result">
        <h3>{asset.title}</h3>
        {asset.kind === 'music' ? <audio controls src={asset.url}/> :
          // Private signed URLs bypass the image optimisation cache.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={asset.url} alt={asset.title} referrerPolicy="no-referrer"/>}
        <p><a href={asset.url} download target="_blank" rel="noreferrer">Open or download file</a></p>
        {asset.kind === 'thumbnail' && <button type="button" className="secondary-button" onClick={() => { setRefine(asset.id); selectTool('thumbnail') }}>Refine this thumbnail</button>}
      </article>}
      <div className="agent-gallery">{assets.filter(item => ['music','thumbnail','brand_reference','mood_photo'].includes(item.kind)).map(item =>
        <article className="agent-result" key={item.id}><strong>{item.title}</strong>
          <div className="agent-actions"><button type="button" className="secondary-button" onClick={() => void openAsset(item)}>Open</button>
            <button type="button" className="secondary-button" onClick={() => void removeAsset(item)}>Remove</button></div>
        </article>)}</div>
    </section>
  </div>
}
