import { useId } from 'react'

const profile = 'M-8 7 Q50 4 57 48 C58 57 53 60 58 68 L66 80 Q68 84 62 85 L58 86 Q56 88 60 91 Q61 93 56 95 Q60 98 56 100 C52 103 60 113 49 114 L37 114 Q28 116 33 130 Q36 140 63 163 H-8Z'

function Reflections() {
  const id = useId()
  return <svg viewBox="0 0 160 160" focusable="false">
    <defs>
      {['a', 'c'].map(color => <linearGradient key={color} id={id + color}>
        <stop stopColor="var(--inset)"/>
        <stop offset=".55" stopColor="var(--theme-b)"/>
        <stop offset=".87" stopColor={'var(--theme-' + color + ')'}/>
        <stop offset="1" stopColor="white"/>
      </linearGradient>)}
    </defs>
    <g stroke="white" strokeOpacity=".6" strokeWidth=".7">
      <path d={profile} fill={'url(#' + id + 'a)'}/>
      <path d={profile} transform="translate(160 0) scale(-1 1)" fill={'url(#' + id + 'c)'}/>
    </g>
  </svg>
}

export function StudioOrb({ studio }: { studio: 'artifact' | 'lifestyle' | 'relationships' }) {
  return <span className="studio-art" aria-hidden="true">
    <span className="book-orb studio-orb">
      {studio === 'relationships' && <Reflections/>}
      <span className="studio-light"/>
    </span>
  </span>
}
