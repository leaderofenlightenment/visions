import { createClient } from '@supabase/supabase-js'
import { AgentRequestError, agentFailure } from '@/lib/ai/router'
import { assertDb, privateReply } from '@/lib/ai/workspace'
import { upgradeEventSchema, upgradePayloadHash, verifyUpgradeSignature } from '@/lib/security/webhook'

async function boundedBody(request: Request) {
  const reader = request.body?.getReader()
  if (!reader) return null
  const chunks: Buffer[] = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) return Buffer.concat(chunks)
    size += value.byteLength
    if (size > 8192) { await reader.cancel(); return null }
    chunks.push(Buffer.from(value))
  }
}

export async function POST(request: Request) {
  try {
    const bytes = await boundedBody(request)
    if (!bytes || !verifyUpgradeSignature(bytes, request.headers.get('X-VISIONS-Timestamp'), request.headers.get('X-VISIONS-Signature'))) {
      throw new AgentRequestError(401)
    }
    let body: unknown
    try { body = JSON.parse(bytes.toString('utf8')) } catch { throw new AgentRequestError(400) }
    const input = upgradeEventSchema.safeParse(body)
    if (!input.success) throw new AgentRequestError(400)
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    if (!key || !url) throw new AgentRequestError(503)
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const result = await admin.rpc('apply_visions_upgrade', {
      p_event_id: input.data.eventId, p_payload_hash: upgradePayloadHash(input.data),
      p_email: input.data.email, p_source: input.data.source, p_expires_at: input.data.expiresAt,
    })
    assertDb(result.error)
    if (result.data === 'conflict') throw new AgentRequestError(409)
    return privateReply({ received: true })
  } catch (error) { return agentFailure(error) }
}
