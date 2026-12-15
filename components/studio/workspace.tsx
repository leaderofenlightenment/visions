'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, AudioLines, Image as ImageIcon, ScrollText, Settings2 } from 'lucide-react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import type { ItemCard } from '@/lib/cognitive'
import { edenApp } from '@/lib/eden'
import { providerLabels, skillProviders, type ArtifactDetail, type InspirationChoice, type StudioIndex, type StudioPreview, type StudioSkill } from '@/lib/studio/types'
import { downloadMarkdown, workspaceChanged, writeWorkspace } from '../knowledge/client'
import { StudioAudio } from './audio'
import { studioRequest } from './client'
import { StudioConnections } from './connections'
import { NewArtifact } from './new-artifact'

function message(error: unknown) {
  return error instanceof Error ? error.message : 'The Studio could not complete this request.'
}

export function ArtifactStudio({ route, captures, onNavigate, onPick }: {
  route?: string
  captures: ItemCard[]
  onPick: (picker?: (source: InspirationChoice) => void) => void
  onNavigate: (route: string) => void
}) {
  const [index, setIndex] = useState<StudioIndex>()
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const reload = useCallback(() => setRefresh(value => value + 1), [])
  const skill = route === 'writing' || route === 'art' || route === 'music' ? route : undefined
  const artifactId = route && route !== 'providers' && !skill ? route : undefined
  useEffect(() => {
    const controller = new AbortController()
    void studioRequest<StudioIndex>('', undefined, controller.signal)
      .then(result => { setIndex(result); setError('') })
      .catch(exception => { if (!controller.signal.aborted) setError(message(exception)) })
    return () => controller.abort()
  }, [refresh])

  async function create(title: string, direction: string, sources: string[], id: string) {
    setCreating(true)
    setError('')
    try {
      const result = await studioRequest<ArtifactDetail>('', { action: 'create', title, direction, sources, id })
      onNavigate('studio/' + result.artifact.id)
      reload()
    } catch (exception) { setError(message(exception)) }
    finally { setCreating(false) }
  }

  const setupHelp = index?.setup === 'migration' ? 'Apply the Artifact Studio migration to your Supabase project.'
    : index?.setup === 'server-key' ? 'Set SUPABASE_SERVICE_ROLE_KEY in the server’s .env.local, then restart VISIONS.'
    : index?.setup === 'encryption-key' ? 'Set VISIONS_STUDIO_ENCRYPTION_KEY to a 64-character hex key in the server’s .env.local, then restart VISIONS.'
    : 'Check the server configuration for Artifact Studio.'

  return <section className="panel workspace-surface artifact-studio" aria-labelledby="studio-title">
    <header className="studio-heading">
      <div><h2 id="studio-title">Artifact Library</h2><p className="muted">Writing, design and music from your Intelligence Network.</p></div>
      {index?.configured && index.annual && index.workspace && route !== 'providers' &&
        <button className="icon-button" type="button" aria-label="Studio provider settings" onClick={() => onNavigate('studio/providers')}><Settings2 size={18}/></button>}
    </header>
    {error && <p role="alert">{error}</p>}
    {!index && !error && <p role="status">Opening your Studio…</p>}
    {index?.configured && index.annual === false && <p className="muted">Legacy artifact providers require VISIONS Expansion Codex. Your saved artifacts remain available here.</p>}
    {index && !index.configured && <p className="studio-message" role="status">{setupHelp}</p>}
    {index?.configured && !index.workspace && <CreateStudioWorkspace onCreated={reload}/>}
    {index?.workspace && route === 'providers' && <>
      <button className="secondary-button" type="button" onClick={() => onNavigate('studio/library')}><ArrowLeft size={14}/> Back to Studio</button>
      {index.configured && index.annual && <StudioConnections connected={index.connected} onChange={reload} open/>}
    </>}
    {index?.workspace && artifactId && <ArtifactEditor key={artifactId} id={artifactId} index={index} onChanged={reload} onNavigate={onNavigate}/>}
    {index?.workspace && !artifactId && route !== 'providers' && <>
      {skill && <p className="studio-message">{skill === 'writing' ? 'Writing develops the idea and shared brief.' : skill === 'art' ? 'Design turns your idea into an editorial thumbnail.' : 'Music creates an ambient instrumental for your idea.'} Open an artifact or create a draft to use this skill.</p>}
      {index.configured && <NewArtifact captures={captures} busy={creating} onPick={onPick} onCreate={(...input) => void create(...input)}/>}
      {index.artifacts.length > 0 && <div className="studio-library">
        <h3>Your artifacts</h3>
        <ul>{index.artifacts.map(artifact => <li key={artifact.id}>
          <button type="button" onClick={() => onNavigate('studio/' + artifact.id)}>
            <strong>{artifact.title}</strong><span className="muted">{artifact.status === 'committed' ? 'In network' : artifact.status === 'discarding' ? 'Discard pending' : 'Private draft'}</span>
          </button>
        </li>)}</ul>
      </div>}
    </>}
  </section>
}

