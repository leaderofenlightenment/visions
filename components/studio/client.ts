export async function studioRequest<T>(path = '', body?: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/studio' + path, {
    cache: 'no-store', signal,
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) throw new Error(result?.error || 'The Studio could not complete this request.')
  return result as T
}
