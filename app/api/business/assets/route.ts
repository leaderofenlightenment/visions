import { z } from 'zod'
import { AgentRequestError, agentFailure, managedAgentAccess, remainingWelcome, signManagedMedia } from '@/lib/ai/router'
import { assertDb, privateReply } from '@/lib/ai/workspace'
import { decodePhoto, storeMedia } from '@/lib/ai/media'
import { validatedJson } from '@/lib/security/inputs'

export async function GET(request: Request) {
  try {
    const access = await managedAgentAccess()
    const id = new URL(request.url).searchParams.get('id')
    if (id) return privateReply({ url: await signManagedMedia(access, id) })
    const assets = await access.admin.from('saved_assets').select('id,kind,title,mime_type,created_at')
      .eq('user_id', access.userId).order('created_at', { ascending: false }).limit(40)
    assertDb(assets.error)
    return privateReply({ assets: assets.data, tier: access.tier, welcomeRemaining: access.tier === 'free' ? await remainingWelcome(access) : null })
  } catch (error) { return agentFailure(error) }
}

export async function POST(request: Request) {
  try {
    const access = await managedAgentAccess()
    const input = await validatedJson(request, z.strictObject({
      kind: z.enum(['brand_reference', 'meal_photo', 'room_photo', 'mood_photo']),
      title: z.string().trim().min(1).max(160), base64: z.string().min(16).max(6990510),
    }), 7000000)
    if (!input) throw new AgentRequestError(400)
    return privateReply({ asset: await storeMedia(access, input.kind, input.title, decodePhoto(input.base64)) }, 201)
  } catch (error) { return agentFailure(error) }
}

export async function DELETE(request: Request) {
  try {
    const access = await managedAgentAccess()
    const input = await validatedJson(request, z.strictObject({ id: z.uuid() }), 700)
    if (!input) throw new AgentRequestError(400)
    const lookup = await access.admin.from('saved_assets').select('object_path').eq('user_id', access.userId).eq('id', input.id).maybeSingle()
    assertDb(lookup.error)
    if (!lookup.data || !lookup.data.object_path.startsWith(access.userId + '/' + input.id + '/')) throw new AgentRequestError(404)
    assertDb((await access.admin.storage.from('visions-private-media').remove([lookup.data.object_path])).error)
    assertDb((await access.admin.from('saved_assets').delete().eq('user_id', access.userId).eq('id', input.id)).error)
    return privateReply({ removed: true })
  } catch (error) { return agentFailure(error) }
}
