import test from 'node:test'
import assert from 'node:assert/strict'
import { citedSources, parseSource, type Source } from '../lib/sources.ts'

const source: Source = {
  id: '0', title: 'My notes', author: 'Me', edition: '', locator: 'Page 1', kind: 'personal',
  provenance: 'Private notebook', rights: 'Own work', passage: 'A test excerpt',
}

test('requires source attribution, provenance, and rights', () => {
  assert.ok(parseSource(source))
  assert.equal(parseSource({ ...source, rights: ' ' }), null)
  assert.equal(parseSource({ ...source, kind: '__proto__' }), null)
})

test('assigns citation IDs in the order of the supplied passages', () => {
  const selection = [source, { ...source, id: '1', locator: 'Page 2' }]
  assert.deepEqual(citedSources(selection), selection.map((item, index) => ({ ...item, citation: 'S' + (index + 1) })))
})
