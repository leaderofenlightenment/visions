import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { AmbientBackground } from '@/components/ambient-background'
import { Ebook } from '@/components/ebook'
import { redirect } from 'next/navigation'

export const metadata = { title: 'VISIONS of Divinity | VISIONS Reality Codex' }

export default async function Reader({ searchParams }: { searchParams: Promise<{ chapter?: string }> }) {
  const { chapter } = await searchParams
  const number = /^(0?[1-7])(?:-|$)/.exec(chapter ?? '')?.[1]
  if (number) redirect('/codex-book#chapter-' + Number(number))
  const manuscript = await readFile(path.join(process.cwd(), 'content/ebooks/visions-of-divinity.md'), 'utf8')
  return <main className="book-page ambient-surface">
    <AmbientBackground/>
    <Ebook title="VISIONS of Divinity" subtitle="The Divine Nature Seen Through Orthodox Anthropology" manuscript={manuscript} chapterCards
      back="/#framework" backLabel="Back to the Framework"/>
  </main>
}
