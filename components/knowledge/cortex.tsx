'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import dynamic from 'next/dynamic'
import { Maximize2, Network } from 'lucide-react'
import { graphColor, knowledgeDomains, relations } from '@/lib/cognitive'
import { readWorkspace, type GraphData } from './client'

const ThreeCortex = dynamic(() => import('./three-cortex').then(module => module.ThreeCortex), { ssr: false, loading: () => <p role="status">Loading the 3D canvas…</p> })
const blank: GraphData = { nodes: [], edges: [] }
const motionQuery = '(prefers-reduced-motion: reduce)'
function subscribeMotion(listener: () => void) {
  const preferred = window.matchMedia(motionQuery)
  preferred.addEventListener('change', listener)
  return () => preferred.removeEventListener('change', listener)
}
const readMotion = () => window.matchMedia(motionQuery).matches

export type GraphExample = {
  data: GraphData
  notes: Readonly<Record<string, readonly { label: string; text: string }[]>>
}

export function Cortex({ root, onRootChange, onOpen, refresh = 0, example }: {
  root?: string; onRootChange: (value?: string) => void; onOpen?: (id: string) => void; refresh?: number; example?: GraphExample
}) {
  const [workspaceData, setWorkspaceData] = useState<GraphData | null>(null)
  const [selected, setSelected] = useState<string | null>(root ?? example?.data.nodes[0]?.id ?? null)
  const [error, setError] = useState('')
  const [domain, setDomain] = useState('')
  const [relation, setRelation] = useState('')
  const [depth, setDepth] = useState(2)
  const [needle, setNeedle] = useState('')
  const [flat, setFlat] = useState(false)
  const [webgl, setWebgl] = useState(true)
  const [rotate, setRotate] = useState(false)
  const [opacity, setOpacity] = useState(.45)
  const [scale, setScale] = useState(1)
  const [distance, setDistance] = useState(24)
  const stage = useRef<HTMLDivElement>(null)
  const reduced = useSyncExternalStore(subscribeMotion, readMotion, () => true)
  const unavailable = useCallback(() => setWebgl(false), [])
  const select = useCallback((id: string) => setSelected(id), [])

  useEffect(() => {
    if (example) return
    const query = new URLSearchParams({ view: 'graph', depth: String(depth) })
    if (root) query.set('root', root)
    if (domain) query.set('domain', domain)
    if (relation) query.set('relation', relation)
    const pending = new AbortController()
    void readWorkspace<GraphData>('?' + query, { signal: pending.signal }).then(next => {
      if (!pending.signal.aborted) { setWorkspaceData(next); setError('') }
    }).catch(error => {
      if (!pending.signal.aborted) {
        setWorkspaceData(blank)
        setError(error instanceof Error ? error.message : 'Could not load the graph.')
      }
    })
    return () => pending.abort()
  }, [root, depth, domain, relation, refresh, example])

  const exampleData = useMemo(() => example && filterExampleGraph(example.data, root, depth, domain, relation), [example, root, depth, domain, relation])
  const data = exampleData ?? workspaceData

  const item = data?.nodes.find(node => node.id === selected)
  const names = new Map(data?.nodes.map(node => [node.id, node.title]))
  const domainNames = example ? example.data.nodes.map(node => node.domain) : [...Object.keys(knowledgeDomains), ...(data?.nodes.map(node => node.domain) ?? [])]
  const visibleDomains = [...new Set(domainNames.filter(Boolean))].sort()
  const matches = data?.nodes.filter(node => node.title.toLowerCase().includes(needle.trim().toLowerCase())) ?? []

  return <section aria-label="Semantic Cortex" className="cortex">
    <div className="cortex-toolbar">
      <div className="cortex-filters">
        <label>Domain<select value={domain} onChange={event => setDomain(event.target.value)}><option value="">All domains</option>{visibleDomains.map(name => <option key={name}>{name}</option>)}</select></label>
        <label>Relationship<select value={relation} onChange={event => setRelation(event.target.value)}><option value="">All relationships</option>{relations.map(value => <option key={value}>{value}</option>)}</select></label>
        {root && <label>Local depth<select value={depth} onChange={event => setDepth(Number(event.target.value))}>{[1,2,3].map(value => <option key={value}>{value}</option>)}</select></label>}
      </div>
      <div className="knowledge-actions">
        {root && <button className="secondary-button" type="button" onClick={() => onRootChange(undefined)}>Global graph</button>}
        <button className="secondary-button" type="button" aria-pressed={flat || !webgl} disabled={!webgl} onClick={() => setFlat(value => !value)}>{flat || !webgl ? '2D view' : '3D view'}</button>
        <button className="secondary-button" type="button" aria-pressed={rotate} disabled={reduced || flat || !webgl} onClick={() => setRotate(value => !value)}>Auto rotate</button>
      </div>
    </div>
    <div className="cortex-layout">
      <div className="cortex-stage" ref={stage}>
        <div className="cortex-stage-label"><span><Network size={15}/> {example ? 'Simulated completion' : root ? 'Local graph' : 'Global graph'}</span>
          {typeof document !== 'undefined' && document.fullscreenEnabled && <button className="icon-button" aria-label="Toggle fullscreen graph" type="button" onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen()
            else void stage.current?.requestFullscreen()
          }}><Maximize2 size={16}/></button>}
        </div>
        {error && <p className="cortex-message" role="alert">{error}</p>}
        {!data && <p className="cortex-message" role="status">Loading your graph…</p>}
        {data && !data.nodes.length && !error && <p className="cortex-message">{example ? 'No examples match these filters.' : 'Your saved items appear here. Link two notes to draw a connection.'}</p>}
        {data && data.nodes.length > 0 && (flat || !webgl
          ? <FlatGraph data={data} selected={selected} select={select} opacity={opacity} scale={scale}/>
          : <ThreeCortex data={data} selected={selected} onSelect={select} onUnavailable={unavailable}
            options={{ rotate, reduced, opacity, scale, distance }}/>)}
        {data && data.nodes.length > 0 && <p className="cortex-count">{data.nodes.length} nodes · {data.edges.length} relationships{data.nodes.length === 100 ? ' · View limit' : ''}</p>}
      </div>
      <aside className="panel workspace-surface cortex-inspector" aria-label="Graph inspector">
        <label>Find a node<input value={needle} onChange={event => setNeedle(event.target.value)} placeholder="Search the visible graph"/></label>
        <div className="cortex-results">
          {matches.map(node => <button type="button" className="knowledge-inline" aria-pressed={node.id === selected} key={node.id} onClick={() => select(node.id)}>
            <span style={{ background: graphColor(node) }}/>{node.title}
          </button>)}
        </div>
        {item && <>
          <h2>{item.title}</h2>
          <p>{item.kind} {item.domain && ' · ' + item.domain}</p>
          {example ? example.notes[item.id]?.map(({ label, text }) => <div className="cortex-example-answer" key={label}>
            <h3>{label}</h3><p>{text}</p>
          </div>) : <p className="muted">Edited {new Date(item.updated_at).toLocaleDateString()}</p>}
          <div className="knowledge-actions">
            {onOpen && <button className="primary-button" type="button" onClick={() => onOpen(item.id)}>Open item</button>}
            {root !== item.id && <button className="secondary-button" type="button" onClick={() => onRootChange(item.id)}>Local graph</button>}
          </div>
          <h3>Connected items</h3>
          {data?.edges.filter(edge => edge.source_id === item.id || edge.target_id === item.id).map((edge, i) => {
            const neighbor = edge.source_id === item.id ? edge.target_id : edge.source_id
            return <div className="cortex-relationship" key={neighbor + i}>
              <button className="knowledge-inline" type="button" onClick={() => select(neighbor)}>{names.get(neighbor)}</button>
              <small>{edge.relation} · {example ? 'Example relationship' : edge.origin === 'wiki' ? 'Wiki link' : 'User authored'}</small>
              {edge.source_note && <p>{edge.source_note}</p>}
            </div>
          })}
        </>}
        <details><summary>Graph display</summary>
          <label>Node size<input type="range" min=".5" max="2" step=".1" value={scale} onChange={event => setScale(Number(event.target.value))}/></label>
          <label>Edge opacity<input type="range" min=".1" max="1" step=".05" value={opacity} onChange={event => setOpacity(Number(event.target.value))}/></label>
          <label>Connection distance<input type="range" min="12" max="42" step="1" value={distance} disabled={flat || !webgl} onChange={event => setDistance(Number(event.target.value))}/></label>
        </details>
      </aside>
    </div>
  </section>
}

