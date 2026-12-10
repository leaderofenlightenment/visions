import 'server-only'
import { GoogleGenAI } from '@google/genai'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { supabaseServer } from '../supabase-server'
import { privateMediaExpirySeconds } from '../security/inputs'
import { byokTransport, geminiKeyHeader, geminiKeyPattern } from './hybrid'
import { dailyBudget, modelFor, planTiers, type AgentFeature } from './policy'

const resultSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('reserved'), id: z.uuid(), tier: z.enum(planTiers), remaining: z.number().int().min(0) }),
  z.object({ status: z.enum(['locked', 'exhausted', 'global_limit', 'no_profile', 'duplicate', 'invalid']) }),
])

export class AgentRequestError extends Error {
  constructor(readonly status: number) { super('Unable to process request') }
}

export function agentFailure(error: unknown) {
  return Response.json({ error: 'Unable to process request' }, {
    status: error instanceof AgentRequestError ? error.status : 500,
    headers: { 'Cache-Control': 'private, no-store' },
  })
}

export async function managedAgentAccess() {
  const publicClient = await supabaseServer()
  if (!publicClient) throw new AgentRequestError(503)
  const { data, error } = await publicClient.auth.getUser()
  if (!data.user || data.user.is_anonymous) {
    throw new AgentRequestError(error && error.name !== 'AuthSessionMissingError' && error.status && error.status >= 500 ? 503 : 401)
  }
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!key || !url) throw new AgentRequestError(503)
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const user = data.user
  const profile = await admin.rpc('refresh_visions_entitlement', {
    p_user_id: user.id,
    p_verified_email: user.email_confirmed_at ? user.email ?? null : null,
  })
  if (profile.error) throw new AgentRequestError(503)
  let tier = z.enum(planTiers).parse(profile.data)
  if (process.env.NODE_ENV === 'development' && ['localhost', '127.0.0.1'].includes(new URL(url).hostname)) {
    const override = z.enum(planTiers).safeParse(process.env.VISIONS_DEV_TIER)
    if (override.success) {
      tier = override.data
      const expires = tier === 'annual_333' ? new Date(Date.now() + 86400000).toISOString() : null
      const changed = await admin.from('profiles').update({ plan_tier: tier, plan_expires_at: expires }).eq('user_id', user.id)
      if (changed.error) throw new AgentRequestError(503)
    }
  }
  return { admin, userId: user.id, tier, verified: Boolean(user.email && user.email_confirmed_at) }
}

type Access = Awaited<ReturnType<typeof managedAgentAccess>>

export async function signManagedMedia(access: Access, assetId: string) {
  if (!z.uuid().safeParse(assetId).success) throw new AgentRequestError(404)
  const result = await access.admin.from('saved_assets').select('object_path')
    .eq('id', assetId).eq('user_id', access.userId).maybeSingle()
  if (result.error) throw new AgentRequestError(503)
  const path = result.data?.object_path
  const prefix = access.userId + '/' + assetId + '/'
  if (typeof path !== 'string' || !path.startsWith(prefix) || !/^[a-z0-9_-]+\.(png|jpe?g|webp|mp3|wav)$/i.test(path.slice(prefix.length))) {
    throw new AgentRequestError(404)
  }
  const signed = await access.admin.storage.from('visions-private-media').createSignedUrl(path, privateMediaExpirySeconds)
  if (signed.error) throw new AgentRequestError(503)
  return signed.data.signedUrl
}

export async function settleManagedQuota(access: Access, reservationId: string, outcome: 'succeeded' | 'refunded', trustedVoiceSeconds?: number) {
  const result = await access.admin.rpc('settle_user_quota', {
    p_user_id: access.userId, p_reservation_id: reservationId,
    p_outcome: outcome, p_voice_seconds: trustedVoiceSeconds ?? null,
  })
  if (result.error) throw new AgentRequestError(503)
  return result.data === true
}

