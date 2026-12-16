import assert from 'node:assert/strict'
import { after, afterEach, beforeEach, mock, test } from 'node:test'
import { JSDOM } from 'jsdom'
import { renderToStaticMarkup } from 'react-dom/server'
import { coreFields, domains, fields, fieldsById, movements } from '../lib/examination'
import { captureFacets, emptyNote, type Edge, type Note } from '../lib/cognitive'
import { aurora, readCustomColors } from '../lib/appearance'
import { buildIntelligenceGraph } from '../components/intelligence-graph'
import { NeuralNetwork } from '../components/neural-network'
import { NotePreview } from '../components/knowledge/note-preview'
import { knowledgeDomains } from '../lib/knowledge-domains'
import { courseMaterials, learnerCourseMaterials } from '../lib/course'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'https://nexus.test' })
const { window } = dom
Object.assign(globalThis, {
  window,
  self: window,
  document: window.document,
  localStorage: window.localStorage,
  HTMLElement: window.HTMLElement,
  FormData: window.FormData,
  Event: window.Event,
  HashChangeEvent: window.HashChangeEvent,
})

Object.defineProperties(window, {
  matchMedia: { value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) },
  scrollTo: { value: () => {} },
})
// The browser scene is separate from the controls exercised by these DOM tests.
window.HTMLCanvasElement.prototype.getContext = () => null
window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true }
window.HTMLDialogElement.prototype.close ??= function () { this.open = false }

const { cleanup, fireEvent, render, screen, within, waitFor, act } = await import('@testing-library/react')
const { Nexus } = await import('../components/nexus')
const { completedVisionsExample } = await import('../components/knowledge/visions-test-graph')

type Fetch = (path: string, init?: RequestInit) => Promise<Response>
const device: Fetch = async path => Response.json(path === '/api/framework' ? { mode: 'device' } : { error: 'Sign in to read the course in VISIONS.' }, { status: path === '/api/framework' ? 200 : 401 })
const deviceKey = 'visions.examination.v1'
const vision = domains[0].vision
const bodySystem = domains[1].rule[3]
const bodyExpansion = 'EX-BODY-SYS-1'
const prompt = (id: string) => fieldsById.get(id)!.prompt

beforeEach(() => { mock.method(globalThis, 'fetch', device) })

afterEach(() => {
  cleanup()
  mock.restoreAll()
  window.localStorage.clear()
  window.history.replaceState(null, '', '/')
})
after(() => window.close())

function mockFetch(implementation: Fetch) {
  const fetchMock = globalThis.fetch as unknown as { mock: { mockImplementation(impl: Fetch): void } }
  fetchMock.mock.mockImplementation(implementation)
}

function navigate(name: string) {
  const dock=within(screen.getByRole('navigation',{name:'Main navigation'}))
  if(name==='Dashboard'||name==='Knowledge Base'||name==='Artifact Studio'){
    fireEvent.click(dock.getByRole('link',{name:name==='Dashboard'?'Nexus':name}))
    return
  }
  fireEvent.click(dock.getByRole('link',{name:'Knowledge Base'}))
  const link=screen.getByRole('link',{name:new RegExp('^'+name)})
  window.history.pushState(null,'',link.getAttribute('href')!)
  act(()=>window.dispatchEvent(new window.HashChangeEvent('hashchange')))
}

test('the test graph covers each framework prompt and connects course reflections to all three domains', () => {
  const { data, notes } = completedVisionsExample
  const ids = new Set(data.nodes.map(node => node.id))
  assert.equal(ids.size, data.nodes.length)
  assert.ok(data.edges.every(edge => ids.has(edge.source_id) && ids.has(edge.target_id)))
  for (const { name } of domains) {
    const key = name.toLowerCase()
    for (const movement of movements) {
      const answers = notes[`${key}:${movement.code}`]
      const prompts = fields.filter(field => field.domain === name && field.movement === movement.code && field.type !== 'expansion')
      assert.deepEqual(answers.map(answer => answer.label), prompts.map(field => field.prompt))
      assert.ok(answers.every(answer => answer.text?.trim()))
    }
    assert.ok(data.edges.some(edge => edge.source_id === `${key}:worksheet` && edge.target_id === 'course'))
    assert.ok(data.edges.some(edge => edge.source_id === `${key}:practice` && edge.target_id === `${key}:worksheet`))
  }
})

