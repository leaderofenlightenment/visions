import { AgentNavigation } from '@/components/agent/navigation'
import { RelationshipsWorkbench } from '@/components/agent/relationships'

export default function RelationshipsPage() {
  return <main className="agent-page"><AgentNavigation/><h1>Relationships Studio</h1><RelationshipsWorkbench/></main>
}
