import { captureFacets, facetKey, knowledgeDomains, type ItemCard, type KnowledgeFacet } from '@/lib/cognitive'
import { answerCount, coreFields, domains, type Answers, type Domain } from '@/lib/examination'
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
  const established = Object.entries(knowledgeDomains).find(([domain]) => domain.toLowerCase() === facet.value.toLowerCase())?.[1]
  if (established) return established
  const index = [...facet.value.toLowerCase()].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0)
  return tagColors[index % tagColors.length]
}

function memberships(item: ItemCard) {
  return [
    ...(item.domain ? [facetKey('domain', item.domain)] : []),
    ...item.tags.map(value => facetKey('tag', value)),
  ]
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
  const facets = captureFacets(captures).sort((a, b) => a.type.localeCompare(b.type) || b.count - a.count || a.value.localeCompare(b.value))
    .slice(0, lite ? 7 : 11)
  const groups: IntelligenceNode[] = facets.map(facet => ({
    id: facetKey(facet.type, facet.value), label: facet.type === 'tag' ? `#${facet.value}` : facet.value,
    kind: 'domain', facet, count: facet.count, color: facetColor(facet), x: 0, y: 0, z: 0,
  }))
  const grouped = new Set(groups.map(node => node.id))
  if (captures.some(item => !memberships(item).some(key => grouped.has(key)))) {
    groups.push({ id: 'captures', label: 'Captures', kind: 'domain', color: '#b7a0e9', x: 0, y: 0, z: 0 })
  }

  const shown = new Set<string>()
  for (const [i, group] of groups.entries()) {
    const angle = i / groups.length * 2 * Math.PI - .84
    group.x = Math.cos(angle) * .78
    group.y = Math.sin(angle) * .79
    group.z = Math.sin(angle * 2 + .6) * .25
    nodes.push(group)
    edges.push({ from: 'core', to: group.id, kind: 'membership' })

    const members = captures.filter(item => (memberships(item).find(key => grouped.has(key)) ?? 'captures') === group.id)
    for (const [offset, capture] of members.slice(0, lite ? 2 : 4).entries()) {
      const id = `capture:${capture.id}`
      const azimuth = angle + (offset % 2 ? -.12 : .12) * (1 + Math.floor(offset / 2))
      const radius = offset < 2 ? .94 : .64
      nodes.push({ id, label: capture.title, kind: 'capture', capture, color: group.color,
        x: Math.cos(azimuth) * radius, y: Math.sin(azimuth) * radius, z: group.z + (offset % 2 ? .14 : -.12) })
      shown.add(capture.id)
      for (const key of new Set([group.id, ...memberships(capture).filter(key => grouped.has(key))])) {
        edges.push({ from: key, to: id, kind: 'membership' })
      }
    }
  }

  for (const edge of data.edges) {
    if (shown.has(edge.source_id) && shown.has(edge.target_id)) {
      edges.push({ from: `capture:${edge.source_id}`, to: `capture:${edge.target_id}`, kind: 'authored' })
    }
  }
  return { nodes, edges }
}
