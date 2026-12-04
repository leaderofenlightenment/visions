import { courseAccess, courseHeaders } from '@/lib/course-access'
import { learnerCourseMaterials } from '@/lib/course'

export async function GET() {
  const access = await courseAccess()
  return access.db
    ? Response.json({ materials: learnerCourseMaterials }, { headers: courseHeaders })
    : Response.json({ error: access.error }, { status: access.status, headers: courseHeaders })
}
