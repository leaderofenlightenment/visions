import type { GraphPoint, IntelligenceGraph } from './intelligence-graph'

type Vector = { x: number; y: number; z: number }
type Point = Vector & { hue: number; size: number; junction: boolean }
type Projected = Point & { scale: number }
type Edge = { from: number; to: number; bridge: boolean }
type Scene = { points: Point[]; edges: Edge[]; lite: boolean }

const turn = Math.PI * 2

const branches = [
  { angle: -2.73, radius: .59, hue: 193, depth: .14 },
  { angle: -1.91, radius: .60, hue: 245, depth: -.40 },
  { angle: -.94, radius: .62, hue: 283, depth: .28 },
  { angle: -.07, radius: .64, hue: 199, depth: -.18 },
  { angle: .87, radius: .61, hue: 321, depth: .37 },
  { angle: 1.98, radius: .61, hue: 264, depth: -.25 },
  { angle: 2.67, radius: .57, hue: 224, depth: .32 },
]

export function buildNeuralScene(lite: boolean): Scene {
  const points: Point[] = [{ x: 0, y: 0, z: 0, hue: 272, size: 0, junction: false }]
  const edges: Edge[] = []

  function connect(from: number, to: number, bridge = false) {
    edges.push({ from, to, bridge })
  }

  const junctions = branches.map(({ angle, radius, hue, depth }, index) => {
    const direction = index % 2 === 0 ? 1 : -1
    function point(distance: number, offset: number, z: number, size: number, junction = false) {
      const azimuth = angle + offset * direction
      points.push({ x: Math.cos(azimuth) * distance, y: Math.sin(azimuth) * distance, z, hue, size, junction })
      return points.length - 1
    }

    const junction = point(radius, 0, depth, 4.8, true)
    const fork = point(radius + .18, -.23, depth * .66 + .11, 3.4)
    const leaf = point(.89 - (index % 3) * .028, .17, depth - .18, 3.05)
    const tip = point(.98 - (index % 2) * .06, -.28, depth * .42 - .14, 2.6)

    connect(0, junction)
    connect(junction, fork)
    connect(junction, leaf)
    connect(fork, tip)

    if (!lite) {
      const twig = point(.86 - (index % 3) * .045, -.43, -.19 - depth * .5, 2.3)
      connect(fork, twig)
    }
    return { junction, fork, leaf }
  })

  for (let i = 0; i < junctions.length - 1; i++) {
    // A few asymmetric crossings connect the branches without forming an outer ring.
    const branch = junctions[i]
    const next = junctions[i + 1]
    connect(i % 2 ? branch.fork : branch.leaf, next.junction, true)
  }

  if (!lite) {
    connect(junctions[0].fork, junctions[2].junction, true)
    connect(junctions[3].leaf, junctions[5].junction, true)
    connect(junctions[5].fork, junctions[6].leaf, true)
  }

  return { points, edges, lite }
}

export function drawNeuralScene(
  ctx: CanvasRenderingContext2D, scene: Scene,
  width: number, height: number, time: number, pointerX: number, pointerY: number,
) {
  const stretchX = Math.min(width * .452, height * .78)
  const stretchY = height * .445
  const turnY = .18 + Math.sin(time * .37) * .18 + pointerX * .15
  const turnX = .10 + Math.sin(time * .29) * .09 + pointerY * .14
  const cosY = Math.cos(turnY)
  const sinY = Math.sin(turnY)
  const cosX = Math.cos(turnX)
  const sinX = Math.sin(turnX)

  const projected: Projected[] = scene.points.map(point => {
    const x = point.x * cosY + point.z * sinY
    const z = point.z * cosY - point.x * sinY
    const y = point.y * cosX - z * sinX
    const depth = point.y * sinX + z * cosX
    const scale = 4.6 / (4.6 - depth)
    return {
      ...point,
      x: width / 2 + x * stretchX * scale,
      y: height / 2 + y * stretchY * scale,
      z: depth,
      scale,
    }
  })

  ctx.clearRect(0, 0, width, height)
  ctx.lineCap = 'round'

  for (const bridge of [true, false]) {
    for (const [index, edge] of scene.edges.entries()) {
      if (edge.bridge !== bridge) continue
      const from = projected[edge.from]
      const to = projected[edge.to]
      const depth = (from.z + to.z) / 2
      const opacity = bridge ? .22 + depth * .11 : .65 + depth * .22
      const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y)
      gradient.addColorStop(0, `hsla(${from.hue}, 92%, 75%, ${opacity * .75})`)
      gradient.addColorStop(1, `hsla(${to.hue}, 94%, 71%, ${opacity})`)
      ctx.strokeStyle = gradient
      ctx.lineWidth = bridge ? .85 : 1.35 + depth * .53
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.lineTo(to.x, to.y)
      ctx.stroke()

      if (time > 0 && !bridge && index % 4 === 0) {
        const progress = (time * .38 + index * .37) % 1
        ctx.fillStyle = `hsla(${to.hue}, 100%, 92%, ${Math.sin(progress * Math.PI) * .7})`
        ctx.beginPath()
        ctx.arc(from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress, 1.7, 0, turn)
        ctx.fill()
      }
    }
  }

  const nodeScale = Math.max(.79, Math.min(1.17, width / 500))
  for (const node of projected.slice(1).sort((a, b) => a.z - b.z)) {
    const radius = node.size * node.scale * nodeScale
    if (node.junction || !scene.lite) {
      const bloomSize = radius * (node.junction ? 4.4 : 3)
      const bloom = ctx.createRadialGradient(node.x, node.y, radius * .74, node.x, node.y, bloomSize)
      bloom.addColorStop(0, `hsla(${node.hue}, 100%, 65%, ${node.junction ? .38 : .21})`)
      bloom.addColorStop(1, `hsla(${node.hue}, 100%, 54%, 0)`)
      ctx.fillStyle = bloom
      ctx.fillRect(node.x - bloomSize, node.y - bloomSize, bloomSize * 2, bloomSize * 2)
    }

    ctx.fillStyle = `hsl(${node.hue}, 94%, ${77 + node.z * 10}%)`
    ctx.beginPath()
    ctx.arc(node.x, node.y, radius, 0, turn)
    ctx.fill()

    if (node.junction) {
      ctx.strokeStyle = `hsla(${node.hue}, 93%, 78%, .52)`
      ctx.lineWidth = .85
      ctx.beginPath()
      ctx.arc(node.x, node.y, radius + 3, 0, turn)
      ctx.stroke()
    }
  }
}

