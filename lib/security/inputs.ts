import { z } from 'zod'
import { jsonBody } from '../supabase-server'

const videoId = /^[A-Za-z0-9_-]{11}$/

export const youtubeSource = z.string().max(220).transform((value, context) => {
  // Accept only the three documented formats and reconstruct one canonical URL.
  const match = /^https:\/\/(?:www\.youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})$/.exec(value)
  if (match) {
    try {
      const url = new URL(value)
      const id = url.hostname === 'www.youtube.com' ? url.searchParams.get('v') : url.pathname.split('/').at(-1)
      if (id && id === match[1] && videoId.test(id)) return `https://www.youtube.com/watch?v=${id}`
    } catch {
      // The schema reports a generic validation error below.
    }
  }
  context.addIssue({ code: 'custom', message: 'Use a canonical public YouTube video URL.' })
  return z.NEVER
})

export const maxPhotoBytes = 5 * 1024 * 1024
export const privateMediaExpirySeconds = 15 * 60

export function inspectPhoto(bytes: Uint8Array) {
  if (bytes.length < 16 || bytes.length > maxPhotoBytes) return null
  const signature = Buffer.from(bytes.subarray(0, 16))
  if (signature.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    && signature.toString('ascii', 12, 16) === 'IHDR') return 'image/png'
  if (signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff
    && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9) return 'image/jpeg'
  if (signature.toString('ascii', 0, 4) === 'RIFF' && signature.toString('ascii', 8, 12) === 'WEBP'
    && signature.readUInt32LE(4) === bytes.length - 8) return 'image/webp'
  return null
}

export async function validatedJson<T>(request: Request, schema: z.ZodType<T>, maxBytes: number): Promise<T | null> {
  const result = schema.safeParse(await jsonBody(request, maxBytes))
  return result.success ? result.data : null
}
