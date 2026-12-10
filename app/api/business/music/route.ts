import { AgentRequestError, agentFailure, managedAgentAccess, withGeminiQuota } from '@/lib/ai/router'
import { privateReply } from '@/lib/ai/workspace'
import { validatedJson } from '@/lib/security/inputs'
import { decodeSong, referenceImage, storeMedia } from '@/lib/ai/media'
import { musicInput } from '@/lib/ai/skills'
import { delimitedContext } from '@/lib/ai/policy'

export const maxDuration = 150
export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    const input = await validatedJson(request, musicInput, 15000)
    if (!input) throw new AgentRequestError(400)
    if (access.tier === 'free') throw new AgentRequestError(402)
    if (input.image && input.length === 'clip') throw new AgentRequestError(400)
    const mood = input.image ? await referenceImage(access, input.image, ['mood_photo']) : undefined
    const audio = await withGeminiQuota(access, 'music', input.length === 'full' ? 2 : 1, input.requestId, async ({ ai, model }) => {
      const prompt = 'Compose original audio, using the following as creative reference data. ' +
        delimitedContext(input.direction, JSON.stringify({ genre: input.genre, mood: input.mood,
          duration: input.length === 'full' ? 'two minutes maximum' : '30 seconds', vocals: input.vocals ? 'vocal' : 'instrumental only' }))
      const result = await ai.interactions.create({
        model, input: mood ? [{ type: 'text', text: prompt }, { type: 'image', data: mood.data, mime_type: mood.mimeType }] : prompt,
      })
      if (!result.output_audio?.data) throw new Error('Provider returned no audio')
      return decodeSong(result.output_audio.data)
    })
    return privateReply({ asset: await storeMedia(access, 'music', input.direction.slice(0, 100), audio) })
  } catch (error) { return agentFailure(error) }
}
