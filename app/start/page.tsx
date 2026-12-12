import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowDown, ArrowRight, BriefcaseBusiness, Heart, Leaf } from 'lucide-react'
import { AmbientBackground } from '@/components/ambient-background'
import { BrandMark } from '@/components/brand'
import { VisionsPlans } from '@/components/visions-plans'
import { AuroraText } from '@/components/ui/aurora-text'
import { RainbowButton } from '@/components/ui/rainbow-button'
import { edenOfferLinks } from '@/lib/eden-checkout'
import mind from '@/public/start/mind.webp'
import body from '@/public/start/body.webp'
import soul from '@/public/start/soul.webp'
import network from '@/public/start/network.webp'
import styles from './start.module.css'

export const metadata: Metadata = {
  title: 'Connect the Mind, Body, and Soul with VISIONS',
  description: 'Explore the VISIONS framework, connect your notes in the Intelligence Network and build a weekly rhythm for work, health and relationships.',
}

const domains = [
  { title: 'Mind', area: 'Business', Icon: BriefcaseBusiness, image: mind,
    problem: 'Too many ideas to finish one? Decide who your work serves and what you can offer them this week.',
    alt: 'Mind example. A designer plans Friday lessons to help beginners price their first project.',
    skill: 'Writing Studio', practice: 'Turn a question a client asked into a newsletter draft. Check the advice against your own experience before sharing it.' },
  { title: 'Body', area: 'Lifestyle', Icon: Leaf, image: body,
    problem: 'Work taking over your evenings? Plan a stopping time that leaves energy for movement, dinner and rest.',
    alt: 'Body example. Evening walks and Saturday swims build toward a monthly hike.',
    skill: 'Habit Lab', practice: 'Choose a habit small enough for a busy day. Record your after-work walks and review which days made them possible.' },
  { title: 'Soul', area: 'Relationships', Icon: Heart, image: soul,
    problem: 'Weeks passing between conversations? Make room for a specific person by deciding when you’ll call or share a meal.',
    alt: 'Soul example. Weekly dinners and family visits put listening and reliability into practice.',
    skill: 'Relationship Mastery', practice: 'Use a private exercise to separate what happened from what you assumed. Write down a question you can ask the other person.' },
]

const steps = [
  ['Psychology', 'Notice the pattern', 'You check work messages at dinner. What do you feel when the phone lights up? Write down the fear behind the habit, such as losing a client.'],
  ['Philosophy', 'Examine the belief', 'Does good work require an immediate reply? Decide what you owe your client and what you owe the person sitting across from you.'],
  ['Anthropology', 'Consider the whole person', 'You have a mind that needs focus, a body that needs rest and a soul that seeks connection. Who feels the cost when one demand takes over?'],
  ['Practice', 'Put it on the calendar', 'Mind and business — set client response hours. Body and lifestyle — end work with a walk. Soul and relationships — keep dinner free of screens.'],
  ['Review', 'Test it against reality', 'At the end of the week, check your deadlines, energy and conversations. Save what surprised you, revisit your roadmap and adjust one commitment.'],
]

function Label({ number, name }: { number: string, name: string }) {
  return <p className={styles.label}><span>{number}</span> {name}</p>
}

