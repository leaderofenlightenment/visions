import { AgentRequestError, agentFailure, managedAgentAccess } from '@/lib/ai/router'
import { privateReply } from '@/lib/ai/workspace'
import { structuredGeneration } from '@/lib/ai/generate'
import { extractInput, extractionSchema } from '@/lib/ai/skills'
import { validatedJson } from '@/lib/security/inputs'

export const maxDuration = 150
export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    const input = await validatedJson(request, extractInput, 4600)
    if (!input) throw new AgentRequestError(400)
    const moments = await structuredGeneration(access, { ...input, framework: 'business', feature: 'content',
      task: 'Analyze only the supplied public YouTube video. Sample at most the first ten minutes. Return JSON with moments: 5–8 objects containing start_time and end_time in integer seconds (never beyond 600), hook (a three-second opening), and thesis. Avoid invented quotes or timestamps.',
      input: { video: input.url }, parts: [{ fileData: { fileUri: input.url, mimeType: 'video/mp4' }, videoMetadata: { endOffset: '600s', fps: 1 } }],
      schema: extractionSchema.refine(value => value.moments.every(item => item.end_time <= 600)),
    })
    return privateReply(moments)
  } catch (error) { return agentFailure(error) }
}
