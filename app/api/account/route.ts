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
    const { error } = await db.auth.signOut({ scope: 'local' })
    return error ? Response.json({ error: 'Could not sign out.' }, { status: 502 }) : Response.json({ signedIn: false })
  }
  const credentials = z.strictObject({
    action: z.enum(['signin', 'signup']), email: z.string().trim().max(254).pipe(z.email()),
    password: z.string().min(1).max(1024),
  }).safeParse(body)
  if (!credentials.success || (credentials.data.action === 'signup' && credentials.data.password.length < 12)) {
    return Response.json({ error: 'Enter an email and password. New accounts require at least 12 password characters.' }, { status: 400 })
  }
  const { action, email, password } = credentials.data
  if (action === 'signup') {
    const redirect = new URL('/auth/confirm', request.headers.get('origin') ?? new URL(request.url).origin)
    const { error, data } = await db.auth.signUp({ email, password, options: { emailRedirectTo: redirect.href } })
    if (error) return Response.json({ error: 'Could not create your account.' }, { status: 400 })
    return Response.json({ signedIn: Boolean(data.session), verifyEmail: !data.session }, { status: 201 })
  }
  const { error } = await db.auth.signInWithPassword({ email, password })
  return error ? Response.json({ error: 'Sign-in failed. Check your credentials and try again.' }, { status: 401 })
    : Response.json({ signedIn: true })
}
