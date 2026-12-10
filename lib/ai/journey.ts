export const pillars = ['vision', 'interests', 'story', 'insights', 'outcomes', 'negatives', 'solutions', 'tone', 'wit'] as const
export type Codex = Record<typeof pillars[number], string>
export const emptyCodex = Object.fromEntries(pillars.map(key => [key, ''])) as Codex

export const frameworks = ['general', 'business', 'lifestyle', 'relationships'] as const
export const voiceFrameworks = ['general', 'fitness', 'people_vault', 'roleplay'] as const
export type Framework = typeof frameworks[number]
export type VoiceFramework = typeof voiceFrameworks[number]

export const roles = ['boundaries', 'negotiation', 'apology', 'criticism', 'banter'] as const
