import { courseAccess, courseHeaders } from '@/lib/course-access'
import { courseMaterials } from '@/lib/course'

export async function GET() {
  const access = await courseAccess()
  return access.db
    ? Response.json({ materials: courseMaterials }, { headers: courseHeaders })
    : Response.json({ error: access.error }, { status: access.status, headers: courseHeaders })
}
