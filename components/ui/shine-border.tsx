import type { CSSProperties } from 'react'

// Adapted from the Magic UI registry. See docs/magic-ui-license.md.
export function ShineBorder({ shineColor = ['#68ecff', '#9e6cff', '#ef65ce', '#ffc179'], duration = 14 }: {
  shineColor?: string[]
  duration?: number
}) {
  return <span aria-hidden="true" className="visions-shine-border" style={{
    '--shine-duration': duration + 's',
    backgroundImage: `radial-gradient(ellipse, transparent 21%, ${shineColor.join(', ')}, transparent 64%)`,
  } as CSSProperties}/>
}

export function BorderBeam() {
  return <span aria-hidden="true" className="visions-border-beam"><span/></span>
}