test('projects only active captures and their saved relationships around the three extensions', () => {
  const note = { ...emptyNote('An idea'), id: 'note', revision: 1, updated_at: '', created_at: '', domain: 'Philosophy', tags: ['theology'] }
  const journal: Note = { ...note, id: 'journal', title: 'A reflection', kind: 'journal' }
  const archive: Note = { ...note, id: 'archive', state: 'archived' }
  const edge: Edge = { id: null, source_id: 'note', target_id: 'journal', relation: 'LINKS_TO', origin: 'wiki', source_note: '', verification: '', created_at: '' }
  const graph = buildIntelligenceGraph({ nodes: [note, journal, archive], edges: [edge, { ...edge, target_id: 'archive' }] }, { [vision]: 'Write.' }, false)
  assert.equal(graph.nodes.find(node => node.id === 'extension:Mind')?.count, 1)
  assert.deepEqual(graph.nodes.filter(node => node.kind === 'capture').map(node => node.capture?.id), ['note', 'journal'])
  assert.ok(graph.edges.some(link => link.from === 'tag:theology' && link.to === 'capture:note' && link.kind === 'membership'))
  assert.ok(graph.edges.some(link => link.from === 'catalog:theology-spirituality' && link.to === 'capture:note' && link.kind === 'membership'))
  assert.ok(graph.edges.some(link => link.from === 'catalog:philosophy' && link.to === 'capture:note' && link.kind === 'membership'))
  assert.deepEqual(graph.edges.filter(link => link.kind === 'authored'), [{ from: 'capture:note', to: 'capture:journal', kind: 'authored' }])
  const reachable = new Set(['core'])
  for (let index = 0; index < graph.nodes.length; index++) {
    for (const edge of graph.edges) {
      if (reachable.has(edge.from)) reachable.add(edge.to)
      if (reachable.has(edge.to)) reachable.add(edge.from)
    }
  }
  assert.equal(reachable.size, graph.nodes.length)
  assert.ok(knowledgeDomains.every(domain => graph.edges.some(edge => edge.kind === 'taxonomy' && edge.from.startsWith('extension:') && edge.to === 'catalog:' + domain.id)))
})

test('renders identical initial node styles when trig coordinates differ at floating-point precision', () => {
  const graph = buildIntelligenceGraph({ nodes: [], edges: [] }, {}, false)
  const adjusted = { ...graph, nodes: graph.nodes.map(node => node.id === 'catalog:business-income'
    ? { ...node, x: node.x + Number.EPSILON, y: node.y - Number.EPSILON } : node) }
  function style(snapshot: typeof graph) {
    const markup = renderToStaticMarkup(<NeuralNetwork graph={snapshot} onSelect={() => {}} reduced={false} lite={false}/>)
    const node = [...JSDOM.fragment(markup).querySelectorAll('button')].find(button => button.getAttribute('aria-label') === 'Business & Creative Income')
    return node?.getAttribute('style')
  }
  const serverStyle = style(graph)
  assert.ok(serverStyle)
  assert.equal(style(adjusted), serverStyle)
})

