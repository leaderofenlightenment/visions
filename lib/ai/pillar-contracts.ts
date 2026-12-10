import { z } from 'zod'

export const briefText = (max = 4000) => z.string().trim().min(1).max(max)
const list = (count: number, size = 440) => z.array(briefText(size)).min(1).max(count)
export const requestConsent = { consent: z.literal(true), includeCodex: z.boolean(), requestId: z.uuid() }
export const guidedRequest = z.strictObject({ ...requestConsent, prompt: briefText(5000), assetId: z.uuid().optional(), recordId: z.uuid().optional() })

export const fitness = z.strictObject({
  title: briefText(150), goal: briefText(600),
  weeks: z.array(z.strictObject({
    week: z.number().int().min(1).max(16), focus: briefText(230), deload: z.boolean(),
    sessions: z.array(z.strictObject({
      name: briefText(100),
      exercises: z.array(z.strictObject({
        name: briefText(100), sets: z.number().int().min(1).max(8), reps: briefText(80), progression: briefText(220),
      })).min(1).max(10),
    })).min(1).max(6),
  })).min(1).max(8),
  nutrition: z.strictObject({ calories: briefText(100), protein: briefText(100), carbohydrate: briefText(100), fat: briefText(100), notes: briefText(750) }),
  loads: z.array(briefText(140)).max(40),
})
export const meal = z.strictObject({ estimate: briefText(700), assumptions: list(6), uncertainties: list(6) })
export const habit = z.strictObject({
  title: briefText(150), cue: briefText(450), routine: briefText(450), reward: briefText(450), friction_removal: briefText(550),
})
export const audit = z.strictObject({ likelyFriction: list(5), environmentChanges: list(5), nextExperiment: briefText(450) })
export const decision = z.strictObject({
  title: briefText(150), energyBlocks: list(10), options: z.array(z.strictObject({
    name: briefText(180), tradeoffs: briefText(600), secondOrder: briefText(600),
  })).min(1).max(8),
  preMortem: list(8), inversion: list(5), biases: list(5), nextStep: briefText(560),
})
export const space = z.strictObject({ observations: list(8), interventions: list(8), quickWin: briefText(550) })
export const person = z.strictObject({
  name: briefText(140), context: briefText(1400), interests: z.array(briefText(200)).max(12),
  openLoops: z.array(briefText(250)).max(10), promises: z.array(briefText(250)).max(10),
  followUp: z.iso.date().nullable(), history: z.array(briefText(450)).max(20),
})
export const personBrief = z.strictObject({ recap: briefText(520), commitments: z.array(briefText(220)).max(8), questions: z.array(briefText(220)).length(2) })
export const reframe = z.strictObject({ flagged: z.array(briefText(500)).max(8), responses: z.array(briefText(1500)).min(2).max(3) })
import { roles } from './journey'
export { roles } from './journey'
export const turn = z.strictObject({ user: briefText(900), partner: briefText(1200) })
export const turnInput = z.strictObject({ ...requestConsent, mode: z.enum(roles), scenario: briefText(1800), turns: z.array(turn).max(5),
  message: briefText(900).optional(), debrief: z.boolean(),
})
const score = z.number().int().min(1).max(5)
export const reply = z.strictObject({ reply: briefText(1200) })
export const debrief = z.strictObject({ quotes: z.array(briefText(700)).min(1).max(5), clarity: score, calm: score, hedging: score,
  observations: list(6), nextPractice: briefText(700) })
export const humor = z.strictObject({ wit: briefText(1300), practice: list(5) })
export const reflection = z.strictObject({ date: z.iso.date(), reflection: briefText(2800) })