function googleClient(apiKey: string, voice = false) {
  return new GoogleGenAI({
    apiKey,
    enterprise: false,
    ...(voice ? { apiVersion: 'v1beta' } : {}),
    httpOptions: {
      baseUrl: 'https://generativelanguage.googleapis.com',
      timeout: voice ? 12000 : 115000,
      retryOptions: { attempts: 1 },
      fetch: (input, init) => fetch(input, { ...init, redirect: 'error' }),
    },
  })
}

export async function remainingWelcome(access: Access) {
  const result = await access.admin.rpc('visions_welcome_remaining', { p_user_id: access.userId })
  if (result.error || (result.data !== null && !Number.isSafeInteger(result.data))) throw new AgentRequestError(503)
  return result.data as number | null
}

export async function textBilling(access: Access, request: Request, surface: 'chat' | 'write') {
  if (access.tier === 'annual_333') return {}
  if (!access.verified) throw new AgentRequestError(403)
  const key = request.headers.get(geminiKeyHeader)
  if (!key) {
    if (surface === 'write') throw new AgentRequestError(402)
    return { welcome: true }
  }
  if (!byokTransport(request.url, process.env.NODE_ENV === 'development') || !geminiKeyPattern.test(key)) {
    throw new AgentRequestError(400)
  }
  if (await remainingWelcome(access) !== 0) throw new AgentRequestError(402)
  return { userKey: key }
}

type Billing = { welcome?: boolean; userKey?: string }
type ProviderContext = { ai: GoogleGenAI; model: string; reservationId: string; tier: 'free' | 'annual_333'; mode: 'welcome' | 'annual' | 'byok' }

export async function withGeminiQuota<T>(
  access: Access, feature: AgentFeature, cost: number, requestId: string,
  requestProvider: (context: ProviderContext) => Promise<T>, billing: Billing = {},
) {
  if (billing.userKey) {
    if (access.tier !== 'free' || !access.verified || (feature !== 'coach' && feature !== 'content')) throw new AgentRequestError(402)
    try {
      return await requestProvider({ ai: googleClient(billing.userKey), model: 'gemini-3.5-flash-lite',
        reservationId: '', tier: 'free', mode: 'byok' })
    } catch {
      // A user key and provider error bodies never enter logs or persistence.
      throw new AgentRequestError(502)
    }
  }
  if (access.tier === 'free' && !(feature === 'coach' && billing.welcome && access.verified)) throw new AgentRequestError(402)
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) throw new AgentRequestError(503)
  const budget = dailyBudget()
  const result = await access.admin.rpc('consume_user_quota', {
    p_user_id: access.userId, p_feature: feature, p_cost: cost, p_request_id: requestId,
    p_max_free: budget.free, p_max_total: budget.total,
  })
  const parsed = resultSchema.safeParse(result.data)
  if (result.error || !parsed.success) throw new AgentRequestError(503)
  const reservation = parsed.data
  if (reservation.status === 'locked' || reservation.status === 'exhausted') throw new AgentRequestError(402)
  if (reservation.status === 'global_limit') throw new AgentRequestError(429)
  if (reservation.status === 'duplicate') throw new AgentRequestError(409)
  if (reservation.status !== 'reserved') throw new AgentRequestError(503)

  let output: T
  try {
    if (reservation.tier === 'free' && !billing.welcome) throw new AgentRequestError(402)
    const model = modelFor(reservation.tier, feature, cost)
    if (!model) throw new AgentRequestError(402)
    output = await requestProvider({ ai: googleClient(apiKey, feature === 'voice'), model,
      reservationId: reservation.id, tier: reservation.tier, mode: reservation.tier === 'free' ? 'welcome' : 'annual' })
  } catch (error) {
    await settleManagedQuota(access, reservation.id, 'refunded').catch(() => {
      console.warn('VISIONS managed quota refund could not be recorded.')
    })
    if (error instanceof AgentRequestError) throw error
    console.warn('VISIONS managed generation failed.', { feature })
    throw new AgentRequestError(502)
  }
  if (feature !== 'voice') {
    await settleManagedQuota(access, reservation.id, 'succeeded').catch(() => {
      console.warn('VISIONS managed quota settlement could not be recorded.')
    })
  }
  return output
}
