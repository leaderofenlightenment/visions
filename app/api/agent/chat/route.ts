import { noteMemory } from '@/lib/ai/note-memory'
import { personalReply } from '@/lib/ai/nexus-provider'
import { providerIds } from '@/lib/ai/models'
import { frameworkFields, parseAnswers } from '@/lib/examination'
import { guides } from '@/lib/writing-guides'
import { z } from 'zod'
import { AgentRequestError, agentFailure, managedAgentAccess, textBilling, withGeminiQuota } from '@/lib/ai/router'
import { assertDb, privateReply, readCodex, recentChat } from '@/lib/ai/workspace'
import { agentRules, codexContext, frameworkInstruction, frameworks } from '@/lib/ai/frameworks'
import { delimitedContext } from '@/lib/ai/policy'
import { validatedJson } from '@/lib/security/inputs'
import { appEncryptionKey, encryptPrivateRecord } from '@/lib/security/crypto'
import { cachedKnowledge } from '@/lib/ai/knowledge-cache'
import { bookChapters, formationPrimer } from '@/lib/ai/visions-codex'

export const maxDuration = 150

export async function GET(request: Request) {
  try {
    const access = await managedAgentAccess()
    const conversation = z.uuid().safeParse(new URL(request.url).searchParams.get('conversation'))
    if (!conversation.success) throw new AgentRequestError(400)
    return privateReply({ messages: await recentChat(access, conversation.data) })
  } catch (error) { return agentFailure(error) }
}

export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    const data = await validatedJson(request, z.strictObject({
      message: z.string().trim().min(1).max(6000), framework: z.enum(frameworks), conversation: z.uuid(), requestId: z.uuid(),
      consent: z.literal(true), includeCodex: z.boolean(),
      context:z.boolean().default(false), personal:z.object({provider:z.enum(providerIds),model:z.string().max(80)}).optional(),
      fields: z.array(z.string().max(24)).max(63).default([]),
      template: z.enum(['newsletter','thread','landing']).optional(),
    }), 36000)
    if (!data) throw new AgentRequestError(400)
    if(data.personal&&!access.verified)throw new AgentRequestError(403)
    const billing = data.personal?{}:await textBilling(access, request, 'chat')
    if (data.template && access.tier !== 'annual_333') throw new AgentRequestError(402)
    const selected = frameworkFields.filter(f=>data.fields.includes(f.id) && (f.core || access.tier==='annual_333'))
    if(selected.length!==data.fields.length) throw new AgentRequestError(400)
    let visions: {prompt:string;answer:string}[]=[]
    if(selected.length||data.context){
      const row=await access.admin.from('visions_frameworks').select('answers').eq('owner_id',access.userId).maybeSingle()
      assertDb(row.error)
      const answers=parseAnswers(row.data?.answers??{})
      if(!answers || selected.some(f=>!answers[f.id])) throw new AgentRequestError(409)
      visions=(data.context?frameworkFields.filter(f=>(f.core||access.tier==='annual_333')&&answers[f.id]?.trim()):selected).map(f=>({prompt:f.prompt,answer:answers[f.id]}))
    }
    appEncryptionKey()
    const history = await recentChat(access, data.conversation)
    const memory = data.includeCodex ? codexContext((await readCodex(access)).codex, data.framework) : []
    const notes=data.context?await noteMemory(access,data.message):[]
    const chapters = !data.personal && access.tier === 'annual_333' ? (await bookChapters()).map(chapter => chapter.markdown).join('\n').slice(0, 90000) : ''
    const basis = [agentRules, formationPrimer].join('\n\n')
    const guide = data.template && guides[data.template]
    const guidance = [frameworkInstruction(data.framework), ...(guide?[guide.name,guide.brief,...guide.steps,guide.review]:[])].join('\n')
    const cache = data.personal?null:await cachedKnowledge(access, basis, chapters)
    const context = JSON.stringify({ visions, notes, personalCodex: memory, conversation: history.slice(-8).map(row => ({ ...row, text: row.text.slice(0, 1200) })) })
    const answer = data.personal
      ? await personalReply(access.userId,data.personal.provider,data.personal.model,basis+'\n'+guidance,delimitedContext(data.message,context))
      : await withGeminiQuota(access, 'coach', 1, data.requestId, async ({ ai, model, tier }) => {
      const result = await ai.models.generateContent({
        model, contents: 'Active framework: ' + guidance + '\n' + delimitedContext(
          data.message, context),
        config: cache?.name && cache.model === model && tier === 'annual_333'
          ? { cachedContent: cache.name, maxOutputTokens: 1800 }
          : { systemInstruction: tier === 'annual_333' ? [basis, chapters].join('\n\n') : basis,
            maxOutputTokens: 1800,
          },
      })
      const text = result.text?.trim()
      if (!text || text.length > 16000) throw new Error('Invalid provider response')
      return text
    }, billing)
    const messages = (['user', 'assistant'] as const).map((role, index) => {
      const id = crypto.randomUUID()
      return { id, role, user_id: access.userId, framework: data.framework, conversation_id: data.conversation,
        created_at: new Date(Date.now() + index).toISOString(),
        ciphertext: encryptPrivateRecord(index === 0 ? data.message : answer, { table: 'chat_messages', userId: access.userId, recordId: id }) }
    })
    assertDb((await access.admin.from('chat_messages').insert(messages)).error)
    return privateReply({ answer })
  } catch (error) { return agentFailure(error) }
}
