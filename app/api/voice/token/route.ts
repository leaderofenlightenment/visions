import { Modality } from '@google/genai'
import { z } from 'zod'
import { AgentRequestError, agentFailure, managedAgentAccess, withGeminiQuota } from '@/lib/ai/router'
import { assertDb, privateReply, readCodex } from '@/lib/ai/workspace'
import { agentRules, codexContext, frameworkInstruction, voiceFrameworks } from '@/lib/ai/frameworks'
import { delimitedContext, liveFallbackModel, quotaPolicy } from '@/lib/ai/policy'
import { formationPrimer } from '@/lib/ai/visions-codex'
import { validatedJson } from '@/lib/security/inputs'

export async function GET() {
  try {
    return privateReply({ tier: (await managedAgentAccess()).tier })
  } catch (error) { return agentFailure(error) }
}

export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    if (access.tier !== 'annual_333') throw new AgentRequestError(402)
    const data = await validatedJson(request, z.strictObject({
      framework: z.enum(voiceFrameworks), consent: z.literal(true), includeCodex: z.boolean(),
    }), 1200)
    if (!data) throw new AgentRequestError(400)
    const memory = data.includeCodex ? codexContext((await readCodex(access)).codex, data.framework) : []
    const seconds = quotaPolicy[access.tier].voiceSessionSeconds
    const systemInstruction = [agentRules, frameworkInstruction(data.framework), formationPrimer,
      delimitedContext('', JSON.stringify(memory))].join('\n\n')
    async function mint(fallback: boolean) {
      return withGeminiQuota(access, 'voice', seconds, crypto.randomUUID(), async ({ ai, model, reservationId }) => {
        const id = fallback ? liveFallbackModel() : model
        const expires = new Date(Date.now() + seconds * 1000).toISOString()
        const response = await ai.authTokens.create({
          config: {
            uses: 1, expireTime: expires, newSessionExpireTime: new Date(Date.now() + 60_000).toISOString(),
            liveConnectConstraints: { model: id, config: {
              systemInstruction, responseModalities: [Modality.AUDIO], maxOutputTokens: 1200,
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
              inputAudioTranscription: {}, outputAudioTranscription: {},
            } },
            lockAdditionalFields: ['tools', 'sessionResumption', 'contextWindowCompression', 'speechConfig', 'systemInstruction'],
          },
        })
        if (!response.name?.startsWith('auth_tokens/')) throw new Error('Missing ephemeral token')
        return { token: response.name, model: id, expires, reservationId }
      })
    }
    // A fallback is a separately budgeted provider request.
    const issued = await mint(false).catch(error => {
      if (!(error instanceof AgentRequestError) || error.status !== 502) throw error
      return mint(true)
    })
    const sessionId = crypto.randomUUID()
    assertDb((await access.admin.from('voice_sessions').insert({
      id: sessionId, user_id: access.userId, reservation_id: issued.reservationId,
      framework: data.framework, model: issued.model, expires_at: issued.expires,
    })).error)
    const response = privateReply({ token: issued.token, sessionId })
    response.headers.set('X-VISIONS-Live-Model', issued.model)
    response.headers.set('X-VISIONS-Session-Expires', issued.expires)
    return response
  } catch (error) { return agentFailure(error) }
}
