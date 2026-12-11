import type { Metadata } from 'next'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/cormorant-garamond/latin-500.css'
import '@fontsource/cormorant-garamond/latin-600-italic.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import 'katex/dist/katex.min.css'
import './globals.css'
import './studio.css'
import './agent.css'
import './ebooks.css'
import './backgrounds.css'
import { CoachLauncher } from '@/components/agent/launcher'
import { edenAnnualCheckout } from '@/lib/eden-checkout'
import './knowledge/workspace.css'
import './card-appearance.css'
import { CardAppearance } from '@/components/card-appearance'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'The Nexus | VISIONS Reality Codex',
  description: 'The Digital Liturgy Masterplan. Ancient wisdom. Modern intelligence.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><CardAppearance/>{children}<CoachLauncher upgrade={edenAnnualCheckout()}/></body></html>
}
