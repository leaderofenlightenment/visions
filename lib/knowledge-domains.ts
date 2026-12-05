// Clockwise from the top of the VISIONS domain color map.
export const knowledgeDomains = [
  { id: 'sublime', name: 'The Sublime', color: '#6ae8ff', aliases: ['Sublime', 'sublime', 'Sublime & Theology', 'Theology, Spirituality and the Sublime'] },
  { id: 'self-mastery', name: 'Self-Mastery', color: '#fff4ff', aliases: ['Self Mastery', 'self-mastery'] },
  { id: 'philosophy', name: 'Philosophy', color: '#cda0ff', aliases: ['philosophy', 'Philosophy & Psychology', 'Philosophy and Psychology'] },
  { id: 'psychology', name: 'Psychology', color: '#e27fff', aliases: ['psychology', 'Philosophy & Psychology', 'Philosophy and Psychology'] },
  { id: 'relationships', name: 'Relationships', color: '#ff76d8', aliases: ['relationships', 'Relationships & Systems', 'Relationships and Systems Thinking'] },
  { id: 'systems-thinking', name: 'Systems Thinking', color: '#ff4ecb', aliases: ['systems-thinking', 'Relationships & Systems', 'Relationships and Systems Thinking'] },
  { id: 'technology-ai', name: 'Technology & AI', color: '#ff537e', aliases: ['Technology and Artificial Intelligence', 'AI', 'ai'] },
  { id: 'health-vitality', name: 'Health & Vitality', color: '#ff605b', aliases: ['Health and Vitality', 'Health', 'health'] },
  { id: 'lifestyle-values', name: 'Lifestyle Design & Values', color: '#ffbe58', aliases: ['Lifestyle Design', 'Values', 'Lifestyle & Values', 'Lifestyle Design and Values'] },
  { id: 'creativity-art', name: 'Creativity & Art', color: '#f1f84a', aliases: ['Creativity and Art', 'Creativity', 'creativity'] },
  { id: 'anthropology', name: 'Anthropology', color: '#9bfb52', aliases: ['anthropology', 'Business & Anthropology', 'Business, Creative Income and Anthropology'] },
  { id: 'business-income', name: 'Business & Creative Income', color: '#43ed80', aliases: ['Business & Anthropology', 'Business, Creative Income and Anthropology', 'Business and Creative Income'] },
  { id: 'theology-spirituality', name: 'Theology & Spirituality', color: '#42f2dd', aliases: ['Theology', 'theology', 'Sublime & Theology', 'Theology, Spirituality and the Sublime'] },
] as const

export type KnowledgeDomain = typeof knowledgeDomains[number]
export type KnowledgeDomainId = KnowledgeDomain['id']
const catalog = new Map<string, KnowledgeDomain>(knowledgeDomains.map(domain => [domain.id, domain]))
const tagPrefix = 'domain:'

export function knowledgeDomain(id: string) {
  return catalog.get(id)
}

export function knowledgeDomainTag(id: KnowledgeDomainId) {
  return `${tagPrefix}${id}`
}

export function readKnowledgeDomainTag(tag: string) {
  return tag.startsWith(tagPrefix) ? knowledgeDomain(tag.slice(tagPrefix.length))?.id : undefined
}

export function knowledgeDomainNames(domain: KnowledgeDomain): readonly string[] {
  return [domain.name, ...domain.aliases]
}

export function captureDomains(primary: string, tags: string[]): KnowledgeDomain[] {
  const tagSet = new Set(tags)
  return knowledgeDomains.filter(domain => tagSet.has(knowledgeDomainTag(domain.id))
    || knowledgeDomainNames(domain).some(name => name === primary || tagSet.has(name)))
}

export function parseKnowledgeDomainIds(input: unknown): KnowledgeDomainId[] | null {
  if (!Array.isArray(input) || input.length > knowledgeDomains.length) return null
  const ids = new Set<KnowledgeDomainId>()
  for (const id of input) {
    const domain = typeof id === 'string' ? knowledgeDomain(id) : undefined
    if (!domain) return null
    ids.add(domain.id)
  }
  return [...ids]
}
