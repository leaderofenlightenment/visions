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
  return { nodes: spreadGraph(nodes, edges), edges }
}

// The link springs group captures by their real memberships and authored links. Anchors keep the Core legible.
function spreadGraph(nodes: IntelligenceNode[], edges: IntelligenceEdge[]): IntelligenceNode[] {
  const positions = nodes.map(node => ({ ...node }))
  const velocities = nodes.map(() => ({ x: 0, y: 0, z: 0 }))
  const index = new Map(nodes.map((node, position) => [node.id, position]))
  const isSmall = (node: IntelligenceNode) => node.kind === 'capture' || node.kind === 'artifact' || node.kind === 'skill'
  const links = edges.map(edge => ({ a: index.get(edge.from)!, b: index.get(edge.to)!,
    distance: edge.kind === 'structure' ? .53 : edge.kind === 'taxonomy' ? .48 : edge.kind === 'authored' || edge.kind === 'lineage' ? .34 : .24 }))
  for (let step = 0; step < 52; step++) {
    for (let a = 0; a < positions.length; a++) {
      for (let b = a + 1; b < positions.length; b++) {
        const dx = positions[b].x - positions[a].x
        const dy = positions[b].y - positions[a].y
        const dz = positions[b].z - positions[a].z
        const distance = Math.max(.035, Math.hypot(dx, dy, dz * .55))
        const spacing = isSmall(nodes[a]) || isSmall(nodes[b]) ? .23 : .36
        const force = Math.max(0, spacing - distance) * -.10 / distance - .00048 / (distance ** 2 + .045)
        velocities[a].x += dx * force; velocities[b].x -= dx * force
        velocities[a].y += dy * force; velocities[b].y -= dy * force
        velocities[a].z += dz * force * .5; velocities[b].z -= dz * force * .5
      }
    }
    for (const link of links) {
      const { a, b } = link
      const dx = positions[b].x - positions[a].x
      const dy = positions[b].y - positions[a].y
      const dz = positions[b].z - positions[a].z
      const distance = Math.max(.03, Math.hypot(dx, dy, dz))
      const force = (distance - link.distance) * .035 / distance
      velocities[a].x += dx * force; velocities[b].x -= dx * force
      velocities[a].y += dy * force; velocities[b].y -= dy * force
      velocities[a].z += dz * force; velocities[b].z -= dz * force
    }
    for (let i = 1; i < positions.length; i++) {
      const position = positions[i]
      const anchor = nodes[i]
      const speed = velocities[i]
      const weight = anchor.kind === 'capture' || anchor.kind === 'artifact' ? .024 : .095
      speed.x = (speed.x + (anchor.x - position.x) * weight) * .67
      speed.y = (speed.y + (anchor.y - position.y) * weight) * .67
      speed.z = (speed.z + (anchor.z - position.z) * weight) * .67
      position.x += speed.x
      position.y += speed.y
      position.z += speed.z
    }
  }
  return positions
}
