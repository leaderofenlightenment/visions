'use client'

import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { emptyNote, facetKey, facetLabel, fileTypes, itemKinds, markdownImport, noteLimit, parseNote, relations, textList, type Folder, type ItemCard, type Kind, type KnowledgeFacet, type Note, type NoteInput } from '@/lib/cognitive'
import { knowledgeDomain, knowledgeDomains, knowledgeDomainTag, readKnowledgeDomainTag, type KnowledgeDomainId } from '@/lib/knowledge-domains'
import { facetColor } from '../intelligence-graph'
import { Dialog } from '../dialog'
import { downloadMarkdown, readWorkspace, workspaceChanged, WorkspaceError, writeWorkspace, type NoteDetail, type WorkspaceIndex } from './client'
import { DomainTags } from './domain-tags'
import { NotePreview } from './note-preview'

const emptyIndex: WorkspaceIndex = { workspace: null, folders: [], items: [], more: false }
const kindNames = { note: 'Note', journal: 'Journal', resource: 'Document', idea: 'Idea' } satisfies Record<Kind, string>
const noop = () => {}

function noteDraft(note: NoteInput) {
  const domainTags = note.tags.flatMap(tag => readKnowledgeDomainTag(tag) ?? [])
  return { ...note, domainTags, tagsInput: note.tags.filter(tag => !readKnowledgeDomainTag(tag)).join(', '), aliasesInput: note.aliases.join(', ') }
}
type Draft = ReturnType<typeof noteDraft>
function asInput(note: Draft) {
  const originalTags = note.tags.filter(tag => !readKnowledgeDomainTag(tag))
  const customTags = originalTags.join(', ') === note.tagsInput ? originalTags : textList(note.tagsInput)
  return parseNote({ ...note, tags: [...new Set([...customTags, ...note.domainTags.map(knowledgeDomainTag)])], aliases: textList(note.aliasesInput) })
}
function message(error: unknown, fallback: string) { return error instanceof Error ? error.message : fallback }

