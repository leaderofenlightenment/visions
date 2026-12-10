import { createHash } from 'node:crypto'
import { privateMediaExpirySeconds } from '../security/inputs'
import { createClient } from '@supabase/supabase-js'
import { cognitiveAccess } from '../cognitive-server'
import { isUuid } from '../cognitive'
import { knowledgeDomain } from '../knowledge-domains'
import { studioEncryptionKey } from './credentials'
import { skillProviders, type Artifact, type ArtifactCard, type ArtifactDetail, type ArtifactSource, type StudioPreview, type StudioRun, type StudioSkill } from './types'

export const artifactBucket = 'cognitive-artifacts'
export const artifactCards = 'id,title,summary,status,updated_at'
export const artifactColumns = 'id,title,summary,status,updated_at,direction,revision,idea,art_brief,music_brief,image_path,audio_path,creative_revision,image_revision,audio_revision'
export const sourceColumns = 'node_key,title,capture_id,capture_revision'
export const runColumns = 'id,skill,revision,model,status,message,created_at'

export async function studioAccess() {
  const access = await cognitiveAccess()
  if (access.response) return access
  const secret = process.env.VISIONS_STUDIO_SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const master = studioEncryptionKey()
  const service = url && secret && master ? createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } }) : null
  const missing = !secret ? 'server-key' : !master ? 'encryption-key' : undefined
  return { ...access, service, master, missing }
}

export type StudioAccess = Extract<Awaited<ReturnType<typeof studioAccess>>, { service: unknown }>
export type ActiveStudio = StudioAccess & { workspace: string; service: NonNullable<StudioAccess['service']>; master: Buffer }
export function hasStudio(access: StudioAccess): access is ActiveStudio {
  return Boolean(access.service && access.workspace && access.master)
}
export class StudioError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

export async function studioAnnual(access: StudioAccess) {
  const result = await access.db.from('profiles').select('plan_tier,plan_expires_at')
    .eq('user_id', access.owner).maybeSingle()
  return result.data?.plan_tier === 'annual_333' && Date.parse(result.data.plan_expires_at ?? '') > Date.now()
}

export async function studioIndex(access: StudioAccess) {
  const { db, owner, workspace, service } = access
  const draftsQuery = db.from('cognitive_artifacts').select(artifactCards).eq('owner_id', owner)
  const [drafts, annual] = await Promise.all([
    workspace ? draftsQuery.eq('workspace_id', workspace).order('updated_at', { ascending: false }).limit(100) : draftsQuery.limit(0),
    studioAnnual(access),
  ])
  if (drafts.error?.code === 'PGRST205' || drafts.error?.code === '42P01') {
    return { workspace: workspace ?? null, configured: false, setup: 'migration', artifacts: [], connected: [], annual }
  }
  if (drafts.error) throw new StudioError('The Studio could not read your private workspace.', 502)
  const keys = workspace && service && annual
    ? await service.from('cognitive_provider_keys').select('provider').eq('owner_id', owner).eq('workspace_id', workspace)
    : null
  if (keys?.error) throw new StudioError('Studio could not check the configured provider connections.', 502)
  return { workspace: workspace ?? null, configured: Boolean(service), setup: access.missing,
    artifacts: drafts.data as ArtifactCard[], connected: keys?.data.map(row => row.provider) ?? [], annual }
}

export async function getArtifact(access: StudioAccess, id: string) {
  const { db, owner, workspace } = access
  const result = await db.from('cognitive_artifacts').select(artifactColumns).eq('owner_id', owner).eq('workspace_id', workspace).eq('id', id).maybeSingle()
  if (result.error) throw new StudioError('The Studio could not read this artifact.', 502)
  if (!result.data) throw new StudioError('Artifact unavailable.', 404)
  return result.data as Artifact
}

export async function getSources(access: StudioAccess, id: string) {
  const result = await access.db.from('cognitive_artifact_sources').select(sourceColumns)
    .eq('owner_id', access.owner).eq('workspace_id', access.workspace).eq('artifact_id', id).order('node_key')
  if (result.error) throw new StudioError('Could not load the inspiration sources.', 502)
  return result.data as ArtifactSource[]
}

export function mediaPrefix(access: ActiveStudio, id: string) {
  return [access.owner, access.workspace, id].join('/')
}

export async function detail(access: StudioAccess, id: string): Promise<ArtifactDetail> {
  const [artifact, sources, runs] = await Promise.all([
    getArtifact(access, id), getSources(access, id),
    access.db.from('cognitive_artifact_runs').select(runColumns)
      .eq('owner_id', access.owner).eq('workspace_id', access.workspace).eq('artifact_id', id)
      .order('created_at', { ascending: false }).order('id').limit(60),
  ])
  if (runs.error) throw new StudioError('The Studio could not read generation status.', 502)
  const sign = async (path: string | null) => {
    if (!path || !hasStudio(access) || !path.startsWith(mediaPrefix(access, id) + '/')) return null
    const signed = await access.service.storage.from(artifactBucket).createSignedUrl(path, privateMediaExpirySeconds)
    if (signed.error && artifact.status !== 'discarding') throw new StudioError('Could not open the private artifact media.', 502)
    return signed.data?.signedUrl ?? null
  }
  const [image, audio] = await Promise.all([sign(artifact.image_path), sign(artifact.audio_path)])
  const statuses = (runs.data as StudioRun[]).map(run => run.status === 'running' && Date.now() - Date.parse(run.created_at) > 180_000
    ? { ...run, status: 'failed' as const, message: 'The request expired. Check the provider before retrying.' } : run)
  return { artifact, sources, runs: statuses, image, audio }
}

