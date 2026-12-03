import { cognitiveAccess, cognitiveError, cognitiveHeaders, edgeColumns, noteColumns, fileColumns } from '@/lib/cognitive-server'

export async function GET() {
  const access = await cognitiveAccess()
  if (access.response) return access.response
  const { db, owner, workspace } = access
  if (!workspace) return cognitiveError('Create a workspace first.', 409)

  const datasets = [
    ['items', 'cognitive_items', noteColumns, ['id']],
    ['folders', 'cognitive_folders', 'id,path', ['id']],
    ['aliases', 'cognitive_names', 'item_id,name_key,historical', ['name_key']],
    ['references', 'cognitive_references', 'item_id,name_key', ['item_id','name_key']],
    ['connections', 'cognitive_connections', 'id,source_id,target_id,relation,source_note,verification,created_at', ['id']],
    ['edges', 'cognitive_edges', edgeColumns, ['source_id','target_id','relation','origin']],
    ['versions', 'cognitive_versions', 'item_id,revision,snapshot,saved_at', ['item_id','revision']],
    ['files', 'cognitive_files', fileColumns + ',item_id,created_at', ['id']],
  ] as const
  const exported: Record<string, unknown> = { format: 'visions-second-brain', version: 1, exportedAt: new Date().toISOString() }
  let characters = 0
  for (const [key, table, columns, order] of datasets) {
    const records: unknown[] = []
    for (let offset = 0; ; offset += 100) {
      const page = db.from(table).select(columns).eq('owner_id', owner).eq('workspace_id', workspace).range(offset, offset + 99)
      for (const column of order) page.order(column)
      const result = await page
      if (result.error) return cognitiveError('Could not complete the export.', 502)
      records.push(...result.data)
      characters += JSON.stringify(result.data).length
      if (characters > 8_000_000) return cognitiveError('This workspace is too large for one JSON download. Export individual notes from the editor.', 413)
      if (result.data.length < 100) break
    }
    exported[key] = records
  }
  return Response.json(exported, { headers: { ...cognitiveHeaders, 'Content-Disposition': 'attachment; filename="visions-knowledge.json"' } })
}
