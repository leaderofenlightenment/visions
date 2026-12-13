import { finishEmailLink } from '@/lib/auth-link'

export function GET(request: Request) {
  return finishEmailLink(request, false)
}
