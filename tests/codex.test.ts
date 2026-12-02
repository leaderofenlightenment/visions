import test from 'node:test'
import assert from 'node:assert/strict'
import { coreFields, domains, expansionSections, fields, fieldsById, frameworkFields, movements } from '../lib/examination.ts'

test('keeps the exact full path, short path and marker order', () => {
  assert.deepEqual(movements.map(movement => movement.name), ['Vision', 'Integration', 'Story', 'Insight', 'Outcome', 'Negation', 'System'])
  assert.equal(movements.map(movement => movement.letter).join(''), 'VISIONS')
  assert.deepEqual(domains.map(domain => domain.name), ['Mind', 'Body', 'Soul'])

  const codes = ['V', 'I', 'S', 'INS', 'O', 'N', 'SYS']
  const realms = ['MIND', 'BODY', 'SOUL']
  assert.deepEqual(frameworkFields.map(field => field.id), codes.flatMap(letter => realms.flatMap(domain => [1, 2, 3].map(n => `${letter}-${domain}-${n}`))))
  assert.deepEqual(coreFields.map(field => field.id), codes.flatMap(letter => realms.map(domain => `${letter}-${domain}-1`)))
  for (const marker of fields.filter(field => field.type === 'outcome_marker')) {
    assert.match(marker.prompt, new RegExp(`^What will you check at (40|90) days for the ${marker.domain.toLowerCase()}\\?$`))
  }
  assert.deepEqual(fields.filter(field => field.type === 'outcome_marker').map(field => field.id),
    realms.flatMap(domain => [40, 90].map(day => `O-${domain}-${day}`)))
})

test('preserves each expansion ID and the exact numbered group order', () => {
  const expected: string[] = []
  function append(domain: string, sections: [string, number][]) {
    for (const [section, count] of sections) {
      expected.push(...Array.from({ length: count }, (_, i) => `EX-${domain}-${section}-${i + 1}`))
    }
  }
  append('MIND', [['V', 5], ['INT', 4], ['S', 5], ['INS', 3], ['O', 3], ['NEG', 3], ['SOL', 3]])
  append('BODY', [['V', 5], ['I', 6], ['S', 7], ['INS', 5], ['O', 6], ['N-A1', 5], ['N-A2', 5], ['N-A3', 5], ['N', 5], ['SYS', 12]])
  append('SOUL', [['V', 5], ['I', 5], ['S', 8], ['INS', 5], ['O', 5], ['N', 7], ['SYS-ACC', 8], ['SYS-BLD', 8], ['SYS-LIF', 7], ['SYS-REV', 2]])
  assert.equal(fieldsById.size, 216)
  assert.deepEqual(fields.filter(field => field.type === 'expansion').map(field => field.id), expected)
  assert.deepEqual(expansionSections.flatMap(section => section.fields), expected)
  for (const section of expansionSections) {
    for (const id of section.deepen_references) assert.equal(fieldsById.get(id)?.domain, section.domain)
    if (section.roles) assert.deepEqual(section.roles.flatMap(role => role.fields), section.fields)
  }
})