function filterExampleGraph(data: GraphData, root: string | undefined, depth: number, domain: string, relation: string): GraphData {
  if (!root && !domain && !relation) return data
  const edges = data.edges.filter(edge => !relation || edge.relation === relation)
  const reachable = new Set(root ? [root] : data.nodes.map(node => node.id))
  for (let distance = 0; root && distance < depth; distance++) {
    const current = new Set(reachable)
    for (const edge of edges) {
      if (current.has(edge.source_id)) reachable.add(edge.target_id)
      if (current.has(edge.target_id)) reachable.add(edge.source_id)
    }
  }
  const nodes = data.nodes.filter(node => reachable.has(node.id) && (!domain || node.domain === domain))
  const visible = new Set(nodes.map(node => node.id))
  return { nodes, edges: edges.filter(edge => visible.has(edge.source_id) && visible.has(edge.target_id)) }
}

function FlatGraph({ data, selected, select, opacity, scale }: {
  data: GraphData; selected: string | null; select: (id: string) => void; opacity: number; scale: number
}) {
  const positions = new Map(data.nodes.map((node, index) => {
    const angle = (index + 1) * 2.39996
    const radius = Math.sqrt((index + 1) / data.nodes.length) * 175
    return [node.id, [320 + radius * Math.cos(angle) * 1.4, 210 + radius * Math.sin(angle)]] as const
  }))
  return <svg className="cortex-flat" viewBox="0 0 640 420" aria-label="2D knowledge graph">
    {data.edges.map((edge, index) => {
      const start = positions.get(edge.source_id)
      const finish = positions.get(edge.target_id)
      if (!start || !finish) return null
      const active = selected === edge.source_id || selected === edge.target_id
      return <line key={index} x1={start[0]} y1={start[1]} x2={finish[0]} y2={finish[1]}
        stroke={active ? '#edd8ff' : '#9776b4'} opacity={active ? 1 : opacity} strokeWidth={active ? 2 : 1}/>
    })}
    {data.nodes.map(node => {
      const [x, y] = positions.get(node.id)!
      return <circle key={node.id} cx={x} cy={y} r={(node.id === selected ? 8 : 5) * scale} fill={graphColor(node)}
        tabIndex={0} role="button" aria-label={node.title} onClick={() => select(node.id)}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(node.id) } }}><title>{node.title}</title></circle>
    })}
  </svg>
}
