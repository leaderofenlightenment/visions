'use client'

import { useEffect, useState } from 'react'
import { readWorkspace, workspaceChanged, type GraphData } from './client'

export const emptyGraph: GraphData = { nodes: [], edges: [] }

export function useKnowledgeGraph(authorized: boolean) {
  const [data, setData] = useState<GraphData>(emptyGraph)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!authorized) return
    let timer: number | undefined
    let pending: AbortController | undefined

    function cancel() {
      window.clearTimeout(timer)
      pending?.abort()
    }

    function load() {
      cancel()
      timer = window.setTimeout(() => {
        const controller = new AbortController()
        pending = controller
        void readWorkspace<GraphData>('?view=graph', { signal: controller.signal }).then(graph => {
          if (!Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) throw new Error('Invalid graph response.')
          if (!controller.signal.aborted) { setData(graph); setError('') }
        }).catch(() => {
          if (!controller.signal.aborted) { setData(emptyGraph); setError('Your saved connections could not be loaded.') }
        })
      }, 110)
    }

    function reset() {
      cancel()
      setData(emptyGraph)
      setError('')
    }

    load()
    window.addEventListener(workspaceChanged, load)
    window.addEventListener('visions-account', reset)
    return () => {
      cancel()
      window.removeEventListener(workspaceChanged, load)
      window.removeEventListener('visions-account', reset)
    }
  }, [authorized])

  return { data: authorized ? data : emptyGraph, error: authorized ? error : '' }
}
