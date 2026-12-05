'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { BookOpen, Brain, Crosshair, Heart, Layers, LayoutDashboard, Leaf, Map as MapIcon, Menu, NotebookPen, Settings2, X } from 'lucide-react'
import { coreFields, domains } from '@/lib/examination'
import { AccountAccess } from './account-access'
import { BrandMark } from './brand'
import { CourseLibrary } from './course-library'
import { Completion, DomainCards, DomainSummary, Expansion, ExpansionCards, FrameworkWorkspace, Roadmap, SaveAnswers } from './framework-workspace'
import { NeuralNetwork } from './neural-network'
import { useFramework } from './use-framework'
import { QuickCapture } from './knowledge/capture'

const VisionsTestGraph = process.env.NODE_ENV === 'development'
  ? dynamic(() => import('./knowledge/visions-test-graph').then(module => module.VisionsTestGraph), {
    ssr: false, loading: () => <p role="status">Loading the test graph…</p>,
  })
  : null

const navigation = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'framework', label: 'Framework', icon: Crosshair },
  { id: 'mind', label: 'Mind', icon: Brain },
  { id: 'body', label: 'Body', icon: Leaf },
  { id: 'soul', label: 'Soul', icon: Heart },
  { id: 'roadmap', label: 'Roadmap', icon: MapIcon },
  { id: 'expansions', label: 'Expansions', icon: Layers },
  { id: 'course', label: 'Course', icon: BookOpen },
] as const

