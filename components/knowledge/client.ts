import type { ArtifactCard } from '@/lib/studio/types'
import type { Edge, FileEntry, Folder, ItemCard, Note } from '@/lib/cognitive'

export type WorkspaceIndex = { workspace: string | null; items: ItemCard[]; folders: Folder[]; more: boolean }
export type NoteDetail = {
  note: Note
  edges: Edge[]
  related: ItemCard[]
  names: { item_id: string; name_key: string }[]
  versions: { revision: number; saved_at: string }[]
  files: FileEntry[]
  unresolved: string[]
}
export type GraphData = {
  nodes: ItemCard[]; edges: Edge[]
  artifacts?: ArtifactCard[]
  lineage?: { artifact_id: string; node_key: string }[]
}
export type GraphExample = { data: GraphData; notes: Readonly<Record<string, readonly { label: string; text: string }[]>> }
export const workspaceChanged = 'visions-knowledge-changed'

export class WorkspaceError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}

export async function readWorkspace<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch('/api/cognitive' + path, { ...init, cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new WorkspaceError(body?.error ?? 'The workspace request failed.', response.status)
  return body as T
}

export async function writeWorkspace<T>(path: string, value: unknown, method = 'POST') {
  const result = await readWorkspace<T>(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
  window.dispatchEvent(new Event(workspaceChanged))
  return result
}

export function downloadMarkdown(title: string, markdown: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }))
  link.href = url
  link.download = title.replace(/[^\p{L}\p{N} ._-]/gu, '_') + '.md'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}
