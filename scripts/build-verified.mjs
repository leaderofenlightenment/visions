import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const { loadEnvConfig } = require('@next/env')
loadEnvConfig(process.cwd(), false)

const privateKeys = [
  'GEMINI_API_KEY', 'VISIONS_TESTER_ACCESS_CODE', 'SUPABASE_SERVICE_ROLE_KEY', 'APP_ENCRYPTION_KEY', 'UPGRADE_WEBHOOK_SECRET', 'UPSTASH_REDIS_REST_TOKEN',
  'VISIONS_STUDIO_SUPABASE_SECRET_KEY', 'VISIONS_STUDIO_ENCRYPTION_KEY', 'EDEN_GUIDE_CLIENT_SECRET', 'EDEN_GUIDE_SESSION_KEY',
]
const buildEnv = { ...process.env }
for (const name of privateKeys) {
  if (Object.hasOwn(buildEnv, 'NEXT_PUBLIC_' + name)) {
    throw new Error('Public environment variable is reserved for a server secret: ' + name)
  }
  // Use a distinct test value when the build runs without production credentials.
  buildEnv[name] ||= randomBytes(32).toString('hex')
}
const built = spawnSync(process.execPath, [require.resolve('next/dist/bin/next'), 'build', ...process.argv.slice(2)], {
  env: buildEnv, stdio: 'inherit',
})
if (built.error) throw built.error
if (built.status !== 0) process.exit(built.status ?? 1)

const assets = await readdir('.next/static', { recursive: true, withFileTypes: true })
let checked = 0
for (const entry of assets) {
  if (!entry.isFile() || !/\.(?:[cm]?js|map|css|json|html)$/.test(entry.name)) continue
  const file = join(entry.parentPath, entry.name)
  const asset = await readFile(file)
  for (const name of privateKeys) {
    if (asset.includes(buildEnv[name]) || asset.includes('NEXT_PUBLIC_' + name)) {
      console.error('Client bundle contains a protected server variable (' + name + ') in ' + entry.name)
      process.exit(1)
    }
  }
  checked++
}
if (!checked) throw new Error('Unable to verify client bundles.')
console.log('Verified ' + checked + ' client assets contain no configured server secrets or test values.')
