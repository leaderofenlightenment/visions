import type { Metadata } from 'next'
import Link from 'next/link'
import { BriefcaseBusiness, Heart, Leaf } from 'lucide-react'
import { AmbientBackground } from '@/components/ambient-background'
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
  description: 'A free examination across Mind, Body, and Soul, with a roadmap drawn from your answers.',
}

const documents = [
  { topic: 'Body', title: 'Physical rule of life', detail: 'Put rest, physical discipline, and the rhythms of your week into words you can return to.', Icon: Leaf },
  { topic: 'Mind', title: 'Work and creativity', detail: 'Name the craft you’re building, the people it serves, and how you’ll recognize meaningful progress.', Icon: BriefcaseBusiness },
  { topic: 'Soul', title: 'Relationships and psychology', detail: 'Gather your own commitments, boundaries, and patterns you want to pay attention to.', Icon: Heart },
] as const

export default function Start() {
  const offers = edenOfferLinks()
  return <div className={`${styles.page} ambient-surface`}>
    <AmbientBackground/>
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
        <span className={`book-orb ${styles.heroOrb}`} aria-hidden="true"/>
        <div className={styles.intro}>
          <p className={styles.kicker}>Ancient wisdom. Modern intelligence.</p>
          <h1 id="start-title">A workbook for the life<br className={styles.titleBreak}/> <em><AuroraText>you’re building.</AuroraText></em></h1>
          <p>Begin with 21 questions across Mind, Body, and Soul. Your answers shape a roadmap you can return to.</p>
          <div className={styles.actions}>
            <RainbowButton href="/#framework">Start the free Codex</RainbowButton>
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
                <Icon size={19}/><p><strong>{topic}</strong><small>{title}</small></p>
              </div>)}
            </div>
          </div>
        </div>
      </section>
      <section id="documents" className={styles.documents} aria-labelledby="documents-title">
        <div className={styles.sectionIntro}>
          <h2 id="documents-title">One framework for three domains</h2>
          <p>Begin with Vision. Describe a well-ordered day, the work you want to protect, and the care you want to give the people closest to you. Save your answers to build your roadmap.</p>
        </div>
        <div className={styles.documentGrid}>{documents.map(({ topic, title, detail, Icon }) =>
          <article className={`${styles.document} neon-card`} key={title}>
            <Icon size={23} aria-hidden="true"/>
            <div><p>{topic}</p><h3>{title}</h3><p>{detail}</p></div>
          </article>
        )}</div>
      </section>
      <section id="plans" className={styles.offers} aria-labelledby="plans-title">
        <div className={styles.sectionIntro}>
          <h2 id="plans-title">Take the next step when you need it</h2>
          <p>The Master Creator is a paid course. Enrolled learners can open their lessons and saved worksheets in Course.</p>
        </div>
        <VisionsPlans offers={offers}/>
      </section>
      <section className={`${styles.closing} neon-card`} aria-labelledby="closing-title">
        <h2 id="closing-title">Begin with one movement</h2>
        <RainbowButton href="/#framework">Open VISIONS Core</RainbowButton>
      </section>
    </main>
    <footer className={styles.footer}>
      <span>VISIONS Reality Codex</span>
      <Link className={styles.inlineLink} href="/#account">Sign in to your workspace</Link>
    </footer>
  </div>
}
