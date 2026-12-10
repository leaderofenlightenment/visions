import Markdown from 'react-markdown'
import { movements } from '@/lib/examination'

export type VisibleChapter = { id: string; title: string; markdown: string; number: number }

export function FrameworkReader({ chapters, slot, primer }: { chapters: VisibleChapter[]; slot?: string; primer?: string }) {
  const selected = movements.findIndex(item => item.code.toLowerCase() === slot?.toLowerCase())
  const chapter = selected < 0 ? undefined : chapters.find(item => item.number === selected + 1)

  return <section className="panel examination-movement framework-reader" aria-labelledby="divinity-title">
    <a className="secondary-button" href={selected < 0 ? '#framework' : '#framework/book'}>
      {selected < 0 ? 'Back to the framework' : 'All chapters'}
    </a>
    <h2 id="divinity-title">Visions of Divinity</h2>
    {selected < 0 ? <>
      <p className="muted">Explore each chapter alongside its corresponding VISIONS movement.</p>
      <ol>{movements.map((item, index) => <li key={item.code}>
        <a href={'#framework/book/' + item.code.toLowerCase()}>{'VISIONS'[index]} · {item.name}</a>
        {chapters.find(entry => entry.number === index + 1)?.title && <span className="muted"> · {chapters.find(entry => entry.number === index + 1)?.title}</span>}
      </li>)}</ol>
      {!chapters.length && primer && <article className="course-reading">
        <p className="muted">Editorial primer while the manuscript is pending.</p>
        <Markdown skipHtml disallowedElements={['img']}>{primer.replace(/^# [^\n]+\n+/, '')}</Markdown>
      </article>}
    </> : <>
      <p>Chapter {selected + 1} · {'VISIONS'[selected]} · {movements[selected].name}</p>
      {chapter ? <article className="course-reading"><Markdown skipHtml disallowedElements={['img']}>{chapter.markdown}</Markdown></article>
        : <p className="muted">This chapter will appear when the manuscript is supplied.</p>}
      <p><a href={'#framework/movement/' + movements[selected].code.toLowerCase()}>Open the {movements[selected].name} questions</a></p>
    </>}
  </section>
}
