import { FunctionsHttpError } from '@supabase/supabase-js'
import { courseAccess, courseHeaders } from '@/lib/course-access'
import { learnerCourseMaterial } from '@/lib/course'
import { jsonBody } from '@/lib/supabase-server'
import { parseGuidanceRequest, type GuidanceResponse } from '@/supabase/functions/course-assistant/guidance'

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: courseHeaders })

export async function POST(request: Request) {
  const input = parseGuidanceRequest(await jsonBody(request, 16_000))
  if (!input) return reply({ error: 'Enter an API key, model ID, and question, and confirm the provider transfer.' }, 400)
  const access = await courseAccess()
  if (!access.db) return reply({ error: access.error }, access.status)

  const { data, error } = await access.db.functions.invoke<GuidanceResponse>('course-assistant', {
    body: input, timeout: 25_000, signal: request.signal,
  })
  if (error instanceof FunctionsHttpError) {
    const status: number = error.context.status
    if ([400, 401, 403, 422, 429, 502, 503].includes(status)) {
      const result = await error.context.json().catch(() => null)
      if (typeof result?.error === 'string' && result.error.length <= 240) return reply({ error: result.error }, status)
    }
  }
  if (error || typeof data?.answer !== 'string' || !Array.isArray(data.sources)) {
    return reply({ error: 'The course assistant is temporarily unavailable.' }, 503)
  }

  return reply({
    answer: data.answer,
    sources: data.sources.flatMap(source => {
      const material = learnerCourseMaterial(source.id)
      return material ? [{ id: material.id, title: material.title }] : []
    }),
  })
}
