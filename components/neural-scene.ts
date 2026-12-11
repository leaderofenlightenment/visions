import type { Palette } from '@/lib/appearance'
import { orbitRadii, type GraphPoint, type IntelligenceGraph } from './intelligence-graph'

export type GraphCamera = { yaw: number; pitch: number; zoom: number; panX: number; panY: number }
type ScreenPoint = { x: number; y: number; depth: number; color: string }
export type LabelSize = { width: number; height: number; radius: number }
type Placement = 'above' | 'below' | 'left' | 'right'
type Box = { x: number; y: number; width: number; height: number }

const turn = Math.PI * 2

function overlap(a: Box, b: Box) {
  return Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
    * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y))
}

export function placeWebLabels(points: Map<string, ScreenPoint>, sizes: Map<string, LabelSize>, width: number, height: number) {
  const positions = new Map<string, Placement>()
  const used: Box[] = []
  const viewport: Box = { x: 5, y: 5, width: width - 10, height: height - 10 }
  const orbs = [...points.entries()].map(([id, point]) => {
    const radius = (sizes.get(id)?.radius ?? 4) + 2
    return { x: point.x - radius, y: point.y - radius, width: radius * 2, height: radius * 2 }
  })
  for (const [id, size] of sizes) {
    const point = points.get(id)!
    const { width: w, height: h, radius } = size
    const gap = radius + 6
    const boxes: Record<Placement, Box> = {
      above: { x: point.x - w / 2, y: point.y - h - gap, width: w, height: h },
      below: { x: point.x - w / 2, y: point.y + gap, width: w, height: h },
      left: { x: point.x - w - gap, y: point.y - h / 2, width: w, height: h },
      right: { x: point.x + gap, y: point.y - h / 2, width: w, height: h },
    }
    const outward = point.x < width / 2 ? 'left' : 'right'
    const order: Placement[] = id === 'core' || id.startsWith('extension:') || id.startsWith('capture:')
      ? ['below', 'above', outward, outward === 'left' ? 'right' : 'left']
      : [outward, point.y < height * .44 ? 'above' : 'below', point.y < height * .44 ? 'below' : 'above', outward === 'left' ? 'right' : 'left']
    let best = order[0]
    let minimum = Infinity
    for (const [priority, option] of order.entries()) {
      const box = boxes[option]
      const clipped = (w * h - overlap(box, viewport)) * 5
      const blocked = orbs.reduce((total, orb) => total + overlap(box, orb), 0)
      const collision = used.reduce((total, label) => total + overlap(box, label), 0) * 4
      const cost = clipped + blocked + collision + priority * 8
      if (cost < minimum) { minimum = cost; best = option }
    }
    positions.set(id, best)
    const box = boxes[best]
    used.push({ x: box.x - 2, y: box.y - 2, width: box.width + 4, height: box.height + 4 })
  }
  return positions
}


