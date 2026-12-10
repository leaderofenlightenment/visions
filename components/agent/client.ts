import { geminiKeyHeader } from '@/lib/ai/hybrid'

export class ManagedError extends Error {
  constructor(readonly status: number) {
    super(({ 400: 'Check the required fields and consent.', 401: 'Sign in to VISIONS to use this workspace.',
      402: 'This feature is locked or your allowance is used up.', 409: 'This request conflicts with a newer or in-progress change.',
      429: 'The request limit has been reached. Try again later.', 503: 'The managed service is unavailable. Check the server setup.',
    } as Record<number, string>)[status] ?? 'The request could not be completed.')
  }
}

export async function agentFetch<T>(url: string, body?: unknown, method = 'POST', geminiKey?: string): Promise<T> {
  const response = await fetch(url, body === undefined ? { cache: 'no-store' } : {
    method, headers: { 'Content-Type': 'application/json', ...(geminiKey ? { [geminiKeyHeader]: geminiKey } : {}) }, body: JSON.stringify(body),
  })
  if (!response.ok) throw new ManagedError(response.status)
  return response.json() as Promise<T>
}
