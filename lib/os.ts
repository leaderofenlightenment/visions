import { domains, nextAction, type Answers } from './examination'

export const questions = [
  'What meaningful work do you want to create?',
  'What lifestyle would sustain that work?',
  'What relationships and spiritual life do you want to cultivate?',
]
export function started(answers: Answers) {
  return domains.every(domain => answers[domain.vision]?.trim())
}
export function actions(answers: Answers) {
  return domains.map((domain,i) => nextAction(answers,domain) ?? [
    'Make a first draft of one small part of your work. Set a 20-minute limit.',
    'Choose one habit that supports your work and reserve ten minutes for it today.',
    'Set aside ten quiet minutes for reflection or reach out to someone you value.',
  ][i])
}

export const briefs = {
  write: 'Write an original piece for the reader I describe. Ask about missing facts, use my evidence and finish with one useful step.',
  thumbnail: 'Make a thumbnail brief with three compositions. Specify focal point, typography, colour contrast, aspect ratio and a final image prompt.',
  music: 'Map an original score to my scene. Propose tempo, instruments, dynamics, a timed arrangement and a generation prompt. Avoid imitating artists.',
  habits: 'Build a habit loop with a cue, smallest repeatable action, friction to remove, reward and seven-day review.',
  fitness: 'Ask about equipment, experience and limitations. Propose a general weekly movement schedule with recovery and easy alternatives. Avoid medical advice.',
  meal: 'Suggest flexible meal ideas around my preferences, budget and preparation time. Include a shopping list. Avoid clinical or restrictive advice.',
  roleplay: 'Help me separate the trigger, feeling, interpretation and impulse. Rehearse a calm boundary with me one turn at a time. Avoid diagnosis.',
  romance: 'Help me prepare to listen. Offer three open questions, one reflection to check understanding and a respectful follow-up.',
  reframe: 'Rewrite my words as an observation, feeling, need and clear request. Offer a shorter version and flag assumptions. Do not pressure the recipient.',
}
export type Skill = keyof typeof briefs
