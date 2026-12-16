export const providers = {openai:'OpenAI',anthropic:'Claude',google:'Gemini'} as const
export type Provider = keyof typeof providers
export type Catalog = {managed?:string; connected:Partial<Record<Provider,string[]>>}
export const providerIds=Object.keys(providers) as Provider[]
export function chatModels(provider:Provider, data:{data?:{id:string}[];models?:{name:string;supportedGenerationMethods:string[]}[]}) {
  const names=provider==='google'
    ? data.models?.filter(m=>m.supportedGenerationMethods?.includes('generateContent')).map(m=>m.name.replace(/^models\//,''))
    : data.data?.map(m=>m.id)
  const prefix={openai:/^gpt-[45]/,anthropic:/^claude-/,google:/^gemini-/}[provider]
  return [...new Set(names)].filter(id=>prefix.test(id)&&/^[a-zA-Z0-9._-]{1,80}$/.test(id)
    && !/audio|tts|realtime|image|transcrib|robotics|embedding|computer-use|search|research|codex|moderation|pro-preview-tts|live|vision|instruct|chat-latest|customtools|instant|simulator|native|diarize/.test(id))
    .sort((a,b)=>Number(/\d{4}-?\d{2}-?\d{2}$/.test(a))-Number(/\d{4}-?\d{2}-?\d{2}$/.test(b))||b.localeCompare(a,undefined,{numeric:true})).slice(0,12)
}