export function drawIntelligenceLinks(
  ctx: CanvasRenderingContext2D, graph: IntelligenceGraph, width: number, height: number,
  time: number, pointerX: number, pointerY: number, selected?: string,
) {
  const turnY = Math.sin(time * .25) * .12 + pointerX * .24
  const turnX = Math.sin(time * .21) * .09 + pointerY * .17
  const radius = Math.min(width * .302, height * .357)
  const sinX = Math.sin(turnX)
  const cosX = Math.cos(turnX)
  const sinY = Math.sin(turnY)
  const cosY = Math.cos(turnY)
  function project(point: GraphPoint) {
    const z = point.z * cosY - point.x * sinY
    const scale = 4.8 / (4.8 - z)
    return {
      x: width / 2 + (point.x * cosY + point.z * sinY) * radius * scale,
      y: height / 2 + (point.y * cosX - z * sinX) * radius * scale,
    }
  }
  const points = new Map(graph.nodes.map(node => [node.id, { ...project(node), color: node.color }] as const))
  const spectrum = graph.nodes.filter(node => node.facet?.type === 'catalog')

  // The spectrum is the backdrop for the taxonomy. Saved-note connections are drawn separately below.
  for (const [index, node] of spectrum.entries()) {
    const next = spectrum[(index + 1) % spectrum.length]
    const from = points.get(node.id)!
    const to = points.get(next.id)!
    const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y)
    gradient.addColorStop(0, node.color)
    gradient.addColorStop(1, next.color)
    ctx.strokeStyle = gradient
    ctx.shadowColor = node.color
    ctx.shadowBlur = 15
    ctx.lineWidth = 2.35
    ctx.globalAlpha = .88
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    const angle = Math.atan2(node.y, node.x)
    for (let step = 1; step <= 12; step++) {
      const phase = angle + step / 12 / spectrum.length * turn
      const projected = project({ x: Math.cos(phase), y: Math.sin(phase), z: 0 })
      ctx.lineTo(projected.x, projected.y)
    }
    ctx.stroke()
  }

  for (const edge of graph.edges) {
    const from = points.get(edge.from)!
    const to = points.get(edge.to)!
    const highlighted = selected === edge.from || selected === edge.to
    const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y)
    gradient.addColorStop(0, from.color)
    gradient.addColorStop(1, to.color)
    const strong = edge.kind === 'structure' || highlighted
    const bend = edge.kind === 'authored' ? .17 : .10
    const dx = to.x - from.x
    const dy = to.y - from.y
    ctx.strokeStyle = gradient
    ctx.globalAlpha = strong ? .83 : edge.kind === 'authored' ? .75 : edge.from === 'core' ? .15 : .39
    ctx.lineWidth = strong ? 1.85 : edge.kind === 'authored' ? 1.2 : .85
    ctx.shadowColor = to.color
    ctx.shadowBlur = strong ? 13 : 0
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.bezierCurveTo(from.x + dx * .33 - dy * bend, from.y + dy * .33 + dx * bend,
      from.x + dx * .67 - dy * bend, from.y + dy * .67 + dx * bend, to.x, to.y)
    ctx.stroke()
  }

  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  return points
}
