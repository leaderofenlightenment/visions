import { createHash, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'

export type Limit = { count: number; windowMs: number }
type Result = { allowed: boolean; retryAfter: number }

export function slidingWindowLimiter(capacity = 15000, clock = Date.now) {
  const history = new Map<string, { times: number[]; expires: number }>()
  let sweptAt = -Infinity
  return (key: string, limit: Limit): Result => {
    const now = clock()
    if (now - sweptAt >= 60000) {
      for (const [bucket, record] of history) if (record.expires <= now) history.delete(bucket)
      sweptAt = now
    }
    const existing = history.get(key)
    if (!existing && history.size >= capacity) return { allowed: false, retryAfter: 60 }
    const recent = (existing?.times ?? []).filter(time => time > now - limit.windowMs)
    if (recent.length >= limit.count) return { allowed: false, retryAfter: Math.max(1, Math.ceil((recent[0] + limit.windowMs - now) / 1000)) }
    recent.push(now)
    history.set(key, { times: recent, expires: now + limit.windowMs })
    return { allowed: true, retryAfter: 0 }
  }
}

const takeLocally = slidingWindowLimiter()
const atomicWindow = `
local time = redis.call('TIME')
local now = tonumber(time[1]) * 1000 + math.floor(tonumber(time[2]) / 1000)
local cutoff = now - tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', cutoff)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then
  local first = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return math.max(1, math.ceil((tonumber(first[2]) - cutoff) / 1000))
end
redis.call('ZADD', KEYS[1], now, ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[1])
return 0
`

export async function takeApiRate(identity: string, group: string, limit: Limit, env: Record<string, string | undefined> = process.env, send = fetch): Promise<Result> {
  const key = 'visions:api:v1:' + group + ':' + createHash('sha256').update(identity).digest('base64url')
  const endpoint = env.UPSTASH_REDIS_REST_URL?.trim()
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim()
  if (!endpoint && !token) return takeLocally(key, limit)
  if (!endpoint || !token) throw new Error('VISIONS shared rate enforcement unavailable.')
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.upstash.io') || url.username || url.password
    || url.port || url.pathname !== '/' || url.search || url.hash) throw new Error('VISIONS shared rate enforcement unavailable.')
  const response = await send(url.origin, {
    method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(2500),
    headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(['EVAL', atomicWindow, '1', key, String(limit.windowMs), String(limit.count), randomUUID()]),
  })
  if (!response.ok) throw new Error('VISIONS shared rate enforcement unavailable.')
  const value = await response.json()
  if (!Number.isInteger(value?.result) || value.result < 0) throw new Error('VISIONS shared rate enforcement unavailable.')
  return { allowed: value.result === 0, retryAfter: value.result }
}

export function apiRatePolicy(path: string, method: string) {
  const read = method === 'GET' || method === 'HEAD'
  const limit = (group: string, ip: number, user: number) => ({
    group, ip: { count: ip, windowMs: 60000 }, user: { count: user, windowMs: 60000 },
  })
  if (!read && path === '/api/account') return limit('account', 14, 10)
  if (path.startsWith('/api/webhooks/')) return limit('webhooks', 50, 25)
  if (!read && path === '/api/voice/token') return limit('voice-token', 10, 5)
  if (!read && (path === '/api/business/thumbnail' || path === '/api/business/music' || path === '/api/business/assets' || path === '/api/studio')) return limit('media', 40, 25)
  if (!read && (path === '/api/course/assistant' || path === '/api/agent/chat' || path === '/api/business/write' || path.startsWith('/api/eden/'))) {
    return limit('agent', 45, 30)
  }
  return read ? limit('read', 300, 180) : limit('write', 120, 70)
}

export function trustedClientIp(headers: Headers, env: Record<string, string | undefined> = process.env) {
  const trustedHeader = env.VISIONS_TRUSTED_IP_HEADER || (env.VERCEL === '1' ? 'x-vercel-forwarded-for' : '')
  if (!/^[a-z][a-z0-9-]{0,62}$/.test(trustedHeader)) return 'unknown'
  // Use the platform or reverse proxy's overwritten header. Ignore forwarding chains.
  const address = headers.get(trustedHeader)?.trim().toLowerCase() ?? ''
  if (isIP(address) === 4) return address
  if (isIP(address) === 6) {
    const canonical = new URL(`http://[${address}]`).hostname.slice(1, -1)
    const [left, right] = canonical.split('::')
    const start = left ? left.split(':') : []
    const end = right ? right.split(':') : []
    const parts = right === undefined ? start : [...start, ...Array(8 - start.length - end.length).fill('0'), ...end]
    // Group IPv6 clients by /64 to keep local address rotation in one bucket.
    return parts.slice(0, 4).join(':') + '::/64'
  }
  return 'unknown'
}
