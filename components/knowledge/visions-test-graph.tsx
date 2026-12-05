'use client'

import { useState } from 'react'
import { domains, fields, movements, type Domain } from '@/lib/examination'
import type { Edge, ItemCard, Kind } from '@/lib/cognitive'
import { Cortex, type GraphExample } from './cortex'

const domainColors = {
  Mind: 'Business & Creative Income',
  Body: 'Health & Vitality',
  Soul: 'Relationships',
} satisfies Record<Domain, string>

const frameworkAnswers: Record<string, string> = {
  'V-MIND-1': 'I create practical writing workshops for independent creators who want to teach from experience.',
  'V-MIND-2': 'I write in the morning, teach once a week, and leave one week each month for research and revisions.',
  'V-MIND-3': 'My work helps people turn something they have learned into a useful lesson for someone else.',
  'V-BODY-1': 'I want enough energy to write, walk, and spend an unhurried evening with friends.',
  'V-BODY-2': 'I walk most days, train twice a week, and keep one weekend afternoon open for the outdoors.',
  'V-BODY-3': 'I want to walk a local trail comfortably and finish the workday with energy for ordinary household tasks.',
  'V-SOUL-1': 'I want close relationships with time for honesty, ordinary kindness, and mutual support.',
  'V-SOUL-2': 'We eat together when possible, reserve a weekly evening for friends, and make time for a family visit each month.',
  'V-SOUL-3': 'I want the people close to me to know that I keep my word and listen carefully.',
  'I-MIND-1': 'Capture research in one notebook, write a first draft before opening email, and share work early for feedback.',
  'I-MIND-2': 'I begin a forty-five minute draft after breakfast and review the week after Friday lunch.',
  'I-MIND-3': 'A firm stopping time protects dinner. Afternoon calls sometimes compete with household errands, so I group those calls on Tuesdays.',
  'I-BODY-1': 'Walk at lunch, keep simple meals on hand, allow time for sleep, and take breaks away from a screen.',
  'I-BODY-2': 'Take a short walk, use a simple meal I planned ahead, and put the phone away before bed.',
  'I-BODY-3': 'Open the curtains and step outside in the morning. Close the day by setting out clothes and leaving my phone in the kitchen.',
  'I-SOUL-1': 'Check in with my housemate at dinner, call a close friend weekly, and catch up with extended family monthly.',
  'I-SOUL-2': 'Share a meal, take a walk, and ask about the thing the other person said they were looking forward to.',
  'I-SOUL-3': 'Send one honest message and agree on a time to talk when we both have room.',
  'S-MIND-1': 'I sometimes tell myself a quiet week means I have nothing worth teaching.',
  'S-MIND-2': 'That lets me postpone a useful draft because I am waiting for a more impressive subject.',
  'S-MIND-3': 'I notice what helps people. I document what I learn. I share an honest first draft.',
  'S-BODY-1': 'I have treated rest as something I have to earn after a productive day.',
  'S-BODY-2': 'It lets me avoid noticing tiredness and the ordinary limits of a busy week.',
  'S-BODY-3': 'I listen when I am tired. I make room for movement I enjoy. I give myself time to recover.',
  'S-SOUL-1': 'I sometimes expect friends to notice when I need company without telling them.',
  'S-SOUL-2': 'I go quiet and read a delayed reply as a sign that I should stay quiet.',
  'S-SOUL-3': 'I ask directly for time together. I give people room to respond. I follow through when we make plans.',
  'INS-MIND-1': 'Readers remember a specific example when they have a chance to try the method themselves.',
  'INS-MIND-2': 'I want to study how adults learn, editorial structure, and ethical pricing.',
  'INS-MIND-3': 'I can already show someone how to use interview notes to outline a clear essay.',
  'INS-BODY-1': 'A short lunchtime walk is easier to keep than an ambitious morning routine on a crowded week.',
  'INS-BODY-2': 'I want to learn more about sleep routines, practical strength training, and meal planning.',
  'INS-BODY-3': 'I can share the weekly checklist that makes my food shopping simpler.',
  'INS-SOUL-1': 'My friendships have deepened when we kept small promises and made time to repair ordinary misunderstandings.',
  'INS-SOUL-2': 'I want to study active listening, boundaries, and the ways people make and repair commitments.',
  'INS-SOUL-3': 'I can show a friend how I ask for feedback and repeat what I heard before responding.',
  'O-MIND-1': 'Run four small writing workshops and publish twelve essays that each teach a practical idea.',
  'O-MIND-2': 'At five years, have an edited workbook and a stable workshop calendar. At ten, mentor new teachers and keep time for my own writing.',
  'O-MIND-3': 'Draft the opening exercise for the first workshop.\nDaily: write for forty-five minutes. Weekly: invite feedback. Monthly: publish one essay. Quarterly: review the workshop.',
  'O-BODY-1': 'Keep a routine of walking, two training sessions most weeks, and enough evening time to rest.',
  'O-BODY-2': 'At five years, hike regularly with a friend. At ten, keep movement and shared meals part of daily life.',
  'O-BODY-3': 'Put two walks into this week’s calendar.\nDaily: walk after lunch. Weekly: plan meals. Monthly: review energy. Quarterly: adjust the schedule.',
  'O-SOUL-1': 'Keep two regular friendship check-ins and make my home a place where friends can share a meal.',
  'O-SOUL-2': 'At five years, maintain meaningful ties through schedule changes. At ten, still have time for my household and community.',
  'O-SOUL-3': 'Invite a friend for Saturday coffee.\nDaily: follow through on one promise. Weekly: call a friend. Monthly: host a meal. Quarterly: review commitments.',
  'O-MIND-40': 'Check whether the workshop outline, sample exercise, and two interviews are ready.',
  'O-MIND-90': 'Review what participants found useful and where the first workshop needs revision.',
  'O-BODY-40': 'Look back at walking days and the evenings when I had enough energy for family time.',
  'O-BODY-90': 'Check which routines held during a busy week and which need fewer steps.',
  'O-SOUL-40': 'Review whether my weekly conversations happened and whether any promise needs follow-up.',
  'O-SOUL-90': 'Ask how shared time feels and whether our standing plans still suit everyone.',
  'N-MIND-1': 'Decline client work that relies on false urgency or claims I cannot support.',
  'N-MIND-2': 'Booking evening work every day would cost me the time this plan is designed to protect.',
  'N-MIND-3': 'State prices and commitments plainly and verify factual claims before publishing.',
  'N-BODY-1': 'I want to loosen the habit of reaching for my phone whenever I feel tired.',
  'N-BODY-2': 'Keep work notifications out of the bedroom and reserve at least one free evening each week.',
  'N-BODY-3': 'When I want to finish one more task at night, write it down and close the laptop.',
  'N-SOUL-1': 'I want to stop taking on commitments I am unwilling to discuss honestly.',
  'N-SOUL-2': 'I feel overextended after a late group call. I will leave early this month and reassess the schedule in thirty days.',
  'N-SOUL-3': '“I said yes when I had very little time. Can we agree on a smaller commitment?”',
  'SYS-MIND-1': 'Capture one idea, revise one paragraph, and write down where the next session starts.',
  'SYS-MIND-2': 'Review active drafts each Friday and choose one essay for the coming month.',
  'SYS-MIND-3': 'A small-group workshop for independent creators who want to turn research into their first teaching essay.',
  'SYS-BODY-1': 'Open the curtains, drink water, go outside for a few minutes, and check the day’s commitments.',
  'SYS-BODY-2': 'Close the laptop, prepare for tomorrow, leave the phone in the kitchen, and read.',
  'SYS-BODY-3': 'Plan movement and meals each Sunday and review what fit at the end of the month.',
  'SYS-SOUL-1': 'A friend who keeps standing calls and asks direct questions when I overcommit.',
  'SYS-SOUL-2': 'A co-teacher who gives clear editorial feedback and shares decisions about the work.',
  'SYS-SOUL-3': 'I value honesty, patience, and a shared willingness to take responsibility.',
}