test('applies and persists theme choices and custom colors alongside display preferences', () => {
  assert.equal(aurora.gradient, 'linear-gradient(135deg, #00F5D4 0%, #7B2CBF 50%, #FF007F 100%)')
  assert.deepEqual(readCustomColors(['#123456', 'invalid', '#789abc']), aurora.colors)
  const key = 'visions.nexus.v1'
  window.localStorage.setItem(key, JSON.stringify({ preferences: { reduced: true, lite: true } }))
  const mounted = render(<Nexus/>)
  fireEvent.click(screen.getByRole('link', { name: 'Account and settings' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Noir' }))
  assert.equal(mounted.container.querySelector('.app-shell')?.getAttribute('data-theme'), 'noir')
  fireEvent.click(screen.getByRole('radio', { name: 'Custom' }))
  fireEvent.change(screen.getByLabelText(/Start/), { target: { value: '#123456' } })
  const saved = JSON.parse(window.localStorage.getItem(key)!).preferences
  assert.deepEqual(saved, { reduced: true, lite: true, theme: 'custom', customColors: ['#123456', '#7B2CBF', '#FF007F'] })
  mounted.unmount()
  const reopened = render(<Nexus/>)
  const shell = reopened.container.querySelector<HTMLElement>('.app-shell')
  assert.equal(shell?.getAttribute('data-theme'), 'custom')
  assert.equal(shell?.style.getPropertyValue('--theme-a'), '#123456')
  assert.ok(shell?.classList.contains('reduced-motion'))
})

test('keeps the centered core and opens the first unanswered short-path question', async () => {
  window.localStorage.setItem(deviceKey, JSON.stringify({ [vision]: 'Protect the morning for writing.' }))
  render(<Nexus/>)
  assert.ok(screen.getByRole('textbox',{name:'Message Nexus'}))
  assert.equal(screen.queryByRole('complementary',{name:'Domain summaries'}),null)
  await act(async()=>{await Promise.resolve()})
  window.history.pushState(null,'','#dashboard/network')
  act(()=>window.dispatchEvent(new window.HashChangeEvent('hashchange')))
  const network = within(screen.getByRole('region', { name: 'VISIONS orbital knowledge graph' }))
  assert.deepEqual(network.getAllByRole('button').filter(button => button.classList.contains('intelligence-node')).map(button => button.getAttribute('aria-label')),
    ['VISIONS Core', 'Mind extension', 'Body extension', 'Soul extension', ...knowledgeDomains.map(domain => domain.name), 'Artifact Agent', 'Writing', 'Design', 'Music'])
  assert.deepEqual(within(screen.getByRole('navigation')).getAllByRole('link').map(link => link.textContent?.trim()),
    ['Nexus','Knowledge Base','Artifact Studio'])
  await waitFor(()=>assert.equal(screen.getByRole('progressbar',{name:'Vision'}).getAttribute('aria-valuenow'),'1'))
  assert.equal(screen.getByRole('progressbar', { name: 'VISIONS' }).getAttribute('aria-valuenow'), '1')
  assert.equal(screen.getByRole('progressbar', { name: 'Expansion' }).getAttribute('aria-valuemax'), '63')
  fireEvent.click(network.getByRole('button', { name: 'VISIONS Core' }))
  assert.ok(screen.getByRole('textbox',{name:'Message Nexus'}))
  fireEvent.click(screen.getByRole('button',{name:'Open framework'}))
  await waitFor(() => assert.equal(document.activeElement?.id, coreFields[1].id))
  assert.equal(screen.getAllByRole('textbox').length, 21)
})

test('full and short views retain values and the matching expansion updates without re-entry', async () => {
  const view = render(<Nexus/>)
  navigate('Framework')
  await waitFor(() => assert.equal((document.getElementById(bodySystem) as HTMLTextAreaElement).disabled, false))
  fireEvent.click(screen.getByRole('button', { name: 'Full (63)' }))
  assert.equal(screen.getAllByRole('textbox').length, 69)
  const extra = 'V-BODY-2'
  fireEvent.change(screen.getByRole('textbox', { name: prompt(extra) }), { target: { value: 'Keep the first hour clear.' } })
  fireEvent.change(screen.getByRole('textbox', { name: prompt(bodySystem) }), { target: { value: 'Walk, eat, and read.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Core (21)' }))
  assert.equal(screen.queryByRole('textbox', { name: prompt(extra) }), null)
  fireEvent.click(screen.getByRole('button', { name: 'Save answers' }))
  await screen.findByText('Answers saved.')
  assert.equal(JSON.parse(window.localStorage.getItem(deviceKey)!)[extra], 'Keep the first hour clear.')
  navigate('Framework')
  fireEvent.change(screen.getByRole('textbox', { name: prompt(bodySystem) }), { target: { value: 'Read, walk, and eat.' } })
  window.history.pushState(null, '', '#expansions/body')
  act(() => window.dispatchEvent(new window.HashChangeEvent('hashchange')))
  const projection = view.container.querySelector('[data-field="' + bodyExpansion + '"]')
  assert.match(projection?.textContent ?? '', /Read, walk, and eat/)
  assert.equal(projection?.querySelector('textarea'), null)
  fireEvent.change(screen.getByRole('textbox', { name: prompt('EX-BODY-SYS-5') }), { target: { value: 'A quiet hour outdoors.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save answers' }))
  await screen.findByText('Answers saved.')
  const saved = JSON.parse(window.localStorage.getItem(deviceKey)!)
  assert.equal(saved[bodyExpansion], undefined)
  assert.equal(saved['EX-BODY-SYS-5'], 'A quiet hour outdoors.')
  assert.equal(saved[bodySystem], 'Read, walk, and eat.')
  view.unmount()
  window.history.replaceState(null, '', '#framework')
  render(<Nexus/>)
  await waitFor(() => assert.equal((document.getElementById(bodySystem) as HTMLTextAreaElement).value, 'Read, walk, and eat.'))
})

test('redirects legacy links to their domain without reviving a parallel framework', async () => {
  window.history.replaceState(null, '', '#lifestyle')
  render(<Nexus/>)
  for (const [old, current] of [['lifestyle', 'Body'], ['business', 'Mind'], ['relationships', 'Soul']]) {
    window.history.pushState(null, '', '#' + old)
    act(() => window.dispatchEvent(new window.HashChangeEvent('hashchange')))
    await waitFor(() => assert.equal(window.location.hash, '#' + current.toLowerCase()))
    assert.ok(screen.getByRole('region', { name: current + ' summary' }))
  }
})

test('keeps the roadmap locked until the core is complete and quotes next actions with gaps', async () => {
  const firstActions = {
    [domains[0].next_action]: 'Write a title.\nDraft an outline.',
    [domains[1].next_action]: '\nWalk somewhere quiet.',
  }
  window.history.replaceState(null, '', '#roadmap')
  const preview = render(<Nexus/>)
  assert.ok(screen.getByRole('heading', { name: 'Complete the core path' }))
  preview.unmount()

  window.localStorage.setItem(deviceKey, JSON.stringify({
    ...Object.fromEntries(coreFields.map(field => [field.id, 'My ' + field.domain + ' answer'])),
    ...firstActions,
  }))
  render(<Nexus/>)
  const next = (await screen.findAllByRole('heading', { name: 'Next action to review' })).map(heading => heading.parentElement!.textContent)
  assert.deepEqual(next, ['Next action to reviewWrite a title.', 'Next action to reviewUnanswered', 'Next action to reviewUnanswered'])
})

test('allows paid learners to continue saving private worksheets through Course', async () => {
  const payloads: unknown[] = []
  const body = learnerCourseMaterials[0].id
  const promptId = 'b'.repeat(24)
  mockFetch(async (path, init) => {
    if (path === '/api/framework') return Response.json({ mode: 'account', answers: {}, revision: 1 })
    if (path === '/api/course') return Response.json({ materials: courseMaterials })
    assert.equal(path, '/api/course/' + body)
    if (init?.method === 'POST') {
      const result = JSON.parse(String(init.body))
      payloads.push(result)
      return Response.json(result)
    }
    return Response.json({ parts: [{ markdown: '## Name a rhythm', prompt: { id: promptId, number: 1 } }], answers: [{ promptId, answer: 'My saved answer.' }] })
  })
  render(<Nexus/>)
  navigate('Course')
  fireEvent.click(await screen.findByRole('button', { name: 'Read ' + learnerCourseMaterials[0].title }))
  const response = await screen.findByRole('textbox', { name: 'Your answer 1' })
  assert.equal((response as HTMLTextAreaElement).value, 'My saved answer.')
  fireEvent.change(response, { target: { value: 'Keep a weekly meal.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save answer' }))
  await screen.findByText('Answer saved in the course.')
  assert.deepEqual(payloads, [{ promptId, answer: 'Keep a weekly meal.' }])
  assert.equal(screen.queryByRole('button', { name: /Apply in VISIONS|Add answer to VISIONS Core/i }), null)
})

test('shows the paid course sign-in and keeps the catalog out of a guest session', async () => {
  render(<Nexus/>)
  navigate('Course')
  await screen.findByText('Sign in to read the course in VISIONS.')
  assert.equal(screen.queryByRole('heading', { name: 'Lessons' }), null)
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  assert.ok(screen.getByRole('textbox', { name: 'Email' }))
})

test('keeps ratings and barred terms out of the free UI', async () => {
  const view = render(<Nexus/>)
  function check() {
    assert.doesNotMatch(view.container.textContent ?? '', /\b(theosis|nepsis|ascesis|orthodox|saint|prayer)\b|—|relationship condition/i)
  }
  check()
  for (const page of ['Framework', 'Roadmap', 'Expansions']) {
    navigate(page)
    assert.equal(document.querySelectorAll('.network-frame').length, 0)
    check()
  }
  for (const domain of domains) {
    window.history.pushState(null, '', '#expansions/' + domain.name.toLowerCase())
    act(() => window.dispatchEvent(new window.HashChangeEvent('hashchange')))
    check()
    assert.equal(view.container.querySelectorAll('input[type=number],input[type=range]').length, 0)
  }
})

test('creates a private Second Brain workspace and autosaves freeform Markdown', async () => {
  const { KnowledgeWorkspace } = await import('../components/knowledge/workspace')
  const workspace = '23456789-1234-1234-1234-123456789010'
  const noteId = '23456789-1234-1234-1234-123456789011'
  let created = false
  let note: Record<string, unknown> | undefined
  const writes: number[] = []
  mockFetch(async (path, init) => {
    if (init?.method === 'POST') {
      const input = JSON.parse(String(init.body))
      if (path === '/api/cognitive' && input.action === 'workspace') {
        created = true
        return Response.json({ workspace })
      }
      if (path === '/api/cognitive' && input.action === 'create') {
        note = { ...input.note, id: noteId, revision: 1 }
        return Response.json({ note })
      }
      if (path === '/api/cognitive/item' && input.action === 'save') {
        assert.equal(input.id, noteId)
        writes.push(input.revision)
        note = { ...input.note, id: noteId, revision: input.revision + 1 }
        return Response.json({ note })
      }
    }
    if (path.startsWith('/api/cognitive/item')) {
      return Response.json({ note, edges: [], related: [], names: [], versions: [], files: [], unresolved: [] })
    }
    return Response.json({ workspace: created ? workspace : null, items: note ? [note] : [], folders: [], more: false })
  })
  render(<KnowledgeWorkspace/>)
  fireEvent.click(await screen.findByRole('button', { name: 'Create private workspace' }))
  fireEvent.click(await screen.findByRole('button', { name: 'New note' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Create a note' }))
  fireEvent.change(dialog.getByRole('textbox', { name: 'Title' }), { target: { value: 'Working ideas' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Create' }))
  const body = await screen.findByRole('textbox', { name: 'Markdown body' })
  fireEvent.change(body, { target: { value: '# Draft\n\nAn idea about human agency.' } })
  await screen.findByText('Saved · version 2', {}, { timeout: 3200 })
  assert.equal(note?.body, '# Draft\n\nAn idea about human agency.')
  assert.deepEqual(writes, [1])
  fireEvent.click(screen.getByRole('button', { name: 'Preview' }))
  assert.ok(screen.getByRole('heading', { name: 'Draft' }))
})

test('saves multiple note domains and opens their library filters in the same network', async () => {
  const noteId = '23456789-1234-1234-1234-123456789011'
  let note: Note = { ...emptyNote('Attention journal', 'An evening reflection.', 'journal'), id: noteId,
    revision: 1, updated_at: '2026-12-05T00:00:00.000Z', created_at: '2026-12-05T00:00:00.000Z', domain: 'Philosophy', tags: ['attention'] }
  const calls: string[] = []
  mockFetch(async (path, init) => {
    calls.push(path)
    if (path === '/api/framework') return Response.json({ mode: 'account', revision: 1, answers: {} })
    if (path === '/api/cognitive?view=graph') return Response.json({ nodes: [note], edges: [] })
    if (path === '/api/cognitive?view=facets') return Response.json({ facets: captureFacets([note]) })
    if (path.startsWith('/api/cognitive/item')) {
      if (init?.method === 'POST') {
        note = { ...note, ...JSON.parse(String(init.body)).note, revision: note.revision + 1 }
        return Response.json({ note })
      }
      return Response.json({ note, edges: [], related: [], names: [], versions: [], files: [], unresolved: [] })
    }
    return Response.json({ workspace: 'workspace', items: [note], folders: [], more: false })
  })
  render(<Nexus/>)
  await act(async()=>{await Promise.resolve()})
  window.history.pushState(null,'','#dashboard/network')
  act(()=>window.dispatchEvent(new window.HashChangeEvent('hashchange')))
  let network = screen.getByRole('region', { name: 'VISIONS orbital knowledge graph' })
  fireEvent.click(await within(network).findByRole('button', { name: 'Attention journal' }))
  const notes = await screen.findByRole('region', { name: 'Notes' })
  network = screen.getByRole('region', { name: 'VISIONS orbital knowledge graph' })
  const editor = await within(notes).findByRole('textbox', { name: 'Note title' })
  fireEvent.change(editor, { target: { value: 'Revised attention journal' } })
  fireEvent.click(within(notes).getByText('Tag knowledge domains'))
  fireEvent.click(within(notes).getByRole('checkbox', { name: 'The Sublime' }))
  fireEvent.click(within(notes).getByRole('checkbox', { name: 'Creativity & Art' }))
  fireEvent.click(within(notes).getByRole('button', { name: 'Save now' }))
  await within(network).findByRole('button', { name: 'Revised attention journal' })
  assert.deepEqual(note.tags, ['attention', 'domain:sublime', 'domain:creativity-art'])
  fireEvent.click(within(network).getByRole('button', { name: 'The Sublime' }))
  const library = await screen.findByRole('region', { name: 'Knowledge Domains' })
  await waitFor(() => assert.equal(within(library).getByRole('button', { name: 'The Sublime 1' }).getAttribute('aria-pressed'), 'true'))
  await waitFor(() => assert.ok(calls.includes('/api/cognitive?catalog=sublime')))
  fireEvent.click(within(network).getByRole('button', { name: 'Creativity & Art' }))
  await waitFor(() => assert.ok(calls.includes('/api/cognitive?catalog=creativity-art')))
  fireEvent.click(within(network).getByRole('button', { name: '#attention' }))
  await waitFor(() => assert.equal(within(library).getByRole('button', { name: '#attention 1' }).getAttribute('aria-pressed'), 'true'))
  await waitFor(() => assert.ok(calls.includes('/api/cognitive?tag=attention')))
  assert.equal(screen.getByRole('region', { name: 'VISIONS orbital knowledge graph' }), network)
  assert.equal(screen.queryByLabelText('Import Markdown files'), null)
  fireEvent.click(screen.getByRole('link', { name: 'Account and settings' }))
  assert.ok(await screen.findByLabelText('Import Markdown files'))
  assert.equal(screen.getByRole('region', { name: 'VISIONS orbital knowledge graph' }), network)
})

test('quick capture sends the selected domains to the inbox operation', async () => {
  let captured: unknown
  mockFetch(async (path, init) => {
    if (path === '/api/cognitive') {
      captured = JSON.parse(String(init?.body))
      return Response.json({ note: { id: 'captured' } })
    }
    return Response.json({ mode: 'device' })
  })
  render(<Nexus/>)
  fireEvent.click(screen.getByRole('button', { name: 'Capture' }))
  fireEvent.change(screen.getByRole('textbox', { name: 'What do you want to keep?' }), { target: { value: 'Bring a book to the meeting.' } })
  fireEvent.click(screen.getByText('Tag knowledge domains'))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Philosophy' }))
  fireEvent.click(screen.getByRole('button', { name: 'Save to Inbox' }))
  await screen.findByText('Saved to your Inbox.')
  assert.deepEqual(captured, { action: 'capture', body: 'Bring a book to the meeting.', domainTags: ['philosophy'] })
})


test('course reading uses the shared Nexus without a second setup form',async()=>{
  mockFetch(async path=>{
    if(path==='/api/framework')return Response.json({mode:'account',answers:{},revision:1})
    if(path==='/api/course')return Response.json({materials:courseMaterials})
    if(path==='/api/agent/models')return Response.json({connected:{openai:['gpt-5-mini']}})
    return Response.json({nodes:[],edges:[],messages:[]})
  })
  render(<Nexus/>)
  navigate('Course')
  await screen.findByRole('heading',{name:'Lessons'})
  assert.equal(screen.queryByRole('heading',{name:'Systems'}),null)
  assert.equal(screen.queryByText('Course assistant'),null)
  fireEvent.click(screen.getByRole('button',{name:'Ask Nexus'}))
  assert.ok(await screen.findByLabelText('Message Nexus'))
  assert.ok(screen.getByRole('switch',{name:'VISIONS Context Database'}))
})

test('previews note equations and wiki links together', () => {
  const capture = {
    ...emptyNote('Related note'), id: '12345678-1234-1234-1234-123456789001', updated_at: '2026-12-09T00:00:00Z',
  }
  const result = renderToStaticMarkup(<NotePreview markdown={'The note links [[Related note]] and shows $x^2$.'}
    cards={[capture]} names={[{ item_id: capture.id, name_key: 'related note' }]} onOpen={() => undefined}/>)
  assert.match(result, /class="katex"/)
  assert.match(result, /<button[^>]*>Related note<\/button>/)
})

test('opens Skillset Studio and keeps chapter links out of the framework', async () => {
  render(<Nexus/>)
  navigate('Knowledge Base')
  const books = within(screen.getByRole('region', { name: 'Ebooks' }))
  assert.equal(books.queryByRole('link', { name: /Read your completion bonus/ }), null)
  assert.equal(books.getByRole('link', { name: /The Nexus Manual/ }).getAttribute('href'), '/manual')
  navigate('Artifact Studio')
  const skills = within(screen.getByRole('navigation', { name: 'Studio tools' }))
  assert.equal(skills.getByRole('link',{name:'Lifestyle'}).getAttribute('href'),'#studio/lifestyle')
  assert.equal(skills.getByRole('link',{name:'Relationships'}).getAttribute('href'),'#studio/relationships')
  navigate('Framework')
  assert.equal(screen.queryByRole('link', { name: /chapter/i }), null)
  window.history.pushState(null, '', '#framework/book/ins')
  act(() => window.dispatchEvent(new HashChangeEvent('hashchange')))
  assert.equal(document.querySelector('a[href^="/codex-book"]'), null)
  assert.equal(screen.getByRole('link', { name: 'The Nexus Manual' }).getAttribute('href'), '/manual')
  assert.ok(screen.getByRole('navigation', { name: 'Main navigation' }))
})

test('account email actions omit passwords and preserve the username for autofill', async () => {
  const { AccountAccess } = await import('../components/account-access')
  const requests: unknown[] = []
  mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    requests.push(JSON.parse(String(init.body)))
    return Response.json({ requested: true })
  })
  render(<AccountAccess mode="signed-out"/>)
  const email = screen.getByLabelText('Email')
  assert.equal(email.getAttribute('autocomplete'), 'username')
  assert.equal(screen.getByLabelText('Password').getAttribute('autocomplete'), 'current-password')
  fireEvent.change(email, { target: { value: 'reader@example.org' } })
  fireEvent.click(screen.getByText('Forgot password?'))
  assert.equal(screen.queryByLabelText('Password'), null)
  fireEvent.click(screen.getByText('Send reset link'))
  await screen.findByText(/If the account exists/)
  fireEvent.click(screen.getByText('Back to sign in'))
  fireEvent.click(screen.getByText('Resend confirmation email'))
  fireEvent.click(screen.getByText('Send confirmation link'))
  await screen.findByText(/If confirmation is needed/)
  assert.deepEqual(requests, ['recover', 'resend'].map(action => ({ action, email: 'reader@example.org' })))
})

test('reset errors are actionable and password mismatches stay local', async () => {
  const { AccountAccess } = await import('../components/account-access')
  const { PasswordForm } = await import('../app/auth/password/password-form')
  window.history.replaceState(null, '', '/?auth=reset-error#account')
  const view = render(<AccountAccess mode="signed-out"/>)
  assert.match(screen.getByRole('alert').textContent ?? '', /invalid or expired/)
  assert.equal(window.location.search, '')
  view.unmount()
  render(<PasswordForm email="reader@example.org" userId="example"/>)
  const first = screen.getByLabelText(/^New password/)
  assert.equal(first.getAttribute('autocomplete'), 'new-password')
  fireEvent.change(first, { target: { value: 'example-one-1234' } })
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'example-two-1234' } })
  fireEvent.click(screen.getByText('Save new password'))
  assert.equal(screen.getByRole('alert').textContent, 'Passwords do not match.')
})

test('opens creative tools and the private artifact library together', async () => {
  mock.method(globalThis, 'fetch', async (path: string) => {
    if (path === '/api/framework') return Response.json({ mode: 'account', revision: 1, answers: {} })
    if (path === '/api/business/assets') return Response.json({ assets: [], tier: 'annual' })
    if (path === '/api/studio') return Response.json({ workspace: 'demo', configured: true, annual: true,
      artifacts: [{ id: 'draft', title: 'A saved draft', status: 'draft' }], connected: [] })
    return Response.json({ nodes: [], edges: [] })
  })
  window.history.replaceState(null, '', '#studio')
  render(<Nexus/>)
  assert.ok(await screen.findByRole('group', { name: 'Business tools' }))
  assert.ok(screen.getByRole('button',{name:'Create thumbnail'}))
  assert.ok(screen.getByRole('button',{name:'Create track'}))
  assert.equal(screen.queryByText('Private assets'),null)
  fireEvent.click(screen.getByRole('button',{name:'Full-screen writing'}))
  fireEvent.change(screen.getByLabelText('Full-screen draft'),{target:{value:'A private idea'}})
  fireEvent.click(screen.getByText('Create thumbnail'))
  fireEvent.click(screen.getByText('Back to writing'))
  assert.equal((screen.getByLabelText(/Working draft/) as HTMLTextAreaElement).value,'A private idea')
  window.history.pushState(null,'','#studio/library')
  act(()=>window.dispatchEvent(new window.HashChangeEvent('hashchange')))
  assert.ok(await screen.findByText('A saved draft'))
  assert.ok(screen.getByRole('button', { name: 'Studio provider settings' }))
  assert.equal(screen.queryByRole('link', { name: 'Creative tools' }), null)
})

test('the completion bonus depends on saved core answers and ignores unsaved edits', async () => {
  const answers = Object.fromEntries(coreFields.slice(1).map(field => [field.id, 'Saved']))
  mockFetch(async (path, init) => Response.json(path === '/api/framework'
    ? { mode: 'account', answers, revision: init?.method === 'POST' ? 2 : 1 }
    : { nodes: [], edges: [], items: [] }))
  render(<Nexus/>)
  navigate('Framework')
  const first = await screen.findByRole('textbox', { name: prompt(coreFields[0].id) })
  await waitFor(() => assert.equal(first.hasAttribute('disabled'), false))
  fireEvent.change(first, { target: { value: 'My vision' } })
  assert.equal(document.querySelector('a[href="/codex-book"]'), null)
  fireEvent.click(screen.getByRole('button', { name: 'Save answers' }))
  await waitFor(() => assert.ok(document.querySelector('a[href="/codex-book"]')))
  navigate('Dashboard')
  assert.deepEqual(screen.getAllByRole('progressbar').map(r=>r.getAttribute('aria-valuetext')),['3 of 3','21 of 21','21 of 63'])
  navigate('Knowledge Base')
  assert.ok(screen.getByRole('link', { name: /Read your completion bonus/ }))
})

test('free OS onboarding saves the canonical visions, opens a practical day and excludes paid expansions', async()=>{
  let answers: Record<string,string> = {}
  let day: Record<string,string> = {}
  mockFetch(async (path,init)=>{
    if (path === '/api/framework') {
      if (init?.method==='POST') answers=JSON.parse(String(init.body)).answers
      return Response.json({mode:'account',paid:false,revision:1,answers})
    }
    if (path.startsWith('/api/os')) {
      if (init?.method==='POST') day=JSON.parse(String(init.body)).value
      return Response.json({revision:1,value:day})
    }
    return Response.json({nodes:[],edges:[],items:[]})
  })
  window.history.replaceState(null,'','#begin')
  render(<Nexus/>)
  await screen.findByText('Save my direction')
  screen.getAllByRole('textbox').forEach((box,i)=>fireEvent.change(box,{target:{value:domains[i].name}}))
  fireEvent.click(screen.getByText('Save my direction'))
  await screen.findByText('Open my roadmap')
  assert.deepEqual(Object.keys(answers),domains.map(d=>d.vision))
  assert.deepEqual(screen.getAllByRole('progressbar').map(r=>r.getAttribute('aria-valuetext')),['3 of 3','3 of 21','3 of 63'])
  navigate('Framework')
  for (const d of domains) assert.equal((document.getElementById(d.vision) as HTMLTextAreaElement).value,d.name)
  assert.equal(screen.getAllByRole('textbox').length,21)
  assert.equal(screen.queryByRole('button',{name:'Full (63)'}),null)
  navigate('Roadmap')
  await screen.findByText('Daily roadmap')
  const save=screen.getByRole('button',{name:'Save privately'})
  await waitFor(()=>assert.equal(save.hasAttribute('disabled'),false))
  fireEvent.change(screen.getAllByLabelText('Next step')[1],{target:{value:'Walk to the park'}})
  fireEvent.click(save)
  await screen.findByText('Saved privately.')
  assert.equal(day.Body,'Walk to the park')
  assert.ok(day.Soul && day.Mind)
  navigate('Expansions')
  assert.ok(screen.getByText('Explore annual access'))
  assert.equal(document.querySelectorAll('.expansion-card').length,0)
})

test('writing templates are offered to paid workspaces with independent private drafts',async()=>{
  const {SkillDesk}=await import('../components/os')
  const {guides}=await import('../lib/writing-guides')
  const saved:Record<string,string>={}
  mockFetch(async(path,init)=>{
    if(path==='/api/writing-guides') return Response.json(guides)
    const slot=path.split('=')[1]
    if(init?.method==='POST'){
      const body=JSON.parse(String(init.body))
      saved[body.slot]=body.value.draft
    }
    return Response.json({revision:1,value:{draft:saved[slot]??''}})
  })
  render(<SkillDesk skill="write" paid/>)
  await screen.findByRole('option',{name:'Landing page'})
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'landing'}})
  await screen.findByText('Verifiable proof')
  fireEvent.change(screen.getByLabelText(/Working draft/),{target:{value:'Original page'}})
  const button=screen.getByRole('button',{name:'Save privately'})
  await waitFor(()=>assert.equal(button.hasAttribute('disabled'),false))
  fireEvent.click(button)
  await screen.findByText('Saved privately.')
  assert.equal(saved['draft-landing'],'Original page')
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'thread'}})
  await screen.findByText('Common mistake')
  assert.equal((screen.getByLabelText(/Working draft/) as HTMLTextAreaElement).value,'')
})

