import { z } from 'zod'
import { AgentRequestError, agentFailure, managedAgentAccess, remainingWelcome } from '@/lib/ai/router'
import { accountUsage, privateReply, readCodex, writeCodex } from '@/lib/ai/workspace'
import { codexSchema } from '@/lib/ai/frameworks'
import { validatedJson } from '@/lib/security/inputs'
import { quotaPolicy } from '@/lib/ai/policy'

export async function GET() {
  try {
    const access = await managedAgentAccess()
    const [profile, usage, welcomeRemaining] = await Promise.all([readCodex(access), accountUsage(access),
      access.tier === 'free' ? remainingWelcome(access) : null])
    return privateReply({ ...profile, usage, welcomeRemaining, tier: access.tier, limits: quotaPolicy[access.tier] })
  } catch (error) { return agentFailure(error) }
}

export async function PUT(request: Request) {
  try {
    const access = await managedAgentAccess()
    const data = await validatedJson(request, z.strictObject({ codex: codexSchema, revision: z.number().int().min(0).max(100000000) }), 95000)
    if (!data) throw new AgentRequestError(400)
    return privateReply({ revision: await writeCodex(access, data.codex, data.revision) })
  } catch (error) { return agentFailure(error) }
}
