import { z } from 'zod'
import { youtubeSource } from '../security/inputs'

const text = (max = 4000) => z.string().trim().min(1).max(max)
const timestamp = z.number().int().min(0).max(86400)
const requestFields = { consent: z.literal(true), includeCodex: z.boolean(), requestId: z.uuid() }

export const extractInput = z.strictObject({ ...requestFields, url: youtubeSource })
export const writeInput = z.strictObject({
  ...requestFields, source: text(6500),
  reflection: z.string().trim().min(12).max(700).refine(value => {
    const sentences = value.split(/(?<=[.!?])\s+/).filter(Boolean)
    return sentences.length >= 1 && sentences.length <= 3
  }),
})
export const thumbnailInput = z.strictObject({
  ...requestFields, direction: text(3600), style: z.enum(['editorial', 'cinematic', 'minimal', 'VISIONS spectral']),
  ratio: z.enum(['16:9', '9:16']), references: z.array(z.uuid()).max(5), previous: z.uuid().optional(),
})
export const musicInput = z.strictObject({
  ...requestFields, direction: text(2200), genre: text(120), mood: text(160),
  vocals: z.boolean(), length: z.enum(['clip', 'full']), image: z.uuid().optional(),
})

export const momentSchema = z.strictObject({ start_time: timestamp, end_time: timestamp, hook: text(240), thesis: text(600) })
  .refine(item => item.end_time > item.start_time)
export const extractionSchema = z.strictObject({ moments: z.array(momentSchema).min(5).max(8) })
export const contentSchema = z.strictObject({ x: text(5000), threads: text(5000), article: text(11000) })
