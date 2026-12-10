import { AgentRequestError, agentFailure, managedAgentAccess, textBilling } from '@/lib/ai/router'
import { privateReply } from '@/lib/ai/workspace'
import { structuredGeneration } from '@/lib/ai/generate'
import { contentSchema, writeInput } from '@/lib/ai/skills'
import { validatedJson } from '@/lib/security/inputs'

export const maxDuration = 150
export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    const input = await validatedJson(request, writeInput, 32000)
    if (!input) throw new AgentRequestError(400)
    const billing = await textBilling(access, request, 'write')
    return privateReply(await structuredGeneration(access, {
      ...input, billing, framework: 'business', feature: 'content', schema: contentSchema,
      task: 'Use the human reflection as the starting point. Return JSON with x (numbered X thread), threads (Meta Threads post), and article (long-form Markdown newsletter). Write original synthesis. Ground claims in supplied material and distinguish the user’s reflection.',
      input: { source: input.source, humanReflection: input.reflection },
    }))
  } catch (error) { return agentFailure(error) }
}