const redirects = new Map(Object.entries({
  core: 'framework', guide: 'framework', codex: 'framework', agents: 'framework',
  lifestyle: 'body', business: 'mind', relationships: 'soul', content: 'mind', projects: 'mind',
  settings: 'account', plans: 'course',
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
function preferencesOf(snapshot: string): { reduced?: boolean; lite?: boolean } {
  try {
    const { preferences } = JSON.parse(snapshot)
    return {
      reduced: typeof preferences?.reduced === 'boolean' ? preferences.reduced : undefined,
      lite: typeof preferences?.lite === 'boolean' ? preferences.lite : undefined,
    }
  } catch { return {} }
}

export function Nexus() {
  const hash = useSyncExternalStore(subscribe, readLocation, home)
  const [menuOpen, setMenuOpen] = useState(false)
  const [coreOnly, setCoreOnly] = useState(true)
  const [focusRequested, setFocusRequested] = useState(false)
  const clearFocus = useCallback(() => setFocusRequested(false), [])
  const store = useFramework()
  const focusField = focusRequested ? (coreFields.find(field => !store.answers[field.id]?.trim()) ?? coreFields[0]).id : null
  const systemReduced = useSyncExternalStore(reducedMotion.listen, reducedMotion.read, off)
  const mobileRender = useSyncExternalStore(smallScreen.listen, smallScreen.read, off)
  const display = preferencesOf(useSyncExternalStore(subscribePreferences, readPreferences, emptyPreferences))
  const [displayError, setDisplayError] = useState('')
  const reduced = systemReduced || display.reduced === true
  const lite = display.lite ?? mobileRender

  const destination = redirects.get(hash) ?? hash
  const [area, expansionSlug] = destination.split('/')
  const testGraph = Boolean(VisionsTestGraph) && area === 'test-graph'
  const page = testGraph || area === 'account' || navigation.some(item => item.id === area) ? area : 'dashboard'
  const domain = domains.find(item => item.name.toLowerCase() === page)
  const expansion = page === 'expansions' ? domains.find(item => item.name.toLowerCase() === expansionSlug) : undefined
  const heading = testGraph ? 'VISIONS test graph'
    : page === 'account' ? 'Account and settings'
    : page === 'course' ? 'The Master Creator'
    : expansion?.expansion ?? navigation.find(item => item.id === page)?.label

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

  function updateDisplay(preferences: typeof display) {
    try {
      const existing = JSON.parse(readPreferences())
      window.localStorage.setItem(preferenceKey, JSON.stringify({ ...existing, preferences }))
      window.dispatchEvent(new Event(preferenceEvent))
      setDisplayError('')
    } catch { setDisplayError('Display preferences could not be saved on this device.') }
  }

  const openAccount = () => navigate('account')
  const editing = page === 'framework' || Boolean(expansion)

  return <div className={`app-shell simple-nexus ${reduced ? 'reduced-motion' : ''} ${lite ? 'lite-mode' : ''}`}>
    <a href="#main-content" className="skip-link" onClick={event => { event.preventDefault(); document.getElementById('main-content')?.focus() }}>Skip to content</a>
    <header className="topbar">
      <button className="icon-button mobile-menu" type="button" onClick={() => setMenuOpen(value => !value)}
        aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="app-navigation">{menuOpen ? <X size={21}/> : <Menu size={21}/>}</button>
      <a className="brand" href="#dashboard" aria-label="VISIONS Reality Codex dashboard">
        <BrandMark size={39}/><span><strong>VISIONS</strong><small>REALITY CODEX</small></span>
      </a>
      <div className="nexus-header-actions">
        <QuickCapture/>
        <a className="icon-button" href="#account" aria-label="Account and settings" title="Account and settings"><Settings2 size={19}/></a>
      </div>
    </header>
    <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} id="app-navigation">
      <nav aria-label="Main navigation">
        {navigation.map(({ id, label, icon: Icon }) => <a key={id} href={'#' + id}
          className={page === id ? 'nav-link active' : 'nav-link'} aria-current={page === id ? 'page' : undefined}
          onClick={event => { event.preventDefault(); navigate(id) }}>
          <Icon size={17} aria-hidden="true"/> {label}
        </a>)}
        <Link href="/knowledge" className="nav-link"><NotebookPen size={17} aria-hidden="true"/> Second Brain</Link>
      </nav>
    </aside>
    <main id="main-content" className="page examination-page" tabIndex={-1}>
      {page === 'dashboard' ? <>
        <div className="intro"><div>
          <h1>VISIONS <em>Reality Codex</em></h1>
          <p>Ancient wisdom. Modern intelligence.</p>
        </div></div>
        <p className="examination-introduction">Seven letters, three domains, one examination of a whole life.</p>
        <div className="nexus-overview">
          <div className="examination-hero">
            <NeuralNetwork onOpen={openFramework} reduced={reduced} lite={lite}/>
            <Completion answers={store.answers}/>
            <button className="primary-button examination-begin" onClick={openFramework} disabled={store.mode === 'loading'} type="button">Begin the examination.</button>
            {VisionsTestGraph && store.mode === 'account' && <a className="secondary-button" href="#test-graph">Open test graph</a>}
            {store.error && <p role="alert">{store.error}</p>}
          </div>
          <DomainCards answers={store.answers}/>
        </div>
      </> : <>
        <div className="intro inner-intro"><div><h1>{heading}</h1></div></div>
        {editing && <SaveAnswers store={store} onSignIn={openAccount}/>}
        {page === 'framework' && <>
          <FrameworkWorkspace store={store} coreOnly={coreOnly} setCoreOnly={setCoreOnly} focusField={focusField} onFocus={clearFocus}/>
          <ExpansionCards/>
        </>}
        {domain && <DomainSummary domain={domain.name} answers={store.answers}/>}
        {testGraph && VisionsTestGraph && <>
          {store.mode === 'account' && <VisionsTestGraph/>}
          {store.mode === 'loading' && <p role="status">Checking VISIONS sign-in…</p>}
          {store.mode === 'failed' && <p role="alert">{store.error}</p>}
          {(store.mode === 'signed-out' || store.mode === 'device') && <a className="primary-button" href="#account">Sign in to open the test graph</a>}
        </>}
        {page === 'roadmap' && <Roadmap answers={store.answers}/>}
        {page === 'expansions' && (expansion ? <Expansion domain={expansion.name} store={store}/> : <ExpansionCards/>)}
        {page === 'course' && <CourseLibrary key={store.mode === 'account' ? 'signed-in' : 'guest'} onSignIn={openAccount}/>}
        {page === 'account' && <div className="nexus-stack">
          <AccountAccess mode={store.mode}/>
          <section className="panel workspace-surface settings-surface"><h2>Network display</h2>
            <label className="settings-option"><span><strong>Reduce motion</strong><small>Pause the movement of the neural mesh.</small></span>
              <input type="checkbox" checked={reduced} disabled={systemReduced} onChange={event => updateDisplay({ ...display, reduced: event.target.checked })}/></label>
            <label className="settings-option"><span><strong>Lightweight network</strong><small>Use a static scene with fewer particles.</small></span>
              <input type="checkbox" checked={lite} onChange={event => updateDisplay({ ...display, lite: event.target.checked })}/></label>
            {displayError && <p role="alert">{displayError}</p>}
          </section>
        </div>}
      </>}
      <footer className="footer"><span>VISIONS REALITY CODEX</span><span>Technology in service of the human person.</span></footer>
    </main>
  </div>
}
