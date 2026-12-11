'use client'

import { CardDither } from './ambient-background'
import { useEffect } from 'react'
import { answerCount, answerLimit, coreFields, domains, expansionSections, fields, fieldsById, frameworkFields, movements, nextAction, type Answers, type Domain, type Field } from '@/lib/examination'
import type { FrameworkStore } from './use-framework'

export function Completion({ answers }: { answers: Answers }) {
  return <div className="examination-completion" aria-label="Examination progress">
    {[{ label: 'Core fields', prompts: coreFields }, { label: 'All fields', prompts: frameworkFields }].map(({ label, prompts }) => {
      const count = answerCount(answers, prompts)
      return <div key={label}>
        <span>{label} <strong>{count} / {prompts.length}</strong></span>
        <progress aria-label={label} value={count} max={prompts.length}>{count} of {prompts.length}</progress>
      </div>
    })}
  </div>
}

export function DomainCards({ answers }: { answers: Answers }) {
  return <aside className="examination-domains" aria-label="Domain summaries">
    {domains.map(domain => {
      const domainFields = frameworkFields.filter(field => field.domain === domain.name)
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

export function FrameworkWorkspace({ store, coreOnly, setCoreOnly, focusField, onFocus }: {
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
      <a className="secondary-button" href="/codex-book">Read Visions of Divinity</a>
      <div role="group" aria-label="Examination length" className="examination-toggle">
        <button className="secondary-button" type="button" aria-pressed={coreOnly} onClick={() => setCoreOnly(true)}>Core ({coreFields.length})</button>
        <button className="secondary-button" type="button" aria-pressed={!coreOnly} onClick={() => setCoreOnly(false)}>Full ({frameworkFields.length})</button>
      </div>
    </div>
    {movements.map(movement => <section className="panel examination-movement neon-card" key={movement.code} aria-labelledby={'movement-' + movement.code}>
      <CardDither/>
      <h3 id={'movement-' + movement.code}><strong>{movement.framing_command}</strong></h3>
      <p>{movement.framing_question}</p>
      <a className="secondary-button" href={'/codex-book?chapter=' + (movements.indexOf(movement) + 1)}>Read the {movement.name} chapter</a>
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

export function DomainSummary({ domain, answers }: { domain: Domain; answers: Answers }) {
  const config = domains.find(item => item.name === domain)!
  const domainFields = frameworkFields.filter(field => field.domain === domain)
  return <section className="examination-workspace" aria-label={domain + ' summary'}>
    <div className="panel examination-movement neon-card">
      <p>{config.description}</p>
      <p>{answerCount(answers, domainFields)} of {domainFields.length} fields answered</p>
      <a className="secondary-button" href="#framework">Open framework</a>
    </div>
    {movements.map(movement => <section className="panel examination-movement neon-card" key={movement.code}>
      <CardDither/>
      <h2>{movement.name}</h2>
      <AnswerList ids={fields.filter(field => field.domain === domain && field.movement === movement.code && field.type !== 'expansion').map(field => field.id)}
        answers={answers} showPrompts/>
    </section>)}
  </section>
}

export function Roadmap({ answers }: { answers: Answers }) {
  if (answerCount(answers, coreFields) < coreFields.length) return <section className="panel examination-movement neon-card">
    <h2>Complete the core path</h2>
    <p>Answer the {coreFields.length} core questions to open your roadmap.</p>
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
