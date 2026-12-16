'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { BookOpen, CircleHelp, Sparkles, Orbit, Settings2 } from 'lucide-react'
import { Dialog } from './dialog'
import { AiDatabase } from './ai-database'
import { VoiceAgent } from './agent/voice'
import { NexusGuide, FloatingNexus } from './nexus-guide'
import { Coach } from './agent/coach'
import { clearGeminiConnection } from './agent/gemini-connection'
import { coreFields, domains, movements } from '@/lib/examination'
import { captureCategories, facetKey, facetLabel, type KnowledgeFacet } from '@/lib/cognitive'
import { isTheme, paletteFor, readCustomColors } from '@/lib/appearance'
import { AmbientBackground, CardDither, useLightweightRendering } from './ambient-background'
import { AccountAccess } from './account-access'
import { AppearanceSettings } from './appearance-settings'
import { BrandMark } from './brand'
import { CourseLibrary } from './course-library'
import { BookBonus, Completion, DomainSummary, Expansion, ExpansionCards, FrameworkWorkspace, Roadmap, RoadmapExample, SaveAnswers } from './framework-workspace'
import { NeuralNetwork } from './neural-network'
import { buildIntelligenceGraph, type IntelligenceNode } from './intelligence-graph'
import { Begin, Daily, Requests, RelationshipJournal, LifestylePlanner } from './os'
import { started } from '@/lib/os'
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

const navigation = [
  {id:'dashboard',label:'Nexus',icon:Orbit},
  {id:'learn',label:'Knowledge Base',icon:BookOpen},
  {id:'studio',label:'Artifact Studio',icon:Sparkles},
] as const
const resources = [
  {id:'framework',label:'Framework'}, {id:'roadmap',label:'Roadmap'}, {id:'expansions',label:'Expansions'}, {id:'course',label:'Course'},
]
const studios = [
  { id:'artifact',name:'Business',href:'#studio' },
  { id:'lifestyle',name:'Lifestyle',href:'#studio/lifestyle' },
  { id:'relationships',name:'Relationships',href:'#studio/relationships' },
] as const

