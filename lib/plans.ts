export const plans = [
  { id: 'free', title: 'VISIONS Core', price: 'Free', detail: 'Work through the 21 Codex prompts to build a Rule of Life, Business Plan, and Relationship Management document.' },
  { id: 'course', title: 'The Master Creator', price: '$33', detail: 'Apply the worksheet and bonus in each of the three workspaces. Save what you learn in the Core.', action: 'Get The Master Creator' },
  { id: 'ai', title: 'VISIONS AI', price: '$333', detail: 'Get the course and use the guided Codex with Eden to reflect across the three workspaces.', action: 'Get VISIONS AI' },
  { id: 'concierge', title: 'Work with Eric', price: '$3,333', detail: 'Get the course, AI access, and direct support from Eric with creative production, lifestyle, and relationship discernment.', action: 'Apply to work with Eric' },
] as const

export type EdenOffers = Partial<Record<Exclude<(typeof plans)[number]['id'], 'free'>, string>>
