import type { Metadata } from 'next'
import { buildIntelligenceGraph } from '@/components/intelligence-graph'
import { knowledgeDomainTag } from '@/lib/knowledge-domains'
import { NetworkDemo } from './network-demo'
import Link from 'next/link'
import { ArrowDown, ArrowRight, BriefcaseBusiness, Heart, Leaf, Mountain, Blend, BookOpen, Lightbulb, ChartNoAxesCombined, CircleMinus, Layers } from 'lucide-react'
import { AmbientBackground } from '@/components/ambient-background'
import { BrandMark } from '@/components/brand'
import { VisionsPlans } from '@/components/visions-plans'
import { AuroraText } from '@/components/ui/aurora-text'
import { RainbowButton } from '@/components/ui/rainbow-button'
import { edenOfferLinks } from '@/lib/eden-checkout'
import styles from './start.module.css'

export const metadata: Metadata = {
  title: 'Connect the Mind, Body, and Soul with VISIONS',
  description: 'Explore the VISIONS framework, connect your notes in the Intelligence Network and build a weekly rhythm for work, health and relationships.',
}

const domains = [
  { title: 'Mind', area: 'Business', Icon: BriefcaseBusiness,
    problems: ['The pursuit of recognition obscures the purpose of work.', 'Knowledge accumulates without finding expression in a craft.', 'Financial pressure erodes commitments to the people our work serves.'],
    skill: 'Writing Studio', practice: 'Develop an argument from your notes. Use the Artifact Agent to draft an essay or a proposal, then examine its claims and decide how your work can serve others.' },
  { title: 'Body', area: 'Lifestyle', Icon: Leaf,
    problems: ['Ambition makes exhaustion seem virtuous.', 'Daily habits contradict our professed values.', 'We lose the capacity for stillness when every moment demands stimulation.'],
    skill: 'Habit Lab', practice: 'Record the rhythms of effort and rest that sustain your attention. Review your habits over time to distinguish a lasting discipline from a brief act of will.' },
  { title: 'Soul', area: 'Relationships', Icon: Heart,
    problems: ['Fear of rejection keeps us from speaking truthfully.', 'The desire for approval compromises freedom of conscience.', 'Loneliness persists even in the company of others.'],
    skill: 'Relationship Mastery', practice: 'Reflect privately on recurring conflicts. Distinguish what you observed from what you inferred, and consider what honesty and care require of you.' },
]

const steps = [
  ['Psychology', 'Observe the pattern', 'Describe a recurring tension in your life. Record what draws your attention, the feeling that follows and the action you tend to repeat.'],
  ['Philosophy', 'Examine the premise', 'What belief makes this response seem reasonable? If you equate personal worth with achievement, ask what could justify that belief and where it fails.'],
  ['Anthropology', 'Consider the person', 'Examine how your family, community and tradition have shaped your understanding of work and worth. Which expectations have you inherited? Which do you freely embrace?'],
  ['Practice', 'Give conviction a form', 'Define the purpose your business serves (Mind), the limits your lifestyle must respect (Body) and the commitments your relationships require (Soul). Give each a place in your Framework.'],
  ['Reflection', 'Return to experience', 'Revisit your roadmap. Where did your choices deepen your capacity for attention, creativity or love? Where did they diminish it? Revise one practice in light of what you learned.'],
]

const graph = buildIntelligenceGraph({
  nodes: [
    { id: 'reflection', title: 'Metacognition', domain: 'Psychology', tags: [knowledgeDomainTag('philosophy')] },
    { id: 'attention', title: 'Attention', domain: 'Self-Mastery', tags: [knowledgeDomainTag('psychology')] },
    { id: 'habit', title: 'Habits', domain: 'Lifestyle Design & Values', tags: [knowledgeDomainTag('health-vitality')] },
  ].map(note => ({ ...note, kind: 'note', state: 'active', pinned: false, folder_id: null, updated_at: '' })),
  edges: ['attention', 'habit'].map(target_id => ({ id: null, source_id: 'reflection', target_id,
    relation: 'RELATES_TO', origin: 'user', source_note: '', verification: '', created_at: '' })),
}, {}, false)

const movements = [
  ['Vision', Mountain, '#ffe04c'], ['Integration', Blend, '#ffb547'], ['Story', BookOpen, '#ff69ae'],
  ['Insight', Lightbulb, '#ee84ff'], ['Outcome', ChartNoAxesCombined, '#acfa6c'],
  ['Negation', CircleMinus, '#ff7979'], ['System', Layers, '#63ccff'],
] as const