export default function Start() {
  const card = styles.card + ' neon-card'
  return <div className={styles.page + ' ambient-surface'}>
    <AmbientBackground/>
    <a className="skip-link" href="#start-content">Skip to content</a>
    <header className={styles.header}>
      <Link className="brand" href="/start" aria-label="VISIONS Reality Codex">
        <BrandMark size={37}/><span><strong>VISIONS</strong><small>REALITY CODEX</small></span>
      </Link>
      <nav aria-label="Landing page">
        <a href="#integration">Inside VISIONS</a>
        <a href="#story">My story</a>
        <a href="#system">The system</a>
        <a href="#plans">Plans</a>
        <Link className="secondary-button" href="/">Open VISIONS <ArrowRight size={16}/></Link>
      </nav>
    </header>
    <main id="start-content" tabIndex={-1}>
      <section id="vision" className={card + ' ' + styles.hero}>
        <div>
          <Label number="01" name="Vision"/>
          <h1>Connect the Mind,<br/> Body, and Soul<br/> <em>with <AuroraText>VISIONS</AuroraText></em></h1>
          <p>What would a good week look like if your work, your health and your relationships all had a place in it?</p>
          <div className={styles.actions}>
            <RainbowButton href="/#framework">Start the free Codex <ArrowRight size={17}/></RainbowButton>
            <a href="#integration">See how it works <ArrowDown size={16}/></a>
          </div>
        </div>
        <div className={styles.sky} aria-hidden="true">
          <i className="book-orb"/><i className="book-orb"/><i className="book-orb"/><i className="book-orb"/>
        </div>
      </section>

      <section id="integration" className={card}>
        <Label number="02" name="Integration"/>
        <h2>One week, three parts of your life</h2>
        <p>Start with 21 questions. Here’s how one person might answer the Vision prompts in each domain.</p>
        <div className={styles.grid}>{domains.map(({ title, area, Icon, problem, image, alt }) =>
          <article key={title}>
            <h3><Icon size={21}/>{title} · {area}</h3>
            <p>{problem}</p>
            <a href={image.src} aria-label={'View full-size ' + title + ' example'}><Image src={image} alt={alt} unoptimized/></a>
          </article>)}</div>
      </section>

      <section id="story" className={card + ' ' + styles.story}>
        <div><Label number="03" name="Story"/><h2>Why I built VISIONS</h2><span className="book-orb" aria-hidden="true"/></div>
        <div>
          <p>I could spend hours thinking about what makes a good life. The harder question was how to live one while I was struggling with addiction, loneliness and a lack of purpose.</p>
          <p>My path to freedom meant learning to make different choices in ordinary moments. I found community in showing up for others and a purpose in God that gave those choices direction.</p>
          <p>I built VISIONS for people who love philosophy and want to see what their convictions look like on an ordinary Tuesday.</p>
          <strong>— Eric</strong>
        </div>
      </section>

      <section id="insight" className={card + ' ' + styles.split}>
        <div>
          <Label number="04" name="Insight"/>
          <h2>Follow an idea through your life</h2>
          <p>Suppose a passage in <Link href="/codex-book">VISIONS of Divinity</Link> makes you wonder why you keep working through dinner. Open Quick capture, save the question and tag it with Psychology and Relationships.</p>
          <p>In Knowledge Domains, find a related note and link the two. The Intelligence Network maps your saved material around Mind, Body and Soul. Select a planet to explore what belongs there.</p>
          <p>Bring the question into your Framework. Use an Expansion to plan your evenings, or explore how work fits into your life in The Master Creator, a paid course with its own worksheets.</p>
          <Link href="/manual">Read The Nexus Manual →</Link>
        </div>
        <a href={network.src} aria-label="View the full-size Intelligence Network screenshot">
          <Image src={network} alt="The Nexus dashboard with knowledge domains orbiting Mind, Body and Soul around VISIONS Core." unoptimized/>
        </a>
      </section>

      <section id="outcome" className={card}>
        <Label number="05" name="Outcome"/>
        <h2>What you can practice in Skillset Studio</h2>
        <div className={styles.grid}>{domains.map(({ skill, Icon, practice }) =>
          <article key={skill}><h3><Icon size={21}/>{skill}</h3><p>{practice}</p></article>)}</div>
        <p>Ask VISIONS Coach to help you question a decision, or work with the Artifact Agent on a creative draft. You choose what context to share and what to keep. Managed AI tools require eligible access and consent.</p>
      </section>

      <section id="negation" className={card + ' ' + styles.split}>
        <div>
          <Label number="06" name="Negation"/>
          <h2>What would success cost you?</h2>
          <p>A growing business, an exhausted body and an empty dinner table. That’s the future VISIONS asks you to question. The common trap is measuring progress in just one part of life.</p>
          <p>If you want a guaranteed income formula, a way to control someone else or an AI to make your moral choices, VISIONS is a poor fit.</p>
        </div>
        <div>
          <details open><summary>Do I need a philosophy background?</summary><p>No. Start with a day you actually lived. The prompts ask what happened, what mattered and what you want to change.</p></details>
          <details><summary>Do I have to share Eric’s faith?</summary><p>No. Christianity informs the work. You can examine its ideas and answer in your own words.</p></details>
          <details><summary>Do I need to pay or use AI?</summary><p>The core framework and both ebooks are free. You can answer the prompts yourself. Course enrollment and managed AI access are separate.</p></details>
        </div>
      </section>

      <section id="system" className={card}>
        <Label number="07" name="System"/>
        <h2>From a question to a way of living</h2>
        <p>Take one recurring conflict. Look at it through three disciplines, then try a change you can observe.</p>
        <ol>{steps.map(([lens, title, detail]) =>
          <li key={lens}><span>{lens}</span><div><h3>{title}</h3><p>{detail}</p></div></li>)}</ol>
        <RainbowButton href="/#framework">Begin the 21 questions <ArrowRight size={17}/></RainbowButton>
      </section>
      <section id="plans" className={styles.plans} aria-label="Plans">
        <h2>Plans and access</h2>
        <VisionsPlans offers={edenOfferLinks()}/>
      </section>
    </main>
    <footer className={styles.footer}>
      <span>VISIONS Reality Codex</span>
      <Link href="/#account">Sign in to your workspace</Link>
    </footer>
  </div>
}
