import { cookies } from 'next/headers'
import { guideMovements } from '@/lib/codex-guide'
import { edenConfig, edenCookieOptions, edenQuestion, edenSessionCookie, readEdenToken, type EdenConfig } from '@/lib/eden-buyer'
import { jsonBody, supabaseServer } from '@/lib/supabase-server'

const json = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { 'Cache-Control': 'private, no-store' },
})

async function connection(config: EdenConfig) {
  const db = await supabaseServer()
  const auth = await db?.auth.getUser()
  const owner = auth?.data.user?.id
  if (!owner) return { signedIn: false, token: null }
  const jar = await cookies()
  return { signedIn: true, token: readEdenToken(jar.get(edenSessionCookie)?.value, owner, config.key) }
}

export async function GET() {
  const config = edenConfig()
  if (!config) return json({ configured: false })
  const { signedIn, token } = await connection(config)
  return json({ configured: true, signedIn, connected: Boolean(token) })
}

export async function DELETE(request: Request) {
  const body = await jsonBody(request, 256)
  if (!body || Object.keys(body).length) return json({ error: 'Invalid disconnect request.' }, 400)
  const config = edenConfig()
  if (config) {
    const jar = await cookies()
    jar.set(edenSessionCookie, '', edenCookieOptions(config, 0))
  }
  return json({ connected: false })
}

export async function POST(request: Request) {
  const body = await jsonBody(request, 256)
  const movement = body && Object.keys(body).length === 1 ? guideMovements.find(item => item.id === body.movement) : null
  if (!movement) return json({ error: 'Select a Codex movement.' }, 400)
  const config = edenConfig()
  if (!config) return json({ error: 'The Eden guide is unavailable.' }, 503)
  const { signedIn, token } = await connection(config)
  if (!signedIn || !token) return json({ error: 'Connect your Eden account to use the guide.', code: 'reconnect' }, 401)
  try {
    const result = await edenQuestion(config, token, movement, AbortSignal.any([request.signal, AbortSignal.timeout(16000)]))
    if ('text' in result) return json(result)
    if (result.code === 'reconnect') {
      const jar = await cookies()
      jar.set(edenSessionCookie, '', edenCookieOptions(config, 0))
      return json({ error: 'Your Eden session expired. Reconnect Eden to continue.', code: 'reconnect' }, 401)
    }
    if (result.code === 'purchase') return json({ error: 'This Eden account needs an eligible VISIONS purchase.' }, 403)
    if (result.code === 'credits') return json({ error: 'Your Eden account is out of AI credits. You can continue with the workbook.' }, 402)
    if (result.code === 'rate') return json({ error: 'Eden is limiting requests. Try again shortly.' }, 429)
    return json({ error: 'Eden could not provide a question. Use the workbook question to continue.' }, 502)
  } catch {
    return json({ error: 'Eden could not provide a question. Use the workbook question to continue.' }, 502)
  }
}
