import { AgentNavigation } from '@/components/agent/navigation'
import { BusinessWorkbench } from '@/components/agent/business'
import { edenAnnualCheckout } from '@/lib/eden-checkout'

export default function BusinessPage() {
  return <main className="agent-page"><AgentNavigation/><h1>Business Studio</h1><BusinessWorkbench upgrade={edenAnnualCheckout()}/></main>
}
