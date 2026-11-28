import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { edenConfig, edenCookieOptions, edenFlowCookie, edenSessionCookie, exchangeEdenCode, readEdenFlow } from '@/lib/eden-buyer'
import { supabaseServer } from '@/lib/supabase-server'

export async function GET(request: Request) {
  const config = edenConfig()
  const requestUrl = new URL(request.url)
  if (!config || requestUrl.origin !== config.callback.origin) return new Response('Eden guide connection is unavailable.', { status: 503 })
  const back = new URL('/?eden=failed#core', config.callback)
  const jar = await cookies()
  const flow = jar.get(edenFlowCookie)?.value
  jar.set(edenFlowCookie, '', edenCookieOptions(config, 0))
  const code = requestUrl.searchParams.get('code')
  if (flow && code && code.length < 2048) {
    const db = await supabaseServer()
    const auth = await db?.auth.getUser()
    const owner = auth?.data.user?.id
    const verifier = owner ? readEdenFlow(flow, requestUrl.searchParams.get('state'), owner, config.key) : null
    if (owner && verifier) {
      try {
        const signal = AbortSignal.any([AbortSignal.timeout(10000), request.signal])
        const session = await exchangeEdenCode(config, code, verifier, owner, signal)
        if (session) {
          jar.set(edenSessionCookie, session.cookie, edenCookieOptions(config, session.maxAge))
          back.searchParams.set('eden', 'connected')
        }
      } catch { /* Return to the Core with a generic connection error. */ }
    }
  }
  return NextResponse.redirect(back, { headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
}