export function KnowledgeWorkspace({ view = 'notes', requestedNote, facet, onFacet = noop, onHighlight = noop, onSignIn = noop }: {
  view?: 'notes' | 'library' | 'transfer' | null
  requestedNote?: { id: string }
  facet?: KnowledgeFacet
  onFacet?: (facet?: KnowledgeFacet) => void
  onHighlight?: (id: string) => void
  onSignIn?: () => void
} = {}) {
  const library = view === 'library'
  const transferView = view === 'transfer'
  const [index, setIndex] = useState<WorkspaceIndex | null>(null)
  const [accessError, setAccessError] = useState<{ text: string; status: number } | null>(null)
  const [detail, setDetail] = useState<NoteDetail | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [folder, setFolder] = useState('')
  const [tag, setTag] = useState('')
  const [query, setQuery] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [retry, setRetry] = useState(0)
  const [kind, setKind] = useState<Kind | ''>('')
  const [captureState, setCaptureState] = useState('')
  const [facets, setFacets] = useState<KnowledgeFacet[]>([])
  const [facetError, setFacetError] = useState('')
  const [newKind, setNewKind] = useState<Kind>('note')
  const [newDomainTags, setNewDomainTags] = useState<KnowledgeDomainId[]>([])
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')
  const [saveError, setSaveError] = useState('')
  const [preview, setPreview] = useState(false)
  const [showCreate, setShowCreate] = useState<'note' | 'folder' | 'delete' | 'duplicate' | null>(null)
  const [newTitle, setNewTitle] = useState('')
  const [target, setTarget] = useState('')
  const [linkQuery, setLinkQuery] = useState('')
  const [linkResults, setLinkResults] = useState<ItemCard[]>([])
  const [properties, setProperties] = useState<string | null>(null)
  const [relation, setRelation] = useState('RELATES_TO')
  const [sourceNote, setSourceNote] = useState('')
  const editRequest = useRef<AbortController | null>(null)
  const saveRequest = useRef<Promise<boolean> | null>(null)
  const editor = useRef<HTMLTextAreaElement>(null)
  const dirty = Boolean(detail && draft && JSON.stringify(draft) !== JSON.stringify(noteDraft(detail.note)))
  const ready = Boolean(index?.workspace)

  useEffect(() => {
    const invalidate = () => setRefresh(value => value + 1)
    window.addEventListener(workspaceChanged, invalidate)
    return () => window.removeEventListener(workspaceChanged, invalidate)
  }, [])

  useEffect(() => {
    if (!dirty) return
    const onLeave = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [dirty])

  const listQuery = new URLSearchParams()
  if (view === 'notes') {
    if (kind) listQuery.set('kind', kind)
    if (captureState) listQuery.set('state', captureState)
    if (folder) listQuery.set('folder', folder)
    if (tag.trim()) listQuery.set('tag', tag.trim())
  }
  if (library && facet) listQuery.set(facet.type, facet.value)
  if (!transferView && query.trim()) listQuery.set('q', query.trim())
  const listPath = view ? '?' + listQuery.toString() : null

  useEffect(() => {
    if (!listPath) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void readWorkspace<WorkspaceIndex>(listPath, { signal: controller.signal }).then(data => {
        if (!controller.signal.aborted) { setIndex(data); setAccessError(null) }
      }).catch(error => {
        if (!controller.signal.aborted) {
          setAccessError({ text: message(error, 'Workspace unavailable.'), status: error instanceof WorkspaceError ? error.status : 502 })
          setIndex(emptyIndex)
        }
      })
    }, 150)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [listPath, refresh, retry])

  useEffect(() => {
    if (!library || !ready) return
    const controller = new AbortController()
    void readWorkspace<{ facets: KnowledgeFacet[] }>('?view=facets', { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) { setFacets(data.facets); setFacetError('') }
    }).catch(error => {
      if (!controller.signal.aborted) setFacetError(message(error, 'Could not load knowledge domains.'))
    })
    return () => controller.abort()
  }, [library, ready, refresh, retry])

  useEffect(() => {
    if (!ready || !linkQuery.trim()) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: linkQuery.trim() })
      void readWorkspace<WorkspaceIndex>('?' + params, { signal: controller.signal }).then(next => {
        if (!controller.signal.aborted) setLinkResults(next.items)
      }).catch(() => { if (!controller.signal.aborted) setLinkResults([]) })
    }, 180)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [ready, linkQuery])

  async function save() {
    if (!dirty || !draft || !detail) return true
    if (saveRequest.current) return saveRequest.current
    const note = asInput(draft)
    if (!note) { setSaveError('Check the title, tags, aliases and note length.'); return false }
    setSaving(true)
    setSaveError('')
    const work = (async () => {
      try {
        const result = await writeWorkspace<{ note: Note }>('/item', { action: 'save', id: detail.note.id, revision: detail.note.revision, note })
        setDraft(edit => edit === draft ? noteDraft(result.note) : edit)
        setDetail(existing => existing?.note.id === result.note.id ? { ...existing, note: result.note } : existing)
        try {
          const updated = await readWorkspace<NoteDetail>('/item?id=' + result.note.id)
          setDetail(existing => existing?.note.id === updated.note.id ? updated : existing)
        } catch { setStatus('Saved. Reopen the note to refresh its connections and history.') }
        return true
      } catch (error) {
        setSaveError(message(error, 'Could not save the note.'))
        return false
      } finally { setSaving(false); saveRequest.current = null }
    })()
    saveRequest.current = work
    return work
  }

  const autoSave = useEffectEvent(() => { void save() })
  const draftRevision = detail?.note.revision
  useEffect(() => {
    if (!dirty || saveError) return
    const timer = window.setTimeout(autoSave, 850)
    return () => window.clearTimeout(timer)
  }, [dirty, draft, draftRevision, saveError])

  function edit<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft(current => current ? { ...current, [key]: value } : current)
    setSaveError('')
  }

  async function openNote(id: string) {
    if (id === detail?.note.id && !showCreate) return
    if (!await save()) return
    editRequest.current?.abort()
    const controller = new AbortController()
    editRequest.current = controller
    setStatus('')
    setBusy(true)
    try {
      const next = await readWorkspace<NoteDetail>('/item?id=' + id, { signal: controller.signal })
      if (controller.signal.aborted) return
      setDetail(next)
      setDraft(noteDraft(next.note))
      setPreview(false)
      setTarget('')
      setLinkQuery('')
      setProperties(null)
      onHighlight(id)
    } catch (error) {
      if (!controller.signal.aborted) setStatus(message(error, 'Could not open that note.'))
    } finally { if (!controller.signal.aborted) setBusy(false) }
  }

  const openRequestedNote = useEffectEvent((id: string) => { void openNote(id) })
  useEffect(() => {
    if (!requestedNote) return
    const timer = window.setTimeout(() => openRequestedNote(requestedNote.id), 0)
    return () => window.clearTimeout(timer)
  }, [requestedNote])

  useEffect(() => () => editRequest.current?.abort(), [])

  async function createWorkspace() {
    setBusy(true)
    try { await writeWorkspace('', { action: 'workspace' }); setStatus('Your private workspace is ready.') }
    catch (error) { setStatus(message(error, 'Could not create a workspace.')) }
    finally { setBusy(false) }
  }

  function createPrompt(mode: 'note' | 'folder' | 'delete' | 'duplicate') {
    setNewTitle(mode === 'duplicate' && draft ? draft.title.slice(0, 150) + ' copy' : '')
    setNewKind(kind || 'note')
    const initialDomain = library && facet?.type === 'catalog' ? knowledgeDomain(facet.value) : undefined
    setNewDomainTags(initialDomain ? [initialDomain.id] : [])
    setShowCreate(mode)
  }

  async function create(event: React.FormEvent) {
    event.preventDefault()
    if (busy || !await save()) return
    setBusy(true)
    setStatus('')
    try {
      if (showCreate === 'folder') {
        const result = await writeWorkspace<{ folder: Folder }>('', { action: 'folder', path: newTitle })
        setFolder(result.folder.id)
        if (draft && detail) edit('folder_id', result.folder.id)
      } else if (showCreate === 'delete' && detail) {
        await writeWorkspace('/item', { action: 'delete', id: detail.note.id, revision: detail.note.revision })
        setDetail(null)
        setDraft(null)
      } else {
        const copy = showCreate === 'duplicate' && draft ? asInput(draft) : null
        if (showCreate === 'duplicate' && !copy) throw new Error('Check the note properties before duplicating it.')
        const note = copy ? { ...copy, title: newTitle, aliases: [], state: 'active' } : emptyNote(newTitle, '', newKind, captureState === 'inbox' ? 'inbox' : 'active')
        if (!copy) {
          if (folder && !library) note.folder_id = folder
          if (library && facet?.type === 'domain') note.domain = facet.value
          if (library && facet?.type === 'tag') note.tags = [facet.value]
          note.tags.push(...newDomainTags.map(knowledgeDomainTag))
        }
        const result = await writeWorkspace<{ note: Note }>('', { action: 'create', note })
        await openNote(result.note.id)
      }
      setShowCreate(null)
    } catch (error) { setStatus(message(error, 'Could not complete that action.')) }
    finally { setBusy(false) }
  }

  async function restore(revision: number) {
    if (!detail || !await save()) return
    try {
      const result = await readWorkspace<{ snapshot: NoteInput }>('/item?id=' + detail.note.id + '&revision=' + revision)
      setDraft(noteDraft(result.snapshot))
      setSaveError('')
      setStatus('Version copied into the editor. It will save as a new revision.')
    } catch (error) { setStatus(message(error, 'Could not restore that version.')) }
  }

  async function importNotes(files: FileList | null, keepFolders = false) {
    if (!files?.length) return
    setBusy(true)
    let imported = 0
    let failed = 0
    const folders = new Map<string, string>()
    for (const file of Array.from(files)) {
      if (!file.name.toLowerCase().endsWith('.md') || file.size > 410000) { failed++; continue }
      try {
        const note = markdownImport(file.name, await file.text())
        const path = (file.webkitRelativePath || '').split('/').slice(1, -1).join('/')
        if (keepFolders && path) {
          if (!folders.has(path)) {
            const result = await writeWorkspace<{ folder: Folder }>('', { action: 'folder', path })
            folders.set(path, result.folder.id)
          }
          note.folder_id = folders.get(path)!
        }
        await writeWorkspace('', { action: 'create', note })
        imported++
      } catch { failed++ }
    }
    setBusy(false)
    setStatus('Imported ' + imported + (failed ? '. Could not import ' + failed + ' file(s). Check for duplicate titles or file size limits.' : ' Markdown notes.'))
  }

  async function upload(file: File | undefined) {
    if (!detail || !file) return
    const itemId = detail.note.id
    const form = new FormData()
    form.set('itemId', itemId)
    form.set('file', file)
    setBusy(true)
    try {
      const { file: saved } = await readWorkspace<{ file: NoteDetail['files'][number] }>('/files', { method: 'POST', body: form })
      setDetail(value => value?.note.id === itemId ? { ...value, files: [...value.files, saved] } : value)
    } catch (error) { setStatus(message(error, 'Could not upload the attachment.')) }
    finally { setBusy(false) }
  }

  async function removeFile(id: string) {
    if (!window.confirm('Permanently remove this attachment?')) return
    setBusy(true)
    try {
      await writeWorkspace('/files', { id }, 'DELETE')
      setDetail(value => value ? { ...value, files: value.files.filter(file => file.id !== id) } : value)
    } catch (error) { setStatus(message(error, 'Could not remove the attachment.')) }
    finally { setBusy(false) }
  }

  async function connect(event: React.FormEvent) {
    event.preventDefault()
    if (!detail || !await save()) return
    setBusy(true)
    try {
      await writeWorkspace('', { action: 'connect', source: detail.note.id, target, relation, sourceNote })
      const next = await readWorkspace<NoteDetail>('/item?id=' + detail.note.id)
      setDetail(next)
      setSourceNote('')
    } catch (error) { setStatus(message(error, 'Could not save the relationship.')) }
    finally { setBusy(false) }
  }

  async function removeEdge(id: string) {
    if (!detail) return
    try {
      await writeWorkspace('', { action: 'disconnect', id })
      const next = await readWorkspace<NoteDetail>('/item?id=' + detail.note.id)
      setDetail(value => value?.note.id === next.note.id ? next : value)
    } catch (error) { setStatus(message(error, 'Could not remove the relationship.')) }
  }

  async function loadMore() {
    if (!index?.more || !listPath || busy) return
    setBusy(true)
    try {
      const next = await readWorkspace<WorkspaceIndex>(listPath + '&offset=' + index.items.length)
      setIndex(value => value ? { ...next, items: [...new Map([...value.items, ...next.items].map(item => [item.id, item])).values()] } : next)
    } catch (error) { setStatus(message(error, 'Could not load more notes.')) }
    finally { setBusy(false) }
  }

  function insertText(before: string, after = '', fallback = '') {
    if (!draft) return
    const start = editor.current?.selectionStart ?? draft.body.length
    const end = editor.current?.selectionEnd ?? start
    const selected = draft.body.slice(start, end) || fallback
    edit('body', draft.body.slice(0, start) + before + selected + after + draft.body.slice(end))
    setPreview(false)
    requestAnimationFrame(() => {
      editor.current?.focus()
      editor.current?.setSelectionRange(start + before.length, start + before.length + selected.length)
    })
  }

  const candidates = (linkQuery.trim() ? linkResults : index?.items ?? []).filter(item => item.id !== detail?.note.id && item.state !== 'archived')
  const titleOf = (id: string) => detail?.related.find(item => item.id === id)?.title ?? 'Linked item'
  if (!view) return null

  const activeFacet = facet ? facetKey(facet.type, facet.value) : ''
  return <section className="knowledge-dock" aria-label={transferView ? 'Import and export' : library ? 'Knowledge Domains' : 'Notes'}>
    <div className="knowledge-head">
      <h2>{transferView ? 'Import & export' : library ? 'Knowledge Domains' : 'Notes'}</h2>
      {ready && !transferView && <button type="button" className="primary-button" onClick={() => createPrompt('note')}><Plus size={16}/> New note</button>}
    </div>
      {status && <p className="knowledge-status" role="status">{status}</p>}
      {!index && <p role="status">Opening your workspace…</p>}
      {accessError && <section className="panel workspace-surface">
        <p role="alert">{accessError.text}</p>
        {accessError.status === 401 ? <button type="button" className="primary-button" onClick={onSignIn}>Sign in to VISIONS</button>
        : <button className="secondary-button" type="button" onClick={() => setRetry(value => value + 1)}>Try again</button>}
      </section>}
      {index && !ready && !accessError && <section className="panel workspace-surface">
        <h3>Private workspace</h3><p>Create a workspace to save your notes and see them in the VISIONS network.</p>
        <button type="button" className="primary-button" onClick={() => void createWorkspace()} disabled={busy}>Create private workspace</button>
      </section>}
      {ready && transferView && <section className="panel workspace-surface knowledge-transfer">
        <h3>Markdown and JSON</h3>
        <label>Import Markdown files<input type="file" multiple accept=".md,text/markdown" disabled={busy}
          onChange={event => { void importNotes(event.target.files); event.target.value = '' }}/></label>
        <label>Import a Markdown folder<input type="file" disabled={busy} multiple ref={field => field?.setAttribute('webkitdirectory', '')}
          onChange={event => { void importNotes(event.target.files, true); event.target.value = '' }}/></label>
        <p>Markdown links are resolved when their target notes are imported. Folder imports keep nested Markdown paths.</p>
        <a className="secondary-button" href="/api/cognitive/export" download>Export workspace JSON</a>
      </section>}
      {ready && library && <div className="knowledge-facets">
        <button type="button" className="secondary-button" aria-pressed={!facet} onClick={() => onFacet()}>All captures</button>
        {facets.map(category => {
          const key = facetKey(category.type, category.value)
          return <button type="button" key={key} className="secondary-button" aria-pressed={activeFacet === key} onClick={() => onFacet(category)}>
            <i aria-hidden="true" style={{ background: facetColor(category) }}/>
            {facetLabel(category)} <small>{category.count}</small>
          </button>
        })}
        {facetError && <p role="alert">{facetError} <button type="button" className="knowledge-inline" onClick={() => setRetry(value => value + 1)}>Try again</button></p>}
      </div>}
      {ready && !transferView && <div className="knowledge-columns">
        <section className="panel knowledge-index" aria-label="Workspace files">
          <div className="knowledge-filters">
            <label>Search captures<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search titles and contents" maxLength={180}/></label>
            {!library && <details className="knowledge-list-filters"><summary>Filters</summary>
              <label>Type<select value={kind} onChange={event => setKind(event.target.value as Kind | '')}>
                <option value="">All types</option>{itemKinds.map(value => <option key={value} value={value}>{kindNames[value]}</option>)}
              </select></label>
              <label>Status<select value={captureState} onChange={event => setCaptureState(event.target.value)}>
                <option value="">Current captures</option><option value="inbox">Inbox</option><option value="archived">Archive</option>
              </select></label>
              <label>Folder<select value={folder} onChange={event => setFolder(event.target.value)}>
                <option value="">All folders</option>{index?.folders.map(item => <option key={item.id} value={item.id}>{item.path}</option>)}
              </select></label>
              <label>Tag<input value={tag} onChange={event => setTag(event.target.value)} placeholder="Filter by tag" maxLength={48}/></label>
              <button type="button" className="secondary-button" onClick={() => createPrompt('folder')}>New folder</button>
            </details>}
          </div>
          {!index?.items.length && <p className="knowledge-status muted">{library && facet ? `No captures in ${facetLabel(facet)}.` : 'No items in this view.'}</p>}
          {index?.items.map(item => <button type="button" key={item.id} className={'knowledge-row' + (detail?.note.id === item.id ? ' selected' : '')} onClick={() => void openNote(item.id)}>
            <span>{item.title}</span><small>{item.pinned ? 'Pinned · ' : ''}{kindNames[item.kind]}</small><ChevronRight size={13}/>
          </button>)}
          {index?.more && <button type="button" className="secondary-button" disabled={busy} onClick={() => void loadMore()}>Load more</button>}
        </section>
        {draft && detail && <>
          <section className="panel knowledge-editor" aria-label="Note editor">
            <div className="knowledge-editor-bar">
              <div>
                <button type="button" className="secondary-button" aria-pressed={!preview} onClick={() => setPreview(false)}>Write</button>
                <button type="button" className="secondary-button" aria-pressed={preview} onClick={() => setPreview(true)}>Preview</button>
              </div>
              <div className="knowledge-format" aria-label="Markdown formatting">
                <button type="button" className="knowledge-inline" aria-label="Bold" disabled={saving} onClick={() => insertText('**', '**', 'text')}>B</button>
                <button type="button" className="knowledge-inline" aria-label="Heading" disabled={saving} onClick={() => insertText('\n## ', '\n', 'Heading')}>H₂</button>
                <button type="button" className="knowledge-inline" aria-label="Checklist" disabled={saving} onClick={() => insertText('\n- [ ] ', '\n', 'Item')}>☐</button>
                <button type="button" className="knowledge-inline" aria-label="Code block" disabled={saving} onClick={() => insertText('\n```\n', '\n```\n', 'code')}>{'</>'}</button>
              </div>
            </div>
            <input aria-label="Note title" className="knowledge-title" value={draft.title} maxLength={160} disabled={saving}
              onChange={event => edit('title', event.target.value)}/>
            <div className="knowledge-editor-tags">
              <DomainTags value={draft.domainTags} onChange={value => edit('domainTags', value)} disabled={saving}/>
            </div>
            {preview ? <NotePreview markdown={draft.body} cards={[detail.note, ...detail.related]} names={detail.names} onOpen={id => void openNote(id)}/>
              : <textarea ref={editor} className="knowledge-body" aria-label="Markdown body" placeholder="Write in Markdown. Link another note with [[Note Name]]."
                value={draft.body} maxLength={noteLimit} disabled={saving} onChange={event => edit('body', event.target.value)}/>}
            <div className="knowledge-editor-bar knowledge-editor-footer">
              <small role={saveError ? 'alert' : 'status'}>{saveError || (saving ? 'Saving…' : dirty ? 'Changes waiting to save' : 'Saved · version ' + detail.note.revision)}</small>
              <button type="button" className="secondary-button" disabled={!dirty || saving} onClick={() => void save()}>Save now</button>
              <button type="button" className="secondary-button" onClick={() => downloadMarkdown(draft.title, draft.body)}>Export Markdown</button>
            </div>
          </section>
          <aside className="knowledge-context" aria-label="Note context">
            <section className="panel workspace-surface">
              <h2>Properties</h2>
              <label>Kind<select value={draft.kind} disabled={saving} onChange={event => edit('kind', event.target.value as Kind)}>{itemKinds.map(kind => <option key={kind} value={kind}>{kindNames[kind]}</option>)}</select></label>
              <label>Folder<select value={draft.folder_id ?? ''} disabled={saving} onChange={event => edit('folder_id', event.target.value || null)}>
                <option value="">No folder</option>{index?.folders.map(item => <option key={item.id} value={item.id}>{item.path}</option>)}
              </select></label>
              <label>Custom tags<input value={draft.tagsInput} disabled={saving} onChange={event => edit('tagsInput', event.target.value)} placeholder="Comma-separated"/></label>
              <label>Aliases<input value={draft.aliasesInput} disabled={saving} onChange={event => edit('aliasesInput', event.target.value)} placeholder="Comma-separated"/></label>
              <label>Domain<input list="knowledge-domains" value={draft.domain} maxLength={80} disabled={saving} onChange={event => edit('domain', event.target.value)}/></label>
              <datalist id="knowledge-domains">{knowledgeDomains.map(domain => <option value={domain.name} key={domain.id}/>)}</datalist>
              <label className="knowledge-pin"><input type="checkbox" checked={draft.pinned} disabled={saving} onChange={event => edit('pinned', event.target.checked)}/> Pin note</label>
              {draft.kind === 'resource' && <>
                {([['sourceUrl','Source URL'],['creator','Author or creator'],['locator','Page or section']] as const).map(([key, label]) => <label key={key}>{label}
                  <input value={String(draft.metadata[key] ?? '')} maxLength={1000} disabled={saving}
                    onChange={event => edit('metadata', { ...draft.metadata, [key]: event.target.value })}/></label>)}
              </>}
              <details><summary>Custom properties</summary>
                <label>Metadata JSON<textarea rows={4} value={properties ?? JSON.stringify(draft.metadata, null, 2)}
                  disabled={saving} onChange={event => setProperties(event.target.value)}/></label>
                <button type="button" className="secondary-button" disabled={saving || properties === null} onClick={() => {
                  try {
                    const metadata: unknown = JSON.parse(properties ?? '{}')
                    if (!metadata || Array.isArray(metadata) || typeof metadata !== 'object') throw new Error()
                    edit('metadata', metadata as Record<string, unknown>)
                    setProperties(null)
                  } catch { setStatus('Enter a JSON object to apply custom properties.') }
                }}>Apply properties</button>
              </details>
              <div className="knowledge-actions">
                <button type="button" className="secondary-button" disabled={saving} onClick={() => createPrompt('duplicate')}>Duplicate</button>
                {!draft.body.trim() && <button type="button" className="secondary-button" disabled={saving} onClick={() => edit('body',
                  draft.kind === 'journal' ? '## What happened?\n\n## What did I learn?\n\n## What will I revisit?' : '## Notes\n\n## References\n\n## Follow-up')}>Insert template</button>}
                <button type="button" className="secondary-button" disabled={saving} onClick={() => edit('state', draft.state === 'active' ? 'archived' : 'active')}>
                  {draft.state === 'inbox' ? 'File note' : draft.state === 'archived' ? 'Restore note' : 'Archive note'}
                </button>
                {detail.note.state === 'archived' && <button type="button" className="secondary-button" disabled={busy || dirty} onClick={() => createPrompt('delete')}>Delete</button>}
              </div>
            </section>
            <section className="panel workspace-surface">
              <h2>Connections</h2>
              <h3>Backlinks</h3>
              {detail.edges.filter(edge => edge.target_id === detail.note.id).map((edge, i) => <button type="button" className="knowledge-inline" key={edge.source_id + i}
                onClick={() => void openNote(edge.source_id)}>{titleOf(edge.source_id)} <small>{edge.relation}</small></button>)}
              {!detail.edges.some(edge => edge.target_id === detail.note.id) && <p className="muted">No backlinks yet.</p>}
              <h3>Outgoing links</h3>
              {detail.edges.filter(edge => edge.source_id === detail.note.id).map((edge, i) => <div className="knowledge-link-row" key={edge.target_id + i}>
                <button className="knowledge-inline" type="button" onClick={() => void openNote(edge.target_id)}>{titleOf(edge.target_id)} <small>{edge.relation}</small></button>
                {edge.id && <button type="button" className="knowledge-inline" aria-label={'Remove connection to ' + titleOf(edge.target_id)} onClick={() => void removeEdge(edge.id!)}>×</button>}
              </div>)}
              {detail.unresolved.map(name => <p className="muted" key={name}>Unresolved: {name}</p>)}
              <form className="knowledge-link-form" onSubmit={connect}>
                <label>Find any note<input type="search" value={linkQuery} maxLength={180} onChange={event => { setLinkQuery(event.target.value); setTarget('') }} placeholder="Search across your workspace"/></label>
                <label>Link to<select value={target} onChange={event => setTarget(event.target.value)} required>
                  <option value="">Select a note</option>{candidates.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                </select></label>
                <button type="button" className="secondary-button" disabled={!target || saving} onClick={() => {
                  const name = candidates.find(item => item.id === target)?.title
                  if (name) insertText('[[' + name + ']]')
                }}>Insert wiki link</button>
                <label>Relationship<select value={relation} onChange={event => setRelation(event.target.value)}>{relations.map(value => <option key={value}>{value}</option>)}</select></label>
                <label>Source or context<input value={sourceNote} maxLength={1000} onChange={event => setSourceNote(event.target.value)}/></label>
                <button type="submit" className="secondary-button" disabled={!target || busy}>Add relationship</button>
              </form>
            </section>
            <section className="panel workspace-surface">
              <h2>Attachments</h2>
              <label>Upload file (up to 3.5 MB)<input type="file" accept={fileTypes.join(',')} disabled={busy} onChange={event => { void upload(event.target.files?.[0]); event.target.value = '' }}/></label>
              {detail.files.map(file => <div className="knowledge-link-row" key={file.id}>
                <a href={'/api/cognitive/files?id=' + file.id}>{file.filename}</a>
                <button className="knowledge-inline" type="button" disabled={busy} onClick={() => void removeFile(file.id)}>Remove</button>
              </div>)}
            </section>
            <section className="panel workspace-surface">
              <h2>Version history</h2>
              {detail.versions.map(version => <div key={version.revision} className="knowledge-link-row">
                <span>Version {version.revision}</span>
                <button className="knowledge-inline" type="button" disabled={version.revision === detail.note.revision || saving} onClick={() => void restore(version.revision)}>Restore</button>
              </div>)}
            </section>
          </aside>
        </>}
      </div>}
    {showCreate && <Dialog title={showCreate === 'folder' ? 'Create a folder' : showCreate === 'delete' ? 'Delete archived note' : showCreate === 'duplicate' ? 'Duplicate note' : 'Create a note'}
      onClose={() => setShowCreate(null)}>
      <form className="personal-form" onSubmit={create}>
        {showCreate === 'delete' ? <p>Permanently delete this note, its versions, and its relationships?</p>
          : <label>{showCreate === 'folder' ? 'Folder path' : 'Title'}<input data-dialog-focus value={newTitle} onChange={event => setNewTitle(event.target.value)}
            placeholder={showCreate === 'folder' ? 'Research / Reading' : 'Untitled'} maxLength={showCreate === 'folder' ? 250 : 160} required/></label>}
        {showCreate === 'note' && <label>Capture type<select value={newKind} onChange={event => setNewKind(event.target.value as Kind)}>
          {itemKinds.map(value => <option key={value} value={value}>{kindNames[value]}</option>)}
        </select></label>}
        {showCreate === 'note' && <DomainTags value={newDomainTags} onChange={setNewDomainTags} disabled={busy}/>}
        {status && <p role="alert">{status}</p>}
        <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Working…' : showCreate === 'delete' ? 'Permanently delete' : 'Create'}</button>
      </form>
    </Dialog>}
  </section>
}
