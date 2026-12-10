import { randomBytes } from 'node:crypto'
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { pageSecurityPolicy } from './lib/security/headers'
import { apiRatePolicy, takeApiRate, trustedClientIp } from './lib/security/rate-limit'

function limited(status: 429 | 503, retryAfter = 10) {
  return NextResponse.json({ error: 'Unable to process request' }, {
    status, headers: { 'Retry-After': String(retryAfter), 'Cache-Control': 'private, no-store' },
  })
}

async function guardApi(request: NextRequest) {
  const policy = apiRatePolicy(request.nextUrl.pathname, request.method)
  try {
    const address = trustedClientIp(request.headers)
    const clientLimit = await takeApiRate('ip:' + address, policy.group, policy.ip)
    if (!clientLimit.allowed) return limited(429, clientLimit.retryAfter)

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    if (!url || !key || !request.cookies.getAll().some(cookie => /^sb-.+-auth-token(?:\.\d+)?$/.test(cookie.name))) {
      return NextResponse.next()
    }

    const response = NextResponse.next()
    const client = createServerClient(url, key, {
      cookieOptions: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: updates => updates.forEach(({ name, value, options }) => {
          request.cookies.set(name, value)
          response.cookies.set(name, value, options)
        }),
      },
      global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(4500) }) },
    })
    const { data } = await client.auth.getUser()
    if (data.user) {
      const userLimit = await takeApiRate('user:' + data.user.id, policy.group, policy.user)
      if (!userLimit.allowed) return limited(429, userLimit.retryAfter)
    }
    // Pass refreshed cookies through to the server handler as well as the browser.
    const forwarded = NextResponse.next({ request: { headers: request.headers } })
    for (const cookie of response.cookies.getAll()) forwarded.cookies.set(cookie)
    return forwarded
  } catch {
    console.warn('VISIONS API protection was unavailable.')
    return limited(503)
  }
}

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) return guardApi(request)
  const nonce = randomBytes(24).toString('base64')
  const policy = pageSecurityPolicy(nonce)
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('Content-Security-Policy', policy)
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set('Content-Security-Policy', policy)
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg).*)'],
}
