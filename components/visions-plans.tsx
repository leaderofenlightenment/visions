import { plans, type EdenOffers } from '@/lib/plans'
import { RainbowButton } from './ui/rainbow-button'
import { ShineBorder } from './ui/shine-border'

export function VisionsPlans({ offers = {}, includeFree = true }: { offers?: EdenOffers; includeFree?: boolean }) {
  const options = includeFree ? plans : plans.filter(plan => plan.id !== 'free')
  const PlanHeading = includeFree ? 'h2' : 'h3'
  return <section className="visions-plans" aria-label="VISIONS access plans">
    <div className="workspace-grid">
      {options.map(plan => {
        const url = plan.id === 'free' ? undefined : offers[plan.id]
        return <article id={'offer-' + plan.id} key={plan.id} className="panel workspace-surface plan-card" data-plan={plan.id}>
          {plan.id === 'course' && <ShineBorder duration={17}/>}
          <PlanHeading>{plan.title}</PlanHeading>
          <p className="plan-price">{plan.price}</p>
          <p>{plan.detail}</p>
          {plan.id === 'free' ? <a className="primary-button" href="#core">Open VISIONS Core</a>
            : url && plan.id === 'course' ? <RainbowButton href={url}>{plan.action}</RainbowButton>
            : url ? <a className="secondary-button" href={url}>{plan.action}</a>
            : <p className="muted plan-unavailable">{plan.id === 'concierge' ? 'Applications are currently unavailable.' : 'Checkout is currently unavailable.'}</p>}
        </article>
      })}
    </div>
    {(offers.course || offers.ai) && <p className="muted plan-enrollment">Eden handles payment. VISIONS enrollment is activated manually using your checkout email.</p>}
  </section>
}
