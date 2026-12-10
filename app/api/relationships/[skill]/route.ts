import { z } from 'zod'
import { AgentRequestError, agentFailure, managedAgentAccess } from '@/lib/ai/router'
import { assertDb, privateReply, readCodex, writeCodex, type ManagedAccess } from '@/lib/ai/workspace'
import { structuredGeneration } from '@/lib/ai/generate'
import { debrief, guidedRequest, humor, person, personBrief, reflection, reframe, reply, roles, turn, turnInput } from '@/lib/ai/pillar-contracts'
import { appEncryptionKey, decryptPrivateRecord, encryptPrivateRecord } from '@/lib/security/crypto'
import { validatedJson } from '@/lib/security/inputs'

export const maxDuration = 150
type Route = { params: Promise<{ skill: string }> }

function openPerson(access: ManagedAccess, id: string, ciphertext: string) {
  return person.parse(JSON.parse(decryptPrivateRecord(ciphertext, { table: 'people_vault', userId: access.userId, recordId: id })))
}

export async function GET(_request: Request, route: Route) {
  try {
    const access = await managedAgentAccess()
    const { skill } = await route.params
    if (skill === 'romance') {
      const result = await access.admin.from('roleplay_sessions').select('id,ciphertext')
        .eq('user_id', access.userId).eq('mode', 'banter').order('created_at', { ascending: false }).limit(50)
      assertDb(result.error)
      return privateReply({ records: (result.data ?? []).flatMap(row => {
        const text = decryptPrivateRecord(row.ciphertext, { table: 'roleplay_sessions', userId: access.userId, recordId: row.id })
        const parsed = reflection.safeParse(JSON.parse(text))
        return parsed.success ? [parsed.data] : []
      }) })
    }
    if (skill !== 'vault') throw new AgentRequestError(404)
    const result = await access.admin.from('people_vault').select('id,revision,ciphertext').eq('user_id', access.userId).order('updated_at', { ascending: false }).limit(35)
    assertDb(result.error)
    return privateReply({ records: (result.data ?? []).map(row => ({ id: row.id, revision: row.revision, value: openPerson(access, row.id, row.ciphertext) })) })
  } catch (error) { return agentFailure(error) }
}

export async function PUT(request: Request, route: Route) {
  try {
    const access = await managedAgentAccess()
    const { admin, userId } = access
    const { skill } = await route.params
    if (skill === 'vault') {
      const data = await validatedJson(request, z.strictObject({
        confirmed: z.literal(true), value: person, id: z.uuid().optional(), revision: z.number().int().min(1).optional(),
      }), 50000)
      if (!data || Boolean(data.id) !== Boolean(data.revision)) throw new AgentRequestError(400)
      const id = data.id ?? crypto.randomUUID()
      const ciphertext = encryptPrivateRecord(JSON.stringify(data.value), { table: 'people_vault', userId, recordId: id })
      if (data.id && data.revision) {
        const result = await admin.from('people_vault').update({ ciphertext, revision: data.revision + 1, updated_at: new Date().toISOString() })
          .eq('id', id).eq('revision', data.revision).eq('user_id', userId).select('id').maybeSingle()
        assertDb(result.error)
        if (!result.data) throw new AgentRequestError(409)
      } else assertDb((await admin.from('people_vault').insert({ id, user_id: userId, ciphertext })).error)
    } else if (skill === 'romance') {
      const data = await validatedJson(request, z.union([
        z.strictObject({ confirmed: z.literal(true), wit: z.string().trim().min(1).max(1300) }),
        z.strictObject({ confirmed: z.literal(true), value: reflection }),
      ]), 16000)
      if (!data) throw new AgentRequestError(400)
      if ('wit' in data) {
        const current = await readCodex(access)
        await writeCodex(access, { ...current.codex, wit: data.wit }, current.revision)
      } else {
        const id = crypto.randomUUID()
        const ciphertext = encryptPrivateRecord(JSON.stringify(data.value), { table: 'roleplay_sessions', userId, recordId: id })
        assertDb((await admin.from('roleplay_sessions').insert({ id, user_id: userId, mode: 'banter', ciphertext })).error)
      }
    } else if (skill === 'roleplay') {
      const data = await validatedJson(request, z.strictObject({
        confirmed: z.literal(true), mode: z.enum(roles), turns: z.array(turn).min(1).max(5), value: debrief,
      }), 57000)
      if (!data || !data.value.quotes.every(quote => data.turns.some(item => item.user.includes(quote)))) throw new AgentRequestError(400)
      const id = crypto.randomUUID()
      const ciphertext = encryptPrivateRecord(JSON.stringify({ turns: data.turns, debrief: data.value }), { table: 'roleplay_sessions', userId, recordId: id })
      assertDb((await admin.from('roleplay_sessions').insert({ id, user_id: userId, mode: data.mode, ciphertext })).error)
    } else throw new AgentRequestError(404)
    return privateReply({ saved: true })
  } catch (error) { return agentFailure(error) }
}

