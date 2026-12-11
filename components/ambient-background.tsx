'use client'

import type { CSSProperties } from 'react'
import { type ColorStops } from '@/lib/appearance'

import { Dither } from './dither'

const themeColors = ["var(--theme-a)", "var(--theme-b)", "var(--theme-c)"] as const

const rays = [
  { left: 24, tilt: -23, width: 180, delay: -9 },
  { left: 39, tilt: -14, width: 220, delay: -2 },
  { left: 54, tilt: -7, width: 255, delay: -12 },
  { left: 66, tilt: 12, width: 205, delay: -6 },
  { left: 79, tilt: 24, width: 190, delay: -4 },
]

export function AmbientBackground({ colors = themeColors, still = false }: {
  colors?: ColorStops
  still?: boolean
}) {
  return <div className="ambient-background" data-texture="dithered-glow" data-pattern="waves" aria-hidden="true"
    style={{ '--glow-a': colors[0], '--glow-b': colors[1], '--glow-c': colors[2] } as CSSProperties}>
    <Dither className="ambient-dither" pattern="waves" colors={colors} intensity={.62}
      speed={still ? 0 : .45} fps={24} interactive={!still}/>
    <div className="ambient-light-rays">
      {rays.map(({ left, tilt, width, delay }) => <i key={left} style={{
        '--ray-left': `${left}%`, '--ray-tilt': `${tilt}deg`, '--ray-width': `${width}px`, '--ray-delay': `${delay}s`,
      } as CSSProperties}/>)}
    </div>
  </div>
}

export function CardDither() {
  return <Dither className="card-dither" data-pattern="waves" pattern="waves" colors="var(--theme-b)"
    intensity={.4} speed={0} fps={24}/>
}
