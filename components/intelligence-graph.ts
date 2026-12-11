import { captureCategories, captureFacets, facetKey, facetLabel, type ItemCard, type KnowledgeFacet } from '@/lib/cognitive'
import { answerCount, coreFields, domains, type Answers, type Domain } from '@/lib/examination'
import { knowledgeDomain, type KnowledgeDomainId } from '@/lib/knowledge-domains'
import { artifactAgentId, studioAgentKey, studioSkillNodes, type ArtifactCard, type CreativeSkill } from '@/lib/studio/types'
import type { GraphData } from './knowledge/client'

export type GraphPoint = { x: number; y: number; z: number }
export type IntelligenceNode = GraphPoint & {
  id: string; label: string; color: string; kind: 'core' | 'extension' | 'domain' | 'capture' | 'agent' | 'skill' | 'artifact'
  extension?: Domain; facet?: KnowledgeFacet; capture?: ItemCard; count?: number; skill?: CreativeSkill; artifact?: ArtifactCard
}
export type IntelligenceEdge = { from: string; to: string; kind: 'structure' | 'taxonomy' | 'membership' | 'authored' | 'lineage' }
export type IntelligenceGraph = { nodes: IntelligenceNode[]; edges: IntelligenceEdge[] }

const extensionGeometry = {
  Mind: { x: -.49, y: -.22, z: .14, color: '#70cbff' },
  Body: { x: -.12, y: .48, z: .22, color: '#77ebbd' },
  Soul: { x: .46, y: .13, z: -.13, color: '#f4a0df' },
}

