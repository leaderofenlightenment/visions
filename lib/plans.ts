export const plans = [
  { id: 'codex', title: 'VISIONS Expansion Codex', price: '$333', period: 'per year', detail: 'All 63 questions, The Master Creator course, advanced writing frameworks, all three expansions and Nexus chat and live voice with usage limits.', action: 'Get annual access' },
  { id: 'ascension', title: 'VISIONS Ascension Program', price: '$777', period: 'per month for 3 months', detail: 'Three individual calls with Eric each month for three months. Nine calls in total. Three payments of $777, totalling $2,331.', action: 'Apply for Ascension' },
  { id: 'illumination', title: 'VISIONS Illumination Pyramid', price: '$999', period: 'per month', detail: 'Ongoing support for digital marketing, lifestyle design and relationship management. Agree on scope and availability before starting.', action: 'Enquire about Illumination' },
] as const

export type EdenOffers = Partial<Record<(typeof plans)[number]['id'], string>>
