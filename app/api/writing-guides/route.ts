import { z } from 'zod'
import { validatedJson } from '@/lib/security/inputs'
import { structuredGeneration } from '@/lib/ai/generate'
import { editorialRule } from '@/lib/writing-guides'
import { managedAgentAccess, agentFailure, AgentRequestError } from '@/lib/ai/router'
import { guides } from '@/lib/writing-guides'

export async function GET() {
  try {
    if ((await managedAgentAccess()).tier !== 'annual_333') throw new AgentRequestError(402)
    return Response.json(guides, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) { return agentFailure(error) }
}

export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    if (access.tier !== 'annual_333') throw new AgentRequestError(402)
    const input = await validatedJson(request,z.strictObject({
      format:z.enum(['newsletter','landing','thread']), brief:z.string().trim().min(1).max(6000),
      consent:z.literal(true),requestId:z.uuid(),
    }),36000)
    if (!input) throw new AgentRequestError(400)
    const guide = guides[input.format]
    const draft = await structuredGeneration(access,{
      feature:'content', framework:'business', includeCodex:false, requestId:input.requestId,
      task:[editorialRule,'Return JSON with a single string named draft. Use Markdown. Draft a '+guide.name,
        guide.brief,...guide.steps,guide.review].join('\n'),
      input:input.brief, schema:z.strictObject({draft:z.string().trim().min(1).max(24000)}),
    })
    return Response.json(draft,{headers:{'Cache-Control':'private, no-store'}})
  } catch (error) { return agentFailure(error) }
}
