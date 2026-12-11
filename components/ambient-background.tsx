'use client'

import { useEffect, useRef, type CSSProperties } from 'react'

type BackgroundKind = 'particles' | 'editorial' | 'studio'

function ParticleField({ still }: { still: boolean }) {
  const surface = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = surface.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let width = 0
    let height = 0
    let frame = 0
    let previous = 0
    const colors = ['#75ffe8', '#a88aff', '#ff8ac5']
    const particles = Array.from({ length: still ? 36 : 88 }, (_, index) => {
      const value = index + 1
      return {
        x: value * .61803399 % 1 - .5,
        y: value * .75487766 % 1 - .5,
        depth: value * .41421356 % 1 - .5,
        color: colors[index % colors.length],
      }
    })
    function draw(time: number) {
      if (!ctx) return
      ctx.clearRect(0, 0, width, height)
      const turn = .11 * Math.sin(time / 6500)
      const cos = Math.cos(turn)
      const sin = Math.sin(turn)
      for (const point of particles) {
        const depth = point.depth * cos - point.x * sin
        const scale = 1 / (1.23 - depth * .52)
        const x = width * (.5 + (point.x * cos + point.depth * sin) * scale)
        const drift = still ? 0 : Math.sin(point.x * 13 + time / 3700) * .029
        const y = height * (.5 + (point.y + drift) * scale)
        ctx.globalAlpha = .16 + scale * .16
        ctx.fillStyle = point.color
        ctx.beginPath()
        ctx.arc(x, y, .65 + scale * .8, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    function tick(time: number) {
      if (time - previous >= 32) { draw(time); previous = time }
      frame = requestAnimationFrame(tick)
    }
    const observer = new ResizeObserver(() => {
      width = canvas.clientWidth
      height = canvas.clientHeight
      const dpr = Math.min(devicePixelRatio, 1.5)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw(0)
    })
    observer.observe(canvas)
    if (!still) frame = requestAnimationFrame(tick)
    return () => { observer.disconnect(); cancelAnimationFrame(frame) }
  }, [still])
  return <canvas className="ambient-particles" ref={surface}/>
}

export function AmbientBackground({ kind, still = false }: { kind: BackgroundKind; still?: boolean }) {
  return <div className="ambient-background" data-texture={kind} aria-hidden="true">
    {kind === 'particles' && <ParticleField still={still}/>}
    {kind === 'studio' && <div className="ambient-flicker">
      {Array.from({ length: 14 }, (_, i) => {
        const style = {
          '--grid-x': (i * 17 + 2) % 34,
          '--grid-y': (i * 11 + 2) % 24,
          '--grid-delay': `${-(i * 1.83 % 13).toFixed(2)}s`,
        } as CSSProperties
        return <i key={i} style={style}/>
      })}
    </div>}
  </div>
}