const redirects = new Map(Object.entries({
  coach: 'dashboard', core: 'dashboard', guide: 'dashboard', codex: 'framework', agents: 'framework',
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

function PracticeTool({title,children,card=false}:{title:string;children:React.ReactNode;card?:boolean}){
  const [loaded,load]=useState(false)
  return <details className={card?'panel neon-card':undefined} onToggle={e=>{if(e.currentTarget.open)load(true)}}>
    <summary>{title}</summary>{loaded&&children}
  </details>
}

export function Nexus({ upgrade }: { upgrade?: string } = {}) {
  const hash = useSyncExternalStore(subscribe, readLocation, home)
  const [handoff,prepare]=useState('')
  useEffect(()=>{
    function reset(){ clearGeminiConnection();prepare('');try{sessionStorage.removeItem('visions-nexus-model')}catch{} }
    window.addEventListener('visions-account',reset)
    return ()=>window.removeEventListener('visions-account',reset)
  },[])
  const [coreOnly, setCoreOnly] = useState(true)
  const [focusRequested, setFocusRequested] = useState(false)
  const clearFocus = useCallback(() => setFocusRequested(false), [])
  const store = useFramework()
  const focusField = focusRequested ? (coreFields.find(field => !store.answers[field.id]?.trim()) ?? coreFields[0]).id : null
  const systemReduced = useSyncExternalStore(reducedMotion.listen, reducedMotion.read, off)
  const mobileRender = useLightweightRendering()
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
  const [area, expansionSlug, routeDetail] = destination.split('/')
  const studioCategory = expansionSlug === 'lifestyle' || expansionSlug === 'relationships' ? expansionSlug : 'artifact'
  const signedIn = store.mode === 'account'
  const testGraph = Boolean(loadExample) && area === 'test-graph'
  const page = testGraph || area === 'begin' || area === 'account' || domains.some(item => item.name.toLowerCase() === area) || ['notes','knowledge-domains'].includes(area) || resources.some(item=>item.id===area) || navigation.some(item => item.id === area) ? area : 'dashboard'
  const domain = domains.find(item => item.name.toLowerCase() === page)
  const expansion = page === 'expansions' ? domains.find(item => item.name.toLowerCase() === expansionSlug) : undefined
  const heading = testGraph ? 'VISIONS test graph'
    : page === 'begin' ? 'Your direction' : page === 'account' ? 'Account and settings'
    : page === 'course' ? 'The Master Creator'
    : domain?.name ?? expansion?.expansion ?? [...navigation,...resources].find(item => item.id === page)?.label
  const workspaceView = page === 'notes' ? 'notes' : page === 'knowledge-domains' ? 'library' : page === 'account' ? 'transfer' : null
  const artifactStudio = page === 'studio' && studioCategory === 'artifact' && signedIn
  const artifactRoute = expansionSlug === 'library' || expansionSlug === 'artifact' ? undefined : expansionSlug
  const dockNetwork = Boolean(workspaceView) || testGraph
  const active = page==='studio'||page==='notes'||page==='knowledge-domains'?'studio':page==='learn'||resources.some(item=>item.id===page)||domain?'learn':'dashboard'
  const library = artifactStudio && !!expansionSlug && expansionSlug!=='artifact'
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
      prepare('')
      window.scrollTo({ top: 0 })
    }
    return subscribe(resetNavigation)
  }, [])

  useEffect(() => {
    if (area !== 'framework' || expansionSlug !== 'movement') return
    const movement = movements.find(item => item.code.toLowerCase() === routeDetail)
    if (movement) document.getElementById('movement-' + movement.code)?.scrollIntoView?.({ block: 'start' })
  }, [area, expansionSlug, routeDetail])

  function navigate(target: string) {
    if (readLocation() === target) return
    window.history.pushState(null, '', '#' + target)
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }

  function openChat() {
    prepare('')
    navigate('dashboard')
    window.setTimeout(()=>document.querySelector<HTMLTextAreaElement>('.guide-box textarea')?.focus())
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
    if (node.kind === 'core') { openChat(); return }
    if (node.extension) { navigate((expanded ? 'expansions/' : '') + node.extension.toLowerCase()); return }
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
  const studioSelection = artifactRoute === 'writing' || artifactRoute === 'art' || artifactRoute === 'music'
    ? studioAgentKey(artifactRoute) : !artifactRoute || artifactRoute === 'providers' ? artifactAgentId : 'artifact:' + artifactRoute
  const focusDomain = domain?.name ?? expansion?.name ?? (page === 'studio' && !artifactStudio
    ? studioCategory === 'lifestyle' ? 'Body' : studioCategory === 'relationships' ? 'Soul' : 'Mind'
    : undefined)
  const selection = testGraph ? exampleFacet ? facetKey(exampleFacet.type, exampleFacet.value) : exampleSelection && `capture:${exampleSelection}`
    : page === 'knowledge-domains' && libraryFacet ? facetKey(libraryFacet.type, libraryFacet.value)
    : page === 'notes' && selectedNote ? `capture:${selectedNote}`
    : artifactStudio ? studioSelection
    : focusDomain ? 'extension:' + focusDomain
    : page === 'framework' ? 'core' : undefined
  const signal = <NeuralNetwork guide graph={graph} palette={palette} reduced={reduced} lite={lite}
    onSelect={()=>document.querySelector<HTMLTextAreaElement>('.guide-box textarea')?.focus()}/>
  const network = <div className="nexus-network-stage">
    <NeuralNetwork graph={graph} onSelect={selectNode} reduced={reduced} lite={lite} palette={palette} selected={selection}/>
    {!testGraph && savedGraph.error && <p className="muted" role="status">{savedGraph.error}</p>}
  </div>

  useEffect(() => {
    if (pickSource && artifactStudio) {
      const panel = document.querySelector<HTMLDetailsElement>('.section-network')
      if (panel) { panel.open = true; panel.scrollIntoView?.({ block: 'start' }) }
    }
  }, [pickSource, artifactStudio])
  const expanded = store.paid || (store.mode === 'device' && process.env.NODE_ENV !== 'production')
  const editing = page === 'framework' || (expanded && Boolean(expansion))
  const ready = started(store.saved)
  const locked = <section className="panel workspace-surface neon-card">
    <h2>VISIONS Expansion Codex</h2>
    <p>Your core answers already count toward the 63 questions. Unlock the remaining 42 and explore the Vortex Funnel, lifestyle and relationship expansions, the course, writing frameworks and managed Nexus chat.</p>
    <a className="primary-button" href="/start#plans">Explore annual access</a>
  </section>

  return <div className={`app-shell simple-nexus ambient-surface ${reduced ? 'reduced-motion' : ''} ${lite ? 'lite-mode' : ''}`} data-theme={palette.theme} style={themeStyle}>
    <AmbientBackground colors={palette.colors} still={reduced || lite}/>
    <a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
    <header className="topbar">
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
    <nav className="nexus-bar" aria-label="Main navigation">
      {navigation.map(({id,label,icon:Icon})=><a key={id} href={'#'+id} aria-current={active===id?'page':undefined}
        onClick={e=>{e.preventDefault();prepare('');navigate(id)}}>
        <Icon size={23}/><span>{label}</span>
      </a>)}
    </nav>
    <main id="main-content" className="page examination-page" tabIndex={-1}>
      {page==='dashboard' && <div className="guide-home">
        <NexusGuide signal={signal} key={store.mode} signedIn={signedIn} initial=""
          showGraph={expansionSlug==='network'} network={network} openChat={()=>openChat()}/>
        <div className="guide-today">
          {signedIn && ready ? <Daily store={store} compact/> : <section className="panel workspace-surface neon-card">
            <h2>Start with three questions</h2><p>Choose a direction for your work, daily life and relationships.</p>
            <a className="primary-button" href="#begin">Build my roadmap</a>
          </section>}
          <section className="panel workspace-surface nexus-framework-status neon-card" aria-label="Framework progress">
            <CardDither/><Completion answers={store.saved}/>
            <button className="secondary-button" onClick={openFramework} disabled={store.mode==='loading'}>Open framework</button>
            {loadExample && signedIn && <a href="#test-graph">Open test graph</a>}
            {store.error && <p role="alert">{store.error}</p>}
          </section>
        </div>
      </div>}
      {page==='learn'&&expansionSlug==='ai'&&<section className="hub">
        <a href="#learn">← Knowledge Base</a>
        <h1>AI Database</h1>
        <div className="panel neon-card">{signedIn?<AiDatabase/>:<a href="#account">Sign in to connect a model</a>}</div>
      </section>}
      {page==='learn' && expansionSlug!=='ai' && <section className="hub">
        <h1>Knowledge Base</h1>
        <h2>Learning</h2>
        <div className="hub-grid">{resources.map(item=><a className="neon-card panel" key={item.id} href={'#'+item.id}>
          <strong>{item.label}</strong> <small>{{framework:'Your 21 core questions',roadmap:'Daily actions and review',expansions:'Expansion Codex',course:'The Master Creator'}[item.id]}</small>
        </a>)}</div>
        <h2>Books</h2>
        <section aria-label="Ebooks" className="hub-grid">
          <BookBonus store={store}/>
          <a className="dashboard-book-link neon-card" href="/manual"><span className="book-orb" aria-hidden="true"/><span><strong>The Nexus Manual</strong><small>A guide to using VISIONS</small></span></a>
        </section>
      </section>}
      {page==='learn'&&expansionSlug!=='ai'&&<section className="hub knowledge-tools">
        <h2>Tools &amp; connections</h2>
        <a className="panel neon-card" href="#learn/ai">AI Database ↗</a>
        {signedIn&&<>
          <PracticeTool title="Personal Codex and usage" card><Coach view="codex"/></PracticeTool>
          {store.paid&&<details className="panel neon-card"><summary>Live voice</summary><VoiceAgent embedded/></details>}
          <details className="panel neon-card"><summary>Saved plans and practice tools</summary>
            <PracticeTool title="Habit logs, training programs and meal photos"><LifestyleWorkbench paid={store.paid}/></PracticeTool>
            <PracticeTool title="Private contacts and conversation practice"><RelationshipsWorkbench paid={store.paid}/></PracticeTool>
          </details>
        </>}
      </section>}
      {active==='studio' && <>
        <h1 className="hub-title">Artifact Studio</h1>
        <nav className="studio-switch" aria-label="Studio tools">
          {studios.map(({id,name,href})=><a key={id} href={href} aria-current={page==='studio'&&expansionSlug!=='library'&&!library&&studioCategory===id?'page':undefined}>{name}</a>)}
          <a href="#notes" aria-current={page==='notes'?'page':undefined}>Notes</a>
          <a href="#knowledge-domains" aria-current={page==='knowledge-domains'?'page':undefined}>Sort knowledge</a>
          <a href="#studio/library" aria-current={library||expansionSlug==='library'?'page':undefined}>Library</a>
        </nav>
      </>}
      {page!=='dashboard' && page!=='learn' && !dockNetwork && <>
        {page!=='framework' && page!=='studio' && <h1 className="hub-title">{heading}</h1>}
        {page==='begin' && <><Completion answers={store.saved}/><Begin store={store}/></>}
        {artifactStudio && library && <details className="section-network" key={page}>
          <summary>VISIONS Intelligence Network</summary>{network}
        </details>}
        {editing && <SaveAnswers store={store} onSignIn={openAccount}/>}
        {page === 'framework' && <>
          <FrameworkWorkspace store={store} expanded={expanded} coreOnly={!expanded || coreOnly} setCoreOnly={setCoreOnly} focusField={focusField} onFocus={clearFocus}/>
          {expanded && <ExpansionCards/>}
        </>}
        {domain && <DomainSummary expanded={expanded} domain={domain.name} answers={store.answers}/>}
        {page === 'roadmap' && <>
          <p>Your roadmap brings together your vision, daily practices, measures and boundaries. Review the first action in each area and edit its source in the Framework.</p>
          {expansionSlug === 'example' && routeDetail
            ? signedIn ? <RoadmapExample key={routeDetail} secret={routeDetail}/> : <p>Sign in, then reopen your private example link.</p>
            : <>
              {signedIn && ready ? <Daily store={store}/> : <a className="secondary-button" href="#begin">Start with three questions</a>}
              <Roadmap answers={store.saved}/>
            </>}
        </>}
        {page === 'expansions' && <>
          <Completion answers={store.saved}/>
          {!expanded ? locked : expansion ? <Expansion domain={expansion.name} store={store}/> : <>
            <button type="button" className="secondary-button" onClick={() => { setCoreOnly(false); navigate('framework') }}>Open the 63 questions</button>
            <ExpansionCards/>
          </>}
        </>}
        {page === 'course' && <CourseLibrary key={store.mode === 'account' ? 'signed-in' : 'guest'} onSignIn={openAccount}/>}
      </>}
      {page === 'studio' && <>
        {signedIn ? <>
          {artifactStudio && !library && <BusinessWorkbench upgrade={upgrade} answers={store.saved} ask={prepare} paid={store.paid}/>}
          {studioCategory === 'lifestyle' && <>
            <LifestylePlanner store={store} ask={prepare}/>

          </>}
          {studioCategory === 'relationships' && <>
            <RelationshipJournal ask={prepare}/>

          </>}
        </> : <section className="panel workspace-surface">
          <button className="primary-button" type="button" onClick={openAccount}>Sign in to open your studio</button>
        </section>}
      </>}
      <div className={`nexus-network ${active==="studio"?"studio-workspace":""} ${artifactStudio ? 'library-only' : ''} ${workspaceView ? 'has-workspace' : ''}`} hidden={!dockNetwork && !library}>
        {dockNetwork && network}
        <div className="nexus-dock">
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
            <AccountAccess mode={store.mode}/>

            {signedIn && <a className="primary-button" href="#begin">Open my three answers</a>}
            {signedIn && <Requests plan={expansionSlug}/>}
            <a className="secondary-button" href="/legal">Privacy and terms</a>
            {signedIn&&<a href="#learn/ai">AI Database</a>}
            <AppearanceSettings theme={display.theme} colors={display.customColors}
              onChange={(theme, customColors) => updateDisplay({ ...display, theme, customColors })}/>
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
          {library && <ArtifactStudio route={artifactRoute} captures={graphData.nodes}
            onNavigate={navigate} onPick={setNetworkPicker}/>}
          {signedIn && <KnowledgeWorkspace view={workspaceView} requestedNote={requestedNote} facet={libraryFacet}
            onFacet={setLibraryFacet} onHighlight={setSelectedNote} onSignIn={openAccount}/>}
        </div>
      </div>
      {page!=='dashboard'&&!handoff&&<FloatingNexus signedIn={signedIn}/>}
      {signedIn&&page==='studio'&&handoff&&<Dialog title="Review with Nexus" onClose={()=>prepare('')}>
        <NexusGuide signal={signal} signedIn embedded initial={handoff} network={null} showGraph={false} openChat={openChat}/>
      </Dialog>}
      <footer className="footer"><span>VISIONS REALITY CODEX</span><span>Technology in service of the human person.</span></footer>
    </main>
  </div>
}
