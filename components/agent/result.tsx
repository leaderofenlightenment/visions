const pretty = (label: string) => label.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, letter => letter.toUpperCase())

export function AgentResult({ value }: { value: unknown }) {
  if (value === null || value === undefined) return null
  if (Array.isArray(value)) return <ul>{value.map((entry, index) => <li key={index}><AgentResult value={entry}/></li>)}</ul>
  if (typeof value === 'object') return <dl className="agent-details">{Object.entries(value).map(([key, entry]) => <div key={key}>
    <dt>{pretty(key)}</dt><dd><AgentResult value={entry}/></dd>
  </div>)}</dl>
  return <span>{typeof value === 'boolean' ? value ? 'Yes' : 'No' : String(value)}</span>
}
