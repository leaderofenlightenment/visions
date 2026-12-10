import 'server-only'
import type { Part } from '@google/genai'
import { z } from 'zod'
import { withGeminiQuota } from './router'
import { readCodex, type ManagedAccess } from './workspace'
import { agentRules, codexContext, frameworkInstruction, type Framework } from './frameworks'
import { delimitedContext, type AgentFeature } from './policy'

export type Generation = { requestId: string; includeCodex: boolean; billing?: { welcome?: boolean; userKey?: string } }
type Options<T> = Generation & { framework: Framework; feature: AgentFeature; task: string; input: unknown; schema: z.ZodType<T>; parts?: Part[] }

export async function structuredGeneration<T>(access: ManagedAccess, options: Options<T>) {
  const personal = options.includeCodex ? codexContext((await readCodex(access)).codex, options.framework) : []
  const context = delimitedContext(JSON.stringify(options.input), JSON.stringify(personal))
  return withGeminiQuota(access, options.feature, 1, options.requestId, async ({ ai, model }) => {
    const result = await ai.models.generateContent({
      model, contents: [{ role: 'user', parts: [...(options.parts ?? []), { text: context }] }],
      config: {
        systemInstruction: [agentRules, frameworkInstruction(options.framework), options.task].join('\n'),
        responseMimeType: 'application/json', maxOutputTokens: 4800,
      },
    })
    const parsed = options.schema.safeParse(JSON.parse(result.text ?? ''))
    if (!parsed.success) throw new Error('Invalid structured response')
    return parsed.data
  }, options.billing)
}
