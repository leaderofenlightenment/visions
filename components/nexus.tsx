'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { BookOpen, CircleHelp, Brain, Sparkles, Crosshair, Heart, Layers, LayoutDashboard, Leaf, LibraryBig, Map as MapIcon, Menu, NotebookPen, Settings2, X } from 'lucide-react'
import { coreFields, domains, movements } from '@/lib/examination'
import { captureCategories, facetKey, facetLabel, type KnowledgeFacet } from '@/lib/cognitive'
import { isTheme, paletteFor, readCustomColors } from '@/lib/appearance'
import { AmbientBackground } from './ambient-background'
import { AccountAccess } from './account-access'
import { AppearanceSettings } from './appearance-settings'
import { BrandMark } from './brand'
import { CourseLibrary } from './course-library'
import { Completion, DomainCards, DomainSummary, Expansion, ExpansionCards, FrameworkWorkspace, Roadmap, SaveAnswers } from './framework-workspace'
import { NeuralNetwork } from './neural-network'
import { buildIntelligenceGraph, type IntelligenceNode } from './intelligence-graph'
import { useFramework } from './use-framework'
import { BusinessWorkbench } from './agent/business'
import { LifestyleWorkbench } from './agent/lifestyle'
import { RelationshipsWorkbench } from './agent/relationships'
import { ArtifactStudio } from './studio/workspace'
import { artifactAgentId, studioAgentKey, type InspirationChoice } from '@/lib/studio/types'
import { QuickCapture } from './knowledge/capture'
import { KnowledgeWorkspace } from './knowledge/workspace'
import { emptyGraph, useKnowledgeGraph } from './knowledge/use-graph'

const loadExample = process.env.NODE_ENV === 'development' ? () => import('./knowledge/visions-test-graph') : null
const noAnswers = {}

function bookChapterQuery(code?: string) {
  const index = movements.findIndex(movement => movement.code.toLowerCase() === code)
  return index === -1 ? '' : '?chapter=' + (index + 1)
}

const navigation = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'framework', label: 'Framework', icon: Crosshair },
  { id: 'mind', label: 'Mind', icon: Brain },
  { id: 'body', label: 'Body', icon: Leaf },
  { id: 'soul', label: 'Soul', icon: Heart },
  { id: 'roadmap', label: 'Roadmap', icon: MapIcon },
  { id: 'expansions', label: 'Expansions', icon: Layers },
  { id: 'notes', label: 'Notes', icon: NotebookPen },
  { id: 'knowledge-domains', label: 'Knowledge Domains', icon: LibraryBig },
  { id: 'studio', label: 'Skillset Studio', icon: Sparkles },
  { id: 'course', label: 'Course', icon: BookOpen },
] as const

const redirects = new Map(Object.entries({
  core: 'framework', guide: 'framework', codex: 'framework', agents: 'framework',
  lifestyle: 'body', business: 'mind', relationships: 'soul', content: 'mind', projects: 'mind',
  settings: 'account', plans: 'course', cortex: 'dashboard', library: 'knowledge-domains', journal: 'notes',
}))

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
function readLocation() { return window.location.hash.slice(1) }
function home() { return '' }

function media(query: string) {
  return {
    listen(onChange: () => void) {
      const condition = window.matchMedia(query)
      condition.addEventListener('change', onChange)
      return () => condition.removeEventListener('change', onChange)
    },
    read: () => window.matchMedia(query).matches,
  }
}
const reducedMotion = media('(prefers-reduced-motion: reduce)')
const smallScreen = media('(max-width: 700px)')
const off = () => false

const preferenceKey = 'visions.nexus.v1'
const preferenceEvent = 'visions-preferences'

function readPreferences() {
  try { return window.localStorage.getItem(preferenceKey) ?? '{}' }
  catch { return '{}' }
}
function emptyPreferences() { return '{}' }
function subscribePreferences(onChange: () => void) {
  window.addEventListener(preferenceEvent, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(preferenceEvent, onChange)
    window.removeEventListener('storage', onChange)
  }
}
function preferencesOf(snapshot: string) {
  let preferences
  try { preferences = JSON.parse(snapshot)?.preferences } catch {}
  return {
    reduced: typeof preferences?.reduced === 'boolean' ? preferences.reduced : undefined,
    lite: typeof preferences?.lite === 'boolean' ? preferences.lite : undefined,
    theme: isTheme(preferences?.theme) ? preferences.theme : 'aurora' as const,
    customColors: readCustomColors(preferences?.customColors),
  }
}

