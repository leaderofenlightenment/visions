import { captureFacets, emptyNote, folderPath, isUuid, itemKinds, itemStates, parseNote, relations, type Edge, type ItemCard } from '@/lib/cognitive'
import { cardColumns, cognitiveAccess, cognitiveError, cognitiveReply, databaseError, edgeColumns, noteColumns } from '@/lib/cognitive-server'
import { knowledgeDomain, knowledgeDomainNames, knowledgeDomainTag, parseKnowledgeDomainIds } from '@/lib/knowledge-domains'
import { artifactCards } from '@/lib/studio/server'
import { jsonBody } from '@/lib/supabase-server'

const pageSize = 40
const graphLimit = 100
type Access = Extract<Awaited<ReturnType<typeof cognitiveAccess>>, { db: unknown }>

async function graph(access: Access, query: URLSearchParams) {
  const { db, owner, workspace } = access
  if (!workspace) return cognitiveReply({ nodes: [], edges: [] })
  const root = query.get('root')
  if (root !== null && !isUuid(root)) return cognitiveError('Invalid graph starting point.', 400)
  const depth = Math.min(3, Math.max(1, Number(query.get('depth')) || 1))
  const nodes = db.from('cognitive_items').select(cardColumns).eq('owner_id', owner)
    .eq('workspace_id', workspace).neq('state', 'archived')
  const domain = query.get('domain')
  const relation = query.get('relation')
  if (domain) nodes.eq('domain', domain)
  const allowed = new Set<string>()
  let projected: ItemCard[]
  if (root) {
    allowed.add(root)
    let frontier = [root]
    for (let distance = 0; distance < depth && frontier.length && allowed.size < graphLimit; distance++) {
      const next: string[] = []
      for (let index = 0; index < frontier.length && allowed.size < graphLimit; index += 18) {
        const filter = frontier.slice(index, index + 18).join(',')
        const adjacent = db.from('cognitive_edges').select('source_id,target_id')
          .eq('owner_id', owner).eq('workspace_id', workspace)
          .or('source_id.in.(' + filter + '),target_id.in.(' + filter + ')').order('target_id').limit(250)
        if (relation) adjacent.eq('relation', relation)
        const found = await adjacent
        if (found.error) return cognitiveError('Could not follow the graph links.', 502)
        for (const edge of found.data) {
          for (const id of [edge.source_id, edge.target_id]) {
            if (!allowed.has(id) && allowed.size < graphLimit) { allowed.add(id); next.push(id) }
          }
        }
      }
      frontier = next
    }
    const result = await nodes.in('id', [...allowed])
    if (result.error) return cognitiveError('Could not read the graph nodes.', 502)
    projected = result.data as ItemCard[]
  } else {
    const result = await nodes.order('updated_at', { ascending: false }).order('id').limit(graphLimit)
    if (result.error) return cognitiveError('Could not read the graph nodes.', 502)
    projected = result.data as ItemCard[]
  }

  const ids = projected.map(node => node.id)
  const visible = new Set(ids)
  const edges: Edge[] = []
  for (let index = 0; index < ids.length; index += 20) {
    const pointing = db.from('cognitive_edges').select(edgeColumns).eq('owner_id', owner).eq('workspace_id', workspace)
      .in('source_id', ids.slice(index, index + 20)).order('source_id').order('target_id').limit(350)
    if (relation) pointing.eq('relation', relation)
    const found = await pointing
    if (found.error) return cognitiveError('Could not read the graph relationships.', 502)
    edges.push(...(found.data as Edge[]).filter(edge => visible.has(edge.target_id)))
  }
  const captureGraph = { nodes: projected, edges: edges.slice(0, 400) }
  if (root || domain || relation) return cognitiveReply(captureGraph)

  const artifacts = await db.from('cognitive_artifacts').select(artifactCards).eq('owner_id', owner)
    .eq('workspace_id', workspace).eq('status', 'committed').order('updated_at', { ascending: false }).order('id').limit(18)
  if (artifacts.error?.code === 'PGRST205' || artifacts.error?.code === '42P01') return cognitiveReply(captureGraph)
  if (artifacts.error) return cognitiveError('Could not load network artifacts.', 502)
  if (!artifacts.data.length) return cognitiveReply(captureGraph)
  const lineage = await db.from('cognitive_artifact_sources').select('artifact_id,node_key')
    .eq('owner_id', owner).eq('workspace_id', workspace).in('artifact_id', artifacts.data.map(item => item.id))
  if (lineage.error) return cognitiveError('Could not load artifact inspiration links.', 502)
  return cognitiveReply({ ...captureGraph, artifacts: artifacts.data, lineage: lineage.data })
}

