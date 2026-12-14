export const providerLabels = {
  anthropic: 'Claude',
  openai: 'OpenAI',
  elevenlabs: 'ElevenLabs',
  eden: 'Eden',
} as const
export type Provider = keyof typeof providerLabels
export const studioProviders = Object.keys(providerLabels) as Provider[]
export const skillProviders = { writing: 'anthropic', art: 'openai', music: 'elevenlabs', eden: 'eden' } as const
export type StudioSkill = keyof typeof skillProviders
export type CreativeSkill = Exclude<StudioSkill, 'eden'>
export const creativeSkills: CreativeSkill[] = ['writing', 'art', 'music']

export type InspirationChoice = { id: string; label: string }

export type ArtifactCard = {
  id: string; title: string; summary: string; status: 'draft' | 'committed' | 'discarding'; updated_at: string
}
export type Artifact = ArtifactCard & {
  direction: string; revision: number; idea: string; art_brief: string; music_brief: string
  image_path: string | null; audio_path: string | null
  creative_revision: number; image_revision: number | null; audio_revision: number | null
}
export type ArtifactSource = {
  node_key: string; title: string; capture_id: string | null; capture_revision: number | null
}
export type StudioRun = {
  id: string; skill: StudioSkill; revision: number; status: 'running' | 'succeeded' | 'failed'; message: string | null; created_at: string
}
export type ArtifactDetail = {
  artifact: Artifact; sources: ArtifactSource[]; runs: StudioRun[]; image: string | null; audio: string | null
}
export type StudioIndex = { workspace: string | null; configured: boolean; annual?: boolean; setup?: 'migration' | 'server-key' | 'encryption-key'; artifacts: ArtifactCard[]; connected: Provider[] }
export type StudioPreview = { skill: StudioSkill; provider: Provider; fingerprint: string; text: string; sources: string[] }

export const studioSkillNodes = [
  { skill: 'writing', label: 'Writing', color: '#aa9dfc' },
  { skill: 'art', label: 'Design', color: '#e689cb' },
  { skill: 'music', label: 'Music', color: '#6ee8df' },
] as const
export const artifactAgentId = 'artifact-agent'

export const studioAgentKey = (skill: CreativeSkill) => 'artifact-skill:' + skill
