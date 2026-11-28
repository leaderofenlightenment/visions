import { movements } from './guided'

const questions = [
  'What would a well-ordered day, creative practice, and relational life look like if each received your best attention?',
  'What physical practice, craft, and household responsibility are you actually tending, and how do they support each other?',
  'What turning point exposed an old pattern, changed your creative work, and showed you something about the people you serve?',
  'What enduring principle, costly lesson from your craft, and tension in a close bond can you name today?',
  'What tangible changes would show growth in your life, peace in your work, and faithful service to others?',
  'What recurring excuse, shortcut in your work, and reactive pattern in your relationships are you ready to leave behind?',
  'Where does order first break down in your week, in your creative practice, and in your closest responsibilities?',
] as const

export const guideMovements = movements.map((movement, index) => ({
  ...movement, question: questions[index],
}))
