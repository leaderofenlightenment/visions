import { supabaseServer } from '@/lib/supabase-server'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  if (code && /^[a-z0-9_-]{8,160}$/i.test(code)) {
    const db = await supabaseServer()
    await db?.auth.exchangeCodeForSession(code)
  }
  return new Response(null, { status: 303, headers: { Location: '/#account', 'Cache-Control': 'no-store' } })
}