function Label({ index }: { index: number }) {
  const [name, Icon, color] = movements[index]
  return <p className={styles.label} style={{ color }}><Icon size={22} aria-hidden="true"/><span>0{index + 1}</span> {name}</p>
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
          <Label index={0}/>
          <h1>Connect the Mind,<br/> Body, and Soul<br/> <em>with <AuroraText>VISIONS</AuroraText></em></h1>
          <p>What does it mean to live well? VISIONS brings the study of human nature into the way you work, care for your body and relate to others.</p>
          <div className={styles.actions}>
            <RainbowButton href="/#framework">Start the free Codex <ArrowRight size={17}/></RainbowButton>
            <a href="#integration">See how it works <ArrowDown size={16}/></a>
          </div>
        </div>
        <span className={'book-orb ' + styles.sky} aria-hidden="true"/>
      </section>

      <section id="integration" className={card}>
        <Label index={1}/>
        <h2>The cost of a divided life</h2>
        <p>Our convictions take shape in our work, our habits and the attention we give to others. When these parts of life pull in different directions, the conflict often appears in familiar forms.</p>
        <div className={styles.grid}>{domains.map(({ title, area, Icon, problems }) =>
          <article key={title}>
            <h3><Icon size={21}/>{title} · {area}</h3>
            <ul>{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>
          </article>)}</div>
      </section>

      <section id="story" className={card + ' ' + styles.story}>
        <div><Label index={2}/><h2>Why I built VISIONS</h2><span className="book-orb" aria-hidden="true"/></div>
        <div>
          <p>In the midst of addiction, loneliness and a profound lack of purpose, I kept returning to a question that philosophy had given me. What is freedom if I cannot live according to what I believe is good?</p>
          <p>I found purpose in God. As I came to know freedom and the belonging of a community, the question became more personal. What would it mean to love others through the work I do and the life I lead?</p>
          <p>I built VISIONS for those who feel the distance between understanding a truth and living by it.</p>
          <strong>— Eric</strong>
        </div>
      </section>

      <section id="insight" className={card + ' ' + styles.split}>
        <div>
          <Label index={3}/>
          <h2>How knowledge becomes self-knowledge</h2>
          <p>Metacognition is the capacity to examine our own thinking. What holds our attention? Which assumptions guide our judgments? How do repeated choices become habits?</p>
          <p>Use Quick capture to preserve a question from <Link href="/codex-book">VISIONS of Divinity</Link> or a reflection from The Master Creator course. Tag it with one or more Knowledge Domains, then link it to related notes. The Intelligence Network shows the connections you save.</p>
          <p>Explore how Metacognition connects Psychology and Philosophy in the demonstration. Bring your own insights into the Framework and use Expansions to examine their implications for your life.</p>
          <Link href="/manual">Read The Nexus Manual →</Link>
        </div>
        <NetworkDemo graph={graph}/>
      </section>

      <section id="outcome" className={card}>
        <Label index={4}/>
        <h2>The disciplines of a creative life</h2>
        <div className={styles.grid}>{domains.map(({ skill, Icon, practice }) =>
          <article key={skill}><h3><Icon size={21}/>{skill}</h3><p>{practice}</p></article>)}</div>
        <p>In Skillset Studio, you can develop these practices at your own pace. Ask VISIONS Coach to help you consider an alternative interpretation of a decision. You choose what context to share and what to keep. Managed AI tools require eligible access and consent.</p>
      </section>

      <section id="negation" className={card + ' ' + styles.split}>
        <div>
          <Label index={5}/>
          <h2>What must we refuse?</h2>
          <p>When productivity becomes the measure of human worth, rest feels like failure and relationships become transactions. VISIONS asks what you are willing to relinquish to protect the dignity of your work and the freedom of those you love.</p>
          <p>If you want a guaranteed income formula, a way to control someone else or an AI to make your moral choices, VISIONS is a poor fit.</p>
        </div>
        <div>
          <details open><summary>Do I need a philosophy background?</summary><p>No. The questions begin with your own experience. You can examine what you believe and how you live without prior study.</p></details>
          <details><summary>Do I have to share Eric’s faith?</summary><p>No. Christianity informs the work. You can examine its ideas and answer in your own words.</p></details>
          <details><summary>Do I need to pay or use AI?</summary><p>The core framework and both ebooks are free. You can answer the prompts yourself. Course enrollment and managed AI access are separate.</p></details>
        </div>
      </section>

      <section id="system" className={card}>
        <Label index={6}/>
        <h2>From a question to a way of living</h2>
        <p>Psychology asks how we act. Philosophy asks what we ought to pursue. Anthropology asks how our shared ways of life shape who we become.</p>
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
