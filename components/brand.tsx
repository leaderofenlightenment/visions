import { useId } from 'react'

export function BrandMark({ size = 36 }: { size?: number }) {
  const gradient = useId()
  return <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="brand-mark">
    <defs><linearGradient id={gradient} x1="12" y1="53" x2="50" y2="13" gradientUnits="userSpaceOnUse">
      <stop stopColor="var(--theme-a, #00F5D4)"/><stop offset=".5" stopColor="var(--theme-b, #7B2CBF)"/>
      <stop offset="1" stopColor="var(--theme-c, #FF007F)"/>
    </linearGradient></defs>
    <g stroke={`url(#${gradient})`} strokeWidth="2.8" strokeLinejoin="round">
      <path d="M32 8 58 53H6Z"/><circle cx="32" cy="38" r="9.5"/>
    </g>
  </svg>
}
