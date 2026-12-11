import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { AmbientBackground } from '@/components/ambient-background'
import { Ebook } from '@/components/ebook'

export const metadata = { title: 'The Nexus Manual | VISIONS Reality Codex' }

export default async function Manual() {
  const manuscript = await readFile(path.join(process.cwd(), 'content/ebooks/the-nexus-manual.md'), 'utf8')
  return <main className="book-page ambient-surface">
    <AmbientBackground kind="editorial"/>
    <Ebook title="The Nexus Manual" subtitle="A practical guide to VISIONS Reality Codex"
      manuscript={manuscript} back="/#dashboard" backLabel="Back to The Nexus"/>
  </main>
}
