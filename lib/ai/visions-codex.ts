import 'server-only'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'

export const formationPrimer = `# Visions of Divinity

## Work as stewardship

Consider the work you can undertake in cooperation with others. Name who it serves, the resources entrusted to you and the responsibility you can honour today.

## Lifestyle as embodied practice

Reflection takes form in repeated choices. Begin with one practice connected to an actual time, place and responsibility. Review its practical effects with honesty.

## Relationships as communion

A person has dignity independently of what they can do for you. Practice attention, direct speech, respect for boundaries and responsibility for your commitments.`

const directory = path.join(process.cwd(), 'content', 'visions-of-divinity')

export async function bookChapters() {
  const files = await readdir(directory)
  return Promise.all(files.filter(name => /^[a-z0-9][a-z0-9-]{0,75}\.md$/.test(name)).sort().map(async name => {
    const markdown = (await readFile(path.join(directory, name), 'utf8')).slice(0, 75000)
    return { id: name.slice(0, -3), title: /^# (.+)$/m.exec(markdown)?.[1] ?? name, markdown }
  }))
}