function CreateStudioWorkspace({ onCreated }: { onCreated: () => void }) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function create() {
    setBusy(true)
    setStatus('')
    try { await writeWorkspace('', { action: 'workspace' }); onCreated() }
    catch (error) { setStatus(message(error)) }
    finally { setBusy(false) }
  }
  return <div><p>Your Studio shares the private workspace used by Notes.</p>
    <button type="button" className="primary-button" disabled={busy} onClick={() => void create()}>Create private workspace</button>
    {status && <p role="alert">{status}</p>}
  </div>
}

function ArtifactEditor({ id, index, onChanged, onNavigate }: {
  id: string; index: StudioIndex; onChanged: () => void; onNavigate: (route: string) => void
}) {
  const [detail, setDetail] = useState<ArtifactDetail>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeSkills, setActiveSkills] = useState<StudioSkill[]>([])
  const [previews, setPreviews] = useState<StudioPreview[]>([])
  const [discard, setDiscard] = useState(false)
  const pending = useRef(0)
  const path = '?id=' + encodeURIComponent(id)

  useEffect(() => {
    const controller = new AbortController()
    void studioRequest<ArtifactDetail>(path, undefined, controller.signal).then(setDetail)
      .catch(exception => { if (!controller.signal.aborted) setError(message(exception)) })
    return () => controller.abort()
  }, [path])

  const running = detail?.runs.some(run => run.status === 'running') ?? false
  const working = running || activeSkills.length > 0
  useEffect(() => {
    if (!working) return
    const controller = new AbortController()
    const timer = window.setInterval(() => {
      void studioRequest<ArtifactDetail>(path, undefined, controller.signal).then(setDetail).catch(() => undefined)
    }, 2400)
    return () => { clearInterval(timer); controller.abort() }
  }, [path, working])

  async function apply(action: string, fields: Record<string, unknown> = {}) {
    if (!detail) return
    setBusy(true)
    setError('')
    setNotice('')
    setPreviews([])
    try {
      const result = await studioRequest<ArtifactDetail | { deleted: true }>('', { action, id, revision: detail.artifact.revision, ...fields })
      if ('deleted' in result) onNavigate('studio/library')
      else setDetail(result)
      if (action === 'commit') {
        setNotice('Artifact added to your Intelligence Network.')
        window.dispatchEvent(new Event(workspaceChanged))
      }
      if (action === 'edit') setNotice('Draft saved.')
      onChanged()
    } catch (exception) {
      setError(message(exception))
      const current = await studioRequest<ArtifactDetail>(path).catch(() => undefined)
      if (current) setDetail(current)
    } finally { setBusy(false) }
  }

  async function review(skills: StudioSkill[]) {
    setBusy(true)
    setError('')
    setNotice('')
    setPreviews([])
    try {
      const result = await Promise.all(skills.map(skill => studioRequest<StudioPreview>('', { action: 'preview', id, skill })))
      setPreviews(result)
    } catch (exception) { setError(message(exception)) }
    finally { setBusy(false) }
  }

  async function send() {
    if (pending.current || !previews.length) return
    const batch = previews
    pending.current = batch.length
    setActiveSkills(batch.map(item => item.skill))
    setPreviews([])
    setError('')
    setNotice('')
    const results = await Promise.allSettled(batch.map(async item => {
      try {
        const result = await studioRequest<ArtifactDetail>('', { action: 'run', id, skill: item.skill, runId: crypto.randomUUID(),
          fingerprint: item.fingerprint, consent: true })
        if (batch.length === 1) setDetail(result)
      } finally {
        setActiveSkills(current => current.filter(skill => skill !== item.skill))
      }
    }))
    pending.current = 0
    const latest = await studioRequest<ArtifactDetail>(path).catch(() => undefined)
    if (latest) setDetail(latest)
    const failed = results.flatMap((result, index) => result.status === 'rejected'
      ? [providerLabels[batch[index].provider] + ' · ' + message(result.reason)] : [])
    if (failed.length) setError(failed.join(' '))
    else setNotice(batch[0].skill === 'eden' ? 'Writing saved to your Eden Library.' : 'Generation complete.')
  }

  if (!detail) return <><button className="secondary-button" type="button" onClick={() => onNavigate('studio/library')}>Back to Studio</button>
    {error ? <p role="alert">{error}</p> : <p role="status">Opening the artifact…</p>}</>

  const { artifact, sources, runs, image, audio } = detail
  const editable = index.configured && artifact.status === 'draft'
  const edensaved = runs.some(run => run.skill === 'eden' && run.revision === artifact.revision && run.status === 'succeeded')
  const blocked = busy || working || Boolean(previews.length)
  const committed = artifact.status === 'committed'
  const writing = Boolean(artifact.idea.trim())
  const currentImage = Boolean(image) && artifact.image_revision === artifact.creative_revision
  const currentAudio = Boolean(audio) && artifact.audio_revision === artifact.creative_revision
  const runAction = (skill: StudioSkill, label: string) => <button className="secondary-button" type="button"
    disabled={blocked || !index.connected.includes(skillProviders[skill]) || ((skill === 'art' || skill === 'music') && !writing)}
    onClick={() => void review([skill])}>{label}</button>
  const state = (skill: StudioSkill) => {
    const run = runs.find(item => item.skill === skill)
    const active = activeSkills.includes(skill) || run?.status === 'running'
    const status = active ? (skill === 'eden' ? 'Sending…' : 'Generating…') : run?.status === 'failed' ? run.message : ''
    return status && <p className="studio-message" role={run?.status === 'failed' && !active ? 'alert' : 'status'}>{status}</p>
  }

  return <div className="studio-editor">
    <button className="secondary-button" type="button" onClick={() => onNavigate('studio/library')}><ArrowLeft size={14}/> All artifacts</button>
    <h3>{artifact.title}</h3>
    {sources.length > 0 && <p className="studio-sources muted">Inspired by {sources.map(source => source.title).join(' · ')}</p>}
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
    {artifact.status === 'discarding' ? <>
      <p>Draft removal is pending.</p>
      <button type="button" className="secondary-button" disabled={busy || !index.configured} onClick={() => void apply('discard')}>Retry discard</button>
    </> : <>
      {previews.length > 0 && <section className="studio-consent" aria-label="Review provider transfer">
        <h4>Review what will be sent</h4>
        {previews.map(preview => <div key={preview.skill}>
          <strong>{providerLabels[preview.provider]}</strong>
          {preview.skill === 'eden' && <p>This saves a document titled <strong>{artifact.title}</strong> in your Eden Library.</p>}
          <pre tabIndex={0}>{preview.text}</pre>
        </div>)}
        <div className="studio-actions"><button className="primary-button" type="button" onClick={() => void send()}>
          {previews[0].skill === 'eden' ? 'Approve and save to Eden' : 'Approve and generate'}
        </button><button type="button" className="secondary-button" onClick={() => setPreviews([])}>Cancel</button></div>
      </section>}
      <details className="studio-direction"><summary>Creative direction</summary><p>{artifact.direction}</p></details>
      <section className="studio-skill" aria-label="Read">
        <h4><ScrollText size={16}/> Read <small>Writing · Claude</small></h4>
        {state('writing')}
        {writing && <div className="studio-markdown"><Markdown skipHtml remarkPlugins={[gfm]} disallowedElements={['img']}>{artifact.idea}</Markdown></div>}
        {editable && <form className="studio-form" key={artifact.revision} onSubmit={event => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          void apply('edit', Object.fromEntries(form))
        }}>
          <label>Title<input name="title" defaultValue={artifact.title} maxLength={120} required/></label>
          <label>Summary<input name="summary" defaultValue={artifact.summary} maxLength={600}/></label>
          <label>Idea in Markdown<textarea name="idea" rows={5} defaultValue={artifact.idea} maxLength={12000}/></label>
          <div className="studio-actions">
            <button className="secondary-button" type="submit" disabled={blocked}>Save writing</button>
            {runAction('writing', writing ? 'Regenerate writing' : 'Generate writing')}
          </div>
        </form>}
        {committed && writing && <button className="secondary-button" type="button" onClick={() => downloadMarkdown(artifact.title, artifact.idea)}>Download Markdown</button>}
      </section>
      {editable && writing && !currentImage && !currentAudio && index.connected.includes('openai') && index.connected.includes('elevenlabs') &&
        <button className="primary-button" disabled={blocked} type="button" onClick={() => void review(['art', 'music'])}>Generate design and music</button>}
      <section className="studio-skill" aria-label="See">
        <h4><ImageIcon size={16}/> See <small>Design · OpenAI</small></h4>
        {state('art')}
        {editable && image && !currentImage && <p className="muted">This image uses an older idea. Regenerate it for the current draft.</p>}
        {image && <figure className="studio-image">
          {/* The short-lived Supabase URL must stay out of Next image optimization caches. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image} alt={'Generated thumbnail for ' + artifact.title} referrerPolicy="no-referrer"/>
          <a href={image} target="_blank" rel="noreferrer">Open image</a>
        </figure>}
        {editable && runAction('art', image ? 'Regenerate design' : 'Generate design')}
      </section>
      <section className="studio-skill" aria-label="Hear">
        <h4><AudioLines size={16}/> Hear <small>Soundtrack · ElevenLabs Music</small></h4>
        {state('music')}
        {editable && audio && !currentAudio && <p className="muted">This soundtrack uses an older idea. Regenerate it for the current draft.</p>}
        {audio && <><StudioAudio key={artifact.audio_path} source={audio}/><a href={audio} target="_blank" rel="noreferrer">Open audio</a></>}
        {editable && runAction('music', audio ? 'Regenerate music' : 'Generate music')}
      </section>
      {editable && <>
        {(['anthropic', 'openai', 'elevenlabs'] as const).some(provider => !index.connected.includes(provider)) && <button type="button" className="secondary-button" onClick={() => onNavigate('studio/providers')}>Connect creative providers</button>}
        <div className="studio-actions">
          <button className="primary-button" type="button" disabled={blocked || !writing || !currentImage || !currentAudio} onClick={() => void apply('commit')}>Commit to Network</button>
          <button className="secondary-button" type="button" disabled={blocked} onClick={() => setDiscard(value => !value)}>Discard draft</button>
        </div>
        {(!writing || !currentImage || !currentAudio) && <p className="muted">Add writing, design and music to commit the artifact.</p>}
        {discard && <div className="studio-message">
          <p>Remove this private draft and its generated media?</p>
          <button className="secondary-button" type="button" disabled={blocked} onClick={() => void apply('discard')}>Remove draft and media</button>
        </div>}
      </>}
      {committed && <section className="studio-skill" aria-label="Eden">
        <h4>Eden Library</h4>
        {state('eden')}
        {edensaved ? <p>Saved to your <a href={edenApp} target="_blank" rel="noreferrer">Eden Library</a>.</p>
          : index.connected.includes('eden') ? runAction('eden', 'Review and save draft to Eden')
            : <button className="secondary-button" type="button" onClick={() => onNavigate('studio/providers')}>Connect Eden</button>}
      </section>}
    </>}
  </div>
}
