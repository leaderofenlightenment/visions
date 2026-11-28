import type { Metadata } from 'next'
import Link from 'next/link'
import { BriefcaseBusiness, Heart, Leaf } from 'lucide-react'
import { BrandMark } from '@/components/brand'
import { VisionsPlans } from '@/components/visions-plans'
import { Wave } from '@/components/wave'
import { AuroraText } from '@/components/ui/aurora-text'
import { RainbowButton } from '@/components/ui/rainbow-button'
import { BorderBeam, ShineBorder } from '@/components/ui/shine-border'
import { edenOfferLinks } from '@/lib/eden-checkout'
import styles from './start.module.css'

export const metadata: Metadata = {
  title: 'Start with the Codex | VISIONS Reality Codex',
  description: 'A free 21-prompt workbook for Lifestyle, Business, and Relationships. Build a Rule of Life, Business Plan, and Relationship Management document.',
}

const documents = [
  { topic: 'Theosis / Lifestyle', title: 'Rule of Life', detail: 'Put rest, physical discipline, and the rhythms of your week into words you can return to.', Icon: Leaf },
  { topic: 'Creativity / Business', title: 'Business Plan', detail: 'Name the craft you’re building, the people it serves, and how you’ll recognize meaningful progress.', Icon: BriefcaseBusiness },
  { topic: 'Psychology / Relationships', title: 'Relationship Management', detail: 'Gather your own commitments, boundaries, and patterns you want to pay attention to.', Icon: Heart },
] as const

export default function Start() {
  const offers = edenOfferLinks()
  return <div className={styles.page}>
    <a className="skip-link" href="#start-content">Skip to content</a>
    <header className={styles.header}>
      <Link className="brand" href="/start" aria-label="VISIONS Reality Codex">
        <BrandMark size={37}/><span><strong>VISIONS</strong><small>REALITY CODEX</small></span>
      </Link>
      <nav className={styles.nav} aria-label="Landing page">
        <a href="#documents">The workbook</a>
        <a href="#plans">Plans</a>
        <Link className="secondary-button" href="/">Open VISIONS</Link>
      </nav>
    </header>
    <main id="start-content" tabIndex={-1}>
      <section className={styles.hero} aria-labelledby="start-title">
        <div className={styles.intro}>
          <p className={styles.kicker}>Ancient wisdom. Modern intelligence.</p>
          <h1 id="start-title">A workbook for the life<br className={styles.titleBreak}/> <em><AuroraText>you’re building.</AuroraText></em></h1>
          <p>Work through 21 prompts across Lifestyle, Business, and Relationships. Save your answers and turn them into three documents you can keep revising.</p>
          <div className={styles.actions}>
            <RainbowButton href="/#core">Start the free Codex</RainbowButton>
            <a className={styles.inlineLink} href="#documents">See what you’ll build</a>
          </div>
        </div>
        <div className={styles.preview} aria-hidden="true">
          <ShineBorder/>
          <BorderBeam/>
          <div className={styles.previewHeader}><BrandMark size={24}/><span>THE NEXUS</span></div>
          <div className={styles.previewBody}>
            <div className={styles.figure}>
              <div className={styles.field}/>
              <div className={styles.orbits}><i/><i/><i/></div>
              <div className={styles.emblem}><BrandMark size={100}/></div>
              <Wave offset={1.7}/>
            </div>
            <div className={styles.previewDomains}>
              <span>CONTENT DOMAINS</span>
              {documents.map(({ topic, title, Icon }) => <div key={title}>
                <Icon size={19}/><p><strong>{topic.split(' / ')[0]}</strong><small>{title}</small></p>
              </div>)}
            </div>
          </div>
        </div>
      </section>
      <section id="documents" className={styles.documents} aria-labelledby="documents-title">
        <div className={styles.sectionIntro}>
          <h2 id="documents-title">Your answers become working documents</h2>
          <p>Begin with Vision. Describe a well-ordered day, the work you want to protect, and the care you want to give the people closest to you. Save your answers to start each document.</p>
        </div>
        <div className={styles.documentGrid}>{documents.map(({ topic, title, detail, Icon }) =>
          <article className={styles.document} key={title}>
            <Icon size={23} aria-hidden="true"/>
            <div><p>{topic}</p><h3>{title}</h3><p>{detail}</p></div>
          </article>
        )}</div>
      </section>
      <section id="plans" className={styles.offers} aria-labelledby="plans-title">
        <div className={styles.sectionIntro}>
          <h2 id="plans-title">Take the next step when you need it</h2>
          <p>The Master Creator adds lessons and worksheets to the Lifestyle, Business, and Relationships workspaces.</p>
        </div>
        <VisionsPlans offers={offers} includeFree={false}/>
      </section>
      <section className={styles.closing} aria-labelledby="closing-title">
        <h2 id="closing-title">Begin with one movement</h2>
        <RainbowButton href="/#core">Open VISIONS Core</RainbowButton>
      </section>
    </main>
    <footer className={styles.footer}>
      <span>VISIONS Reality Codex</span>
      <Link className={styles.inlineLink} href="/#settings">Sign in to your workspace</Link>
    </footer>
  </div>
}
