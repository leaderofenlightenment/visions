import { z } from 'zod'
import { AgentRequestError, agentFailure, managedAgentAccess, settleManagedQuota } from '@/lib/ai/router'
import { assertDb, privateReply } from '@/lib/ai/workspace'
import { validatedJson } from '@/lib/security/inputs'
import { decryptPrivateRecord, encryptPrivateRecord } from '@/lib/security/crypto'

export async function GET(request: Request) {
  try {
    const access = await managedAgentAccess()
    if (new URL(request.url).searchParams.get('framework') !== 'people_vault') throw new AgentRequestError(400)
    const result = await access.admin.from('voice_sessions').select('id,transcript_ciphertext').eq('user_id', access.userId)
      .eq('framework', 'people_vault').not('transcript_ciphertext', 'is', null).order('created_at', { ascending: false }).limit(6)
    assertDb(result.error)
    return privateReply({ sessions: (result.data ?? []).map(row => ({
      id: row.id, transcript: decryptPrivateRecord(row.transcript_ciphertext, { userId: access.userId, recordId: row.id, table: 'voice_sessions' }),
    })) })
  } catch (error) { return agentFailure(error) }
}

export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    const input = await validatedJson(request, z.strictObject({ sessionId: z.uuid(), transcript: z.string().max(14000) }), 62000)
    if (!input) throw new AgentRequestError(400)
    const { admin, userId } = access
    const record = await admin.from('voice_sessions').select('id,reservation_id,ended_at').eq('id', input.sessionId).eq('user_id', userId).maybeSingle()
    assertDb(record.error)
    if (!record.data) throw new AgentRequestError(404)
    if (!record.data.ended_at) {
      const transcript_ciphertext = input.transcript
        ? encryptPrivateRecord(input.transcript, { userId, table: 'voice_sessions', recordId: input.sessionId })
        : null
      assertDb((await admin.from('voice_sessions').update({ ended_at: new Date().toISOString(), transcript_ciphertext })
        .eq('id', input.sessionId).eq('user_id', userId).is('ended_at', null)).error)
    }
    // An ended browser connection does not prove the provider stopped receiving audio.
    // Settle the full token window until provider-side metering is available.
    await settleManagedQuota(access, record.data.reservation_id, 'succeeded')
    return privateReply({ saved: true })
  } catch (error) { return agentFailure(error) }
}
