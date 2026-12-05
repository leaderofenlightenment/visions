import { captureCategories, captureFacets, facetKey, facetLabel, type ItemCard, type KnowledgeFacet } from '@/lib/cognitive'
import { answerCount, coreFields, domains, type Answers, type Domain } from '@/lib/examination'
import { knowledgeDomain } from '@/lib/knowledge-domains'
import type { GraphData } from './knowledge/client'

export type GraphPoint = { x: number; y: number; z: number }
export type IntelligenceNode = GraphPoint & {
  id: string; label: string; color: string; kind: 'core' | 'extension' | 'domain' | 'capture'
  extension?: Domain; facet?: KnowledgeFacet; capture?: ItemCard; count?: number
}
export type IntelligenceEdge = { from: string; to: string; kind: 'structure' | 'membership' | 'authored' }
export type IntelligenceGraph = { nodes: IntelligenceNode[]; edges: IntelligenceEdge[] }

const extensionGeometry = {
  Mind: { x: 0, y: -.47, z: .18, color: '#70cbff' },
  Body: { x: -.41, y: .31, z: .16, color: '#77ebbd' },
  Soul: { x: .41, y: .31, z: -.13, color: '#f4a0df' },
}
const tagColors = ['#54d6f5', '#9f99ff', '#e981f3', '#f6ad82', '#7adbc7', '#c1a2fb']

export function facetColor(facet: KnowledgeFacet) {
  const established = facet.type === 'catalog' ? knowledgeDomain(facet.value)?.color : undefined
  if (established) return established
  const index = [...facet.value.toLowerCase()].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0)
  return tagColors[index % tagColors.length]
}

export function buildIntelligenceGraph(data: GraphData, answers: Answers, lite: boolean): IntelligenceGraph {
  const nodes: IntelligenceNode[] = [{ id: 'core', label: 'VISIONS Core', kind: 'core', x: 0, y: 0, z: 0, color: '#be8eff' }]
  const edges: IntelligenceEdge[] = []
  for (const { name } of domains) {
    const id = `extension:${name}`
    nodes.push({ id, label: name, kind: 'extension', extension: name, ...extensionGeometry[name],
      count: answerCount(answers, coreFields.filter(field => field.domain === name)) })
    edges.push({ from: 'core', to: id, kind: 'structure' })
  }

  const captures = data.nodes.filter(item => item.state !== 'archived')
  const facets = captureFacets(captures)
  const builtIn = facets.filter(facet => facet.type === 'catalog')
  const custom = facets.filter(facet => facet.type !== 'catalog').sort((a, b) => b.count - a.count).slice(0, lite ? 3 : 5)
  const groups = new Map<string, IntelligenceNode>()
  function addGroup(facet: KnowledgeFacet, angle: number, radius: number) {
    const id = facetKey(facet.type, facet.value)
    groups.set(id, { id, label: facetLabel(facet), kind: 'domain', facet, count: facet.count, color: facetColor(facet),
      x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: 0 })
  }
  builtIn.forEach((facet, index) => addGroup(facet, -.5 * Math.PI + index / builtIn.length * 2 * Math.PI, 1))
  custom.forEach((facet, index) => addGroup(facet, .64 + index / custom.length * 2 * Math.PI, .66))

  const anchors = new Map<string, number>()
  const captureNodes: IntelligenceNode[] = []
  const shown = new Set<string>()
  for (const capture of captures) {
    const memberships = captureCategories(capture).map(facet => facetKey(facet.type, facet.value)).filter(key => groups.has(key))
    let group = groups.get(memberships[0])
    if (!group) {
      group = { id: 'captures', label: 'Captures', kind: 'domain', color: '#b7a0e9', x: 0, y: .66, z: 0 }
      groups.set(group.id, group)
    }
    const offset = anchors.get(group.id) ?? 0
    if (offset >= (lite ? 2 : 4)) continue
    anchors.set(group.id, offset + 1)

    const id = `capture:${capture.id}`
    const angle = Math.atan2(group.y, group.x) + (offset % 2 ? -.14 : .14) * (1 + Math.floor(offset / 2))
    const radius = group.facet?.type === 'catalog' ? (offset < 2 ? .83 : .74) : (offset < 2 ? .51 : .80)
    captureNodes.push({ id, label: capture.title, kind: 'capture', capture, color: group.color,
      x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, z: offset % 2 ? .13 : -.10 })
    shown.add(capture.id)
    for (const key of memberships.length ? memberships : [group.id]) {
      edges.push({ from: key, to: id, kind: 'membership' })
    }
  }

  for (const group of groups.values()) {
    nodes.push(group)
    edges.push({ from: 'core', to: group.id, kind: 'membership' })
  }
  nodes.push(...captureNodes)

  for (const edge of data.edges) {
    if (shown.has(edge.source_id) && shown.has(edge.target_id)) {
      edges.push({ from: `capture:${edge.source_id}`, to: `capture:${edge.target_id}`, kind: 'authored' })
    }
  }
  return { nodes, edges }
}
