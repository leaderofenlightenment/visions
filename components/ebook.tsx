import { FloatingNexus } from './nexus-guide'
import { CardDither } from './ambient-background'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function Ebook({ title, subtitle, manuscript, back, backLabel, chapterCards = false }: {
  title: string
  subtitle: string
  manuscript: string
  back: string
  backLabel: string
  chapterCards?: boolean
}) {
  const start = manuscript.search(/^## /m)
  const sections = (start === -1 ? '' : manuscript.slice(start)).split(/(?=^## )/m).map((part, index) => {
    const [heading, ...lines] = part.trim().split('\n')
    const label = heading.replace(/^## /, '')
    const number = /^Chapter (\d+)\b/.exec(label)?.[1]
    const bookId = /^Introduction\b/.test(label) ? 'introduction' : /^Conclusion\b/.test(label) ? 'conclusion' : null
    return { id: number ? 'chapter-' + number : chapterCards && bookId ? bookId : 'section-' + (index + 1), label, body: lines.join('\n').trim() }
  }).filter(section => section.label)

  const visibleSections = chapterCards ? sections.filter(section => section.label !== 'Contents') : sections
  const chapterContent = (section: typeof sections[number]) => <div className="book-chapter">
    <h2>{section.label}</h2>
    <Markdown skipHtml disallowedElements={['img']} remarkPlugins={[remarkGfm]}>{section.body}</Markdown>
  </div>

  return <article className="quantum-book" aria-label={title}>
    <div className="book-toolbar">
      <a className="secondary-button" href={back}>{backLabel}</a>
      <a href="#book-contents" className="secondary-button">Contents</a>
    </div>
    <header className="book-cover neon-card">
      <CardDither/>
      <span className="book-orb" aria-hidden="true"/>
      <div><h1>{title}</h1><p>{subtitle}</p></div>
    </header>
    <nav id="book-contents" className="book-contents neon-card" aria-label="Book contents">
      <CardDither/>
      <h2>Contents</h2>
      <ol>{visibleSections.map(section => <li key={section.id}>
        <a href={'#' + section.id}>{section.label}</a>
      </li>)}</ol>
    </nav>
    {chapterCards ? visibleSections.map(section => {
      const isChapter = /^(introduction|chapter-\d+|conclusion)$/.test(section.id)
      if (isChapter) return <section key={section.id} id={section.id} tabIndex={-1} className="book-text book-chapter-card neon-card">
        {chapterContent(section)}
      </section>
      return <details key={section.id} id={section.id} open className="book-text book-chapter-card">
        <summary>{section.label}</summary>
        <div className="book-chapter"><Markdown skipHtml disallowedElements={['img']} remarkPlugins={[remarkGfm]}>{section.body}</Markdown></div>
      </details>
    }) : <div className="book-text neon-card">
      <CardDither/>
      {sections.map(section => <section key={section.id} id={section.id} tabIndex={-1} className="book-chapter">
        <h2>{section.label}</h2>
        <Markdown skipHtml disallowedElements={['img']} remarkPlugins={[remarkGfm]}>{section.body}</Markdown>
      </section>)}
    </div>}
    <FloatingNexus/>
  </article>
}
