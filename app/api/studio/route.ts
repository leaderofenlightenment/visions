import { cognitiveError, cognitiveReply } from '@/lib/cognitive-server'
import { isUuid } from '@/lib/cognitive'
import { jsonBody } from '@/lib/supabase-server'
import { decryptProviderKey, encryptProviderKey, validateProviderKey } from '@/lib/studio/credentials'
import { runStudioProvider, StudioProviderError, studioModels, testStudioProvider } from '@/lib/studio/providers'
import { artifactBucket, changeArtifact, detail, discardArtifact, getArtifact, hasStudio, makePreview, mediaPrefix,
  resolveSources, studioAccess, studioAnnual, StudioError, studioIndex, studioRpcError, type ActiveStudio } from '@/lib/studio/server'
import { skillProviders, studioProviders, type Provider, type StudioSkill } from '@/lib/studio/types'

export const maxDuration = 150

function failure(error: unknown) {
  if (error instanceof StudioError) return cognitiveError(error.message, error.status)
  if (error instanceof StudioProviderError) return cognitiveError(error.message, 502)
  return cognitiveError('The Studio request could not be completed.', 502)
}

const textField = (value: unknown, max: number) => typeof value === 'string' && value.length <= max ? value.trim() : null

export async function GET(request: Request) {
  try {
    const access = await studioAccess()
    if (access.response) return access.response
    const id = new URL(request.url).searchParams.get('id')
    if (id === null) return cognitiveReply(await studioIndex(access))
    if (!isUuid(id) || !access.workspace) return cognitiveError('Artifact unavailable.', 404)
    return cognitiveReply(await detail(access, id))
  } catch (error) { return failure(error) }
}

async function providerKey(access: ActiveStudio, provider: Provider) {
  const result = await access.service.from('cognitive_provider_keys').select('ciphertext').eq('owner_id', access.owner)
    .eq('workspace_id', access.workspace).eq('provider', provider).maybeSingle()
  if (result.error) throw new StudioError('Could not load this provider connection.', 502)
  const key = result.data && decryptProviderKey(result.data.ciphertext, { owner: access.owner, workspace: access.workspace, provider }, access.master)
  if (!key) throw new StudioError('Connect this provider in Studio settings.', 409)
  return key
}

async function credentials(access: ActiveStudio, body: Record<string, unknown>) {
  const provider = studioProviders.find(name => name === body.provider)
  if (!provider) throw new StudioError('Select a Studio provider.')
  if (body.action === 'disconnect-key') {
    const removed = await access.service.from('cognitive_provider_keys').delete()
      .eq('workspace_id', access.workspace).eq('owner_id', access.owner).eq('provider', provider)
    if (removed.error) throw new StudioError('Could not remove the provider connection.', 502)
  } else {
    const key = body.key === undefined && body.action === 'test-key' ? await providerKey(access, provider) : validateProviderKey(body.key)
    if (!key) throw new StudioError('Enter a valid API key.')
    if (body.action === 'test-key') {
      await testStudioProvider(provider, key, AbortSignal.timeout(15000))
    } else {
      const ciphertext = encryptProviderKey(key, { owner: access.owner, workspace: access.workspace, provider }, access.master)
      const saved = await access.service.from('cognitive_provider_keys').upsert({
        workspace_id: access.workspace, owner_id: access.owner, provider, ciphertext, updated_at: new Date().toISOString(),
      }, { onConflict: 'workspace_id,provider' })
      if (saved.error) throw new StudioError('Could not save the provider connection.', 502)
    }
  }
  return cognitiveReply({ ok: true })
}

