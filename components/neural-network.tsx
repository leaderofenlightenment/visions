'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Brain, Heart, Leaf, Waypoints } from 'lucide-react'
import { BrandMark } from './brand'
import { buildNeuralScene, drawIntelligenceLinks, drawNeuralScene } from './neural-scene'
import type { IntelligenceGraph, IntelligenceNode } from './intelligence-graph'

const extensionIcons = { Mind: Brain, Body: Leaf, Soul: Heart }

export function NeuralNetwork({ graph, onSelect, selected, reduced, lite }: {
  graph: IntelligenceGraph
  onSelect: (node: IntelligenceNode) => void
  selected?: string
  reduced: boolean
  lite: boolean
}) {
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointer = useRef({ x: 0, y: 0 })
  const buttons = useRef(new Map<string, HTMLButtonElement>())
  const [hovered, setHovered] = useState<string>()
  const highlight = useRef<string | undefined>(undefined)
  const redraw = useRef<(() => void) | undefined>(undefined)

  useEffect(() => {
    const element = frame.current
    const surface = canvas.current
    const ctx = surface?.getContext('2d')
    if (!element || !surface || !ctx) return

    const scene = buildNeuralScene(lite)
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
      ctx.globalAlpha = graph.nodes.length > 4 ? .22 : .35
      drawNeuralScene(ctx, scene, width, height, time, tiltX, tiltY)
      ctx.globalAlpha = 1
      const points = drawIntelligenceLinks(ctx, graph, width, height, time, tiltX, tiltY, highlight.current)
      for (const [id, position] of points) {
        const button = buttons.current.get(id)
        if (!button) continue
        button.style.setProperty('--node-x', `${position.x.toFixed(1)}px`)
        button.style.setProperty('--node-y', `${position.y.toFixed(1)}px`)
      }
    }
    redraw.current = () => paint(performance.now())
    function tick(now: number) {
      if (now - last >= 1000 / 42) {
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
  }, [graph, lite, reduced])

  useEffect(() => {
    highlight.current = hovered ?? selected
    if (reduced || lite) redraw.current?.()
  }, [hovered, lite, reduced, selected])

  const captures = graph.nodes.filter(node => node.kind === 'capture').length
  const active = graph.nodes.find(node => node.id === hovered)

  return <section className="network-panel" aria-label="VISIONS neural network">
    <div className="network-heading"><span><Waypoints size={14}/> VISIONS INTELLIGENCE NETWORK</span>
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
      {graph.nodes.map(node => {
        const Icon = node.extension && extensionIcons[node.extension]
        const style = {
          '--node-color': node.color,
          '--node-x': `${50 + node.x * 44.5}%`,
          '--node-y': `${50 + node.y * 44.1}%`,
        } as CSSProperties
        return <button key={node.id} ref={element => {
          if (element) buttons.current.set(node.id, element)
          else buttons.current.delete(node.id)
        }} className={`intelligence-node node-${node.kind}${node.kind === 'core' ? ' core-orb' : ''}${selected === node.id ? ' is-selected' : ''}`}
        style={style} type="button" title={node.kind === 'capture' ? node.label : undefined}
        aria-label={node.kind === 'extension' ? `${node.label} extension` : node.label}
        onFocus={() => setHovered(node.id)} onBlur={() => setHovered(undefined)}
        onPointerEnter={() => setHovered(node.id)} onPointerLeave={() => setHovered(undefined)}
        onClick={() => onSelect(node)}>
          {node.kind === 'core' && <><BrandMark size={54}/><strong>VISIONS</strong><small>FRAMEWORK</small></>}
          {Icon && <><Icon size={21}/><strong>{node.label}</strong><small>{node.count}/7</small></>}
          {node.kind === 'domain' && <><i aria-hidden="true"/><span>{node.label}</span></>}
          {node.kind === 'capture' && <i aria-hidden="true"/>}
        </button>
      })}
      {active?.kind === 'capture' && <span className="network-tooltip">{active.label}</span>}
    </div>
  </section>
}
