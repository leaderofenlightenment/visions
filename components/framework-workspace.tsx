'use client'

import { CardDither } from './ambient-background'
import { useEffect, useId, useState } from 'react'
import { answerCount, answerLimit, coreFields, domains, expansionSections, fields, fieldsById, frameworkFields, frameworkComplete, parseAnswers, movements, nextAction, type Answers, type Domain, type Field } from '@/lib/examination'
import type { FrameworkStore } from './use-framework'

const milestones = [
  { label: 'Vision', prompts: coreFields.filter(field => domains.some(d => d.vision === field.id)) },
  { label: 'VISIONS', prompts: coreFields },
  { label: 'Expansion', prompts: frameworkFields },
]

export function Completion({ answers }: { answers: Answers }) {
  const id = useId()
  return <div className="examination-completion" role="group" aria-label="Saved answers by tier">
    {milestones.map(({ label, prompts }) => {
      const count = answerCount(answers, prompts)
      const percent = count / prompts.length
      const gradient = id + prompts.length
      return <div key={label}>
        <svg viewBox="0 0 100 100" role="progressbar" aria-label={label} aria-valuemin={0}
          aria-valuenow={count} aria-valuemax={prompts.length} aria-valuetext={count + ' of ' + prompts.length}>
          <defs><linearGradient id={gradient} x2="1" y2="1">
            <stop stopColor="var(--theme-a)"/><stop offset=".55" stopColor="var(--theme-b)"/><stop offset="1" stopColor="var(--theme-c)"/>
          </linearGradient></defs>
          <g fill="none" strokeWidth="7" transform="rotate(-90 50 50)">
            <circle cx="50" cy="50" r="45" stroke="currentColor" opacity=".14"/>
            <circle className="progress-ring" cx="50" cy="50" r="45" stroke={'url(#' + gradient + ')'}
              strokeLinecap="round" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - percent * 100}/>
          </g>
          <text x="50" y="57" textAnchor="middle" fill="currentColor" fontSize="22">{Math.round(percent*100)}%</text>
        </svg>
        <span>{label} <strong>{count} / {prompts.length}</strong></span>
      </div>
    })}
  </div>
}

export function BookBonus({ store }: { store: FrameworkStore }) {
  const unlocked = store.mode === 'account' && frameworkComplete(store.saved)
  const action = unlocked ? 'Read your completion bonus' : store.mode === 'account'
    ? 'Save all 21 core answers to unlock your bonus' : 'Sign in and save 21 core answers to unlock your bonus'
  return <a className="dashboard-book-link neon-card" href={unlocked ? '/codex-book' : store.mode === 'account' ? '#framework' : '#account'}>
    <span className="book-orb" aria-hidden="true"/>
    <span><strong>VISIONS of Divinity</strong><small>{action}</small></span>
  </a>
}

export function DomainCards({ answers, expanded }: { answers: Answers; expanded: boolean }) {
  return <aside className="examination-domains" aria-label="Domain summaries">
    {domains.map(domain => {
      const domainFields = (expanded ? frameworkFields : coreFields).filter(field => field.domain === domain.name)
      return <a className="panel domain-summary neon-card" href={'#' + domain.name.toLowerCase()} key={domain.name}>
        <span><strong>{domain.name}</strong><small>{answerCount(answers, domainFields)} / {domainFields.length}</small></span>
        <p>{answers[domain.vision]?.trim() || 'Vision unanswered'}</p>
      </a>
    })}
  </aside>
}

export function SaveAnswers({ store, onSignIn }: { store: FrameworkStore; onSignIn: () => void }) {
  return <div className="panel examination-save">
    {store.mode === 'loading' && <p role="status">Opening your framework…</p>}
    {store.mode === 'signed-out' && <>
      <button type="button" className="primary-button" onClick={onSignIn}>Sign in</button>
      <p>Sign in to save your answers.</p>
    </>}
    {store.mode === 'failed' && <>
      <button type="button" className="secondary-button" onClick={store.retry}>Try again</button>
      <p role="alert">{store.error}</p>
    </>}
    {store.editable && <>
      <button className="primary-button" type="button" disabled={!store.dirty || store.busy} onClick={() => void store.save()}>
        {store.busy ? 'Saving…' : 'Save answers'}
      </button>
      <p role={store.status?.error ? 'alert' : 'status'}>
        {store.status?.text ?? (store.dirty ? 'Unsaved changes' : store.mode === 'device' ? 'Saved in this browser' : 'Saved to your account')}
      </p>
    </>}
  </div>
}