export async function GET(request: Request) {
  const access = await cognitiveAccess()
  if (access.response) return access.response
  const { db, owner, workspace } = access
  const query = new URL(request.url).searchParams
  if (query.get('view') === 'graph') return graph(access, query)
  if (query.get('view') === 'facets') {
    const captures: Pick<ItemCard, 'domain' | 'tags'>[] = []
    if (workspace) {
      // Page by stable ID so a recently edited capture does not move between batches.
      let after: string | undefined
      const batchSize = 500
      do {
        const batch = db.from('cognitive_items').select('id,domain,tags').eq('owner_id', owner)
          .eq('workspace_id', workspace).neq('state', 'archived').order('id').limit(batchSize)
        const result = await (after ? batch.gt('id', after) : batch)
        if (result.error) return cognitiveError('Could not load knowledge domains.', 502)
        captures.push(...result.data)
        after = result.data.length === batchSize ? result.data.at(-1)?.id : undefined
      } while (after)
    }
    return cognitiveReply({ facets: captureFacets(captures) })
  }
  if (!workspace) return cognitiveReply({ workspace: null, items: [], folders: [], more: false })

  const kind = query.get('kind')
  const state = query.get('state')
  const search = query.get('q')?.trim() ?? ''
  const folder = query.get('folder')
  const tag = query.get('tag')?.trim()
  const domain = query.get('domain')?.trim()
  const catalogId = query.get('catalog')
  const catalogDomain = catalogId === null ? undefined : knowledgeDomain(catalogId)
  const offset = Number(query.get('offset') ?? '0')
  if (!Number.isInteger(offset) || offset < 0 || offset > 10_000 || search.length > 180 || (tag && tag.length > 48) || (domain && domain.length > 80)
    || (folder && !isUuid(folder)) || (kind && !itemKinds.some(value => value === kind))
    || (state && !itemStates.some(value => value === state)) || (catalogId !== null && !catalogDomain)) return cognitiveError('Invalid search filters.', 400)

  const list = db.from('cognitive_items').select(cardColumns)
    .eq('owner_id', owner).eq('workspace_id', workspace)
  if (state) list.eq('state', state)
  else list.neq('state', 'archived')
  if (kind) list.eq('kind', kind)
  if (folder) list.eq('folder_id', folder)
  if (catalogDomain) {
    // Compose the filter from the curated catalog. Both clauses stay within the owner-scoped query.
    const names = knowledgeDomainNames(catalogDomain)
    const nameList = names.map(name => JSON.stringify(name)).join(',')
    const tags = [knowledgeDomainTag(catalogDomain.id), ...names].map(name => JSON.stringify(name)).join(',')
    list.or(`domain.in.(${nameList}),tags.ov.{${tags}}`)
  }
  if (domain) list.eq('domain', domain)
  if (tag) list.filter('tags', 'cs', `{"${tag.replace(/["\\]/g, '\\$&')}"}`)
  if (search) list.textSearch('search_vector', search, { type: 'websearch', config: 'simple' })

  const [result, folders] = await Promise.all([
    list.order('pinned', { ascending: false }).order('updated_at', { ascending: false }).order('id').range(offset, offset + pageSize),
    db.from('cognitive_folders').select('id,path').eq('owner_id', owner).eq('workspace_id', workspace).order('path'),
  ])
  if (result.error || folders.error) return cognitiveError('Could not load workspace items.', 502)
  return cognitiveReply({ workspace, items: result.data.slice(0, pageSize), folders: folders.data, more: result.data.length > pageSize })
}

