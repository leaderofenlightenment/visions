import { AgentNavigation } from '@/components/agent/navigation'
import { Coach } from '@/components/agent/coach'

export default function AgentPage() {
  return <main className="agent-page">
    <AgentNavigation/>
    <h1>VISIONS Coach &amp; Personal Codex</h1>
    <Coach/>
  </main>
}
