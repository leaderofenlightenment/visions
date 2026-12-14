import registry from './field-registry.json'

export type Domain = 'Mind' | 'Body' | 'Soul'
export type Field = {
  id: string
  domain: Domain
  letter: string
  movement: string
  type: 'framework' | 'outcome_marker' | 'expansion'
  core: boolean
  prompt: string
  reuse?: string[]
}
export type Answers = Record<string, string>

export const domains = registry.domains as (typeof registry.domains[number] & { name: Domain })[]
export const movements = registry.movements
export const fields = registry.fields as Field[]
export const expansionSections = registry.expansion_sections
export const frameworkFields = fields.filter(field => field.type === 'framework')
export const coreFields = frameworkFields.filter(field => field.core)
export const fieldsById = new Map(fields.map(field => [field.id, field]))
export const answerLimit = 1200

export function parseAnswers(input: unknown): Answers | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const answers: Answers = {}
  for (const [id, value] of Object.entries(input)) {
    const field = fieldsById.get(id)
    if (!field || field.reuse || typeof value !== 'string' || value.length > answerLimit || value.includes('\0')) return null
    // Reject malformed UTF-16 so PostgreSQL can store the exact text as UTF-8.
    if (!value.isWellFormed()) return null
    if (value.trim()) answers[id] = value
  }
  return answers
}

export function answerCount(answers: Answers, prompts: Field[]) {
  return prompts.filter(field => answers[field.id]?.trim()).length
}

export function nextAction(answers: Answers, domain: typeof domains[number]) {
  const firstLine = answers[domain.next_action]?.split(/\r\n|\n|\r/, 1)[0]
  return firstLine?.trim() ? firstLine : undefined
}

export function frameworkComplete(saved: Answers) {
  return answerCount(saved, coreFields) === coreFields.length
}
