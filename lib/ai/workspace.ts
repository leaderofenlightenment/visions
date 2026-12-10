import 'server-only'
import { z } from 'zod'
import { AgentRequestError, managedAgentAccess } from './router'
import { decryptPrivateRecord, encryptPrivateRecord } from '../security/crypto'
import { codexSchema, emptyCodex, type Codex } from './frameworks'

export type ManagedAccess = Awaited<ReturnType<typeof managedAgentAccess>>

export function privateReply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' } })
}

export function assertDb(error: unknown, status = 503): asserts error is null {
  if (error) throw new AgentRequestError(status)
}

export async function readCodex(access: ManagedAccess) {
  const { admin, userId } = access
  const result = await admin.from('user_codex').select('ciphertext,revision').eq('user_id', userId).maybeSingle()
  assertDb(result.error)
  if (!result.data) return { codex: emptyCodex, revision: 0 }
  const scope = { table: 'user_codex', userId, recordId: userId } as const
  return { codex: codexSchema.parse(JSON.parse(decryptPrivateRecord(result.data.ciphertext, scope))), revision: result.data.revision as number }
}

export async function writeCodex(access: ManagedAccess, codex: Codex, revision: number) {
  const { admin, userId } = access
  const ciphertext = encryptPrivateRecord(JSON.stringify(codex), { table: 'user_codex', userId, recordId: userId })
  const next = revision + 1
  if (revision === 0) {
    const result = await admin.from('user_codex').insert({ user_id: userId, ciphertext })
    assertDb(result.error, result.error?.code === '23505' ? 409 : 503)
    return next
  }
  const result = await admin.from('user_codex').update({ ciphertext, revision: next, updated_at: new Date().toISOString() })
    .eq('user_id', userId).eq('revision', revision).select('revision').maybeSingle()
  assertDb(result.error)
  if (!result.data) throw new AgentRequestError(409)
  return next
}

export async function accountUsage(access: ManagedAccess) {
  const now = new Date()
  const iso = now.toISOString()
  const month = iso.slice(0, 7) + '-01T00:00:00.000Z'
  const day = iso.slice(0, 10) + 'T00:00:00.000Z'
  const result = await access.admin.from('usage_logs').select('feature,charged_units,created_at')
    .eq('user_id', access.userId).eq('plan_tier', access.tier).or('and(feature.in.(coach,cache),created_at.gte.' + day + '),and(feature.not.in.(coach,cache),created_at.gte.' + month + ')').limit(300)
  assertDb(result.error)
  const usage: Record<string, number> = {}
  for (const row of result.data ?? []) {
    if (['coach', 'cache'].includes(row.feature) && new Date(row.created_at).toISOString() < day) continue
    usage[row.feature] = (usage[row.feature] ?? 0) + row.charged_units
  }
  return usage
}

export async function recentChat(access: ManagedAccess, conversation: string) {
  const result = await access.admin.from('chat_messages').select('id,role,ciphertext,created_at')
    .eq('user_id', access.userId).eq('conversation_id', conversation)
    .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(20)
  assertDb(result.error)
  return (result.data ?? []).reverse().map(row => ({
    role: z.enum(['user', 'assistant']).parse(row.role),
    text: decryptPrivateRecord(row.ciphertext, { userId: access.userId, table: 'chat_messages', recordId: row.id }),
  }))
}
