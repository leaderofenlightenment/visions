import 'server-only'
import { AgentRequestError, signManagedMedia } from './router'
import { assertDb, type ManagedAccess } from './workspace'
import { inspectPhoto, maxPhotoBytes } from '../security/inputs'

export const mediaKinds = ['brand_reference', 'meal_photo', 'room_photo', 'mood_photo', 'thumbnail', 'music'] as const
type MediaKind = typeof mediaKinds[number]
const bucket = 'visions-private-media'
type Media = { bytes: Buffer; mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'audio/mpeg' | 'audio/wav' }
const extensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'audio/mpeg': 'mp3', 'audio/wav': 'wav' }

export function decodePhoto(base64: string): Media {
  if (base64.length > Math.ceil(maxPhotoBytes / 3) * 4 || !/^[a-z0-9+/]+={0,2}$/i.test(base64)) throw new AgentRequestError(400)
  const bytes = Buffer.from(base64, 'base64')
  const mime = inspectPhoto(bytes)
  if (!mime) throw new AgentRequestError(400)
  return { bytes, mime }
}

export function decodeSong(data: string): Media {
  if (data.length > 14_000_000) throw new Error('Oversized audio')
  const bytes = Buffer.from(data, 'base64')
  if (bytes.length < 32 || bytes.length > 10485760) throw new Error('Invalid audio length')
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE') return { bytes, mime: 'audio/wav' }
  if (bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 224) === 224)) return { bytes, mime: 'audio/mpeg' }
  throw new Error('Invalid audio payload')
}

export async function storeMedia(access: ManagedAccess, kind: MediaKind, title: string, media: Media) {
  if (kind === 'brand_reference' && access.tier !== 'annual_333') throw new AgentRequestError(402)
  const id = crypto.randomUUID()
  const objectPath = [access.userId, id, 'asset.' + extensions[media.mime]].join('/')
  const files = access.admin.storage.from(bucket)
  assertDb((await files.upload(objectPath, media.bytes, { contentType: media.mime, upsert: false })).error)
  const result = await access.admin.from('saved_assets').insert({
    id, user_id: access.userId, kind, title, object_path: objectPath, mime_type: media.mime, size_bytes: media.bytes.length,
  })
  if (result.error) {
    await files.remove([objectPath]).catch(() => undefined)
    throw new AgentRequestError(result.error.code === '42501' ? 402 : result.error.code === '23514' ? 409 : 503)
  }
  return { id, kind, title, mime: media.mime, url: await signManagedMedia(access, id) }
}

export async function referenceImage(access: ManagedAccess, id: string, kinds: MediaKind[]) {
  const result = await access.admin.from('saved_assets').select('object_path,mime_type,size_bytes')
    .eq('id', id).eq('user_id', access.userId).in('kind', kinds).maybeSingle()
  assertDb(result.error)
  const asset = result.data
  if (!asset || !asset.object_path.startsWith(access.userId + '/' + id + '/') || asset.size_bytes > maxPhotoBytes) throw new AgentRequestError(404)
  const file = await access.admin.storage.from(bucket).download(asset.object_path)
  assertDb(file.error)
  const bytes = Buffer.from(await file.data!.arrayBuffer())
  const mimeType = inspectPhoto(bytes)
  if (!mimeType) throw new AgentRequestError(400)
  return { mimeType, data: bytes.toString('base64') }
}
