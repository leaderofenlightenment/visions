import { isUuid, parseNote, type Edge } from '@/lib/cognitive'
import { cardColumns, cognitiveAccess, cognitiveError, cognitiveReply, databaseError, edgeColumns, fileColumns, noteColumns } from '@/lib/cognitive-server'
import { jsonBody } from '@/lib/supabase-server'

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const id = query.get('id')
  const revision = query.get('revision')
  if (!isUuid(id)) return cognitiveError('Invalid note.', 400)
  const access = await cognitiveAccess()
  if (access.response) return access.response
  const { db, owner, workspace } = access
  if (!workspace) return cognitiveError('Note unavailable.', 404)
  if (revision !== null) {
    const version = Number(revision)
    if (!Number.isInteger(version) || version < 1) return cognitiveError('Invalid version.', 400)
    const result = await db.from('cognitive_versions').select('snapshot').eq('owner_id', owner)
      .eq('workspace_id', workspace).eq('item_id', id).eq('revision', version).maybeSingle()
    return result.error ? cognitiveError('Could not read that version.', 502)
      : result.data ? cognitiveReply(result.data) : cognitiveError('Version unavailable.', 404)
  }

  const [note, links, references, versions, files] = await Promise.all([
    db.from('cognitive_items').select(noteColumns).eq('owner_id', owner).eq('workspace_id', workspace).eq('id', id).maybeSingle(),
    db.from('cognitive_edges').select(edgeColumns).eq('owner_id', owner).eq('workspace_id', workspace)
      .or('source_id.eq.' + id + ',target_id.eq.' + id).order('created_at', { ascending: false }).limit(150),
    db.from('cognitive_references').select('name_key').eq('owner_id', owner).eq('workspace_id', workspace).eq('item_id', id).limit(150),
    db.from('cognitive_versions').select('revision,saved_at').eq('owner_id', owner).eq('workspace_id', workspace).eq('item_id', id)
      .order('revision', { ascending: false }).limit(30),
    db.from('cognitive_files').select(fileColumns).eq('owner_id', owner).eq('workspace_id', workspace).eq('item_id', id).order('created_at'),
  ])
  if (note.error || links.error || references.error || versions.error || files.error) return cognitiveError('Could not load the note.', 502)
  if (!note.data) return cognitiveError('Note unavailable.', 404)
  const edges = links.data as Edge[]
  const neighbors = [...new Set(edges.flatMap(link => [link.source_id, link.target_id]).filter(value => value !== id))].slice(0, 100)
  const names = await db.from('cognitive_names').select('item_id,name_key').eq('owner_id', owner)
    .eq('workspace_id', workspace).in('item_id', [id, ...neighbors]).limit(2_500)
  const related = neighbors.length
    ? await db.from('cognitive_items').select(cardColumns).eq('owner_id', owner).eq('workspace_id', workspace).in('id', neighbors)
    : { data: [], error: null }
  if (related.error || names.error) return cognitiveError('Could not load the note links.', 502)

  const wikiKeys = new Set(names.data.map(row => row.name_key))
  return cognitiveReply({ note: note.data, edges, related: related.data, names: names.data, versions: versions.data, files: files.data,
    unresolved: references.data.map(row => row.name_key).filter(key => !wikiKeys.has(key)) })
}

export async function POST(request: Request) {
  const body = await jsonBody(request, 640_000)
  if (!body || !isUuid(body.id) || !Number.isInteger(body.revision) || Number(body.revision) < 1)
    return cognitiveError('Invalid item or revision.', 400)
  const access = await cognitiveAccess()
  if (access.response) return access.response
  const { db, owner, workspace } = access
  if (!workspace) return cognitiveError('Note unavailable.', 404)

  if (body.action === 'delete') {
    const result = await db.from('cognitive_items').delete()
      .eq('owner_id', owner).eq('workspace_id', workspace).eq('id', body.id)
      .eq('revision', body.revision).eq('state', 'archived').select('id').maybeSingle()
    if (result.error) return databaseError(result.error, 'Could not delete the note.')
    return result.data ? cognitiveReply({ deleted: true }) : cognitiveError('Archive and reload this note before deleting.', 409)
  }
  const note = parseNote(body.note)
  if (body.action !== 'save' || !note) return cognitiveError('Check the title, tags, aliases and note length.', 400)
  const result = await db.from('cognitive_items').update({ ...note, revision: Number(body.revision) + 1 })
    .eq('owner_id', owner).eq('workspace_id', workspace).eq('id', body.id).eq('revision', body.revision)
    .select(noteColumns).maybeSingle()
  if (result.error) return databaseError(result.error, 'Could not save the note.')
  if (!result.data) return cognitiveError('This note changed elsewhere. Copy your changes and reopen the note before retrying.', 409)
  return cognitiveReply({ note: result.data })
}
