import { z } from 'zod'
import { AgentRequestError, agentFailure, managedAgentAccess } from '@/lib/ai/router'
import { assertDb, privateReply } from '@/lib/ai/workspace'
import { referenceImage } from '@/lib/ai/media'
import { structuredGeneration } from '@/lib/ai/generate'
import { audit, decision, fitness, guidedRequest, habit, meal, space } from '@/lib/ai/pillar-contracts'
import { validatedJson } from '@/lib/security/inputs'

export const maxDuration = 150
type Route = { params: Promise<{ skill: string }> }
const saves = {
  fitness: { table: 'fitness_programs', schema: fitness },
  habits: { table: 'habits', schema: habit },
  decisions: { table: 'decisions', schema: decision },
} as const

function isSavedSkill(skill: string): skill is keyof typeof saves { return Object.hasOwn(saves, skill) }

export async function GET(_request: Request, route: Route) {
  try {
    const { admin, userId } = await managedAgentAccess()
    const { skill } = await route.params
    if (!isSavedSkill(skill)) throw new AgentRequestError(404)
    const result = await admin.from(saves[skill].table).select('*').eq('user_id', userId)
      .order('created_at', { ascending: false }).limit(32)
    assertDb(result.error)
    const days = skill === 'habits'
      ? await admin.from('visions_habit_days').select('habit_id,day,completed').eq('user_id', userId).order('day', { ascending: false }).limit(300)
      : null
    assertDb(days?.error)
    return privateReply({ records: result.data, days: days?.data ?? [] })
  } catch (error) { return agentFailure(error) }
}

export async function PUT(request: Request, route: Route) {
  try {
    const { admin, userId } = await managedAgentAccess()
    const { skill } = await route.params
    if (!isSavedSkill(skill) && skill !== 'habit-audit') throw new AgentRequestError(404)
    if (skill === 'habits') {
      const log = await validatedJson(request, z.union([
        z.strictObject({ confirmed: z.literal(true), value: habit }),
        z.strictObject({ confirmed: z.literal(true), id: z.uuid(), day: z.iso.date(), completed: z.boolean() }),
      ]), 15000)
      if (!log) throw new AgentRequestError(400)
      if ('day' in log) {
        const result = await admin.from('visions_habit_days').upsert({
          user_id: userId, habit_id: log.id, day: log.day, completed: log.completed,
        }, { onConflict: 'user_id,habit_id,day' })
        assertDb(result.error, result.error?.code === '23503' ? 404 : 503)
      } else {
        assertDb((await admin.from('habits').insert({ user_id: userId, ...log.value })).error)
      }
      return privateReply({ saved: true })
    }
    if (skill === 'habit-audit') {
      const input = await validatedJson(request, z.strictObject({ confirmed: z.literal(true), id: z.uuid(), value: audit }), 20000)
      if (!input) throw new AgentRequestError(400)
      const result = await admin.from('habit_audits').insert({ user_id: userId, habit_id: input.id, notes: JSON.stringify(input.value) })
      assertDb(result.error, result.error?.code === '23503' ? 404 : 503)
      return privateReply({ saved: true })
    }
    if (skill === 'decisions') {
      const data = await validatedJson(request, z.strictObject({ confirmed: z.literal(true), value: decision }), 65000)
      if (!data) throw new AgentRequestError(400)
      assertDb((await admin.from('decisions').insert({ user_id: userId, title: data.value.title, details: data.value })).error)
      return privateReply({ saved: true })
    }
    const data = await validatedJson(request, z.strictObject({
      confirmed: z.literal(true), value: fitness, revision: z.number().int().min(1).optional(), id: z.uuid().optional(),
    }), 110000)
    if (!data || Boolean(data.id) !== Boolean(data.revision)) throw new AgentRequestError(400)
    if (data.id && data.revision) {
      const result = await admin.from('fitness_programs').update({ title: data.value.title, details: data.value,
        revision: data.revision + 1, updated_at: new Date().toISOString(),
      }).eq('id', data.id).eq('user_id', userId).eq('revision', data.revision).select('id').maybeSingle()
      assertDb(result.error)
      if (!result.data) throw new AgentRequestError(409)
    } else {
      assertDb((await admin.from('fitness_programs').insert({ user_id: userId, title: data.value.title, details: data.value })).error)
    }
    return privateReply({ saved: true })
  } catch (error) { return agentFailure(error) }
}

