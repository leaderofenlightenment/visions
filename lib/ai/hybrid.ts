export const welcomeMessages = 10
export const geminiKeyHeader = 'x-user-gemini-key'
export const geminiKeyPattern = /^AIza[A-Za-z0-9_-]{35}$/

export function byokTransport(url: string, development: boolean) {
  const parsed = new URL(url)
  return parsed.protocol === 'https:' || (development && parsed.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname))
}