export async function resolveSources(access: StudioAccess, requested: string[]): Promise<ArtifactSource[]> {
  const captures = requested.filter(key => key.startsWith('capture:')).map(key => key.slice(8))
  if (captures.some(id => !isUuid(id))) throw new StudioError('Select valid capture IDs.')
  const result = captures.length ? await access.db.from('cognitive_items').select('id,title,revision')
    .eq('owner_id', access.owner).eq('workspace_id', access.workspace).neq('state', 'archived').in('id', captures) : null
  if (result?.error) throw new StudioError('Could not read the selected captures.', 502)
  return requested.map(node_key => {
    const capture = result?.data.find(row => node_key === 'capture:' + row.id)
    if (capture) return { node_key, title: capture.title, capture_id: capture.id, capture_revision: capture.revision }
    const domain = node_key.startsWith('catalog:') ? knowledgeDomain(node_key.slice(8)) : undefined
    if (domain) return { node_key, title: domain.name, capture_id: null, capture_revision: null }
    throw new StudioError('One of the selected sources is unavailable.', 404)
  })
}

export async function makePreview(access: StudioAccess, artifact: Artifact, skill: StudioSkill): Promise<StudioPreview> {
  let text: string
  let sourceLabels: string[] = []
  if (skill === 'writing') {
    const sources = await getSources(access, artifact.id)
    const ids = sources.flatMap(source => source.capture_id ? [source.capture_id] : [])
    const notes = ids.length ? await access.db.from('cognitive_items').select('id,body,revision')
      .eq('owner_id', access.owner).eq('workspace_id', access.workspace).neq('state', 'archived').in('id', ids) : null
    if (notes?.error) throw new StudioError('Could not read your selected source excerpts.', 502)
    const selected = sources.map(source => {
      if (!source.node_key.startsWith('capture:')) return { domain: source.title }
      const note = notes?.data.find(row => row.id === source.capture_id)
      if (!note || note.revision !== source.capture_revision) {
        throw new StudioError('An inspiration capture changed or was removed. Start a new draft to choose its current version.', 409)
      }
      return { capture: source.title, excerpt: note.body.slice(0, 1200) }
    })
    text = JSON.stringify({ title: artifact.title, direction: artifact.direction, inspirations: selected }, null, 2)
    sourceLabels = sources.map(source => source.title)
  } else if (skill === 'eden') {
    if (artifact.status !== 'committed') throw new StudioError('Commit the artifact before saving its writing in Eden.', 409)
    text = artifact.idea.trim()
  } else {
    if (!artifact.idea.trim()) throw new StudioError('Save or generate a writing idea first.', 409)
    if (skill === 'art') {
      text = 'Create an original editorial thumbnail with a clear focal point, layered light and space for a headline. Do not render text. ' +
        JSON.stringify({ direction: artifact.direction, artDirection: artifact.art_brief, idea: artifact.idea.slice(0, 1500) })
    } else {
      text = 'Compose a 20-second original instrumental ambient texture. Avoid named artist or track imitation. ' +
        JSON.stringify({ tone: artifact.music_brief || artifact.direction.slice(0, 1400), idea: artifact.idea.slice(0, 500) })
    }
  }
  return { skill, provider: skillProviders[skill], text, sources: sourceLabels,
    fingerprint: createHash('sha256').update(JSON.stringify([access.owner, artifact.id, artifact.revision, skill, artifact.title, text])).digest('hex') }
}

export function studioRpcError(result: { data: unknown; error: unknown }) {
  if (result.error) throw new StudioError('The Studio could not save this change.', 502)
  if (result.data === 'ok') return
  switch (result.data) {
    case 'missing': throw new StudioError('Artifact or workspace unavailable.', 404)
    case 'stale': throw new StudioError('The draft changed. Reload it and review the current revision.', 409)
    case 'duplicate': throw new StudioError('This request has already been submitted.', 409)
    case 'busy': throw new StudioError('Wait for the active generation to finish.', 409)
    case 'incomplete': throw new StudioError('Add writing, art and music from the current creative revision before committing.', 409)
    case 'rate': throw new StudioError('This workspace has reached the hourly Studio limit.', 429)
    case 'limit': throw new StudioError('This workspace has reached its Studio storage limit.', 409)
    default: throw new StudioError('The Studio could not save this change.', 502)
  }
}

export function changeArtifact(access: ActiveStudio, id: string, revision: number, action: string, data: Record<string, unknown> = {}) {
  return access.service.rpc('studio_change', { p_owner: access.owner, p_workspace: access.workspace,
    p_id: id, p_revision: revision, p_action: action, p_data: data })
}

export async function discardArtifact(access: ActiveStudio, artifact: Artifact) {
  studioRpcError(await changeArtifact(access, artifact.id, artifact.revision, 'discard'))
  const prefix = mediaPrefix(access, artifact.id)
  const bucket = access.service.storage.from(artifactBucket)
  // Remove the first batch until the prefix is empty. A failed cleanup leaves a
  // retryable discarding record, without allowing new uploads against it.
  for (;;) {
    const files = await bucket.list(prefix, { limit: 100 })
    if (files.error) throw new StudioError('Could not check draft media. Retry discard.', 502)
    if (!files.data.length) break
    const removal = await bucket.remove(files.data.map(file => prefix + '/' + file.name))
    if (removal.error || !removal.data?.length) throw new StudioError('Could not remove draft media. Retry discard.', 502)
  }
  const removed = await access.service.from('cognitive_artifacts').delete()
    .eq('id', artifact.id).eq('owner_id', access.owner).eq('workspace_id', access.workspace).eq('status', 'discarding')
  if (removed.error) throw new StudioError('Could not remove the draft. Retry discard.', 502)
}