export async function POST(request: Request, route: Route) {
  try {
    const access = await managedAgentAccess()
    const { skill } = await route.params
    const common = { framework: 'relationships', feature: 'coach' } as const
    if (skill === 'roleplay') {
      const input = await validatedJson(request, turnInput, 57000)
      if (!input) throw new AgentRequestError(400)
      if (input.debrief) {
        if (input.turns.length < (input.mode === 'banter' ? 5 : 1)) throw new AgentRequestError(400)
        return privateReply(await structuredGeneration(access, { ...common, ...input, input: input.turns,
          schema: debrief.refine(value => value.quotes.every(quote => input.turns.some(item => item.user.includes(quote)))),
          task: 'Debrief a practice conversation. Return JSON quotes copied verbatim from user turns, clarity/calm/hedging integer scores 1–5 based on observed lines only, observations (array), nextPractice (text). Feedback should be specific and candid.' }))
      }
      if (!input.message || input.turns.length >= 5) throw new AgentRequestError(400)
      return privateReply(await structuredGeneration(access, { ...common, ...input, input: { mode: input.mode, scenario: input.scenario, turns: input.turns, message: input.message },
        schema: reply, task: 'Roleplay the other person for exactly one turn. Push back realistically and respectfully. For banter, practise consensual warmth and humour without seduction scripts, pressure or manipulation. Return JSON reply.' }))
    }
    const input = await validatedJson(request, guidedRequest, 28000)
    if (!input) throw new AgentRequestError(400)
    if (skill === 'vault') {
      appEncryptionKey()
      if (input.recordId) {
        const result = await access.admin.from('people_vault').select('ciphertext').eq('id', input.recordId).eq('user_id', access.userId).maybeSingle()
        assertDb(result.error)
        if (!result.data) throw new AgentRequestError(404)
        return privateReply(await structuredGeneration(access, { ...common, ...input, includeCodex: false,
          input: openPerson(access, input.recordId, result.data.ciphertext), schema: personBrief,
          task: 'Create a neutral 30-second pre-conversation brief using only the selected contact. Return JSON recap, commitments (array), and exactly two warm and appropriate questions.' }))
      }
      return privateReply(await structuredGeneration(access, { ...common, ...input, includeCodex: false, input: input.prompt,
        schema: person, task: 'Extract a contact record using only supplied facts. JSON name, context, interests (array), openLoops (array), promises (array), followUp (YYYY-MM-DD or null), history (array). Never infer personality, a date or a private fact.' }))
    }
    if (skill === 'reframe') return privateReply(await structuredGeneration(access, { ...common, ...input, input: input.prompt, schema: reframe,
      task: 'Flag reactive phrases and offer two or three possible respectful, direct rewrites. Preserve boundaries. JSON flagged and responses, both arrays of text.' }))
    if (skill === 'romance') return privateReply(await structuredGeneration(access, { ...common, ...input, input: input.prompt, schema: humor,
      task: 'Find a candid humour style from supplied examples: dry, observational, playful exaggeration or warm storytelling. No pickup lines or manipulation. JSON wit (profile text), practice (array of low-pressure exercises).' }))
    throw new AgentRequestError(404)
  } catch (error) { return agentFailure(error) }
}
