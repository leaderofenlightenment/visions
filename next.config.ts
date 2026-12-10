import type { NextConfig } from 'next'
import { transportHeaders } from './lib/security/headers'

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  // Use the TypeScript 5 compiler API for build-time checks.
  experimental: { useTypeScriptCli: false },
  async headers() {
    return [{ source: '/:path*', headers: transportHeaders }]
  },
  async redirects() {
    return [
      { source: '/lifestyle', destination: '/#body', permanent: false },
      { source: '/business', destination: '/#mind', permanent: false },
      { source: '/relationships', destination: '/#soul', permanent: false },
    ]
  },
}

export default config
