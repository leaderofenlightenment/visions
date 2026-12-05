'use client'

import { knowledgeDomains, type KnowledgeDomainId } from '@/lib/knowledge-domains'

export function DomainTags({ value, onChange, disabled }: {
  value: KnowledgeDomainId[]
  onChange: (value: KnowledgeDomainId[]) => void
  disabled?: boolean
}) {
  const selected = new Set(value)
  return <div className="domain-tags">
    <details>
      <summary>Tag knowledge domains{value.length > 0 && <span className="domain-tag-total">{value.length}</span>}</summary>
      <fieldset className="domain-tag-options" disabled={disabled} aria-label="Knowledge domain tags">
        {knowledgeDomains.map(({ id, name, color }) => <label key={id}>
          <input type="checkbox" checked={selected.has(id)} style={{ accentColor: color }}
            onChange={event => onChange(event.target.checked ? [...value, id] : value.filter(entry => entry !== id))}/>
          <span>{name}</span>
        </label>)}
      </fieldset>
    </details>
    {value.length > 0 && <ul className="current-domain-tags" aria-label="Selected domains">
      {knowledgeDomains.filter(domain => selected.has(domain.id)).map(domain => <li key={domain.id}>
        <i aria-hidden="true" style={{ background: domain.color }}/>{domain.name}
      </li>)}
    </ul>}
  </div>
}
