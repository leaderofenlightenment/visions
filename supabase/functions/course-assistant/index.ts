import { createClient } from '@supabase/supabase-js'
import { askProvider, buildGuidanceContext, guidanceReply, parseGuidanceRequest, ProviderProblem } from './guidance.ts'
import references from './references.json' with { type: 'json' }

declare const Deno: {
  env: { get: (name: string) => string | undefined }
  serve: (handler: (request: Request) => Promise<Response>) => void
}

const json = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { 'Cache-Control': 'private, no-store' },
})
const error = (message: string, status: number) => json({ error: message }, status)
const authOptions = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }

async function readBody(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) return null
  const reader = request.body?.getReader()
  if (!reader) return null
  const decoder = new TextDecoder()
  let length = 0
  let text = ''
  try {
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      length += part.value.byteLength
      if (length > 16_000) { await reader.cancel(); return null }
      text += decoder.decode(part.value, { stream: true })
    }
    return parseGuidanceRequest(JSON.parse(text + decoder.decode()))
  } catch { return null }
}

Deno.serve(async request => {
  if (request.method !== 'POST') return error('Use POST to ask the course assistant.', 405)
  const token = request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
  if (!token) return error('Sign in to ask the course assistant.', 401)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !anonKey || !serviceKey) return error('Course assistant hosting is unavailable.', 503)

  try {
    const learner = createClient(url, anonKey, {
      global: { headers: { Authorization: 'Bearer ' + token } }, auth: authOptions,
    })
    const { data: auth, error: authError } = await learner.auth.getUser(token)
    if (authError || !auth.user) return error('Sign in to ask the course assistant.', 401)

    const enrollment = await learner.from('course_enrollments').select('user_id')
      .eq('user_id', auth.user.id).maybeSingle()
    if (enrollment.error) return error('Could not verify course access.', 503)
    if (!enrollment.data) {
      const annual = await learner.rpc('visions_course_access')
      if (annual.error && !['PGRST202', '42883'].includes(annual.error.code)) return error('Could not verify course access.', 503)
      if (annual.data !== true) return error('The course assistant requires paid course access.', 403)
    }

    const input = await readBody(request)
    if (!input) return error('Enter an API key, model ID, and question, and confirm the provider transfer.', 400)
    const claim = await learner.from('agent_run_claims').insert({ owner_id: auth.user.id })
    if (claim.error?.code === '23505') return error('You can ask the course assistant once per minute. Try again shortly.', 429)
    if (claim.error) return error('Could not reserve a course assistant request.', 503)

    const server = createClient(url, serviceKey, { auth: authOptions })
    const documents = await server.from('course_documents')
      .select('id,markdown,system_context_only').order('id').limit(100)
    if (documents.error || !documents.data?.some(doc => !doc.system_context_only))
      return error('Course reference material is unavailable.', 503)

    const context = buildGuidanceContext(input.question, documents.data, references.lessonNames, references.framework)
    const answer = await askProvider(input, context.instructions, context.userInput,
      AbortSignal.any([request.signal, AbortSignal.timeout(18_000)]))
    return json(guidanceReply(answer, context.lessons))
  } catch (problem) {
    if (problem instanceof ProviderProblem) return error(problem.message, problem.status)
    return error('The course assistant could not complete the request. Try again shortly.', 502)
  }
})