test('Expansion Codex counts core answers once and excludes markers and extra exercises', async () => {
  const answers = Object.fromEntries(fields.filter(f => !f.reuse).map(f => [f.id, f.id]))
  mockFetch(async path => Response.json(path === '/api/framework'
    ? { mode: 'account', paid: true, answers, revision: 1 }
    : { nodes: [], edges: [], items: [] }))
  window.history.replaceState(null, '', '#expansions')
  render(<Nexus/>)
  fireEvent.click(await screen.findByText('Open the 63 questions'))
  assert.equal((document.getElementById('V-MIND-1') as HTMLTextAreaElement).value,'V-MIND-1')
  assert.equal((document.getElementById('V-MIND-2') as HTMLTextAreaElement).value,'V-MIND-2')
  assert.deepEqual(screen.getAllByRole('progressbar').map(r=>r.getAttribute('aria-valuetext')),['3 of 3','21 of 21','63 of 63'])
})

test('Nexus avoids legacy browser keys and leaves context off by default',async()=>{
  let request:RequestInit|undefined
  Object.assign(globalThis,{sessionStorage:window.sessionStorage})
  const ownKey='AIza'+'x'.repeat(35)
  window.sessionStorage.setItem('visions.gemini.byok',ownKey)
  try {
    mockFetch(async(path,init)=>{
      if(path==='/api/framework')return Response.json({mode:'account',revision:1,paid:false,answers:{'V-MIND-1':'My work','V-SOUL-1':'Private reflection'}})
      if(path==='/api/agent/models')return Response.json({connected:{google:['gemini-flash']}})
      if(path.startsWith('/api/agent/chat?'))return Response.json({messages:[]})
      if(path==='/api/agent/chat'){request=init;return Response.json({answer:'A next step'})}
      return Response.json({nodes:[],edges:[]})
    })
    render(<Nexus/>)
    await screen.findByText(/Sending shares this message/)
    fireEvent.change(screen.getByLabelText('Message Nexus'),{target:{value:'Help me focus'}})
    const submit=screen.getByLabelText('Send message')
    await waitFor(()=>assert.equal(submit.hasAttribute('disabled'),false))
    fireEvent.click(submit)
    await screen.findByText('A next step')
    assert.equal(JSON.parse(String(request?.body)).context,false)
    assert.ok(!String(request?.body).includes('Private reflection'))
    assert.equal(new Headers(request?.headers).get('x-user-gemini-key'),null)
  } finally {window.sessionStorage.clear()}
})

