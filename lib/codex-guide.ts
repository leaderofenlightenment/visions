const movements = [
  {"id": "vision", "name": "Vision", "title": "The Horizon of Dominion"},
  {"id": "integration", "name": "Interest", "title": "The Stewardship of the Vessel"},
  {"id": "story", "name": "Story", "title": "The Crucible of Authority"},
  {"id": "insight", "name": "Insight", "title": "The Internal Compass"},
  {"id": "outcome", "name": "Outcome", "title": "The Living Fruit"},
  {"id": "negation", "name": "Negation", "title": "The Apologetic Edge"},
  {"id": "system", "name": "Systemization", "title": "The Wall Audit"},
] as const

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
