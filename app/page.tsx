import { Nexus } from '@/components/nexus'
import { bookChapters, formationPrimer } from '@/lib/ai/visions-codex'
import { edenAnnualCheckout } from '@/lib/eden-checkout'

export default async function Home() {
  const chapters = (await bookChapters()).flatMap(chapter => {
    const prefix = /^(0?[1-7])(?:-|$)/.exec(chapter.id)?.[1]
    return prefix ? [{ ...chapter, number: Number(prefix) }] : []
  })
  return <Nexus chapters={chapters} primer={formationPrimer} upgrade={edenAnnualCheckout()}/>
}
