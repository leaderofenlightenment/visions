'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { aurora, type Palette } from '@/lib/appearance'
import { knowledgeDomains } from '@/lib/knowledge-domains'
import { buildNeuralScene, drawIntelligenceLinks, drawNeuralScene } from './neural-scene'
import type { IntelligenceGraph, IntelligenceNode } from './intelligence-graph'

const spectrum = `linear-gradient(90deg, ${knowledgeDomains.slice(1).reverse().map(domain => domain.color).join(', ')})`

export function NeuralNetwork({ graph, onSelect, selected, reduced, lite, palette = aurora }: {
  graph: IntelligenceGraph
  onSelect: (node: IntelligenceNode) => void
  selected?: string
  reduced: boolean
  lite: boolean
  palette?: Palette
}) {
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const [hovered, setHovered] = useState<string>()
  const highlight = useRef<string | undefined>(undefined)
  const redraw = useRef<(() => void) | undefined>(undefined)
  const tintedGraph = useMemo(() => ({ ...graph, nodes: graph.nodes.map(node => ({ ...node,
    color: node.kind === 'core' ? palette.colors[1] : palette.theme === 'noir' ? (node.kind === 'extension' ? '#F0F0F0' : '#CDCDCD') : node.color,
  })) }), [graph, palette])

  useEffect(() => {
    const element = frame.current
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!element || !surface || !ctx) return

    const scene = buildNeuralScene(lite, palette)
    const animate = !reduced && !lite
    let width = 0
    let height = 0
    let x = 0
    let y = 0
    let last = 0
    let animation = 0
    const start = performance.now()
    function paint(now: number) {
      if (!ctx || !width || !height) return
      x += (pointer.current.x - x) * .12
      y += (pointer.current.y - y) * .12
      const time = animate ? (now - start) / 1000 : 0
      const tiltX = animate ? x : 0
      const tiltY = animate ? y : 0
      drawNeuralScene(ctx, scene, palette, width, height, time, tiltX, tiltY)
      const points = drawIntelligenceLinks(ctx, tintedGraph, palette, width, height, time, tiltX, tiltY, highlight.current)
      for (const [id, position] of points) {
        const button = buttons.current.get(id)
        if (!button) continue
        button.style.setProperty('--node-x', `${position.x.toFixed(1)}px`)
        button.style.setProperty('--node-y', `${position.y.toFixed(1)}px`)
      }
    }
    redraw.current = () => paint(performance.now())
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
      paint(performance.now())
    })
    observer.observe(element)
    if (animate) animation = requestAnimationFrame(tick)
    return () => {
      redraw.current = undefined
      observer.disconnect()
      cancelAnimationFrame(animation)
    }
  }, [tintedGraph, palette, lite, reduced])

  useEffect(() => {
    highlight.current = hovered ?? selected
    if (reduced || lite) redraw.current?.()
  }, [hovered, lite, reduced, selected])

  const captures = graph.nodes.filter(node => node.kind === 'capture').length
  const active = graph.nodes.find(node => node.id === hovered)
  const annotation = active?.kind === 'extension' ? `${active.label} · ${active.count} of 7 core fields answered`
    : active?.kind === 'capture' || active?.kind === 'domain' ? active.label : null

  return <section className="network-panel" aria-label="VISIONS neural network">
    <div className="network-heading"><span>VISIONS INTELLIGENCE NETWORK</span>
      <small>{captures > 0 ? `${captures} ${captures === 1 ? 'capture' : 'captures'} shown` : 'Mind · Body · Soul'}</small>
    </div>
    <div className="network-frame" ref={frame}
      onPointerMove={event => {
        if (reduced || lite || event.pointerType !== 'mouse') return
        const rect = event.currentTarget.getBoundingClientRect()
        pointer.current = { x: (event.clientX - rect.left) / rect.width * 2 - 1, y: (event.clientY - rect.top) / rect.height * 2 - 1 }
      }}
      onPointerLeave={() => { pointer.current = { x: 0, y: 0 } }}>
      <canvas ref={canvas} aria-hidden="true"/>
      {tintedGraph.nodes.map(node => {
        // Node and browser trig can differ by a few ulps. Serialize stable fallback positions for hydration.
        const style = {
          '--node-color': node.color,
          '--node-x': `${(50 + node.x * 30.2).toFixed(3)}%`,
          '--node-y': `${(50 + node.y * 35.7).toFixed(3)}%`,
        } as CSSProperties
        return <button key={node.id} ref={element => {
          if (element) buttons.current.set(node.id, element)
          else buttons.current.delete(node.id)
        }} className={`intelligence-node node-${node.kind}${selected === node.id ? ' is-selected' : ''}`}
        style={style} type="button"
        data-domain-label={node.facet?.type === 'catalog' ? Math.abs(node.x) < .09 ? 'above' : node.x < 0 ? 'left' : 'right' : undefined}
        aria-label={node.kind === 'extension' ? `${node.label} extension` : node.label}
        aria-description={node.kind === 'extension' ? `${node.count} of 7 core fields answered` : undefined}
        onFocus={() => setHovered(node.id)} onBlur={() => setHovered(undefined)}
        onPointerEnter={() => setHovered(node.id)} onPointerLeave={() => setHovered(undefined)}
        onClick={() => onSelect(node)}>
          <span className="node-dot" aria-hidden="true"/>
          {node.kind !== 'capture' && <span className="node-label" aria-hidden="true">{node.label}</span>}
        </button>
      })}
      {annotation && <span className="network-tooltip" aria-hidden="true">{annotation}</span>}
    </div>
    <div className="network-spectrum" aria-hidden="true" style={{ background: palette.theme === 'noir' ? palette.gradient : spectrum }}/>
  </section>
}