function AnswerField({ field, store }: { field: Field; store: FrameworkStore }) {
  if (field.reuse) return <div className="examination-answer examination-reused" data-field={field.id}>
    <p>{field.prompt}</p>
    <small>From an existing answer</small>
    <AnswerList ids={field.reuse} answers={store.answers} />
  </div>

  return <div className="examination-answer">
    <label htmlFor={field.id}>{field.prompt}</label>
    <textarea id={field.id} rows={3} maxLength={answerLimit} disabled={!store.editable}
      value={store.answers[field.id] ?? ''} onChange={event => store.edit(field.id, event.target.value)}/>
  </div>
}

function AnswerList({ ids, answers, showPrompts = false }: { ids: string[]; answers: Answers; showPrompts?: boolean }) {
  return <ul className="examination-output">
    {ids.map(id => <li key={id}>
      {showPrompts && <small>{fieldsById.get(id)?.prompt}</small>}
      {answers[id]?.trim() ? <blockquote>{answers[id]}</blockquote> : <p className="muted">Unanswered</p>}
    </li>)}
  </ul>
}

export function FrameworkWorkspace({ store, expanded, coreOnly, setCoreOnly, focusField, onFocus }: {
  expanded: boolean
  store: FrameworkStore
  coreOnly: boolean
  setCoreOnly: (value: boolean) => void
  focusField: string | null
  onFocus: () => void
}) {
  useEffect(() => {
    if (!focusField || store.mode === 'loading') return
    const field = document.getElementById(focusField)
    if (store.editable) field?.focus()
    else document.getElementById('framework-title')?.focus()
    onFocus()
  }, [focusField, onFocus, store.editable, store.mode])

  return <section aria-labelledby="framework-title" className="examination-workspace">
    <div className="examination-heading">
      <h2 id="framework-title" tabIndex={-1}>The VISIONS framework</h2>
      <Completion answers={store.saved}/>
      <div role="group" aria-label="Examination length" className="examination-toggle">
        <button className="secondary-button" type="button" aria-pressed={coreOnly} onClick={() => setCoreOnly(true)}>Core ({coreFields.length})</button>
        {expanded
          ? <button className="secondary-button" type="button" aria-pressed={!coreOnly} onClick={() => setCoreOnly(false)}>Full ({frameworkFields.length})</button>
          : <a className="secondary-button" href="#expansions">Expansion Codex (63)</a>}
      </div>
    </div>
    <p>Your three Vision answers count toward the 21 core questions. Expansion Codex carries all 21 forward and adds 42 more.</p>
    <BookBonus store={store}/>
    {movements.map(movement => <section className="panel examination-movement neon-card" key={movement.code} aria-labelledby={'movement-' + movement.code}>
      <CardDither/>
      <h3 id={'movement-' + movement.code}><strong>{movement.framing_command}</strong></h3>
      <p>{movement.framing_question}</p>
      <div className="examination-columns">
        {domains.map(domain => <div key={domain.name} className="examination-domain">
          <h4>{domain.name}</h4>
          {frameworkFields.filter(field => field.domain === domain.name && field.movement === movement.code && (!coreOnly || field.core))
            .map(field => <AnswerField key={field.id} field={field} store={store}/>)}
        </div>)}
      </div>
      {!coreOnly && fields.some(field => field.type === 'outcome_marker' && field.movement === movement.code) &&
        <div className="examination-markers">
          <h4>Outcome markers</h4>
          <div className="examination-columns">
            {domains.map(domain => <div key={domain.name} className="examination-domain">
              <h5>{domain.name}</h5>
              {fields.filter(field => field.type === 'outcome_marker' && field.domain === domain.name && field.movement === movement.code)
                .map(field => <AnswerField key={field.id} field={field} store={store}/>)}
            </div>)}
          </div>
        </div>}
    </section>)}
  </section>
}

export function DomainSummary({ domain, answers, expanded }: { domain: Domain; answers: Answers; expanded: boolean }) {
  const config = domains.find(item => item.name === domain)!
  const domainFields = (expanded ? frameworkFields : coreFields).filter(field => field.domain === domain)
  return <section className="examination-workspace" aria-label={domain + ' summary'}>
    <div className="panel examination-movement neon-card">
      <p>{config.description}</p>
      <p>{answerCount(answers, domainFields)} of {domainFields.length} fields answered</p>
      <a className="secondary-button" href="#framework">Open framework</a>
    </div>
    {movements.map(movement => <section className="panel examination-movement neon-card" key={movement.code}>
      <CardDither/>
      <h2>{movement.name}</h2>
      <AnswerList ids={(expanded ? fields : coreFields).filter(field => field.domain === domain && field.movement === movement.code && field.type !== 'expansion').map(field => field.id)}
        answers={answers} showPrompts/>
    </section>)}
  </section>
}

