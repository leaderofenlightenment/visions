import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { guideMovements } from './codex-guide'

const authority = 'https://oauth.eden.so'
const api = 'https://api.eden.so/v1'
export const edenFlowCookie = 'visions_eden_flow'
export const edenSessionCookie = 'visions_eden_session'
export const edenGuidePath = '/api/eden/guide'
export const edenFlowSeconds = 600

export type EdenConfig = {
  clientId: string; clientSecret: string; callback: URL; key: Buffer; customAIId: string; productIds: string[]
}
type Connection = { owner: string; expires: number; token: string }
type Flow = { owner: string; expires: number; state: string; verifier: string }
type Seal = Flow | Connection

export function edenConfig(env: Record<string, string | undefined> = process.env): EdenConfig | null {
  const clientId = env.EDEN_GUIDE_CLIENT_ID?.trim()
  const clientSecret = env.EDEN_GUIDE_CLIENT_SECRET?.trim()
  const customAIId = env.EDEN_GUIDE_CUSTOM_AI_ID?.trim()
  const key = env.EDEN_GUIDE_SESSION_KEY?.trim()
  const productIds = [...new Set((env.EDEN_GUIDE_PRODUCT_IDS ?? '').split(',').map(value => value.trim()).filter(Boolean))]
  if (!clientId || !clientSecret || !customAIId || !key || !/^[a-f0-9]{64}$/i.test(key) || !productIds.length) return null
  try {
    const callback = new URL(env.EDEN_GUIDE_REDIRECT_URI ?? '')
    const local = callback.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(callback.hostname)
    if ((!local && callback.protocol !== 'https:') || callback.pathname !== edenGuidePath + '/callback'
      || callback.search || callback.hash || callback.username || callback.password) return null
    return { clientId, clientSecret, customAIId, callback, key: Buffer.from(key, 'hex'), productIds }
  } catch { return null }
}

export function edenCookieOptions(config: EdenConfig, maxAge: number) {
  return { httpOnly: true, secure: config.callback.protocol === 'https:', sameSite: 'lax' as const, path: edenGuidePath, maxAge }
}

export function sealEden(value: Seal, purpose: string, key: Buffer) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(Buffer.from(purpose))
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString('base64url')
}

function openEden(value: string | undefined, purpose: string, owner: string, key: Buffer, now: number): Record<string, unknown> | null {
  if (!value || !/^[A-Za-z0-9_-]{40,3800}$/.test(value)) return null
  try {
    const buffer = Buffer.from(value, 'base64url')
    if (buffer.toString('base64url') !== value) return null
    const decipher = createDecipheriv('aes-256-gcm', key, buffer.subarray(0, 12))
    decipher.setAAD(Buffer.from(purpose))
    decipher.setAuthTag(buffer.subarray(12, 28))
    const decoded = JSON.parse(Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]).toString('utf8'))
    return decoded?.owner === owner && Number.isSafeInteger(decoded.expires) && decoded.expires > now ? decoded : null
  } catch { return null }
}

export function readEdenFlow(value: string | undefined, state: string | null, owner: string, key: Buffer, now = Date.now()) {
  const flow = openEden(value, edenFlowCookie, owner, key, now)
  return state && flow?.state === state && typeof flow.verifier === 'string' ? flow.verifier : null
}

export function readEdenToken(value: string | undefined, owner: string, key: Buffer, now = Date.now()) {
  const session = openEden(value, edenSessionCookie, owner, key, now)
  return typeof session?.token === 'string' ? session.token : null
}

export function startEdenFlow(config: EdenConfig, owner: string, now = Date.now()) {
  const state = randomBytes(24).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const url = new URL('/oauth/authorize', authority)
  url.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.callback.href, response_type: 'code', scope: 'identity purchases ai',
    state, code_challenge: challenge, code_challenge_method: 'S256',
  }).toString()
  return { url: url.href, flow: sealEden({ owner, expires: now + edenFlowSeconds * 1000, state, verifier }, edenFlowCookie, config.key) }
}

export async function exchangeEdenCode(config: EdenConfig, code: string, verifier: string, owner: string, signal: AbortSignal, send = fetch, now = Date.now()) {
  const response = await send(authority + '/oauth/token', {
    method: 'POST', cache: 'no-store', redirect: 'error', signal,
    body: new URLSearchParams({
      grant_type: 'authorization_code', client_id: config.clientId, client_secret: config.clientSecret,
      redirect_uri: config.callback.href, code, code_verifier: verifier,
    }),
  })
  if (!response.ok) return null
  const result = await response.json()
  if (typeof result?.access_token !== 'string' || !/^[!-~]{1,2600}$/.test(result.access_token)) return null
  const maxAge = Number.isFinite(result.expires_in) ? Math.min(3600, Math.floor(result.expires_in)) : 3600
  if (maxAge <= 0) return null
  const cookie = sealEden({ owner, expires: now + maxAge * 1000, token: result.access_token }, edenSessionCookie, config.key)
  return cookie.length <= 3800 ? { cookie, maxAge } : null
}

export type EdenQuestion = { text: string } | { code: 'reconnect' | 'purchase' | 'credits' | 'rate' | 'unavailable' }
type GuideMovement = (typeof guideMovements)[number]

export async function edenQuestion(config: EdenConfig, token: string, movement: GuideMovement, signal: AbortSignal, send = fetch): Promise<EdenQuestion> {
  const options = { cache: 'no-store', redirect: 'error', signal } as const
  const authorization = { Authorization: 'Bearer ' + token }
  const access = await Promise.all(config.productIds.map(async id => {
    const url = api + '/access?' + new URLSearchParams({ product: id })
    const result = await send(url, { headers: authorization, ...options })
    if (result.status === 404) return 'purchase'
    if (result.status === 401) return 'reconnect'
    if (!result.ok) return 'unavailable'
    const payload = await result.json()
    return payload?.ok === true && payload.access === true ? 'allowed' : 'purchase'
  }))
  if (!access.includes('allowed')) {
    return { code: access.includes('reconnect') ? 'reconnect' : access.includes('unavailable') ? 'unavailable' : 'purchase' }
  }
  const result = await send(api + '/ai', {
    ...options, method: 'POST', headers: { ...authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      custom_ai_id: config.customAIId,
      max_words: 95,
      system: 'You are the VISIONS Reality Codex guide. The person already chose guidance inside VISIONS. Return plain text in one paragraph: one short sentence introducing the requested movement, then exactly one question. Address the Lifestyle, Business, and Relationships realms together. Never answer for the person. Use only the supplied reference, without inventing sources, statistics, or Scripture. Offer no spiritual verdicts, prayer rules, fasting advice, or marital interpretations.',
      prompt: 'Movement: ' + movement.name + ', ' + movement.title + '\nSuggested question: ' + movement.question,
    }),
  })
  if (result.status === 401) return { code: 'reconnect' }
  if (result.status === 402) return { code: 'credits' }
  if (result.status === 429) return { code: 'rate' }
  if (!result.ok) return { code: 'unavailable' }
  const payload = await result.json()
  const text = typeof payload?.text === 'string' ? payload.text.trim().replace(/\s+/g, ' ') : ''
  if (!text || text.length > 650 || !text.endsWith('?') || text.indexOf('?') !== text.length - 1) return { code: 'unavailable' }
  return { text }
}
