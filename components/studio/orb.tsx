const symbols = {
  artifact: <path d="M50 28 73 68H27Z"/>,
  lifestyle: <circle cx="50" cy="50" r="20"/>,
  relationships: <path d="M50 25 71 50 50 75 29 50Z"/>,
}

export function StudioOrb({ studio }: { studio: keyof typeof symbols }) {
  return <span className="studio-art" aria-hidden="true">
    <span className="book-orb studio-orb">
      <svg viewBox="0 0 100 100" focusable="false" fill="none" stroke="white" strokeWidth="2" strokeLinejoin="round">
        {symbols[studio]}
      </svg>
    </span>
  </span>
}