export function Roadmap({ answers }: { answers: Answers }) {
  if (answerCount(answers, coreFields) < coreFields.length) return <section className="panel examination-movement neon-card">
    <h2>Complete the core path</h2>
    <p>Answer the {coreFields.length} core questions to see your full vision, measures and boundaries here. Your daily plan needs only the first three.</p>
    <a className="secondary-button" href="#framework">Open framework</a>
  </section>

  return <div className="examination-columns examination-roadmap" aria-label="Your roadmap">
    {domains.map(domain => <section className="panel examination-movement neon-card" key={domain.name}>
      <h2>{domain.name}</h2>
      {[
        { label: 'The vision line', ids: [domain.vision] },
        { label: 'The rule', ids: domain.rule },
        { label: 'The measure', ids: domain.measure },
        { label: 'The refusal', ids: domain.refusal },
      ].map(({ label, ids }) => <div className="roadmap-part" key={label}>
        <h3>{label}</h3><AnswerList ids={ids} answers={answers}/>
      </div>)}
      <div className="roadmap-part">
        <h3>Next action to review</h3>
        {nextAction(answers, domain)
          ? <blockquote>{nextAction(answers, domain)}</blockquote>
          : <p className="muted">Unanswered</p>}
      </div>
    </section>)}
  </div>
}

export function ExpansionCards() {
  return <section className="examination-expansion-cards" aria-label="Expansion systems">
    <div className="examination-columns">
      {domains.map(domain => <a className="panel examination-movement expansion-card neon-card" href={'#expansions/' + domain.name.toLowerCase()} key={domain.name}>
        <CardDither/>
        <small>{domain.name} expanded</small>
        <h2>{domain.expansion}</h2>
        <p>{domain.expansion_description}</p>
        <p>This asks nothing new. It reads the answers you already gave and shows them at working depth.</p>
      </a>)}
    </div>
  </section>
}

export function Expansion({ domain, store }: { domain: Domain; store: FrameworkStore }) {
  function renderFields(ids: string[]) {
    return ids.map(id => <AnswerField key={id} field={fieldsById.get(id)!} store={store}/>)
  }

  return <section className="examination-workspace" aria-label={domain + ' expansion'}>
    <a className="secondary-button examination-back" href="#expansions">All expansions</a>
    {expansionSections.filter(section => section.domain === domain).map(section => <section className="panel examination-movement neon-card" key={section.code}>
      <h2>{section.name}</h2>
      {section.roles ? section.roles.map(role => <div className="examination-partner" key={role.code}>
        <h3>{role.label.split(' (')[0]}</h3>
        {role.framing_text && <p>{role.framing_text}</p>}
        <div className="examination-context">
          <h4>Your framework answers</h4><AnswerList ids={role.deepen_references} answers={store.answers} showPrompts/>
        </div>
        {renderFields(role.fields)}
      </div>) : <>
        <div className="examination-context">
          <h3>Your framework answers</h3><AnswerList ids={section.deepen_references} answers={store.answers} showPrompts/>
        </div>
        {renderFields(section.fields)}
      </>}
    </section>)}
  </section>
}

// Only the URL fragment contains the key. Never write example answers to the framework store.
async function readExample(secret: string, signal: AbortSignal) {
  if (!/^[\w-]{43}$/.test(secret)) throw new Error('Invalid link')
  const bytes = Uint8Array.from(atob(secret.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['decrypt'])
  const response = await fetch('/roadmap-example.bin', { signal })
  if (!response.ok) throw new Error('Example unavailable')
  const payload = await response.arrayBuffer()
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: payload.slice(0, 12) }, key, payload.slice(12))
  const answers = parseAnswers(JSON.parse(new TextDecoder().decode(data)))
  if (!answers || !frameworkComplete(answers)) throw new Error('Invalid example')
  return answers
}

export function RoadmapExample({ secret }: { secret: string }) {
  const [answers, setAnswers] = useState<Answers | null>()
  useEffect(() => {
    const controller = new AbortController()
    void readExample(secret, controller.signal).then(data => {
      if (!controller.signal.aborted) setAnswers(data)
    }).catch(() => { if (!controller.signal.aborted) setAnswers(null) })
    return () => controller.abort()
  }, [secret])
  return <section className="examination-workspace">
    <div className="panel examination-movement neon-card">
      <h2>Example roadmap · Read only</h2>
      <p>These are illustrative answers. They do not change your framework, network or ebook progress.</p>
      <a className="secondary-button" href="#roadmap">Return to my roadmap</a>
    </div>
    {answers ? <>
      <Roadmap answers={answers}/>
      {domains.map(domain => <details key={domain.name}>
        <summary>View all example answers for {domain.name}</summary>
        <DomainSummary expanded domain={domain.name} answers={answers}/>
      </details>)}
    </> : <p role="status">{answers === null ? 'Unable to open this example. Check the full private link.' : 'Opening example…'}</p>}
  </section>
}
