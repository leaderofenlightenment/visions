import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import type { Provider } from './types'

type Identity = { owner: string; workspace: string; provider: Provider }

function context({ owner, workspace, provider }: Identity) {
  return Buffer.from(JSON.stringify(['visions-studio-key', 1, owner, workspace, provider]))
}

export function studioEncryptionKey(value = process.env.VISIONS_STUDIO_ENCRYPTION_KEY) {
  return value && /^[0-9a-f]{64}$/i.test(value) ? Buffer.from(value, 'hex') : null
}

export function encryptProviderKey(value: string, identity: Identity, key: Buffer) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(context(identity))
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return 'v1.' + Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64url')
}

export function decryptProviderKey(value: string, identity: Identity, key: Buffer) {
  if (!/^v1\.[\w-]{50,1500}$/.test(value)) return null
  try {
    const data = Buffer.from(value.slice(3), 'base64url')
    const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
    cipher.setAAD(context(identity))
    cipher.setAuthTag(data.subarray(12, 28))
    return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8')
  } catch { return null }
}

export function validateProviderKey(value: unknown) {
  return typeof value === 'string' && /^[!-~]{12,512}$/.test(value.trim()) ? value.trim() : null
}
