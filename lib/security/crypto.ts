import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export type PrivateRecord = 'nexus_keys' | 'os_records' | 'user_codex' | 'people_vault' | 'chat_messages' | 'voice_sessions' | 'roleplay_sessions'
export type RecordIdentity = { userId: string; recordId: string; table: PrivateRecord }

function binding({ userId, recordId, table }: RecordIdentity) {
  return Buffer.from(JSON.stringify(['visions-private-record', 1, table, userId, recordId]))
}

export function appEncryptionKey(raw = process.env.APP_ENCRYPTION_KEY) {
  if (!raw || !/^[0-9a-f]{64}$/i.test(raw)) throw new Error('VISIONS private storage is unavailable.')
  return Buffer.from(raw, 'hex')
}

export function encryptPrivateRecord(value: string, scope: RecordIdentity, key = appEncryptionKey()) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(binding(scope))
  return 'v1.' + Buffer.concat([iv, cipher.update(value, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64url')
}

export function decryptPrivateRecord(value: string, scope: RecordIdentity, key = appEncryptionKey()) {
  try {
    if (!/^v1\.[A-Za-z0-9_-]{38,400000}$/.test(value)) throw new Error('Invalid envelope')
    const raw = Buffer.from(value.slice(3), 'base64url')
    if (raw.toString('base64url') !== value.slice(3) || raw.length < 28) throw new Error('Invalid envelope')
    const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12))
    decipher.setAAD(binding(scope))
    decipher.setAuthTag(raw.subarray(-16))
    return Buffer.concat([decipher.update(raw.subarray(12, -16)), decipher.final()]).toString('utf8')
  } catch {
    throw new Error('VISIONS private record could not be opened.')
  }
}
