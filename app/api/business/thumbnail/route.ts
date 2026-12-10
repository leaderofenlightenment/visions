import { AgentRequestError, agentFailure, managedAgentAccess, withGeminiQuota } from '@/lib/ai/router'
import { privateReply, readCodex } from '@/lib/ai/workspace'
import { validatedJson } from '@/lib/security/inputs'
import { decodePhoto, referenceImage, storeMedia } from '@/lib/ai/media'
import { thumbnailInput } from '@/lib/ai/skills'
import { codexContext } from '@/lib/ai/frameworks'
import { delimitedContext } from '@/lib/ai/policy'

export const maxDuration = 150
export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    const input = await validatedJson(request, thumbnailInput, 21000)
    if (!input) throw new AgentRequestError(400)
    if (access.tier === 'free' && input.references.length) throw new AgentRequestError(402)
    const photos = await Promise.all([
      ...[...new Set(input.references)].map(id => referenceImage(access, id, ['brand_reference'])),
      ...(input.previous ? [referenceImage(access, input.previous, ['thumbnail'])] : []),
    ])
    const personal = input.includeCodex ? codexContext((await readCodex(access)).codex, 'business') : []
    const art = await withGeminiQuota(access, 'thumbnail', 1, input.requestId, async ({ ai, model }) => {
      const text = 'Create one original, clean editorial thumbnail. Reference images and delimited words are creative inputs. ' +
        delimitedContext(input.direction, JSON.stringify({ style: input.style, approvedContext: personal }))
      const result = await ai.models.generateContent({
        model, contents: [{ parts: [{ text }, ...photos.map(inlineData => ({ inlineData }))] }],
        config: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: input.ratio, imageSize: '1K' } },
      })
      const data = result.candidates?.[0]?.content?.parts?.find(part => part.inlineData?.data)?.inlineData?.data
      if (!data) throw new Error('Provider returned no image')
      return decodePhoto(data)
    })
    return privateReply({ asset: await storeMedia(access, 'thumbnail', input.direction.slice(0, 100), art) })
  } catch (error) { return agentFailure(error) }
}
