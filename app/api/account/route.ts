import { cookies } from 'next/headers'
import { providerIds } from '@/lib/ai/models'
import { createHash, timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { jsonBody, supabaseServer } from '@/lib/supabase-server'

export async function GET() {
  const db = await supabaseServer()
  if (!db) return Response.json({ configured: false, signedIn: false })
  const { data } = await db.auth.getUser()
  return Response.json({ configured: true, signedIn: Boolean(data.user) }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const body = await jsonBody(request)
  if (!body) return Response.json({ error: 'Invalid request.' }, { status: 400 })
  const db = await supabaseServer()
  if (!db) return Response.json({ error: 'Set up Supabase to sign in.' }, { status: 503 })

  if (body.action === 'signout') {
    const jar=await cookies()
    for(const provider of providerIds)jar.set('visions-'+provider,'',{path:'/api/agent',maxAge:0})
    const { error } = await db.auth.signOut({ scope: 'local' })
    return error ? Response.json({ error: 'Could not sign out.' }, { status: 502 }) : Response.json({ signedIn: false })
  }
  if (body.action === 'redeem-tester') {
    const input = z.strictObject({ action: z.literal('redeem-tester'), code: z.string().trim().min(1).max(128) }).safeParse(body)
    if (!input.success) return Response.json({ error: 'Enter your referral code.' }, { status: 400 })
    const { data } = await db.auth.getUser()
    if (!data.user?.email || data.user.is_anonymous || !data.user.email_confirmed_at) {
      return Response.json({ error: 'Sign in with a verified email to apply a referral code.' }, { status: 403 })
    }

    const expected = process.env.VISIONS_TESTER_ACCESS_CODE?.trim()
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    const limit = Number(process.env.VISIONS_TESTER_ACCESS_LIMIT ?? '25')
    if (!expected || !url || !key || !Number.isInteger(limit) || limit < 1 || limit > 1000) {
      return Response.json({ error: 'Referral codes are currently unavailable.' }, { status: 503 })
    }
    const digest = (value: string) => createHash('sha256').update(value).digest()
    if (!timingSafeEqual(digest(input.data.code), digest(expected))) {
      return Response.json({ error: 'That referral code is invalid.' }, { status: 400 })
    }
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: status, error } = await admin.rpc('redeem_visions_tester_access', { p_user_id: data.user.id, p_seat_limit: limit })
    if (error) return Response.json({ error: 'Referral codes are currently unavailable.' }, { status: 503 })
    if (status === 'granted' || status === 'active') {
      return Response.json({ message: 'VISIONS Expansion Codex is active on this account.' })
    }
    const message = status === 'full' ? 'This referral code has reached its redemption limit.'
      : status === 'redeemed' ? 'This email has already used a referral code.'
      : status === 'unverified' ? 'Confirm your email before applying a referral code.'
      : 'Referral codes are currently unavailable.'
    return Response.json({ error: message }, { status: 409 })
  }
  if (body.action === 'recover' || body.action === 'resend') {
    const email = z.string().trim().max(254).pipe(z.email()).safeParse(body.email)
    if (!email.success) return Response.json({ error: 'Enter a valid email address.' }, { status: 400 })
    const origin = request.headers.get('origin')
    const { error } = body.action === 'recover'
      ? await db.auth.resetPasswordForEmail(email.data, { redirectTo: origin + '/auth/recover' })
      : await db.auth.resend({ type: 'signup', email: email.data, options: { emailRedirectTo: origin + '/auth/confirm' } })
    if (error && (error.status === 429 || !error.status || error.status >= 500)) {
      return Response.json({ error: 'Unable to send email right now. Wait a few minutes and try again.' }, { status: 503 })
    }
    return Response.json({ requested: true })
  }
  if (body.action === 'password') {
    const password = z.string().min(12).max(1024).safeParse(body.password)
    if (!password.success) return Response.json({ error: 'Use at least 12 characters.' }, { status: 400 })
    const { data } = await db.auth.getUser()
    if (!data.user?.email || data.user.id !== body.userId || data.user.is_anonymous) {
      return Response.json({ error: 'Session changed or expired. Request a new reset link.' }, { status: 401 })
    }
    const { error } = await db.auth.updateUser({ password: password.data })
    if (error) return Response.json({ error: 'Could not save your password. Try a different password or request a fresh link.' }, { status: 400 })
    return Response.json({ updated: true })
  }
  const credentials = z.strictObject({
    action: z.enum(['signin', 'signup']), email: z.string().trim().max(254).pipe(z.email()),
    password: z.string().min(1).max(1024), terms: z.literal('v1').optional(),
  }).safeParse(body)
  if (!credentials.success || (credentials.data.action === 'signup' && credentials.data.password.length < 12)) {
    return Response.json({ error: 'Enter an email and password. New accounts require at least 12 password characters.' }, { status: 400 })
  }
  const { action, email, password } = credentials.data
  if (action === 'signup') {
    if (!credentials.data.terms) return Response.json({ error: 'Please review the privacy notice and terms.' }, { status: 400 })
    const redirect = new URL('/auth/confirm', request.headers.get('origin') ?? new URL(request.url).origin)
    const { error, data } = await db.auth.signUp({ email, password, options: { emailRedirectTo: redirect.href, data: { terms_version: credentials.data.terms, terms_accepted_at: new Date().toISOString() } } })
    if (error) return Response.json({ error: 'Could not create your account.' }, { status: 400 })
    return Response.json({ signedIn: Boolean(data.session), verifyEmail: !data.session }, { status: 201 })
  }
  const { error } = await db.auth.signInWithPassword({ email, password })
  return error ? Response.json({ error: 'Sign-in failed. Check your credentials and try again.' }, { status: 401 })
    : Response.json({ signedIn: true })
}
