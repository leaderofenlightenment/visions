import type { NextConfig } from 'next'

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  // Use the TypeScript 5 compiler API for build-time checks.
  experimental: { useTypeScriptCli: false },
  async redirects() {
    return [
      { source: '/lifestyle', destination: '/#body', permanent: false },
      { source: '/business', destination: '/#mind', permanent: false },
      { source: '/relationships', destination: '/#soul', permanent: false },
    ]
  },
}

export default config
