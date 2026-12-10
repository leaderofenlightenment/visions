import Link from 'next/link'
import Markdown from 'react-markdown'
import { bookChapters, formationPrimer } from '@/lib/ai/visions-codex'

export default async function Reader({ searchParams }: { searchParams: Promise<{ chapter?: string }> }) {
  const chapters = await bookChapters()
  const { chapter } = await searchParams
  const active = chapters.find(item => item.id === chapter) ?? chapters[0]
  return <main className="agent-page agent-reader">
    <nav aria-label="Reader navigation"><Link href="/">VISIONS</Link><Link href="/agent">Personal Codex</Link><Link href="/#course">Course</Link></nav>
    {chapters.length > 1 && <nav aria-label="Chapters">{chapters.map(item =>
      <Link href={'?chapter=' + item.id} key={item.id} aria-current={item.id === active?.id ? 'page' : undefined}>{item.title}</Link>)}</nav>}
    {!active && <p className="muted">Editorial primer. The eBook manuscript has yet to be supplied.</p>}
    <article className="course-reading"><Markdown skipHtml disallowedElements={['img']}>{active?.markdown ?? formationPrimer}</Markdown></article>
  </main>
}