const courseWork = {
  Mind: {
    worksheet: 'Career Creation Clarity',
    reflection: 'My first offer is a live writing workshop. I will interview three independent creators and use their questions to make the first exercise clearer.',
    outcome: 'Writing workshop plan',
    practice: 'Publish a short essay with one exercise, invite readers to a pilot session, and use their feedback to revise the outline.',
    source: 'mind:O',
  },
  Body: {
    worksheet: 'Lifestyle worksheet',
    reflection: 'My week works better when meals and walks have a time. On a busy day I keep the short walk and end work at my usual stopping time.',
    outcome: 'Personal rule of life',
    practice: 'Protect the first writing block, walk at lunch, set aside an evening for friends, and review the week on Friday.',
    source: 'body:SYS',
  },
  Soul: {
    worksheet: 'Sacramental Relationship reflection',
    reflection: 'I want to listen longer and make fewer promises I cannot keep. I will ask a friend whether a standing call would serve both of us.',
    outcome: 'Relationship commitments',
    practice: 'Make time for one weekly conversation and a monthly shared meal. Ask before adding commitments to a shared calendar.',
    source: 'soul:SYS',
  },
} satisfies Record<Domain, { worksheet: string; reflection: string; outcome: string; practice: string; source: string }>

function createExample(): GraphExample {
  const nodes: ItemCard[] = []
  const edges: Edge[] = []
  const notes: Record<string, GraphExample['notes'][string]> = {}

  function add(id: string, title: string, kind: Kind, note: GraphExample['notes'][string], domain?: Domain) {
    nodes.push({ id, title, kind, domain: domain ? domainColors[domain] : '', tags: ['sample'], folder_id: null, state: 'active', pinned: id === 'core', updated_at: '' })
    notes[id] = note
  }

  function tie(source_id: string, target_id: string, relation: string, source_note = '') {
    edges.push({ id: null, source_id, target_id, relation, source_note, origin: 'user', verification: 'example', created_at: '' })
  }

  add('core', 'VISIONS Core', 'note', [{ label: 'Example intention', text: 'Build a creative practice that leaves time for physical care and close relationships.' }])
  add('course', 'The Master Creator', 'resource', [{ label: 'Simulated course completion', text: 'Three fictional learner reflections and the practical outcomes they inform.' }])
  tie('course', 'core', 'CONTRIBUTES_TO')

  for (const { name, description } of domains) {
    const key = name.toLowerCase()
    const work = courseWork[name]
    add(key, name, 'note', [{ label: 'Framework domain', text: description }], name)
    add(`${key}:worksheet`, work.worksheet, 'journal', [{ label: 'Sample worksheet response', text: work.reflection }], name)
    add(`${key}:practice`, work.outcome, 'idea', [{ label: 'Example application', text: work.practice }], name)
    tie(key, 'core', 'PART_OF')
    tie(`${key}:worksheet`, 'course', 'PART_OF')
    tie(`${key}:worksheet`, key, 'RELATES_TO')
    tie(`${key}:practice`, `${key}:worksheet`, 'DERIVED_FROM')
    tie(work.source, `${key}:practice`, 'APPLIED_THROUGH')

    for (const movement of movements) {
      const id = `${key}:${movement.code}`
      const answers = fields.filter(field => field.domain === name && field.movement === movement.code && field.type !== 'expansion')
      add(id, `${name} · ${movement.name}`, 'note', answers.map(field => ({ label: field.prompt, text: frameworkAnswers[field.id] })), name)
      tie(id, key, 'PART_OF')
    }
    tie(`${key}:V`, `${key}:O`, 'INFLUENCES')
    tie(`${key}:I`, `${key}:SYS`, 'APPLIED_THROUGH')
    tie(`${key}:N`, `${key}:V`, 'SUPPORTS')
  }

  tie('body:practice', 'mind:practice', 'SUPPORTS', 'A protected morning writing block gives the workshop its preparation time.')
  tie('body:practice', 'soul:practice', 'SUPPORTS', 'The evening stopping time leaves room for conversations and shared meals.')
  tie('soul:INS', 'mind:INS', 'INFLUENCES', 'Listening carefully informs both friendship and learner interviews.')

  return { data: { nodes, edges }, notes }
}

export const completedVisionsExample = createExample()

export function VisionsTestGraph() {
  const [root, setRoot] = useState<string>()

  return <section className="visions-test-graph" aria-label="Test graph preview">
    <p className="examination-introduction">A completed VISIONS framework and sample course reflections. These examples are read-only.</p>
    <Cortex example={completedVisionsExample} root={root} onRootChange={setRoot}/>
  </section>
}
