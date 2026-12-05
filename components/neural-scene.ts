import type { Palette } from '@/lib/appearance'
import type { GraphPoint, IntelligenceGraph } from './intelligence-graph'

type SurfacePoint = GraphPoint & { band: number; rim: number }
type Filament = { angle: number; spread: number; reach: number; phase: number; band: number }
type Scene = { particles: SurfacePoint[]; filaments: Filament[]; bands: number; lite: boolean }

const turn = Math.PI * 2

export function buildNeuralScene(lite: boolean, palette: Palette): Scene {
  const particles: SurfacePoint[] = []
  const filaments: Filament[] = []
  const bands = palette.spectrum.length
  const columns = lite ? 55 : 112
  const rows = lite ? 9 : 21

  // A folded toroidal surface keeps the center open for the data graph.
  for (let column = 0; column < columns; column++) {
    const u = column / columns * turn
    const radius = .96 + .13 * Math.cos(u * 3 + .55) + .065 * Math.sin(u * 5)
    const tube = .24 + .08 * Math.cos(u * 2 - 1.1)
    for (let row = 0; row < rows; row++) {
      const v = row / rows * turn
      const outline = radius + tube * Math.cos(v)
      particles.push({
        x: Math.cos(u) * outline,
        y: Math.sin(u) * outline,
        z: tube * Math.sin(v) + .23 * Math.sin(u * 3 + .8),
        band: Math.floor(column / columns * bands),
        rim: .38 + .62 * Math.abs(Math.cos(v)),
      })
    }
  }

  for (let i = 0; i < (lite ? 35 : 103); i++) {
    const fan = i % 7
    const strand = Math.floor(i / 7)
    const phase = i * 2.399963
    filaments.push({
      angle: fan / 7 * turn + .35,
      spread: Math.sin(phase) * (.09 + strand * .027),
      reach: .81 + .38 * (Math.cos(phase * 1.37) + 1) / 2,
      phase,
      band: (fan + strand) % bands,
    })
  }

  return { particles, filaments, bands, lite }
}

export function drawNeuralScene(
  ctx: CanvasRenderingContext2D, scene: Scene, palette: Palette,
  width: number, height: number, time: number, pointerX: number, pointerY: number,
) {
  ctx.clearRect(0, 0, width, height)
  ctx.lineCap = 'round'
  const radius = Math.min(width * .405, height * .447)
  const centerX = width * .5
  const centerY = height * .5
  const tilt = .31 + Math.sin(time * .25) * .10 + pointerX * .17
  const sine = Math.sin(tilt)
  const cosine = Math.cos(tilt)
  const drift = time * .070
  const colors = palette.spectrum
  const glass = ctx.createRadialGradient(centerX, centerY, radius * .41, centerX, centerY, radius * 1.38)
  glass.addColorStop(0, 'transparent')
  glass.addColorStop(.61, colors[scene.bands - 1] + '15')
  glass.addColorStop(.83, colors[0] + '20')
  glass.addColorStop(1, 'transparent')
  ctx.fillStyle = glass
  ctx.fillRect(0, 0, width, height)

  const pointScale = width < 520 ? .85 : 1.05
  for (const point of scene.particles) {
    const z = point.z + Math.sin(drift * 3 + point.x * 4 + point.y * 2) * .07
    const depth = point.y * sine + z * cosine
    const scale = 3.6 / (3.6 - depth)
    const x = centerX + (point.x + z * pointerX * .22) * radius * scale
    const y = centerY + (point.y * cosine - z * sine) * radius * scale
    const size = (.61 + scale * .55) * pointScale * point.rim
    ctx.fillStyle = colors[point.band]
    ctx.globalAlpha = (.36 + depth * .39) * point.rim
    ctx.fillRect(x - size * .5, y - size * .5, size, size)
  }

  for (const [index, strand] of scene.filaments.entries()) {
    const angle = strand.angle + Math.sin(drift + strand.phase) * .12
    const sway = Math.sin(time * .48 + strand.phase) * .075
    const theta = angle + strand.spread + sway
    const reach = radius * strand.reach
    const startX = centerX + Math.cos(angle - .14) * radius * .49
    const startY = centerY + Math.sin(angle - .14) * radius * .49
    const x = centerX + Math.cos(theta) * reach
    const y = centerY + Math.sin(theta) * reach
    const steerX = centerX + Math.cos(angle - .27) * radius * .83
    const steerY = centerY + Math.sin(angle - .27) * radius * .83
    const color = colors[strand.band]
    ctx.strokeStyle = color
    ctx.globalAlpha = index % 4 === 0 ? .31 : .15
    ctx.lineWidth = index % 4 === 0 ? .85 : .57
    ctx.beginPath()
    ctx.moveTo(startX, startY)
    ctx.quadraticCurveTo(steerX, steerY, x, y)
    ctx.stroke()

    const glint = time > 0 && !scene.lite && index % 5 === 0
      ? .17 + .65 * ((time * .16 + ((strand.phase % 1) + 1) % 1) % 1) : 1
    const rest = 1 - glint
    ctx.fillStyle = color
    ctx.globalAlpha = index % 4 === 0 ? .68 : .28
    ctx.beginPath()
    ctx.arc(rest ** 2 * startX + 2 * rest * glint * steerX + glint ** 2 * x,
      rest ** 2 * startY + 2 * rest * glint * steerY + glint ** 2 * y,
      index % 4 === 0 ? 1.38 : .84, 0, turn)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

export function drawIntelligenceLinks(
  ctx: CanvasRenderingContext2D, graph: IntelligenceGraph, palette: Palette, width: number, height: number,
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

  for (const [index, edge] of graph.edges.entries()) {
    const from = points.get(edge.from)!
    const to = points.get(edge.to)!
    const highlighted = selected === edge.from || selected === edge.to
    const gradient = ctx.createLinearGradient(from.x, from.y, to.x, to.y)
    gradient.addColorStop(0, from.color)
    const strong = edge.kind === 'structure' || highlighted
    if (strong) gradient.addColorStop(.48, palette.colors[index % 3])
    gradient.addColorStop(1, to.color)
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
    const x1 = from.x + dx * .33 - dy * bend
    const y1 = from.y + dy * .33 + dx * bend
    const x2 = from.x + dx * .67 - dy * bend
    const y2 = from.y + dy * .67 + dx * bend
    ctx.bezierCurveTo(x1, y1, x2, y2, to.x, to.y)
    ctx.stroke()
    if (time > 0 && strong) {
      // A resting shimmer follows each curve. Its timing is independent of note activity.
      const t = (time * .23 + index * .23) % 1
      const rest = 1 - t
      const x = rest ** 3 * from.x + 3 * rest ** 2 * t * x1 + 3 * rest * t ** 2 * x2 + t ** 3 * to.x
      const y = rest ** 3 * from.y + 3 * rest ** 2 * t * y1 + 3 * rest * t ** 2 * y2 + t ** 3 * to.y
      ctx.globalAlpha = Math.sin(t * Math.PI) * .82
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(x, y, 1.55, 0, turn)
      ctx.fill()
    }
  }

  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  return points
}