async function generate(access: ActiveStudio, body: Record<string, unknown>, id: string, skill: StudioSkill) {
  const artifact = await getArtifact(access, id)
  if (artifact.status !== (skill === 'eden' ? 'committed' : 'draft')) throw new StudioError('This artifact is unavailable for that action.', 409)
  const preview = await makePreview(access, artifact, skill)
  if (body.action === 'preview') return cognitiveReply(preview)
  if (body.consent !== true || body.fingerprint !== preview.fingerprint || !isUuid(body.runId)) {
    throw new StudioError('Review and approve the current provider payload before sending.', 409)
  }
  const runId = body.runId
  const key = await providerKey(access, preview.provider)
  studioRpcError(await changeArtifact(access, id, artifact.revision, 'claim', { runId, skill, model: studioModels[skill] }))

  let output: Record<string, unknown>
  let path: string | undefined
  try {
    const result = await runStudioProvider(skill, key, preview.text, artifact.title, AbortSignal.timeout(115000))
    if (result.kind === 'media') {
      path = mediaPrefix(access, id) + '/' + runId + '.' + result.extension
      const saved = await access.service.storage.from(artifactBucket).upload(path, result.bytes, { contentType: result.mime, upsert: false })
      if (saved.error) throw new StudioError('The provider returned media, but private storage could not save it.', 502)
      output = { path }
    } else {
      output = result.kind === 'writing' ? result.data : {}
    }
  } catch (error) {
    const message = error instanceof StudioProviderError || error instanceof StudioError ? error.message
      : skill === 'eden' ? 'Eden did not confirm the save. Check your Eden Library before retrying.'
      : 'The provider did not return a usable result. Check the provider before retrying.'
    studioRpcError(await changeArtifact(access, id, artifact.revision, 'finish', { runId, status: 'failed', message }))
    throw new StudioError(message, 502)
  }
  studioRpcError(await changeArtifact(access, id, artifact.revision, 'finish', { ...output, runId, status: 'succeeded' }))
  // Only remove the previous media after the replacement has been recorded.
  const previous = skill === 'art' ? artifact.image_path : skill === 'music' ? artifact.audio_path : null
  if (path && previous?.startsWith(mediaPrefix(access, id) + '/')) {
    await access.service.storage.from(artifactBucket).remove([previous]).catch(() => undefined)
  }
  return cognitiveReply(await detail(access, id))
}

export async function POST(request: Request) {
  try {
    const body = await jsonBody(request, 50000)
    if (!body) return cognitiveError('Invalid Studio request.', 400)
    const access = await studioAccess()
    if (access.response) return access.response
    if (!hasStudio(access)) return cognitiveError('Studio needs a private workspace and server configuration.', 503)
    if (body.action === 'save-key' || body.action === 'test-key' || body.action === 'disconnect-key') {
      if (body.action !== 'disconnect-key' && !await studioAnnual(access)) throw new StudioError('Provider connections require VISIONS Expansion Codex.', 402)
      return await credentials(access, body)
    }
    if (body.action === 'create') {
      const title = textField(body.title, 120)
      const direction = textField(body.direction, 3000)
      if (!title || !direction || !isUuid(body.id) || !Array.isArray(body.sources) || body.sources.length > 6
        || !body.sources.every(value => typeof value === 'string' && value.length <= 100)) {
        throw new StudioError('Enter a title and direction and choose up to six sources.')
      }
      const sources = await resolveSources(access, [...new Set(body.sources as string[])])
      studioRpcError(await access.service.rpc('studio_create', { p_owner: access.owner, p_workspace: access.workspace,
        p_id: body.id, p_title: title, p_direction: direction, p_sources: sources }))
      return cognitiveReply(await detail(access, body.id), 201)
    }
    if (!isUuid(body.id)) throw new StudioError('Select an artifact.')
    const id = body.id
    if (body.action === 'preview' || body.action === 'run') {
      const skill = (Object.keys(skillProviders) as StudioSkill[]).find(value => body.skill === value)
      if (!skill) throw new StudioError('Select a Studio action.')
      if (skill !== 'eden' && !await studioAnnual(access)) throw new StudioError('Artifact generation requires VISIONS Expansion Codex.', 402)
      return await generate(access, body, id, skill)
    }
    const artifact = await getArtifact(access, id)
    if (body.revision !== artifact.revision) throw new StudioError('Reload the current artifact revision.', 409)
    if (body.action === 'discard') {
      await discardArtifact(access, artifact)
      return cognitiveReply({ deleted: true })
    }
    if (body.action === 'edit') {
      const title = textField(body.title, 120)
      const idea = textField(body.idea, 12000)
      const summary = textField(body.summary, 600)
      if (!title || idea === null || summary === null) throw new StudioError('Enter a title and valid Markdown.')
      studioRpcError(await changeArtifact(access, id, artifact.revision, 'edit', { title, idea, summary }))
    } else if (body.action === 'commit') {
      studioRpcError(await changeArtifact(access, id, artifact.revision, 'commit'))
    } else {
      throw new StudioError('Choose a valid Studio action.')
    }
    return cognitiveReply(await detail(access, id))
  } catch (error) { return failure(error) }
}
