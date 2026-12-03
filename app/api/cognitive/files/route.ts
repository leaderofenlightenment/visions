import { fileLimit, fileTypes, isUuid } from '@/lib/cognitive'
import { cognitiveAccess, cognitiveError, cognitiveHeaders, cognitiveReply, fileBucket, fileColumns } from '@/lib/cognitive-server'
import { jsonBody } from '@/lib/supabase-server'

function matchesContent(type: string, bytes: Uint8Array) {
  const text = new TextDecoder().decode(bytes.slice(0, 12))
  switch (type) {
    case 'application/pdf': return text.startsWith('%PDF-')
    case 'image/png': return bytes[0] === 137 && text.slice(1, 4) === 'PNG'
    case 'image/jpeg': return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    case 'image/gif': return text.startsWith('GIF87a') || text.startsWith('GIF89a')
    case 'image/webp': return text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP'
    case 'audio/wav': return text.startsWith('RIFF') && text.slice(8, 12) === 'WAVE'
    case 'audio/mpeg': return text.startsWith('ID3') || (bytes[0] === 255 && (bytes[1] & 224) === 224)
    case 'audio/mp4': case 'video/mp4': return text.slice(4, 8) === 'ftyp'
    case 'video/webm': return bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163
    default: return false
  }
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id')
  if (!isUuid(id)) return cognitiveError('Invalid attachment.', 400)
  const access = await cognitiveAccess()
  if (access.response) return access.response
  const { db, owner, workspace } = access
  if (!workspace) return cognitiveError('Attachment unavailable.', 404)
  const item = await db.from('cognitive_files').select('object_path,filename')
    .eq('owner_id', owner).eq('workspace_id', workspace).eq('id', id).maybeSingle()
  if (item.error || !item.data) return cognitiveError('Attachment unavailable.', 404)
  const signed = await db.storage.from(fileBucket).createSignedUrl(item.data.object_path, 60, { download: item.data.filename })
  return signed.error ? cognitiveError('Could not open the attachment.', 502)
    : new Response(null, { status: 307, headers: { ...cognitiveHeaders, Location: signed.data.signedUrl } })
}

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin) return cognitiveError('Invalid upload origin.', 403)
  const size = Number(request.headers.get('content-length'))
  if (!Number.isInteger(size) || size < 1 || size > fileLimit + 16_384) return cognitiveError('Upload a file up to 3.5 MB.', 413)

  const access = await cognitiveAccess()
  if (access.response) return access.response
  const { db, owner, workspace } = access
  if (!workspace) return cognitiveError('Create a workspace first.', 409)
  const form = await request.formData().catch(() => null)
  const itemId = form?.get('itemId')
  const file = form?.get('file')
  if (!isUuid(itemId) || !(file instanceof File) || !fileTypes.some(type => file.type === type)
    || file.size < 1 || file.size > fileLimit) return cognitiveError('Select a supported PDF, image, audio or video file.', 400)
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!matchesContent(file.type, bytes)) return cognitiveError('The file contents do not match its file type.', 400)
  const filename = file.name.replace(/[\x00-\x1f\x7f"\\/]/g, '_').trim().slice(0, 180) || 'attachment'
  const id = crypto.randomUUID()
  const path = [owner, itemId, id].join('/')
  const storage = db.storage.from(fileBucket)
  const uploaded = await storage.upload(path, bytes, { contentType: file.type, upsert: false })
  if (uploaded.error) return cognitiveError('Could not upload the attachment.', 502)

  const result = await db.from('cognitive_files').insert({
    id, workspace_id: workspace, item_id: itemId, filename, mime_type: file.type, bytes: file.size,
  }).select(fileColumns).single()
  if (result.error) {
    await storage.remove([path])
    return cognitiveError('Could not attach the file to the note.', 502)
  }
  return cognitiveReply({ file: result.data }, 201)
}

export async function DELETE(request: Request) {
  const body = await jsonBody(request, 600)
  if (!body || !isUuid(body.id)) return cognitiveError('Invalid attachment.', 400)
  const access = await cognitiveAccess()
  if (access.response) return access.response
  const { db, owner, workspace } = access
  if (!workspace) return cognitiveError('Attachment unavailable.', 404)
  const item = await db.from('cognitive_files').select('id,object_path')
    .eq('owner_id', owner).eq('workspace_id', workspace).eq('id', body.id).maybeSingle()
  if (item.error || !item.data) return cognitiveError('Attachment unavailable.', 404)
  const removed = await db.storage.from(fileBucket).remove([item.data.object_path])
  if (removed.error) return cognitiveError('Could not remove the stored file. Try again.', 502)
  const result = await db.from('cognitive_files').delete().eq('id', item.data.id).eq('owner_id', owner)
  return result.error ? cognitiveError('Could not remove the attachment record. Try again.', 502) : cognitiveReply({ deleted: true })
}
