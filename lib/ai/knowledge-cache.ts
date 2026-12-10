import 'server-only'
import { createHash } from 'node:crypto'
import { withGeminiQuota } from './router'
import type { ManagedAccess } from './workspace'

let current: { hash: string; expires: number; lookup: Promise<{ model: string; name?: string } | null> } | undefined

export async function cachedKnowledge(access: ManagedAccess, system: string, manuscript: string) {
  if (access.tier !== 'annual_333' || manuscript.length < 24000) return null
  const hash = createHash('sha256').update(system + '\n' + manuscript).digest('hex')
  if (current?.hash === hash && current.expires > Date.now()) return current.lookup
  const lookup = withGeminiQuota(access, 'cache', 1, crypto.randomUUID(), async ({ ai, model }) => {
    const cache = await ai.caches.create({ model, config: { ttl: '600s', systemInstruction: system + '\n' + manuscript } })
    return { model, name: cache.name }
  }).catch(() => null)
  current = { hash, expires: Date.now() + 540000, lookup }
  return lookup
}