function studioView(hash:string){
  mock.method(globalThis,'fetch',async(path:string)=>{
    if(path==='/api/framework')return Response.json({mode:'account',revision:1,answers:{}})
    if(path.startsWith('/api/os'))return Response.json({revision:1,value:{}})
    return Response.json({nodes:[],edges:[],items:[],records:[],days:[],assets:[],artifacts:[],connected:[]})
  })
  window.history.replaceState(null,'',hash)
  render(<Nexus/>)
}
test('a person added to the list appears on their circle',async()=>{
  studioView('#studio/relationships')
  fireEvent.change(await screen.findByLabelText('Name or initials'),{target:{value:'Ana'}})
  fireEvent.change(screen.getByLabelText('Circle'),{target:{value:'family'}})
  fireEvent.click(screen.getByRole('button',{name:'Add person'}))
  assert.ok(await screen.findByRole('button',{name:'Family · Ana'}))
  fireEvent.change(screen.getByLabelText(/Personality style ·/),{target:{value:'Prefers time to think'}})
  fireEvent.click(screen.getByText('Explore style with Nexus'))
  const draft=(await screen.findByLabelText('Message Nexus') as HTMLTextAreaElement).value
  assert.match(draft,/Prefers time to think/)
  assert.ok(!draft.includes('Ana'))
})
test('lifestyle starts with the month and carries weekly changes to the day',async()=>{
  studioView('#studio/lifestyle')
  await screen.findByLabelText('Monthly priority')
  fireEvent.change(screen.getByLabelText('Habits'),{target:{value:'Journal'}})
  fireEvent.change(screen.getByLabelText('Monthly priority'),{target:{value:'Write'}})
  fireEvent.click(screen.getByRole('button',{name:'Weekly'}))
  fireEvent.change(screen.getByLabelText('Fitness'),{target:{value:'Walk'}})
  fireEvent.change(screen.getByLabelText('Weekly priority'),{target:{value:'Edit'}})
  fireEvent.click(screen.getByRole('button',{name:'Daily'}))
  assert.equal((await screen.findByLabelText('My priority') as HTMLInputElement).value,'Edit')
  assert.equal((screen.getByLabelText('Habits') as HTMLTextAreaElement).value,'Journal')
  assert.equal((screen.getByLabelText('Fitness') as HTMLTextAreaElement).value,'Walk')
  assert.ok(screen.getByLabelText('Nutrition'))
})
for(const path of ['notes','knowledge-domains','studio/library']){
  test('studio navigation remains available in '+path,async()=>{
    studioView('#'+path)
    assert.ok(await screen.findByRole('navigation',{name:'Studio tools'}))
  })
}
test('guide uses the network without labels',async()=>{
  studioView('#dashboard')
  const guide=await screen.findByRole('region',{name:'Nexus visualization'})
  assert.ok(guide.querySelector('.network-frame'))
  assert.equal(guide.querySelector('.node-label,.network-controls'),null)
})

