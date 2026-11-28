import test from 'node:test'
import assert from 'node:assert/strict'
import { applyMap, previewMap } from '../lib/codex-map.ts'
import { emptyFramework } from '../lib/framework.ts'
import { saveMovement } from '../lib/guided.ts'

const firstId = '00000000-0000-0000-0000-000000000001'
const secondId = '00000000-0000-0000-0000-000000000002'

test('guide review ignores unanswered points and keeps existing slots', () => {
  const existing = saveMovement(emptyFramework, 'integration', { lifestyle: 'Protect rest.' }, () => firstId)
  const changes = previewMap(existing, { integration: { lifestyle: ' ', business: 'Practice writing.' } })
  const written = applyMap(existing, changes, () => secondId)
  assert.equal(written.ideas[0].id, firstId)
  assert.deepEqual(written.ideas.map(idea => idea.detail), ['Protect rest.', 'Practice writing.'])
})

test('preserves links on replacement and rejects stale previews', () => {
  const existing = saveMovement(saveMovement(emptyFramework, 'vision', { lifestyle: 'Rest each evening.' }, () => firstId),
    'system', { business: 'Review orders.' }, () => secondId)
  existing.connections = [[firstId, secondId]]
  const changes = previewMap(existing, { vision: { lifestyle: 'Walk each evening.' } })
  const updated = applyMap(existing, changes, () => assert.fail('An edit must retain its existing ID'))
  assert.deepEqual(updated.connections, [[firstId, secondId]])
  assert.equal(updated.ideas[0].detail, 'Walk each evening.')
  assert.throws(() => applyMap(updated, changes, () => firstId), /changed after your review/)
})
