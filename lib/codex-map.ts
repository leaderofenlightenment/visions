import { modules, type AgentId, type ModuleId } from './codex'
import type { Framework } from './framework'
import { movements, saveMovement } from './guided'

export type GuideAnswers = Partial<Record<AgentId, Partial<Record<ModuleId, string>>>>
export type MapChange = { movement: AgentId; realm: ModuleId; previous: string; answer: string }

function currentAnswer(graph: Framework, movement: AgentId, realm: ModuleId) {
  return graph.ideas.find(idea => idea.guideDomain === realm && idea.lens === movement)?.detail ?? ''
}

export function previewMap(graph: Framework, answers: GuideAnswers): MapChange[] {
  const changes: MapChange[] = []
  for (const movement of movements) {
    for (const { id: realm } of modules) {
      const answer = answers[movement.id]?.[realm]?.trim()
      if (!answer) continue
      const previous = currentAnswer(graph, movement.id, realm)
      if (answer !== previous) changes.push({ movement: movement.id, realm, previous, answer })
    }
  }
  return changes
}

export function applyMap(graph: Framework, changes: MapChange[], makeId: () => string) {
  const answers: GuideAnswers = {}
  for (const change of changes) {
    if (currentAnswer(graph, change.movement, change.realm) !== change.previous) {
      throw new Error('A workbook answer changed after your review. Review the map again before saving.')
    }
    const entries = answers[change.movement] ??= {}
    entries[change.realm] = change.answer
  }
  return movements.reduce((next, { id }) => answers[id] ? saveMovement(next, id, answers[id], makeId) : next, graph)
}