// Starting positions give the three branches room to grow. Only catalog routes use this map.
const taxonomy: Record<KnowledgeDomainId, { start: GraphPoint; routes: readonly Domain[] }> = {
  sublime: { start: { x: .39, y: -.82, z: .33 }, routes: ['Soul'] },
  'self-mastery': { start: { x: -.36, y: .41, z: -.35 }, routes: ['Body', 'Mind'] },
  philosophy: { start: { x: -.35, y: -.78, z: .20 }, routes: ['Mind'] },
  psychology: { start: { x: .11, y: -.54, z: -.27 }, routes: ['Soul', 'Mind'] },
  relationships: { start: { x: .83, y: .46, z: .27 }, routes: ['Soul'] },
  'systems-thinking': { start: { x: -.70, y: -.57, z: -.34 }, routes: ['Mind', 'Body'] },
  'technology-ai': { start: { x: -.97, y: .14, z: .29 }, routes: ['Mind'] },
  'health-vitality': { start: { x: .09, y: .86, z: .21 }, routes: ['Body'] },
  'lifestyle-values': { start: { x: -.46, y: .78, z: -.17 }, routes: ['Body', 'Soul'] },
  'creativity-art': { start: { x: -.96, y: -.28, z: .30 }, routes: ['Mind', 'Soul'] },
  anthropology: { start: { x: .74, y: -.16, z: -.30 }, routes: ['Soul', 'Mind'] },
  'business-income': { start: { x: -.76, y: .50, z: -.05 }, routes: ['Mind'] },
  'theology-spirituality': { start: { x: .77, y: -.61, z: .18 }, routes: ['Soul'] },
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

  const captures = data.nodes.filter(item => item.state !== 'archived').slice(0, lite ? 36 : 72)
  const facets = captureFacets(captures)
  const builtIn = facets.filter(facet => facet.type === 'catalog')
  const custom = facets.filter(facet => facet.type !== 'catalog').sort((a, b) => b.count - a.count).slice(0, lite ? 3 : 5)
  const groups = new Map<string, IntelligenceNode>()
  function addGroup(facet: KnowledgeFacet, start: GraphPoint) {
    const id = facetKey(facet.type, facet.value)
    groups.set(id, { id, label: facetLabel(facet), kind: 'domain', facet, count: facet.count, color: facetColor(facet), ...start })
  }
  for (const facet of builtIn) {
    const domain = knowledgeDomain(facet.value)!
    const { start, routes } = taxonomy[domain.id]
    addGroup(facet, start)
    for (const route of routes) edges.push({ from: `extension:${route}`, to: facetKey('catalog', domain.id), kind: 'taxonomy' })
  }
  const categories = new Map(captures.map(capture => [capture.id, captureCategories(capture).map(facet => facetKey(facet.type, facet.value))]))
  custom.forEach((facet, index) => {
    const groupId = facetKey(facet.type, facet.value)
    const match = captures.find(capture => categories.get(capture.id)!.includes(groupId))
    const near = match && groups.get(categories.get(match.id)!.find(key => key.startsWith('catalog:')) ?? '')
    const angle = index * 2.399963 + .86
    addGroup(facet, { x: (near?.x ?? .3) * .8 + Math.cos(angle) * .27,
      y: (near?.y ?? .39) * .8 + Math.sin(angle) * .27, z: Math.sin(angle) * .32 })
  })

  const anchors = new Map<string, number>()
  const captureNodes: IntelligenceNode[] = []
  const shown = new Set<string>()
  for (const capture of captures) {
    const memberships = categories.get(capture.id)!.filter(key => groups.has(key))
    let group = groups.get(memberships[0])
    if (!group) {
      group = groups.get('captures') ?? { id: 'captures', label: 'Captures', kind: 'domain', color: '#b7a0e9', x: .46, y: .62, z: -.25 }
      groups.set(group.id, group)
    }
    const offset = anchors.get(group.id) ?? 0
    anchors.set(group.id, offset + 1)

    const id = `capture:${capture.id}`
    const angle = offset * 2.399963 + Math.atan2(group.y, group.x)
    const distance = .23 + Math.min(.16, offset * .012)
    captureNodes.push({ id, label: capture.title, kind: 'capture', capture, color: group.color,
      x: group.x * .82 + Math.cos(angle) * distance, y: group.y * .82 + Math.sin(angle) * distance, z: group.z + (offset % 2 ? .23 : -.19) })
    shown.add(capture.id)
    for (const key of memberships.length ? memberships : [group.id]) {
      edges.push({ from: key, to: id, kind: 'membership' })
    }
  }

  for (const group of groups.values()) {
    nodes.push(group)
    if (group.facet?.type !== 'catalog') {
      edges.push({ from: 'core', to: group.id, kind: 'structure' })
    }
  }
  nodes.push(...captureNodes)

  for (const edge of data.edges) {
    if (shown.has(edge.source_id) && shown.has(edge.target_id)) {
      edges.push({ from: `capture:${edge.source_id}`, to: `capture:${edge.target_id}`, kind: 'authored' })
    }
  }
  const agent: IntelligenceNode = { id: artifactAgentId, label: 'Artifact Agent', kind: 'agent',
    x: .34, y: -.40, z: .20, color: '#b788fa' }
  nodes.push(agent)
  edges.push({ from: 'core', to: agent.id, kind: 'structure' })
  studioSkillNodes.forEach(({ skill, label, color }, index) => {
    const id = studioAgentKey(skill)
    const angle = -.12 - index * .95
    nodes.push({ id, label, skill, kind: 'skill', color,
      x: agent.x + Math.cos(angle) * .30, y: agent.y + Math.sin(angle) * .26, z: agent.z - .40 + index * .14 })
    edges.push({ from: agent.id, to: id, kind: 'structure' })
  })
  const visible = new Map(nodes.map(node => [node.id, node]))
  const artifacts = (data.artifacts ?? []).filter(item => item.status === 'committed').slice(0, lite ? 8 : 18)
  for (const [index, artifact] of artifacts.entries()) {
    const id = 'artifact:' + artifact.id
    const inspiration = (data.lineage ?? []).filter(edge => edge.artifact_id === artifact.id && visible.has(edge.node_key))
    const sources = inspiration.map(source => visible.get(source.node_key)!)
    const anchor = sources[0] ?? agent
    const angle = index * 2.399963 + .88
    nodes.push({ id, label: artifact.title, artifact, kind: 'artifact', color: '#f3b8ef',
      x: anchor.x + Math.cos(angle) * .24, y: anchor.y + Math.sin(angle) * .24, z: anchor.z - .16 })
    edges.push({ from: agent.id, to: id, kind: 'lineage' })
    for (const source of sources) edges.push({ from: source.id, to: id, kind: 'lineage' })
  }
  return { nodes: placeOrbits(nodes), edges }
}

export const orbitRadii = { extensions: .39, domains: .77, innerBelt: .92, outerBelt: 1.11 }

function placeOrbits(nodes: IntelligenceNode[]) {
  const orbit = (items: IntelligenceNode[], radius: number, phase: number, step = Math.PI * 2 / items.length) =>
    items.map((node, index) => {
      const angle = phase + step * index
      return { ...node, x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: 0 }
    })
  const [core] = nodes
  const extensions = nodes.filter(node => node.kind === 'extension')
  const domains = nodes.filter(node => node.kind === 'domain')
    .sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x))
  const dwarfs = nodes.filter(node => node.kind === 'capture' || node.kind === 'artifact')
  const tools = nodes.filter(node => node.kind === 'agent' || node.kind === 'skill')
  const bands = [[], [], []] as IntelligenceNode[][]
  dwarfs.forEach((node, index) => bands[index % bands.length].push(node))
  const placed = [core, ...orbit(extensions, orbitRadii.extensions, -Math.PI / 2),
    ...orbit(domains, orbitRadii.domains, -Math.PI / 2),
    ...orbit(tools, .57, -.82, .28),
    ...bands.flatMap((band, index) => orbit(band, orbitRadii.innerBelt + .09 * index, .25 + index * .23))]
  const byId = new Map(placed.map(node => [node.id, node]))
  return nodes.map(node => byId.get(node.id) ?? node)
}
