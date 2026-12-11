import { Nexus } from '@/components/nexus'
import { edenAnnualCheckout } from '@/lib/eden-checkout'

export default function Home() {
  return <Nexus upgrade={edenAnnualCheckout()}/>
}
