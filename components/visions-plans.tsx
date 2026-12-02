import Link from 'next/link'
import { plans, type EdenOffers } from '@/lib/plans'
import { ShineBorder } from './ui/shine-border'

export function VisionsPlans({ offers = {} }: { offers?: EdenOffers }) {
  return <section className="visions-plans" aria-label="VISIONS access plans">
    <div className="workspace-grid">
      {plans.map(plan => {
        const url = plan.id === 'concierge' ? offers.concierge : undefined
        return <article id={'offer-' + plan.id} key={plan.id} className="panel workspace-surface plan-card" data-plan={plan.id}>
          {plan.id === 'course' && <ShineBorder duration={17}/>}
          <h3>{plan.title}</h3>
          <p className="plan-price">{plan.price}</p>
          <p>{plan.detail}</p>
          {url ? <a className="secondary-button" href={url}>{plan.action}</a>
            : <p className="muted plan-unavailable">{plan.id === 'concierge' ? 'Applications are currently unavailable.' : 'Checkout is paused.'}</p>}
          {plan.id === 'course' && <Link className="secondary-button" href="/#course">Open Course</Link>}
        </article>
      })}
    </div>
  </section>
}
