import { supabaseServer } from './supabase-server'

export async function finishEmailLink(request: Request, recovery: boolean) {
  const params = new URL(request.url).searchParams
  const code = params.get('code')
  const hash = params.get('token_hash')
  const valid = (value: string | null): value is string => !!value && /^[a-z0-9_-]{8,256}$/.test(value)
  const redirect = (location: string) => new Response(null, {
    status: 303, headers: { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  })
  const failure = redirect(recovery ? '/?auth=reset-error#account' : '/?auth=confirm-error#account')
  if (params.has('error') || params.has('error_code')) return failure
  try {
    const db = await supabaseServer()
    if (!db) return failure
    const result = valid(code) ? await db.auth.exchangeCodeForSession(code)
      : valid(hash) ? await db.auth.verifyOtp({ token_hash: hash, type: recovery ? 'recovery' : 'signup' })
      : null
    if (!result?.data.session || result.error) return failure
    return redirect(recovery ? '/auth/password' : '/?auth=confirmed#account')
  } catch {
    return failure
  }
}
