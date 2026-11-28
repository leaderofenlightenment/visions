import { Nexus } from '@/components/nexus'
import { edenOfferLinks } from '@/lib/eden-checkout'

export default function Home() {
  return <Nexus offers={edenOfferLinks()}/>
}
