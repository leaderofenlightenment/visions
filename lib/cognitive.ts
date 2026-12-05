export const itemKinds = ['note', 'idea', 'resource', 'journal'] as const
export const itemStates = ['active', 'inbox', 'archived'] as const
export const relations = [
  'RELATES_TO', 'LINKS_TO', 'SUPPORTS', 'CONTRADICTS', 'DERIVED_FROM', 'CITES', 'PART_OF', 'INFLUENCES',
  'EXPLAINS', 'APPLIED_THROUGH', 'ALIGNS_WITH', 'CONTRIBUTES_TO', 'ASSOCIATED_WITH', 'DEPENDS_ON',
  'PRECEDES', 'GENERATED_BY', 'MENTIONS',
] as const

export const knowledgeDomains = {
  'Sublime & Theology': '#b285f9',
  Philosophy: '#7389f5',
  Psychology: '#f1a5df',
  'Self-Mastery': '#fbbc86',
  Relationships: '#ed7c9d',
  'Systems Thinking': '#70c4fb',
  'Technology & AI': '#79dfdf',
  'Health & Vitality': '#97e8b4',
  'Lifestyle Design': '#dccb86',
  Values: '#fec1a7',
  'Business & Creative Income': '#c4a0fe',
}

export const noteLimit = 100_000
export const fileLimit = 3_500_000
export const fileTypes = [
  'application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'audio/mpeg', 'audio/wav', 'audio/mp4', 'video/mp4', 'video/webm',
] as const

export type Kind = typeof itemKinds[number]
export type State = typeof itemStates[number]
export type NoteInput = {
  title: string
  body: string
  kind: Kind
  state: State
  aliases: string[]
  tags: string[]
  folder_id: string | null
  domain: string
  pinned: boolean
  metadata: Record<string, unknown>
}
export type Note = NoteInput & { id: string; revision: number; created_at: string; updated_at: string }
export type ItemCard = Pick<Note, 'id' | 'title' | 'kind' | 'state' | 'tags' | 'domain' | 'pinned' | 'folder_id' | 'updated_at'>
export type Folder = { id: string; path: string }
export type KnowledgeFacet = { type: 'domain' | 'tag'; value: string; count: number }
export type FileEntry = { id: string; filename: string; mime_type: string; bytes: number }
export type Edge = {
  id: string | null; source_id: string; target_id: string; relation: string; origin: 'wiki' | 'user'
  source_note: string; verification: string; created_at: string
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}

export function textList(source: string) {
  return [...new Set(source.split(',').map(value => value.trim()).filter(Boolean))]
}

const badName = /[\[\]#|\r\n]/

function parseList(input: unknown, max: number, length: number, forAlias = false): string[] | null {
  if (!Array.isArray(input) || input.length > max) return null
  const values: string[] = []
  for (const value of input) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > length || (forAlias && badName.test(value))) return null
    values.push(value.trim())
  }
  return [...new Set(values)]
}

export function parseNote(input: unknown): NoteInput | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null
  const note = input as Record<string, unknown>
  if (typeof note.title !== 'string' || !note.title.trim() || note.title.trim().length > 160 || badName.test(note.title)
    || typeof note.body !== 'string' || note.body.length > noteLimit || note.body.includes('\0')
    || !itemKinds.some(kind => kind === note.kind) || !itemStates.some(state => state === note.state)
    || (note.folder_id !== null && !isUuid(note.folder_id)) || typeof note.domain !== 'string' || note.domain.length > 80
    || typeof note.pinned !== 'boolean' || !note.metadata || typeof note.metadata !== 'object' || Array.isArray(note.metadata)
    || new TextEncoder().encode(JSON.stringify(note.metadata)).length > 12000) return null

  const aliases = parseList(note.aliases, 20, 160, true)
  const tags = parseList(note.tags, 30, 48)
  if (!aliases || !tags) return null
  return {
    title: note.title.trim(), body: note.body, kind: note.kind as Kind, state: note.state as State,
    aliases, tags, domain: note.domain.trim(), folder_id: note.folder_id, pinned: note.pinned,
    metadata: note.metadata as Record<string, unknown>,
  }
}

export function emptyNote(title: string, body = '', kind: Kind = 'note', state: State = 'active'): NoteInput {
  return { title, body, kind, state, aliases: [], tags: [], folder_id: null, domain: '', pinned: false, metadata: {} }
}

export function folderPath(value: unknown) {
  if (typeof value !== 'string') return null
  const segments = value.split('/').map(part => part.trim())
  const path = segments.join('/')
  return path.length <= 250 && segments.length <= 12
    && segments.every(part => part && part !== '.' && part !== '..' && !/[\\\r\n]/.test(part)) ? path : null
}

export function wikiTitle(token: string) {
  return token.split('|', 1)[0].split('#', 1)[0].trim().toLowerCase()
}

export function markdownImport(filename: string, body: string) {
  const title = filename.replace(/\.md$/i, '').replace(/[\[\]#|\r\n]/g, ' ').trim().slice(0, 160)
  const note = emptyNote(title || 'Imported note', body)
  const bracketTags = body.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1].match(/^tags:\s*\[([^\]]*)\]/m)?.[1]
  if (bracketTags) note.tags = textList(bracketTags).map(tag => tag.replace(/^['"]|['"]$/g, '')).filter(tag => tag && tag.length <= 48).slice(0, 30)
  return note
}

export function facetKey(type: KnowledgeFacet['type'], value: string) {
  return `${type}:${value}`
}

export function captureFacets(captures: Pick<ItemCard, 'domain' | 'tags'>[]): KnowledgeFacet[] {
  const counts = new Map<string, KnowledgeFacet>()
  function count(type: KnowledgeFacet['type'], value: string) {
    const key = facetKey(type, value)
    const current = counts.get(key)
    if (current) current.count++
    else counts.set(key, { type, value, count: 1 })
  }
  for (const capture of captures) {
    if (capture.domain) count('domain', capture.domain)
    for (const tag of new Set(capture.tags)) count('tag', tag)
  }
  return [...counts.values()].sort((a, b) => a.type.localeCompare(b.type) || a.value.localeCompare(b.value))
}
