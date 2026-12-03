import type { Metadata } from 'next'
import { KnowledgeWorkspace } from '@/components/knowledge/workspace'
import 'katex/dist/katex.min.css'
import './workspace.css'

export const metadata: Metadata = { title: 'Second Brain | VISIONS Reality Codex' }

export default function Knowledge() {
  return <KnowledgeWorkspace/>
}
