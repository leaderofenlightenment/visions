import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { guideMovements } from '../lib/codex-guide.ts'
import { edenConfig, edenQuestion, exchangeEdenCode, readEdenFlow, readEdenToken, startEdenFlow } from '../lib/eden-buyer.ts'
import { POST } from '../app/api/eden/guide/route.ts'
import { POST as CONNECT } from '../app/api/eden/guide/connect/route.ts'

const config = edenConfig({
  EDEN_GUIDE_CLIENT_ID: 'client', EDEN_GUIDE_CLIENT_SECRET: 'secret',
  EDEN_GUIDE_CUSTOM_AI_ID: 'codex-ai', EDEN_GUIDE_PRODUCT_IDS: 'ai-tier, concierge-tier',
  EDEN_GUIDE_SESSION_KEY: 'ab'.repeat(32), EDEN_GUIDE_REDIRECT_URI: 'https://visions.test/api/eden/guide/callback',
})!
const signal = new AbortController().signal

test('uses PKCE and ties the Eden flow to the user, state, and expiry', () => {
  const { flow, url } = startEdenFlow(config, 'owner', 1000)
  const auth = new URL(url)
  const state = auth.searchParams.get('state')
  assert.equal(auth.origin, 'https://oauth.eden.so')
  assert.equal(auth.searchParams.get('scope'), 'identity purchases ai')
  assert.equal(auth.searchParams.has('client_secret'), false)
  assert.equal(readEdenFlow(flow, state, 'other', config.key, 2000), null)
  assert.equal(readEdenFlow(flow, 'wrong', 'owner', config.key, 2000), null)
  assert.equal(readEdenFlow(flow, state, 'owner', config.key, 610000), null)
  const verifier = readEdenFlow(flow, state, 'owner', config.key, 2000)
  assert.ok(verifier)
  assert.equal(auth.searchParams.get('code_challenge'), createHash('sha256').update(verifier).digest('base64url'))
})

test('exchanges the code server-side and protects the sealed buyer token', async () => {
  const result = await exchangeEdenCode(config, 'code-value', 'verifier', 'owner', signal, async (url, init) => {
    assert.equal(url, 'https://oauth.eden.so/oauth/token')
    assert.equal((init?.body as URLSearchParams).get('code_verifier'), 'verifier')
    assert.equal(init?.redirect, 'error')
    return Response.json({ access_token: 'buyer-token', refresh_token: 'not-retained', expires_in: 30 })
  }, 1000)
  assert.ok(result)
  assert.equal(result.maxAge, 30)
  assert.ok(!result.cookie.includes('buyer-token'))
  assert.equal(readEdenToken(result.cookie, 'other', config.key, 2000), null)
  assert.equal(readEdenToken(result.cookie, 'owner', config.key, 31000), null)
  const altered = result.cookie.slice(0, -6) + 'AAAAAA'
  assert.equal(readEdenToken(altered, 'owner', config.key, 2000), null)
  assert.equal(readEdenToken(result.cookie, 'owner', config.key, 2000), 'buyer-token')
})

test('checks the buyer purchase first and sends only the fixed movement to the Custom AI', async () => {
  const requests: string[] = []
  const text = 'Vision identifies the horizon. What do you want to protect across all three realms?'
  const result = await edenQuestion(config, 'buyer-token', guideMovements[0], signal, async (url, init) => {
    requests.push(String(url))
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer buyer-token')
    if (String(url).includes('/access?')) return Response.json({ ok: true, access: String(url).endsWith('ai-tier') })
    const body = JSON.parse(String(init?.body))
    assert.equal(body.custom_ai_id, 'codex-ai')
    assert.equal(body.prompt, 'Movement: Vision, The Horizon of Dominion\nSuggested question: ' + guideMovements[0].question)
    assert.deepEqual(Object.keys(body).sort(), ['custom_ai_id', 'max_words', 'prompt', 'system'])
    return Response.json({ text })
  })
  assert.equal(requests.length, 3)
  assert.equal(requests[2], 'https://api.eden.so/v1/ai')
  assert.deepEqual(result, { text })
})

test('blocks AI calls without a purchase and reports exhausted credits', async () => {
  const result = await edenQuestion(config, 'buyer-token', guideMovements[0], signal, async url => {
    assert.match(String(url), /\/access\?/)
    return Response.json({ ok: true, access: false })
  })
  assert.deepEqual(result, { code: 'purchase' })
  const request = (status: number, text = '') => async (url: URL | RequestInfo) => String(url).endsWith('/ai')
    ? Response.json({ text }, { status }) : Response.json({ ok: true, access: true })
  assert.deepEqual(await edenQuestion(config, 'buyer-token', guideMovements[0], signal, request(402)), { code: 'credits' })
  assert.deepEqual(await edenQuestion(config, 'buyer-token', guideMovements[0], signal, request(200, 'What first? What second?')), { code: 'unavailable' })
})

test('rejects cross-origin connection requests and extra personal fields before using Eden', async () => {
  const request = (origin: string, data: unknown) => new Request('https://visions.test/api/eden/guide', {
    method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  assert.equal((await CONNECT(request('https://other.test', {}))).status, 400)
  assert.equal((await POST(request('https://visions.test', { movement: 'vision', answer: 'private' }))).status, 400)
})
