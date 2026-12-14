import { useId } from 'react'

const range = (length: number) => Array.from({length}, (_, index) => index)
const polar = (i: number, radius: number, angle = i * 2.4) =>
  [80 + radius * Math.cos(angle), 80 + radius * Math.sin(angle)].map(n => Number(n.toFixed(2)))

function Portal() {
  return <>
    <circle cx="80" cy="80" r="60" fill="#050718"/>
    {range(42).map(i => {
      const [cx, cy] = polar(i, 6 + i * 1.1)
      return <circle key={i} cx={cx} cy={cy} r={i % 5 ? .52 : 1} fill="white"/>
    })}
    {range(29).map(i => <ellipse key={i} cx="80" cy="80" rx={42 + i * .86} ry={52 + i * .74}
      transform={'rotate(' + (i * 7) + ' 80 80)'} fill="none" strokeWidth={i % 4 ? 1 : 2}
      opacity={i % 4 ? .45 : .88}/>)}
    <circle className="orb-spark" cx="80" cy="80" r="51" stroke="white" strokeWidth="2" fill="none"/>
    <path d="M72 98 L32 160 H128 L88 98Z" fill="var(--theme-b)" stroke="none" opacity=".7"/>
    {range(9).map(i => {
      const w = 7 + i * i * .55
      return <path key={i} d={`M${80-w} ${98+i*3+i*i*.6}h${w*2}`} stroke="white" strokeWidth={.6+i*.17}/>
    })}
  </>
}

function Ascent() {
  return <>
    {range(17).map(i => <path key={i} fill="none" strokeWidth="1.4" opacity={1-i*.042}
      d={`M0 ${109+i*3} Q32 ${107+i*4} 80 ${55+i*5} Q116 ${99+i*4} 160 ${100+i*3}`}/>)}
    <path d="M58 160 C154 113 31 115 80 55 C46 114 163 112 95 160Z" fill="white" stroke="none" className="orb-spark"/>
    <path className="orb-spark" fill="white" stroke="none"
      d="M80 7 L83 24 93 18 87 28 102 31 87 34 93 44 83 38 80 54 77 38 67 44 73 34 58 31 73 28 67 18 77 24Z"/>
  </>
}

function Community() {
  const points = range(38).map(i => polar(i, 11 * Math.sqrt(i)))
  return <>
    {points.map(([x,y], i) => <g key={i}>
      {points.slice(i+1).map(([u,v], j) => Math.hypot(x-u,y-v) < 38 &&
        <line key={j} x1={x} y1={y} x2={u} y2={v} opacity=".82" strokeWidth="1.15"/>)}
    </g>)}
    {points.map(([cx,cy],i) => <circle className={i % 4 ? undefined : "orb-spark"} key={i} cx={cx} cy={cy}
      r={i % 4 === 0 ? 4 : 2} fill="white" strokeWidth="1.5"/>)}
  </>
}

export function StudioOrb({ studio }: { studio: 'artifact' | 'lifestyle' | 'relationships' }) {
  const id = useId()
  return <span className="studio-art" aria-hidden="true">
    <span className="book-orb studio-orb">
      <svg viewBox="0 0 160 160" focusable="false">
        <defs><linearGradient id={id} x2="1" y2=".55">
          <stop stopColor="var(--theme-a)"/><stop offset=".5" stopColor="white"/><stop offset="1" stopColor="var(--theme-c)"/>
        </linearGradient></defs>
        <g stroke={'url(#' + id + ')'}>
          {studio === 'artifact' ? <Portal/> : studio === 'lifestyle' ? <Ascent/> : <Community/>}
        </g>
      </svg>
    </span>
  </span>
}
