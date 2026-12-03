import { supabaseServer } from './supabase-server'

export const cognitiveHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
export const cognitiveReply = (body: unknown, status = 200) => Response.json(body, { status, headers: cognitiveHeaders })
export const cognitiveError = (error: string, status: number) => cognitiveReply({ error }, status)

export const cardColumns = 'id,title,kind,state,tags,domain,pinned,folder_id,updated_at'
export const noteColumns = cardColumns + ',body,aliases,metadata,revision,created_at'
export const edgeColumns = 'id,source_id,target_id,relation,origin,source_note,verification,created_at'
export const fileColumns = 'id,filename,mime_type,bytes'
export const fileBucket = 'cognitive-files'

export async function cognitiveAccess() {
  const db = await supabaseServer()
  if (!db) return { response: cognitiveError('Connect Supabase to open a private workspace.', 503) }
  const { data, error } = await db.auth.getUser()
  if (!data.user) return { response: error && error.name !== 'AuthSessionMissingError'
    ? cognitiveError('Could not check workspace access.', 503)
    : cognitiveError('Sign in to open your private workspace.', 401) }
  const owner = data.user.id
  const space = await db.from('cognitive_workspaces').select('id').eq('owner_id', owner).maybeSingle()
  if (space.error) return { response: cognitiveError('Could not open the workspace. Check the cognitive workspace migration.', 503) }
  return { db, owner, workspace: space.data?.id as string | undefined, response: undefined }
}

export function databaseError(error: { code?: string } | null, fallback: string) {
  if (error?.code === '23505') return cognitiveError('That title or alias is already in use in this workspace.', 409)
  if (error?.code === '23503') return cognitiveError('A linked record is unavailable. Remove attachments before deleting an item.', 409)
  return cognitiveError(fallback, 502)
}
