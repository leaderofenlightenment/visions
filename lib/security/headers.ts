export const transportHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=()' },
]

function projectOrigin(value: string | undefined, dev: boolean) {
  if (!value) return []
  try {
    const url = new URL(value)
    if (url.username || url.password) return []
    if (url.protocol === 'https:' || (dev && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
      return [url.origin]
    }
  } catch {}
  return []
}

export function pageSecurityPolicy(nonce: string, env: Record<string, string | undefined> = process.env) {
  const dev = env.NODE_ENV === 'development'
  const project = projectOrigin(env.NEXT_PUBLIC_SUPABASE_URL, dev)
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // React uses inline styles for the interactive graph, themes, KaTeX and waveforms.
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    ["img-src 'self' data: blob:", ...project].join(' '),
    ["media-src 'self' blob:", ...project].join(' '),
    ["connect-src 'self' wss://generativelanguage.googleapis.com", ...project].join(' '),
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ')
}
