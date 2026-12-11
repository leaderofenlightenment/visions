import type { NextConfig } from 'next'
import { transportHeaders } from './lib/security/headers'

const config: NextConfig = {
  outputFileTracingIncludes: { '/': ['./content/visions-of-divinity/*'], '/codex-book': ['./content/ebooks/visions-of-divinity.md'], '/manual': ['./content/ebooks/the-nexus-manual.md'], '/api/agent/chat': ['./content/visions-of-divinity/*'] },
  poweredByHeader: false,
  agentRules: false,
  // Use the TypeScript 5 compiler API for build-time checks.
  experimental: { useTypeScriptCli: false },
  async headers() {
    return [{ source: '/:path*', headers: transportHeaders }]
  },
}

export default config
