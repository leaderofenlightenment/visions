import { plans, type EdenOffers } from '@/lib/plans'
import { ShineBorder } from './ui/shine-border'

export function VisionsPlans({ offers = {} }: { offers?: EdenOffers }) {
  return <section className="visions-plans" aria-label="VISIONS access plans">
    <div className="workspace-grid">
      {plans.map(plan => {
        const url = offers[plan.id]
        return <article id={'offer-' + plan.id} key={plan.id} className="panel workspace-surface plan-card" data-plan={plan.id}>
          {plan.id === 'codex' && <ShineBorder duration={17}/>}
          <h3>{plan.title}</h3>
          <p className="plan-price">{plan.price} <small>{plan.period}</small></p>
          <p>{plan.detail}</p>
          {url ? <a className="secondary-button" href={url}>{plan.action}</a>
            : <a className="secondary-button" href={'/#account/' + plan.id}>Request details</a>}
        </article>
      })}
    </div>
  </section>
}