export function Nexus({ upgrade }: { upgrade?: string } = {}) {
  const hash = useSyncExternalStore(subscribe, readLocation, home)
  const [menuOpen, setMenuOpen] = useState(false)
  const [coreOnly, setCoreOnly] = useState(true)
  const [focusRequested, setFocusRequested] = useState(false)
  const clearFocus = useCallback(() => setFocusRequested(false), [])
  const store = useFramework()
  const focusField = focusRequested ? (coreFields.find(field => !store.answers[field.id]?.trim()) ?? coreFields[0]).id : null
  const systemReduced = useSyncExternalStore(reducedMotion.listen, reducedMotion.read, off)
  const mobileRender = useSyncExternalStore(smallScreen.listen, smallScreen.read, off)
  const preferenceSnapshot = useSyncExternalStore(subscribePreferences, readPreferences, emptyPreferences)
  const display = useMemo(() => preferencesOf(preferenceSnapshot), [preferenceSnapshot])
  const palette = useMemo(() => paletteFor(display.theme, display.customColors), [display.theme, display.customColors])
  const themeStyle = { '--theme-a': palette.colors[0], '--theme-b': palette.colors[1],
    '--theme-c': palette.colors[2], '--theme-gradient': palette.gradient } as CSSProperties
  const [displayError, setDisplayError] = useState('')
  const [libraryFacet, setLibraryFacet] = useState<KnowledgeFacet>()
  const [requestedNote, setRequestedNote] = useState<{ id: string }>()
  const [selectedNote, setSelectedNote] = useState<string>()
  const [pickSource, setPickSource] = useState<((source: InspirationChoice) => void) | undefined>()
  const setNetworkPicker = useCallback((picker?: (source: InspirationChoice) => void) => setPickSource(() => picker), [])
  const [example, setExample] = useState<Awaited<ReturnType<NonNullable<typeof loadExample>>>>()
  const [exampleSelection, setExampleSelection] = useState('core')
  const [exampleFacet, setExampleFacet] = useState<KnowledgeFacet>()
  const reduced = systemReduced || display.reduced === true
  const lite = display.lite ?? mobileRender

  const destination = redirects.get(hash) ?? hash
  const [area, expansionSlug, chapterCode] = destination.split('/')
  const reading = area === 'framework' && expansionSlug === 'book'
  const studioCategory = expansionSlug === 'lifestyle' || expansionSlug === 'relationships' ? expansionSlug : 'artifact'
  const studioLibrary = area === 'studio' && expansionSlug && !['artifact','lifestyle','relationships'].includes(expansionSlug)
  const signedIn = store.mode === 'account'
  const testGraph = Boolean(loadExample) && area === 'test-graph'
  const page = testGraph || area === 'account' || navigation.some(item => item.id === area) ? area : 'dashboard'
  const domain = domains.find(item => item.name.toLowerCase() === page)
  const expansion = page === 'expansions' ? domains.find(item => item.name.toLowerCase() === expansionSlug) : undefined
  const heading = testGraph ? 'VISIONS test graph'
    : page === 'account' ? 'Account and settings'
    : page === 'course' ? 'The Master Creator'
    : expansion?.expansion ?? navigation.find(item => item.id === page)?.label
  const workspaceView = page === 'notes' ? 'notes' : page === 'knowledge-domains' ? 'library' : page === 'account' ? 'transfer' : null
  const networkPage = page === 'dashboard' || Boolean(workspaceView) || Boolean(studioLibrary) || testGraph
  const savedGraph = useKnowledgeGraph(signedIn)
  const graphData = testGraph ? signedIn && example ? example.previewData : emptyGraph : savedGraph.data
  const graphAnswers = testGraph ? signedIn && example ? example.frameworkAnswers : noAnswers : store.answers
  const graph = useMemo(() => buildIntelligenceGraph(graphData, graphAnswers, lite), [graphData, graphAnswers, lite])

  useEffect(() => {
    if (!loadExample || !testGraph || !signedIn) return
    let active = true
    void loadExample().then(module => { if (active) setExample(module) })
    return () => { active = false }
  }, [testGraph, signedIn])

  useEffect(() => {
    function clearSelection() {
      setRequestedNote(undefined)
      setSelectedNote(undefined)
      setLibraryFacet(undefined)
    }
    window.addEventListener('visions-account', clearSelection)
    return () => window.removeEventListener('visions-account', clearSelection)
  }, [])

  useEffect(() => {
    if (destination === hash) return
    window.history.replaceState(null, '', '#' + destination)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }, [destination, hash])

  useEffect(() => {
    function resetNavigation() {
      setMenuOpen(false)
      window.scrollTo({ top: 0 })
    }
    return subscribe(resetNavigation)
  }, [])

  useEffect(() => {
    if (area !== 'framework' || expansionSlug !== 'movement') return
    const movement = movements.find(item => item.code.toLowerCase() === chapterCode)
    if (movement) document.getElementById('movement-' + movement.code)?.scrollIntoView?.({ block: 'start' })
  }, [area, expansionSlug, chapterCode])

  function navigate(target: string) {
    setMenuOpen(false)
    if (readLocation() === target) return
    window.history.pushState(null, '', '#' + target)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }

  function openFramework() {
    setCoreOnly(true)
    setFocusRequested(true)
    navigate('framework')
  }

  function selectNode(node: IntelligenceNode) {
    if (page === 'studio' && pickSource && (node.capture || node.facet?.type === 'catalog')) {
      pickSource({ id: node.id, label: node.label })
      return
    }
    if (node.kind === 'core') { openFramework(); return }
    if (node.extension) { navigate('expansions/' + node.extension.toLowerCase()); return }
    if (testGraph) {
      setExampleFacet(node.facet)
      setExampleSelection(node.capture?.id ?? '')
      return
    }
    if (node.artifact) { navigate('studio/' + node.artifact.id); return }
    if (node.skill) { navigate('studio/' + node.skill); return }
    if (node.kind === 'agent') { navigate('studio/library'); return }
    if (node.capture) {
      setRequestedNote({ id: node.capture.id })
      navigate('notes')
    } else {
      setLibraryFacet(node.facet)
      navigate(node.facet ? 'knowledge-domains' : 'notes')
    }
  }

  function updateDisplay(preferences: typeof display) {
    try {
      let existing = {}
      try { existing = JSON.parse(readPreferences()) } catch {}
      window.localStorage.setItem(preferenceKey, JSON.stringify({ ...existing, preferences }))
      window.dispatchEvent(new Event(preferenceEvent))
      setDisplayError('')
    } catch { setDisplayError('Display preferences could not be saved on this device.') }
  }

  const openAccount = () => navigate('account')
  const studioSelection = expansionSlug === 'writing' || expansionSlug === 'art' || expansionSlug === 'music'
    ? studioAgentKey(expansionSlug) : !expansionSlug || expansionSlug === 'providers' || expansionSlug === 'library' ? artifactAgentId : 'artifact:' + expansionSlug
  const editing = (page === 'framework' && !reading) || Boolean(expansion)

  return <div className={`app-shell simple-nexus ${reduced ? 'reduced-motion' : ''} ${lite ? 'lite-mode' : ''}`} data-theme={palette.theme} style={themeStyle}>
    <a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
    <header className="topbar">
      <button className="icon-button mobile-menu" type="button" onClick={() => setMenuOpen(value => !value)}
        aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="app-navigation">{menuOpen ? <X size={21}/> : <Menu size={21}/>}</button>
      <a className="brand" href="#dashboard" aria-label="VISIONS Reality Codex dashboard">
        <BrandMark size={39}/><span><strong>VISIONS</strong><small>REALITY CODEX</small></span>
      </a>
      <div className="nexus-header-actions">
        <QuickCapture/>
        <a className="icon-button" href="/manual" aria-label="The Nexus Manual" title="The Nexus Manual"><CircleHelp size={19}/></a>
        <a className="icon-button" href="#account" aria-label="Account and settings" title="Account and settings"
          onClick={event => { event.preventDefault(); openAccount() }}><Settings2 size={19}/></a>
      </div>
    </header>
    <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} id="app-navigation">
      <nav aria-label="Main navigation">
        {navigation.map(({ id, label, icon: Icon }) => <a key={id} href={'#' + id}
          className={page === id ? 'nav-link active' : 'nav-link'} aria-current={page === id ? 'page' : undefined}
          onClick={event => { event.preventDefault(); navigate(id) }}>
          <Icon size={17} aria-hidden="true"/> {label}
        </a>)}
      </nav>
    </aside>
    <main id="main-content" className="page examination-page ambient-surface" tabIndex={-1}>
      {page === 'dashboard' && <AmbientBackground kind="particles" still={reduced || lite}/>}
      {['framework', 'mind', 'body', 'soul', 'roadmap', 'expansions', 'course'].includes(page) && <AmbientBackground kind="editorial"/>}
      {page === 'studio' && <AmbientBackground kind="studio"/>}
      {networkPage ? (
        <div className="intro quantum-intro"><span className="book-orb" aria-hidden="true"/><div>
          <h1>VISIONS <em>Reality Codex</em></h1>
          <p>Ancient wisdom. Modern intelligence.</p>
        </div></div>
      ) : <>
        <div className="intro inner-intro quantum-intro"><span className="book-orb" aria-hidden="true"/><div><h1>{heading}</h1></div></div>
        {editing && <SaveAnswers store={store} onSignIn={openAccount}/>}
        {page === 'framework' && reading && <a className="panel workspace-surface book-launch neon-card" href={'/codex-book' + bookChapterQuery(chapterCode)}>
            <span className="book-orb" aria-hidden="true"/><span><strong>VISIONS of Divinity</strong><small>Open ebook</small></span>
          </a>}
        {page === 'framework' && !reading && <>
          <FrameworkWorkspace store={store} coreOnly={coreOnly} setCoreOnly={setCoreOnly} focusField={focusField} onFocus={clearFocus}/>
          <ExpansionCards/>
        </>}
        {domain && <DomainSummary domain={domain.name} answers={store.answers}/>}
        {page === 'roadmap' && <Roadmap answers={store.answers}/>}
        {page === 'expansions' && (expansion ? <Expansion domain={expansion.name} store={store}/> : <ExpansionCards/>)}
        {page === 'course' && <CourseLibrary key={store.mode === 'account' ? 'signed-in' : 'guest'} onSignIn={openAccount}/>}
      </>}
      {page === 'studio' && <>
        {studioLibrary && <div className="intro inner-intro"><div><h2>Skillset Studio</h2></div></div>}
        <nav className="skillset-links" aria-label="Skillset Studio">
          <a className="secondary-button" aria-current={studioCategory === 'artifact' ? 'page' : undefined} href="#studio">Artifact Studio</a>
          <a className="secondary-button" aria-current={studioCategory === 'lifestyle' ? 'page' : undefined} href="#studio/lifestyle">Lifestyle Design</a>
          <a className="secondary-button" aria-current={studioCategory === 'relationships' ? 'page' : undefined} href="#studio/relationships">Relationship Mastery</a>
        </nav>
        {studioCategory === 'artifact' && <div className="skillset-links" aria-label="Artifact tools">
          <a className="secondary-button" aria-current={!studioLibrary ? 'page' : undefined} href="#studio">Creative tools</a>
          <a className="secondary-button" aria-current={studioLibrary ? 'page' : undefined} href="#studio/library">Artifact library and providers</a>
        </div>}
        {signedIn ? <>
          {studioCategory === 'artifact' && !studioLibrary && <BusinessWorkbench upgrade={upgrade}/>}
          {studioCategory === 'lifestyle' && <LifestyleWorkbench/>}
          {studioCategory === 'relationships' && <RelationshipsWorkbench/>}
        </> : !studioLibrary && <section className="panel workspace-surface">
          <button className="primary-button" type="button" onClick={openAccount}>Sign in to open your studio</button>
        </section>}
      </>}
      <div className={`nexus-network ${workspaceView || studioLibrary ? 'has-workspace' : ''}`} hidden={!networkPage}>
        {networkPage && <div className="nexus-network-stage">
          <NeuralNetwork graph={graph} onSelect={selectNode} reduced={reduced} lite={lite} palette={palette}
            selected={testGraph ? exampleFacet ? facetKey(exampleFacet.type, exampleFacet.value) : exampleSelection && `capture:${exampleSelection}`
              : page === 'knowledge-domains' && libraryFacet ? facetKey(libraryFacet.type, libraryFacet.value)
                : page === 'notes' && selectedNote ? `capture:${selectedNote}` : page === 'studio' ? studioSelection : undefined}/>
          {!testGraph && savedGraph.error && <p className="muted" role="status">{savedGraph.error}</p>}
        </div>}
        <div className="nexus-dock">
          {page === 'dashboard' && <>
            <section className="panel workspace-surface nexus-framework-status neon-card" aria-label="Framework progress">
              <h2>Framework</h2>
              <Completion answers={store.answers}/>
              <button className="primary-button examination-begin" onClick={openFramework} disabled={store.mode === 'loading'} type="button">Begin the examination.</button>
              {loadExample && signedIn && <a className="secondary-button" href="#test-graph">Open test graph</a>}
              {store.error && <p role="alert">{store.error}</p>}
            </section>
            <DomainCards answers={store.answers}/>
            <section className="panel workspace-surface dashboard-books neon-card" aria-labelledby="dashboard-books-title">
              <h2 id="dashboard-books-title">Free ebooks</h2>
              <a className="dashboard-book-link neon-card" href="/codex-book">
                <span className="book-orb" aria-hidden="true"/>
                <span><strong>VISIONS of Divinity</strong><small>The Divine Nature</small></span>
              </a>
              <a className="dashboard-book-link neon-card" href="/manual">
                <span className="book-orb" aria-hidden="true"/>
                <span><strong>The Nexus Manual</strong><small>A guide to using VISIONS</small></span>
              </a>
            </section>
          </>}
          {testGraph && <section className="panel workspace-surface" aria-label="Test graph preview">
            <h2>VISIONS test graph</h2>
            {store.mode === 'loading' && <p role="status">Checking VISIONS sign-in…</p>}
            {store.mode === 'failed' && <p role="alert">{store.error}</p>}
            {(store.mode === 'signed-out' || store.mode === 'device') && <a className="primary-button" href="#account">Sign in to open the test graph</a>}
            {signedIn && <>
              <p className="muted">Sample framework answers and course reflections.</p>
              {!example && <p role="status">Loading the test graph…</p>}
              {example && <>
                <label className="nexus-test-filter">Example capture<select value={exampleSelection} onChange={event => setExampleSelection(event.target.value)}>
                  <option value="">{exampleFacet ? facetLabel(exampleFacet) : 'Choose a capture'}</option>
                  <option value="core">VISIONS Core</option>
                  {example.previewData.nodes.filter(node => !exampleFacet || captureCategories(node).some(category => category.type === exampleFacet.type && category.value === exampleFacet.value))
                    .map(node => <option key={node.id} value={node.id}>{node.title}</option>)}
                </select></label>
                {example.completedVisionsExample.notes[exampleSelection]?.map(note => <div key={note.label}><h3>{note.label}</h3><p>{note.text}</p></div>)}
              </>}
            </>}
            <a className="secondary-button" href="#dashboard">Back to dashboard</a>
          </section>}
          {page === 'account' && <>
            <AppearanceSettings theme={display.theme} colors={display.customColors}
              onChange={(theme, customColors) => updateDisplay({ ...display, theme, customColors })}/>
            <AccountAccess mode={store.mode}/>
            {signedIn && <section className="panel workspace-surface settings-surface"><h2>Studio connections</h2>
              <button type="button" className="secondary-button" onClick={() => navigate('studio/providers')}>Manage provider API keys</button>
            </section>}
            <section className="panel workspace-surface settings-surface"><h2>Network display</h2>
              <label className="settings-option"><span><strong>Reduce motion</strong><small>Pause the movement of the neural mesh.</small></span>
                <input type="checkbox" checked={reduced} disabled={systemReduced} onChange={event => updateDisplay({ ...display, reduced: event.target.checked })}/></label>
              <label className="settings-option"><span><strong>Lightweight network</strong><small>Use a static scene with fewer particles.</small></span>
                <input type="checkbox" checked={lite} onChange={event => updateDisplay({ ...display, lite: event.target.checked })}/></label>
              {displayError && <p role="alert">{displayError}</p>}
            </section>
          </>}
          {workspaceView && !signedIn && workspaceView !== 'transfer' && <section className="panel workspace-surface">
            <h2>{heading}</h2>
            {store.mode === 'loading' ? <p role="status">Opening your workspace…</p>
              : <button className="primary-button" type="button" onClick={openAccount}>Sign in to VISIONS</button>}
          </section>}
          {studioLibrary && (signedIn
            ? <ArtifactStudio route={expansionSlug === 'library' ? undefined : expansionSlug} captures={graphData.nodes} onNavigate={navigate} onPick={setNetworkPicker}/>
            : <section className="panel workspace-surface"><h2>Artifact Studio</h2>
              {store.mode === 'loading' ? <p role="status">Opening your Studio…</p>
                : <button className="primary-button" type="button" onClick={openAccount}>Sign in to open your Studio</button>}
            </section>)}
          {signedIn && <KnowledgeWorkspace view={workspaceView} requestedNote={requestedNote} facet={libraryFacet}
            onFacet={setLibraryFacet} onHighlight={setSelectedNote} onSignIn={openAccount}/>}
        </div>
      </div>
      <footer className="footer"><span>VISIONS REALITY CODEX</span><span>Technology in service of the human person.</span></footer>
    </main>
  </div>
}
