'use client'

import { useEffect, useRef, useState } from 'react'
import type { IntelligenceGraph } from '@/components/intelligence-graph'
import { NeuralNetwork } from '@/components/neural-network'
import { useLightweightRendering } from '@/components/ambient-background'
import styles from './start.module.css'

export function NetworkDemo({ graph }: { graph: IntelligenceGraph }) {
  const lightweight = useLightweightRendering()
  const frame = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [reduced, setReduced] = useState(true)
  const [selected, setSelected] = useState<string>()
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduced(media.matches)
    sync()
    media.addEventListener('change', sync)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(frame.current!)
    return () => {
      media.removeEventListener('change', sync)
      observer.disconnect()
    }
  }, [])

  const active = graph.nodes.find(node => node.id === selected)
  const links = graph.edges.flatMap(edge => edge.from === selected ? [edge.to] : edge.to === selected ? [edge.from] : [])
  return <div className={styles.demo} ref={frame}>
    <NeuralNetwork graph={graph} lite={lightweight} reduced={reduced || !visible} selected={selected}
      onSelect={node => setSelected(node.id === selected ? undefined : node.id)}/>
    <div className={styles.legend} aria-live="polite">
      {active ? <>
        <button type="button" onClick={() => setSelected(undefined)}>Clear selection</button>
        <strong style={{ color: active.color }}>{active.label}</strong>
      </> : <>Interactive demonstration · Select a planet or explore a sample note.</>}
      <div>{graph.nodes.filter(node => active ? links.includes(node.id) : node.kind === 'capture').map(node =>
          <button type="button" key={node.id} onClick={() => setSelected(node.id)}>{node.label}</button>)}</div>
    </div>
  </div>
}
