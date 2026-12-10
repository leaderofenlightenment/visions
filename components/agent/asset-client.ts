import { agentFetch } from './client'

export type MediaAsset = { id: string; title: string; kind: string; mime_type?: string; url?: string }

export async function uploadAgentPhoto(file: File, kind: string) {
  if (file.size > 5 * 1024 * 1024) throw new Error('Choose an image up to 5 MB.')
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(new Error('The image could not be read.'))
    reader.readAsDataURL(file)
  })
  return (await agentFetch<{ asset: MediaAsset }>('/api/business/assets', {
    kind, title: file.name.slice(0, 150), base64,
  })).asset
}