export async function POST(request: Request, route: Route) {
  try {
    const access = await managedAgentAccess()
    const { admin, userId } = access
    const { skill } = await route.params
    const input = await validatedJson(request, guidedRequest, 28000)
    if (!input) throw new AgentRequestError(400)
    const common = { ...input, framework: 'lifestyle', feature: 'coach' } as const
    switch (skill) {
      case 'fitness': {
        const prior = input.recordId ? await admin.from('fitness_programs').select('details').eq('id', input.recordId)
          .eq('user_id', userId).maybeSingle() : null
        assertDb(prior?.error)
        if (input.recordId && !prior?.data) throw new AgentRequestError(404)
        return privateReply(await structuredGeneration(access, { ...common, input: { goals: input.prompt, existingProgram: prior?.data?.details },
          schema: fitness, task: 'Write general fitness education for adults, with conservative progression and an easier week. Never diagnose or prescribe for injury, pregnancy, an eating disorder or a medical condition. Use optional nutrition ranges, with uncertainty; do not invent body measurements. Keep loads solely user-reported. JSON title, goal, weeks (week, focus, deload, sessions [{name, exercises [{name,sets,reps,progression}]}]), nutrition {calories, protein, carbohydrate, fat, notes}, loads (array of text).' }))
      }
      case 'meal':
      case 'space': {
        if (!input.assetId) throw new AgentRequestError(400)
        const photo = await referenceImage(access, input.assetId, [skill === 'meal' ? 'meal_photo' : 'room_photo'])
        return privateReply(await structuredGeneration(access, { ...common, input: input.prompt, parts: [{ inlineData: photo }],
          schema: z.union([meal, space]), task: skill === 'meal'
            ? 'Give a broad non-medical calorie/macro range, with assumptions and uncertainty about ingredients and portion sizes. Use JSON estimate (text), assumptions (array), uncertainties (array).'
            : 'Suggest low-cost lighting, distraction and accessibility improvements. Use JSON observations (array), interventions (array), quickWin (text).',
        }))
      }
      case 'habits':
        return privateReply(await structuredGeneration(access, { ...common, input: input.prompt, schema: habit,
          task: 'Build one deliberate habit. Return JSON strings title, cue, routine, reward, friction_removal, all specific and practical.' }))
      case 'habit-audit': {
        if (!input.recordId) throw new AgentRequestError(400)
        const [record, misses] = await Promise.all([
          admin.from('habits').select('title,cue,routine,reward,friction_removal').eq('user_id', userId).eq('id', input.recordId).maybeSingle(),
          admin.from('visions_habit_days').select('day').eq('user_id', userId).eq('habit_id', input.recordId).eq('completed', false).limit(12),
        ])
        assertDb(record.error); assertDb(misses.error)
        if (!record.data || (misses.data?.length ?? 0) < 3) throw new AgentRequestError(409)
        return privateReply(await structuredGeneration(access, { ...common, input: { habit: record.data, misses: misses.data, reflection: input.prompt },
          schema: audit, task: 'Suggest environmental friction explanations and one reversible experiment. Avoid blame or diagnosis. JSON likelyFriction (array), environmentChanges (array), nextExperiment (text).' }))
      }
      case 'decisions':
        return privateReply(await structuredGeneration(access, { ...common, input: input.prompt, schema: decision,
          task: 'Provide an energy-block planner and decision matrix. Return JSON title, energyBlocks (array), options [{name,tradeoffs,secondOrder}], preMortem (array), inversion (array), biases (array), nextStep.' }))
      default: throw new AgentRequestError(404)
    }
  } catch (error) { return agentFailure(error) }
}
