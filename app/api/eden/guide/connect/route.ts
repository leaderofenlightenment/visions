import { cookies } from 'next/headers'
import { edenConfig, edenCookieOptions, edenFlowCookie, edenFlowSeconds, startEdenFlow } from '@/lib/eden-buyer'
import { jsonBody, supabaseServer } from '@/lib/supabase-server'

const headers = { 'Cache-Control': 'private, no-store' }

export async function POST(request: Request) {
  const config = edenConfig()
  const body = await jsonBody(request, 256)
  if (!body || Object.keys(body).length) return Response.json({ error: 'Invalid connection request.' }, { status: 400, headers })
  if (!config || new URL(request.url).origin !== config.callback.origin) {
    return Response.json({ error: 'The Eden guide connection is unavailable on this address.' }, { status: 503, headers })
  }
  const db = await supabaseServer()
  const auth = await db?.auth.getUser()
  if (!auth?.data.user) return Response.json({ error: 'Sign in to VISIONS to connect Eden.' }, { status: 401, headers })
  const result = startEdenFlow(config, auth.data.user.id)
  const jar = await cookies()
  jar.set(edenFlowCookie, result.flow, edenCookieOptions(config, edenFlowSeconds))
  return Response.json({ url: result.url }, { headers })
}
