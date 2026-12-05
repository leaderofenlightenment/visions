import type { Palette } from '@/lib/appearance'
import type { IntelligenceGraph } from './intelligence-graph'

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

export function drawNeuralWeb(
  ctx: CanvasRenderingContext2D, graph: IntelligenceGraph, palette: Palette,
  width: number, height: number, camera: GraphCamera, time: number, lite: boolean, selected?: string,
) {
  ctx.clearRect(0, 0, width, height)
  ctx.lineCap = 'round'
  const yaw = camera.yaw + Math.sin(time * .27) * .18
  const pitch = camera.pitch + Math.sin(time * .23) * .12
  const sinX = Math.sin(pitch)
  const cosX = Math.cos(pitch)
  const sinY = Math.sin(yaw)
  const cosY = Math.cos(yaw)
  const spreadX = Math.min(width * .39, height * .69) * camera.zoom
  const spreadY = Math.min(height * .43, width * .58) * camera.zoom
  const points = new Map<string, ScreenPoint>(graph.nodes.map(node => {
    const z = node.z * cosY - node.x * sinY
    const depth = node.y * sinX + z * cosX
    const scale = 4.6 / (4.6 - depth)
    return [node.id, {
      x: width * (.5 + camera.panX) + (node.x * cosY + node.z * sinY) * spreadX * scale,
      y: height * (.5 + camera.panY) + (node.y * cosX - z * sinX) * spreadY * scale,
      depth, color: node.color,
    }]
  }))

  // The light under each branch is centered on its extension, so it moves with the web.
  for (const node of graph.nodes) {
    if (node.kind !== 'extension') continue
    const point = points.get(node.id)!
    const radius = Math.min(width, height) * .29
    const halo = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, radius)
    halo.addColorStop(0, point.color + '1c')
    halo.addColorStop(1, 'transparent')
    ctx.fillStyle = halo
    ctx.fillRect(point.x - radius, point.y - radius, radius * 2, radius * 2)
  }

  ctx.globalCompositeOperation = 'screen'
  for (const [index, edge] of graph.edges.entries()) {
    const from = points.get(edge.from)!
    const to = points.get(edge.to)!
    const highlighted = selected === edge.from || selected === edge.to
    const catalog = edge.kind === 'taxonomy' || edge.kind === 'structure'
    const tones = ctx.createLinearGradient(from.x, from.y, to.x, to.y)
    tones.addColorStop(0, from.color)
    const branchTints = palette.theme === 'aurora' ? ['#38bdf8', '#8b5cf6', '#f04cb5'] : palette.spectrum
    const tint = branchTints[index % branchTints.length]
    if (catalog) tones.addColorStop(.55, tint)
    tones.addColorStop(1, to.color)
    const dx = to.x - from.x
    const dy = to.y - from.y
    const depth = (from.depth + to.depth) / 2
    const lineage = edge.kind === 'lineage'
    const alpha = highlighted ? .93 : selected ? .15 : lineage ? .74 : catalog ? .50 : .58
    const bend = Math.sin(index * 2.399963 + 1) * .27
    const flex = Math.sin(time * .64 + index * .77) * .032
    const strandCount = lite ? 1 : catalog || highlighted ? 3 : 1

    ctx.strokeStyle = tones
    ctx.shadowColor = to.color
    for (let strand = 0; strand < strandCount; strand++) {
      const offset = (strand - (strandCount - 1) / 2) * .14
      const curve = bend + flex + offset
      const x1 = from.x + dx * .28 - dy * curve
      const y1 = from.y + dy * .28 + dx * curve
      const returnCurve = bend * .55 + flex - offset * .45
      const x2 = from.x + dx * .74 - dy * returnCurve
      const y2 = from.y + dy * .74 + dx * returnCurve
      const filament = strandCount > 1 && strand !== Math.floor(strandCount / 2)
      const light = Math.max(.29, alpha + depth * .10)
      ctx.globalAlpha = filament ? light * (selected && !highlighted ? .18 : .28) : alpha
      ctx.lineWidth = filament ? .45 : highlighted ? 1.6 : lineage ? 1.13 : .88
      ctx.shadowBlur = filament ? 0 : highlighted ? 11 : lineage ? 8 : 4
      ctx.beginPath()
      ctx.moveTo(from.x, from.y)
      ctx.bezierCurveTo(x1, y1, x2, y2, to.x, to.y)
      ctx.stroke()

      if (lite || (selected && !highlighted) || (!catalog && filament)) continue
      // Each point follows a curve between two actual graph vertices.
      const count = filament ? 2 : catalog ? 4 : 2
      ctx.shadowBlur = 0
      for (let bead = 0; bead < count; bead++) {
        const t = .06 + .88 * ((bead / count + (index + strand * 3) * .217 + time * (.086 + strand * .014)) % 1)
        const near = 1 - t
        const x = near ** 3 * from.x + 3 * near ** 2 * t * x1 + 3 * near * t ** 2 * x2 + t ** 3 * to.x
        const y = near ** 3 * from.y + 3 * near ** 2 * t * y1 + 3 * near * t ** 2 * y2 + t ** 3 * to.y
        ctx.fillStyle = bead % 2 === 0 ? to.color : tint
        ctx.globalAlpha = (filament ? .46 : .88) * (highlighted ? 1 : .78)
        ctx.beginPath()
        ctx.arc(x, y, filament ? .65 : 1.23, 0, turn)
        ctx.fill()
      }
    }
  }

  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  return points
}
