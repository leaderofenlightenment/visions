import { AgentNavigation } from '@/components/agent/navigation'
import { LifestyleWorkbench } from '@/components/agent/lifestyle'

export default function LifestylePage() {
  return <main className="agent-page"><AgentNavigation/><h1>Lifestyle Lab</h1><LifestyleWorkbench/></main>
}
