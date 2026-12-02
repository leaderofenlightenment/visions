export const plans = [
  { id: 'course', title: 'The Master Creator', price: '$33', detail: 'Read the paid lessons and save your worksheet answers in Course.', action: 'Get The Master Creator' },
  { id: 'ai', title: 'VISIONS AI', price: '$333', detail: 'The previous guided-workspace offer is paused.', action: 'Get VISIONS AI' },
  { id: 'concierge', title: 'Work with Eric', price: '$3,333', detail: 'Apply for direct support from Eric with creative production, lifestyle, and relationship discernment.', action: 'Apply to work with Eric' },
] as const

export type EdenOffers = Partial<Record<(typeof plans)[number]['id'], string>>