export async function POST(request: Request) {
  const body = await jsonBody(request, 640_000)
  if (!body) return cognitiveError('Invalid workspace request.', 400)
  const access = await cognitiveAccess()
  if (access.response) return access.response
  const { db, owner, workspace } = access
  if (body.action === 'workspace') {
    if (workspace) return cognitiveReply({ workspace })
    const result = await db.from('cognitive_workspaces').insert({}).select('id').single()
    if (result.error?.code === '23505') {
      const existing = await db.from('cognitive_workspaces').select('id').eq('owner_id', owner).single()
      if (!existing.error) return cognitiveReply({ workspace: existing.data.id })
    }
    return result.error ? cognitiveError('Could not create your workspace.', 502) : cognitiveReply({ workspace: result.data.id }, 201)
  }
  if (!workspace) return cognitiveError('Create a workspace first.', 409)

  if (body.action === 'folder') {
    const path = folderPath(body.path)
    if (!path) return cognitiveError('Enter a valid folder path.', 400)
    const result = await db.from('cognitive_folders').insert({ workspace_id: workspace, path }).select('id,path').single()
    if (result.error?.code === '23505') {
      const existing = await db.from('cognitive_folders').select('id,path').eq('workspace_id', workspace).eq('path_key', path.toLowerCase()).single()
      if (!existing.error) return cognitiveReply({ folder: existing.data })
    }
    return result.error ? databaseError(result.error, 'Could not create the folder.') : cognitiveReply({ folder: result.data }, 201)
  }

  if (body.action === 'connect') {
    if (!isUuid(body.source) || !isUuid(body.target) || body.source === body.target || !relations.some(value => value === body.relation))
      return cognitiveError('Select two items and a relationship type.', 400)
    const sourceNote = typeof body.sourceNote === 'string' ? body.sourceNote.trim() : ''
    if (sourceNote.length > 1000) return cognitiveError('Limit the relationship reference to 1,000 characters.', 400)
    const result = await db.from('cognitive_connections').insert({
      workspace_id: workspace, source_id: body.source, target_id: body.target, relation: body.relation, source_note: sourceNote,
    }).select('id').single()
    if (result.error?.code === '23505') return cognitiveError('That connection already exists.', 409)
    return result.error ? databaseError(result.error, 'Could not save the connection.') : cognitiveReply({ id: result.data.id }, 201)
  }

  if (body.action === 'disconnect') {
    if (!isUuid(body.id)) return cognitiveError('Invalid connection.', 400)
    const result = await db.from('cognitive_connections').delete()
      .eq('workspace_id', workspace).eq('owner_id', owner).eq('id', body.id).select('id').maybeSingle()
    return result.error ? cognitiveError('Could not remove the connection.', 502)
      : result.data ? cognitiveReply({ deleted: true }) : cognitiveError('Connection unavailable.', 404)
  }

  if (body.action !== 'create' && body.action !== 'capture') return cognitiveError('Invalid workspace action.', 400)
  let input = body.note
  if (body.action === 'capture') {
    const domains = body.domainTags === undefined ? [] : parseKnowledgeDomainIds(body.domainTags)
    if (!domains || typeof body.body !== 'string') return cognitiveError('Enter valid note contents and knowledge domains.', 400)
    const note = emptyNote(body.body.split(/\r?\n/, 1)[0].replace(/[\[\]#|]/g, ' ').trim().slice(0, 130)
      + ' · ' + crypto.randomUUID().slice(0, 6), body.body, 'note', 'inbox')
    note.tags = domains.map(knowledgeDomainTag)
    input = note
  }
  const note = parseNote(input)
  if (!note || (body.action === 'capture' && !note.body.trim())) return cognitiveError('Enter a title and valid note contents.', 400)
  const result = await db.from('cognitive_items').insert({ ...note, workspace_id: workspace }).select(noteColumns).single()
  return result.error ? databaseError(result.error, 'Could not create the note.') : cognitiveReply({ note: result.data }, 201)
}
