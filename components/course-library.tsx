'use client'

import { CardDither } from './ambient-background'
import { useEffect, useState } from 'react'
import { BookOpen, ChevronRight } from 'lucide-react'
import type { CourseMaterial } from '@/lib/course'
import { CourseReader } from './course-reader'
import { CourseAssistant } from './course-assistant'
import { Dialog } from './dialog'

function CourseResource({ material, catalog, onRead }: {
  material: CourseMaterial; catalog: CourseMaterial[]; onRead: (id: string) => void
}) {
  const children = catalog.filter(item => item.parent === material.id)
  return <li className="course-resource">
    <button className="course-resource-button neon-card" aria-label={'Read ' + material.title} type="button" onClick={() => onRead(material.id)}>
      <BookOpen size={16} aria-hidden="true"/><span>{material.title}</span><ChevronRight size={15} aria-hidden="true"/>
    </button>
    {children.length > 0 && <ul className="course-tree">
      {children.map(item => <CourseResource key={item.id} material={item} catalog={catalog} onRead={onRead}/>)}
    </ul>}
  </li>
}

export function CourseLibrary({ onSignIn }: { onSignIn: () => void }) {
  const [result, setResult] = useState<{ materials: CourseMaterial[] } | { error: string; status: number } | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const pending = new AbortController()
    fetch('/api/course', { cache: 'no-store', signal: pending.signal })
      .then(async response => {
        const data = await response.json()
        if (pending.signal.aborted) return
        setResult(response.ok ? data : { error: data.error, status: response.status })
      }).catch(() => {
        if (!pending.signal.aborted) setResult({ error: 'Could not open the course. Try again shortly.', status: 503 })
      })
    return () => pending.abort()
  }, [retry])

  if (!result) return <div className="panel workspace-surface" role="status">Checking course access…</div>
  if ('error' in result) return <div className="panel workspace-surface">
    <p role="status">{result.error}</p>
    {result.status === 401 ? <button className="primary-button" type="button" onClick={onSignIn}>Sign in</button>
      : result.status >= 500 && <button className="secondary-button" type="button" onClick={() => { setResult(null); setRetry(value => value + 1) }}>Try again</button>}
  </div>

  const materials = result.materials.filter(item => item.group === 'Lessons')
  const roots = materials.filter(item => !item.parent || !materials.some(parent => parent.id === item.parent))
  const active = materials.find(item => item.id === selected)
  return <div className="nexus-stack">
    <section className="panel workspace-surface course-catalog neon-card">
      <CardDither/>
      <h2>Lessons</h2>
      <ul className="course-tree">
        {roots.map(item => <CourseResource key={item.id} material={item} catalog={materials} onRead={setSelected}/>)}
      </ul>
    </section>
    <CourseAssistant onOpen={setSelected}/>
    {active && <Dialog title={active.title} label="THE MASTER CREATOR" onClose={() => setSelected(null)}>
      <CourseReader key={active.id} material={active} catalog={materials} onOpen={setSelected}/>
    </Dialog>}
  </div>
}
