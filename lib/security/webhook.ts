import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'

export const upgradeEventSchema = z.strictObject({
  eventId: z.string().min(1).max(100).regex(/^[A-Za-z0-9_.:-]+$/),
  email: z.string().trim().max(254).pipe(z.email()).transform(value => value.toLowerCase()),
  source: z.enum(['direct_333', 'logos_1000']),
  expiresAt: z.iso.datetime({ offset: true }),
})

// The sender signs the original UTF-8 JSON bytes, with a Unix timestamp prefix.
export function verifyUpgradeSignature(
  body: Uint8Array, timestamp: string | null, signature: string | null,
  secret = process.env.UPGRADE_WEBHOOK_SECRET, now = Date.now(),
) {
  if (!secret || Buffer.byteLength(secret) < 32 || body.byteLength > 8192 || !timestamp || !/^\d{10}$/.test(timestamp)
    || !signature || !/^sha256=[a-f0-9]{64}$/i.test(signature) || Math.abs(now - Number(timestamp) * 1000) > 300000) return false
  const expected = createHmac('sha256', secret).update(timestamp + '.').update(body).digest()
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'))
}

export function upgradePayloadHash(event: z.infer<typeof upgradeEventSchema>) {
  return createHash('sha256')
    .update(JSON.stringify([event.eventId, event.email, event.source, new Date(event.expiresAt).toISOString()]))
    .digest('hex')
}
