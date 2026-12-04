import assert from 'node:assert/strict'
import test from 'node:test'
import references from '../supabase/functions/course-assistant/references.json'
import registry from '../lib/field-registry.json'
import { learnerCourseMaterial, learnerCourseMaterials, courseMaterials } from '../lib/course'
import { courseReading, extractWorksheet } from '../lib/course-worksheet'
import { jsonBody } from '../lib/supabase-server'
import { askProvider, buildGuidanceContext, guidanceReply, parseGuidanceRequest } from '../supabase/functions/course-assistant/guidance'

const lesson = learnerCourseMaterials[0]
const system = courseMaterials.find(material => material.group === 'Systems')!
const question = 'How can I apply the course to my habits and morning routine?'
const request = { provider: 'openai', apiKey: 'example-test-key', model: 'gpt-5-mini', question, consent: true }

test('uses God in the learner edition and preserves the original worksheet prompt IDs and link targets', () => {
  const original = '# The path of Jesus Christ\n\nWhat does Christ’s example bring to your work?\n\n_____\n\n[Christ teaching](https://example.org/Jesus-Christ)'
  const [first, next] = courseReading(original)
  assert.deepEqual(first.prompt, extractWorksheet(original)[0].prompt)
  assert.equal(first.adapted, true)
  assert.match(first.markdown, /path of God/)
  assert.match(first.markdown, /God’s example/)
  assert.equal(next.markdown, '[God teaching](https://example.org/Jesus-Christ)')
  assert.equal(courseReading(`[Visible](#course-material=${lesson.id}) [Hidden](#course-material=${system.id})`)[0].markdown,
    `[Visible](#course-material=${lesson.id}) `)
  assert.match(courseReading('Christianity and Christmas. Christ Jesus, JESUS, Christ.')[0].markdown,
    /^Christianity and Christmas\. God, God, God\.$/)
})

test('exposes only lessons and keeps the assistant reference bundle aligned with the framework and course', () => {
  assert.equal(learnerCourseMaterial(system.id), undefined)
  assert.equal(learnerCourseMaterial(lesson.id)?.title, lesson.title)
  assert.ok(learnerCourseMaterials.every(item => item.group === 'Lessons'))
  assert.deepEqual(references.lessonNames, Object.fromEntries(learnerCourseMaterials.map(item => [item.id,item.title])))
  for (const movement of registry.movements) assert.ok(references.framework.includes(movement.framing_question))
  for (const domain of registry.domains) assert.ok(references.framework.includes(domain.expansion))
})

test('uses relevant Systems guidance locally and sends no hidden source, title, identifier, or raw excerpt', () => {
  const documents = [
    { id: lesson.id, markdown: 'A habit is easier when your routine has room in the morning. Christ taught patience here. [Hidden cross-reference](#course-material=' + system.id + ')', system_context_only: false },
    { id: system.id, markdown: 'Private fixture phrase only. Habits, practices, routine cadence, and a weekly review.', system_context_only: true },
  ]
  const context = buildGuidanceContext(question, documents, references.lessonNames, references.framework)
  const prompt = JSON.parse(context.userInput)
  assert.equal(prompt.lessonExcerpts.length, 1)
  assert.match(prompt.lessonExcerpts[0].excerpt, /God taught patience/)
  assert.ok(prompt.applicationPrinciples.some((part: string) => part.includes('existing rhythm')))
  assert.doesNotMatch(context.userInput, /Private fixture phrase|Hidden cross-reference/)
  assert.ok(!context.userInput.includes(system.id))
  assert.ok(!context.userInput.includes(system.title))
  assert.deepEqual(buildGuidanceContext(question, documents.slice(0, 1), references.lessonNames, references.framework).lessons, context.lessons)
  assert.equal(JSON.parse(buildGuidanceContext(question, documents.slice(0, 1), references.lessonNames, references.framework).userInput).applicationPrinciples.length, 0)
  assert.deepEqual(guidanceReply('Try a morning practice [L1]. Unfounded [L5].', context.lessons).sources, [{ id: lesson.id, title: lesson.title }])
})

test('requires provider consent and sends requests only to the fixed OpenAI and Anthropic endpoints', async () => {
  const openai = parseGuidanceRequest(request)
  assert.ok(openai)
  assert.equal(parseGuidanceRequest({ ...request, consent: false }), null)
  assert.equal(parseGuidanceRequest({ ...request, provider: 'https://elsewhere.example' }), null)
  assert.equal(parseGuidanceRequest({ ...request, apiKey: 'bad key' }), null)

  const signal = new AbortController().signal
  const openAnswer = await askProvider(openai, 'Instructions', 'Content', signal, async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(new Headers(options?.headers).get('authorization'), 'Bearer ' + request.apiKey)
    assert.equal(options?.redirect, 'error')
    assert.equal(JSON.parse(String(options?.body)).store, false)
    return Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'An answer.' }] }] })
  })
  assert.equal(openAnswer, 'An answer.')

  const anthropic = parseGuidanceRequest({ ...request, provider: 'anthropic' })
  assert.ok(anthropic)
  const claudeAnswer = await askProvider(anthropic, 'Instructions', 'Content', signal, async (url, options) => {
    assert.equal(url, 'https://api.anthropic.com/v1/messages')
    assert.equal(new Headers(options?.headers).get('x-api-key'), request.apiKey)
    return Response.json({ content: [{ type: 'text', text: 'A second answer.' }] })
  })
  assert.equal(claudeAnswer, 'A second answer.')
  await assert.rejects(askProvider(openai, '', '', signal, async () =>
    Response.json({ error: 'Do not echo ' + request.apiKey }, { status: 401 })), { message: 'Your AI provider rejected the key or model access.' })
})


test('accepts the browser origin when Next uses a bind address and rejects a foreign origin', async () => {
  function incoming(origin: string) {
    return new Request('http://0.0.0.0:3000/api/course/assistant', {
      method: 'POST', headers: { origin, host: 'localhost:3000', 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
  }
  assert.equal((await jsonBody(incoming('http://localhost:3000')))?.provider, 'openai')
  assert.equal(await jsonBody(incoming('http://unrelated.test')), null)
  assert.equal(await jsonBody(incoming('http://0.0.0.0:3000')), null)
})