test('Nexus sends the selected model and an explicit opt-in without copying answers from the browser',async()=>{
  const requests:Record<string,unknown>[]=[]
  mockFetch(async(path,init)=>{
    if(path==='/api/framework')return Response.json({mode:'account',revision:1,answers:{[vision]:'Private goal'}})
    if(path==='/api/agent/models')return Response.json({connected:{openai:['gpt-5-mini']}})
    if(path==='/api/agent/chat'){
      requests.push(JSON.parse(String(init?.body)))
      return Response.json({answer:'An answer'})
    }
    return Response.json({nodes:[],edges:[],messages:[]})
  })
  render(<Nexus/>)
  await screen.findByText(/Sending shares this message/)
  const toggle=screen.getByRole('switch',{name:'VISIONS Context Database'}) as HTMLInputElement
  assert.equal(toggle.checked,false)
  fireEvent.click(screen.getByLabelText('Choose model'))
  assert.ok(screen.getByRole('button',{name:'Claude'}).hasAttribute('disabled'))
  fireEvent.click(screen.getByRole('button',{name:'gpt-5-mini'}))
  for(const expected of [false,true]){
    if(expected)fireEvent.click(toggle)
    fireEvent.change(screen.getByLabelText('Message Nexus'),{target:{value:'Help me plan'}})
    const send=screen.getByRole('button',{name:'Send message'})
    await waitFor(()=>assert.ok(!send.hasAttribute('disabled')))
    fireEvent.click(send)
    await waitFor(()=>assert.equal(requests.length,expected?2:1))
    const sent=requests.at(-1)!
    assert.equal(sent.context,expected)
    assert.deepEqual(sent.personal,{provider:'openai',model:'gpt-5-mini'})
    assert.ok(!JSON.stringify(sent).includes('Private goal'))
  }
})
