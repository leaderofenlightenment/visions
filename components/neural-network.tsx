'use client'

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { aurora, type Palette } from '@/lib/appearance'
import { drawOrbitalSystem, placeWebLabels, type GraphCamera, type LabelSize } from './neural-scene'
import type { GraphPoint, IntelligenceGraph, IntelligenceNode } from './intelligence-graph'

const initialCamera: GraphCamera = { yaw: .12, pitch: -.27, zoom: 1, panX: 0, panY: 0 }

export function NeuralNetwork({ graph, onSelect, selected, reduced, lite, guide = false, palette = aurora }: {
  graph: IntelligenceGraph
  onSelect: (node: IntelligenceNode) => void
  selected?: string
  reduced: boolean
  lite: boolean
  guide?: boolean
  palette?: Palette
}) {
  const descriptionId = useId()
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const camera = useRef<GraphCamera>({ ...initialCamera })
  const targetCamera = useRef<GraphCamera>({ ...initialCamera })
  const [pan, setPan] = useState(false)
  const drag = useRef<{ id: number; x: number; y: number; pan: boolean } | null>(null)
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const [hovered, setHovered] = useState<string>()
  const highlight = useRef<string | undefined>(undefined)
  const redraw = useRef<(() => void) | undefined>(undefined)
  const lastLayout = useRef(new Map<string, GraphPoint>())
  const tintedGraph = useMemo(() => ({ ...graph, nodes: graph.nodes.map(node => ({ ...node,
    color: node.kind === 'core' ? palette.colors[1] : palette.theme === 'noir' ? (node.kind === 'extension' ? '#F0F0F0' : '#CDCDCD') : node.color,
  })) }), [graph, palette])

  useEffect(() => {
    const element = frame.current
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!element || !surface || !ctx) return

    const animate = !reduced && !lite
    const previous = lastLayout.current
    const starts = tintedGraph.nodes.map(node => {
      const parent = tintedGraph.edges.find(edge => edge.to === node.id && (edge.kind === 'membership' || edge.kind === 'lineage'))?.from
      return previous.get(node.id) ?? (parent ? previous.get(parent) : undefined) ?? node
    })
    let width = 0
    let height = 0
    let x = 0
    let y = 0
    let last = 0
    let animation = 0
    let disposed = false
    const flow: { node?: string; strength: number } = { strength: 0 }
    const labelSizes = new Map<string, LabelSize>()
    const start = performance.now()
    function measureLabels() {
      labelSizes.clear()
      for (const node of tintedGraph.nodes) {
        const button = buttons.current.get(node.id)
        const label = button?.querySelector<HTMLElement>('.node-label')
        const dot = button?.querySelector<HTMLElement>('.node-dot')
        if (label && dot) labelSizes.set(node.id, { width: label.offsetWidth, height: label.offsetHeight, radius: dot.offsetWidth / 2 })
      }
    }
    function paint(now: number) {
      if (!ctx || !width || !height) return
      x += (pointer.current.x - x) * .12
      y += (pointer.current.y - y) * .12
      const time = animate ? (now - start) / 1000 : 0
      const current = camera.current
      const target = targetCamera.current
      const damping = animate ? .27 : 1
      current.yaw += (target.yaw - current.yaw) * damping
      current.pitch += (target.pitch - current.pitch) * damping
      current.zoom += (target.zoom - current.zoom) * damping
      current.panX += (target.panX - current.panX) * damping
      current.panY += (target.panY - current.panY) * damping
      const view = { ...current, yaw: current.yaw + (animate ? x * .09 : 0),
        pitch: current.pitch + (animate ? y * .075 : 0) }
      const progress = animate ? 1 - (1 - Math.min(1, time / .60)) ** 3 : 1
      const layout = progress < 1 ? { ...tintedGraph, nodes: tintedGraph.nodes.map((node, index) => {
        const from = starts[index]
        return { ...node, x: from.x + (node.x - from.x) * progress, y: from.y + (node.y - from.y) * progress,
          z: from.z + (node.z - from.z) * progress }
      }) } : tintedGraph
      lastLayout.current = new Map(layout.nodes.map(node => [node.id, node]))
      if (highlight.current) flow.node = highlight.current
      const strength = highlight.current ? 1 : 0
      flow.strength += (strength - flow.strength) * (animate ? .13 : 1)
      const points = drawOrbitalSystem(ctx, layout, palette, width, height, view, time, lite, guide ? {strength:0} : flow)
      const placements = guide ? undefined : placeWebLabels(points, labelSizes, width, height)
      for (const [id, position] of points) {
        const button = buttons.current.get(id)
        if (!button) continue
        button.style.setProperty('--node-x', `${position.x.toFixed(1)}px`)
        button.style.setProperty('--node-y', `${position.y.toFixed(1)}px`)
        const placement = placements?.get(id)
        if (placement && button.dataset.labelPlacement !== placement) button.dataset.labelPlacement = placement
      }
    }
    redraw.current = () => { measureLabels(); paint(performance.now()) }
    function tick(now: number) {
      if (now - last >= 1000 / 36) {
        paint(now)
        last = now
      }
      animation = requestAnimationFrame(tick)
    }
    const observer = new ResizeObserver(() => {
      width = element.clientWidth
      height = element.clientHeight
      if (!width || !height) return
      const dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 2)
      surface.width = Math.round(width * dpr)
      surface.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      measureLabels()
      paint(performance.now())
    })
    observer.observe(element)
    void document.fonts?.ready.then(() => { if (!disposed) { measureLabels(); paint(performance.now()) } })
    const visibility = animate && typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(animation)
      if (!disposed && entry.isIntersecting) animation = requestAnimationFrame(tick)
    }) : null
    if (visibility) visibility.observe(element)
    else if (animate) animation = requestAnimationFrame(tick)
    return () => {
      disposed = true
      redraw.current = undefined
      visibility?.disconnect()
      observer.disconnect()
      cancelAnimationFrame(animation)
    }
  }, [tintedGraph, palette, lite, reduced, guide])

  useEffect(() => {
    highlight.current = hovered ?? selected
    redraw.current?.()
  }, [hovered, lite, reduced, selected])

  const captures = graph.nodes.filter(node => node.kind === 'capture').length
  const artifacts = graph.nodes.filter(node => node.kind === 'artifact').length
  const active = graph.nodes.find(node => node.id === hovered)
  const selectedId = hovered ?? selected
  const neighbors = new Set(selectedId ? [selectedId] : [])
  for (const edge of graph.edges) {
    if (edge.from === selectedId) neighbors.add(edge.to)
    if (edge.to === selectedId) neighbors.add(edge.from)
  }
  const annotation = active?.kind === 'extension' ? `${active.label} · ${active.count} of 7 core fields answered`
    : active?.artifact?.summary || active?.label

  function movePointer(event: PointerEvent<HTMLDivElement>) {
    const pressed = drag.current
    if (pressed && pressed.id === event.pointerId) {
      const motion = targetCamera.current
      const dx = event.clientX - pressed.x
      const dy = event.clientY - pressed.y
      if (pressed.pan) {
        motion.panX = Math.max(-.65, Math.min(.65, motion.panX + dx / event.currentTarget.clientWidth))
        motion.panY = Math.max(-.65, Math.min(.65, motion.panY + dy / event.currentTarget.clientHeight))
      } else {
        motion.yaw += dx * .009
        motion.pitch = Math.max(-1.15, Math.min(1.15, motion.pitch + dy * .009))
      }
      pressed.x = event.clientX
      pressed.y = event.clientY
      if (reduced || lite) redraw.current?.()
      return
    }
    if (reduced || lite || event.pointerType !== 'mouse') return
    const rect = event.currentTarget.getBoundingClientRect()
    pointer.current = { x: (event.clientX - rect.left) / rect.width * 2 - 1, y: (event.clientY - rect.top) / rect.height * 2 - 1 }
  }

  function zoom(factor: number) {
    const motion = targetCamera.current
    motion.zoom = Math.max(.70, Math.min(1.7, motion.zoom * factor))
    if (reduced || lite) redraw.current?.()
  }

  return <section className={guide?"guide-network":"network-panel"} aria-label={guide?"Nexus visualization":"VISIONS orbital knowledge graph"}>
    {!guide && <div className="network-heading"><span>VISIONS INTELLIGENCE NETWORK</span>
      <small>{captures || artifacts
        ? [captures ? `${captures} ${captures === 1 ? 'capture' : 'captures'}` : '',
          artifacts ? `${artifacts} ${artifacts === 1 ? 'artifact' : 'artifacts'}` : ''].filter(Boolean).join(' · ')
        : 'Mind · Body · Soul'}</small>
    </div>}
    <div className="network-frame" ref={frame} onPointerMove={movePointer}
      onPointerDown={event => {
        if (event.button !== 0 || event.target !== event.currentTarget) return
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, pan: pan || event.shiftKey }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onLostPointerCapture={() => { drag.current = null }}
      onPointerLeave={() => { pointer.current = { x: 0, y: 0 } }}>
      <canvas ref={canvas} aria-hidden="true"/>
      {tintedGraph.nodes.map(node => {
        // Node and browser trig can differ by a few ulps. Serialize stable fallback positions for hydration.
        const style = {
          '--node-color': node.color,
          '--node-x': `${(50 + node.x * 37).toFixed(3)}%`,
          '--node-y': `${(50 + node.y * 41).toFixed(3)}%`,
        } as CSSProperties
        return <button key={node.id} ref={element => {
          if (element) buttons.current.set(node.id, element)
          else buttons.current.delete(node.id)
        }} className={`intelligence-node node-${node.kind}${selectedId === node.id ? ' is-selected' : ''}${selectedId && !neighbors.has(node.id) ? ' is-dimmed' : ''}`}
        style={style} type="button"
        data-domain-label={node.facet?.type === 'catalog' ? '' : undefined}
        data-label-placement={node.facet?.type === 'catalog' ? node.x < 0 ? 'left' : 'right' : 'below'}
        tabIndex={guide && node.kind!=='core'?-1:undefined}
        aria-hidden={guide && node.kind!=='core'?true:undefined}
        aria-label={guide ? (node.kind==='core'?'Talk with Nexus':undefined) : node.kind === 'extension' ? `${node.label} extension` : node.label}
        aria-describedby={guide?undefined:node.kind === 'extension' || node.artifact?.summary ? descriptionId + node.id : undefined}
        onFocus={() => setHovered(node.id)} onBlur={() => setHovered(undefined)}
        onPointerEnter={() => setHovered(node.id)} onPointerLeave={() => setHovered(undefined)}
        onClick={() => onSelect(node)}>
          <span className="node-dot" aria-hidden="true"/>
          {!guide && node.kind === 'extension' && <span className="sr-only" id={descriptionId + node.id}>{node.count} of 7 core fields answered</span>}
          {!guide && node.artifact?.summary && <span className="sr-only" id={descriptionId + node.id}>{node.artifact.summary}</span>}
          {!guide && (node.kind !== 'capture' || captures <= 12 || node.id === selectedId) && <span className="node-label" aria-hidden="true">{node.label}</span>}
        </button>
      })}
      {!guide && annotation && <span className="network-tooltip" aria-hidden="true">{annotation}</span>}
    </div>
    {!guide && <div className="network-controls">
      <span>{pan ? 'Drag to pan' : 'Drag to rotate'} <span className="orbit-hint">· Hover or focus a planet to trace its links</span></span>
      <div role="group" aria-label="Graph view">
        <button type="button" aria-label="Zoom out" onClick={() => zoom(1 / 1.16)}>−</button>
        <button type="button" aria-label="Zoom in" onClick={() => zoom(1.16)}>+</button>
        <button type="button" aria-pressed={pan} onClick={() => setPan(value => !value)}>Pan</button>
        <button type="button" onClick={() => {
          targetCamera.current = { ...initialCamera }; pointer.current = { x: 0, y: 0 }
          if (reduced || lite) redraw.current?.()
        }}>Reset view</button>
      </div>
    </div>}
  </section>
}
