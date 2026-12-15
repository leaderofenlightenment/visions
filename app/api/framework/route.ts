import { parseAnswers } from '@/lib/examination'
import { jsonBody, supabaseServer } from '@/lib/supabase-server'

const reply = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' },
})

export async function GET() {
  const db = await supabaseServer()
  if (!db) return reply({ mode: 'device' })
  const { data, error } = await db.auth.getUser()
  if (error && error.name !== 'AuthSessionMissingError') return reply({ error: 'Could not check account access.' }, 503)
  if (!data.user) return reply({ mode: 'signed-out' })

  const result = await db.from('visions_frameworks').select('revision,answers').eq('owner_id', data.user.id).maybeSingle()
  if (result.error) return reply({ error: 'Could not open the framework. Check the Supabase migrations.' }, 503)
  const answers = parseAnswers(result.data?.answers ?? {})
  if (!answers) return reply({ error: 'The saved answers could not be read.' }, 502)
  const profile = await db.from('profiles').select('plan_tier,plan_expires_at').eq('user_id',data.user.id).maybeSingle()
  const paid = profile.data?.plan_tier === 'annual_333' && Date.parse(profile.data.plan_expires_at) > Date.now()
  return reply({ mode: 'account', paid, answers, revision: result.data?.revision ?? 0 })
}

export async function POST(request: Request) {
  const body = await jsonBody(request, 2_000_000)
  const answers = parseAnswers(body?.answers)
  const revision = body?.revision
  if (!answers || typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0 || revision >= 2147483647) {
    return reply({ error: 'Invalid answers or revision.' }, 400)
  }

  const db = await supabaseServer()
  if (!db) return reply({ error: 'Account storage is unavailable.' }, 503)
  const { data } = await db.auth.getUser()
  if (!data.user) return reply({ error: 'Sign in to save your framework.' }, 401)

  const query = revision === 0
    ? db.from('visions_frameworks').insert({ answers }).select('revision').single()
    : db.from('visions_frameworks').update({ answers, revision: revision + 1 })
      .eq('owner_id', data.user.id).eq('revision', revision).select('revision').maybeSingle()
  const result = await query
  if (result.error?.code === '42501') return reply({ error: 'Expansion access expired. Reload before continuing.' },403)
  if (result.error && result.error.code !== '23505') return reply({ error: 'Could not save your answers.' }, 502)
  if (!result.data) return reply({ error: 'This framework changed in another window. Reload it before saving.' }, 409)
  return reply({ revision: result.data.revision })
}