export function drawOrbitalSystem(
  ctx: CanvasRenderingContext2D, graph: IntelligenceGraph, palette: Palette,
  width: number, height: number, camera: GraphCamera, time: number, lite: boolean,
  focus: { node?: string; strength: number },
) {
  ctx.clearRect(0, 0, width, height)
  const spread = Math.min(width * .414, height * .405) * camera.zoom
  const sinX = Math.sin(camera.pitch)
  const cosX = Math.cos(camera.pitch)
  const sinY = Math.sin(camera.yaw)
  const cosY = Math.cos(camera.yaw)
  const cx = width * (.5 + camera.panX)
  const cy = height * (.5 + camera.panY)
  function project({ x, y, z }: GraphPoint) {
    const rotatedZ = z * cosY - x * sinY
    const depth = y * sinX + rotatedZ * cosX
    const scale = spread * 5 / (5 - depth)
    return { x: cx + (x * cosY + z * sinY) * scale,
      y: cy + (y * cosX - rotatedZ * sinX) * scale, depth }
  }

  const points = new Map(graph.nodes.map(node => [node.id, { ...project(node), color: node.color }]))
  const colors = palette.theme === 'aurora'
    ? [palette.colors[0], '#537fff', '#ab60ff', palette.colors[2], '#ffb862']
    : palette.spectrum
  const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, spread * .78)
  halo.addColorStop(0, colors[colors.length - 1] + '26')
  halo.addColorStop(.44, palette.colors[1] + '11')
  halo.addColorStop(1, 'transparent')
  ctx.fillStyle = halo
  ctx.fillRect(0, 0, width, height)

  // Orbital guides describe the layout. Only focused edges describe relationships.
  for (const [index, radius] of Object.values(orbitRadii).entries()) {
    const gradient = ctx.createLinearGradient(cx - spread, cy - spread, cx + spread, cy + spread)
    gradient.addColorStop(0, palette.colors[0])
    gradient.addColorStop(.51, '#ddd3ff')
    gradient.addColorStop(1, palette.colors[2])
    ctx.strokeStyle = gradient
    ctx.globalAlpha = index < 2 ? .22 : .09
    ctx.lineWidth = index < 2 ? 1 : .65
    ctx.setLineDash(index >= 2 ? [2, 6] : [])
    ctx.beginPath()
    for (let i = 0; i <= 96; i++) {
      const angle = i * turn / 96
      const point = project({ x: radius * Math.cos(angle), y: radius * Math.sin(angle), z: 0 })
      if (i === 0) ctx.moveTo(point.x, point.y)
      else ctx.lineTo(point.x, point.y)
    }
    ctx.stroke()
  }
  ctx.setLineDash([])

  // A quiet star field sits behind both the planets and the moving wave.
  for (let i = 1; i <= (lite ? 85 : 185); i++) {
    const x = (i * .61803398875 % 1) * width
    const y = (i * .7548776662 % 1) * height
    ctx.globalAlpha = .12 + (i % 7) * .044
    ctx.fillStyle = i % 5 === 0 ? colors[i % colors.length] : '#dfe3ff'
    ctx.fillRect(x, y, i % 11 === 0 ? 1.65 : .9, i % 11 === 0 ? 1.65 : .9)
  }

  const active = focus.node ? points.get(focus.node) : undefined
  const neighbors = active ? graph.edges.flatMap(edge => {
    const id = edge.from === focus.node ? edge.to : edge.to === focus.node ? edge.from : undefined
    const point = id ? points.get(id) : undefined
    return point ? [point] : []
  }) : []
  const flow = neighbors.length ? focus.strength : 0
  const rows = lite ? 7 : 15
  const columns = lite ? 48 : 112
  const pointRadius = Math.max(.52, Math.min(1.2, spread * .005))
  ctx.globalCompositeOperation = 'screen'
  for (let row = 0; row < rows; row++) {
    const band = row / (rows - 1)
    ctx.fillStyle = colors[Math.min(colors.length - 1, Math.floor(band * colors.length))]
    for (let column = 0; column < columns; column++) {
      const angle = column * turn / columns + time * .085
      const radius = .62 + band * .53 + .075 * Math.sin(angle * 3 + time * .48 + band * 4)
      const idle = project({ x: radius * Math.cos(angle), y: radius * Math.sin(angle),
        z: .27 * Math.sin(angle * 2 - time * .55 + band * 5) + (band - .5) * .22 })
      let { x, y } = idle
      if (active && flow > .002) {
        const to = neighbors[(row * columns + column) % neighbors.length]
        const t = (column / columns + row * .079 + time * .24) % 1
        const dx = to.x - active.x
        const dy = to.y - active.y
        const plume = Math.sin(Math.PI * t) * (band - .5) * .055
        x += (active.x + dx * t - dy * plume - x) * flow
        y += (active.y + dy * t + dx * plume - y) * flow
      }
      const crest = .5 + .5 * Math.sin(angle * 2 + band * 5 - time * .55)
      ctx.globalAlpha = (.16 + crest * .30 + flow * .30) / (1 + flow * Math.max(0, 3 - neighbors.length) * .62)
      ctx.beginPath()
      ctx.arc(x, y, pointRadius * (1 + crest * .48 - flow * .27), 0, turn)
      ctx.fill()
    }
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  return points
}
