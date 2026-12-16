import { z } from 'zod'
import { decryptPrivateRecord, encryptPrivateRecord } from '@/lib/security/crypto'
import { jsonBody, supabaseServer } from '@/lib/supabase-server'
import { briefs } from '@/lib/os'
import { guides } from '@/lib/writing-guides'

const slot = z.string().refine(value => value === 'journal-relationships' || /^month-\d{4}-(0[1-9]|1[0-2])$/.test(value) || /^day-\d{4}-\d{2}-\d{2}$/.test(value) ||
  [...Object.keys(briefs), ...Object.keys(guides)].some(key => value === 'draft-' + key))
const submit = z.union([
  z.strictObject({ kind: z.enum(['access','correction','deletion','cancel','refund','codex','ascension','illumination']) }),
  z.strictObject({ slot, revision: z.number().int().nonnegative(), value: z.record(z.string().max(40), z.string().max(24000)).nullable() }),
])
function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
async function session() {
  const db = await supabaseServer()
  if (!db) return null
  const { data: { user } } = await db.auth.getUser()
  return user ? { db, owner: user.id } : null
}

export async function GET(request: Request) {
  const auth = await session()
  if (!auth) return reply({},401)
  const { db, owner } = auth
  const key = new URL(request.url).searchParams.get('slot')
  if (key === 'export') {
    const framework = await db.from('visions_frameworks').select('answers').eq('owner_id',owner).maybeSingle()
    if (framework.error) return reply({},503)
    const records = []
    let size = 0
    for (let offset=0; ; offset+=50) {
      const rows = await db.from('os_records').select('slot,payload,updated_at').eq('owner_id',owner)
        .order('slot').range(offset,offset+49)
      if (rows.error) return reply({},503)
      for (const row of rows.data) {
        size += row.payload.length
        if (size>3000000) return reply({error:'Please request a larger export in Support and privacy.'},413)
        try {
          const value = JSON.parse(decryptPrivateRecord(row.payload,{table:'os_records',userId:owner,recordId:row.slot}))
          records.push({slot:row.slot,updatedAt:row.updated_at,value})
        } catch { return reply({},503) }
      }
      if (rows.data.length<50) break
    }
    return Response.json({answers:framework.data?.answers ?? {},records},{headers:{
      'Content-Disposition':'attachment; filename="visions-os.json"', 'Cache-Control':'private, no-store',
    }})
  }
  if (key === 'requests') {
    const result = await db.from('os_requests').select('kind,created_at').eq('owner_id',owner)
    return result.error ? reply({},503) : reply(result.data)
  }
  if (!slot.safeParse(key).success) return reply({},400)
  const result = await db.from('os_records').select('revision,payload').eq('owner_id',owner).eq('slot',key).maybeSingle()
  if (result.error) return reply({},503)
  if (!result.data) return reply({ revision: 0, value: {} })
  try {
    const json = decryptPrivateRecord(result.data.payload, { table: 'os_records', userId: owner, recordId: key! })
    return reply({ revision: result.data.revision, value: JSON.parse(json) })
  } catch { return reply({},503) }
}

export async function POST(request: Request) {
  const input = submit.safeParse(await jsonBody(request, 160000))
  if (!input.success) return reply({},400)
  const auth = await session()
  if (!auth) return reply({},401)
  const { db, owner } = auth
  if ('kind' in input.data) {
    const { error } = await db.from('os_requests').insert({ owner_id: owner, kind: input.data.kind })
    return error && error.code !== '23505' ? reply({},503) : reply({ requested: true })
  }
  const { slot: key, revision, value } = input.data
  if (key==='journal-relationships' && value && Object.keys(value).some(k=>! /^(alias|circle|role|style|emotions|presence|communication|humour|accountability|compatibility|next)[1-9][0-9]{0,5}$/.test(k))) return reply({},400)
  const row = () => db.from('os_records')
  if (!value) {
    const result = await row().delete().eq('owner_id',owner).eq('slot',key).eq('revision',revision).select('revision').maybeSingle()
    return result.error || !result.data ? reply({},409) : reply({ revision: 0 })
  }
  let payload: string
  try {
    payload = encryptPrivateRecord(JSON.stringify(value), { table: 'os_records', userId: owner, recordId: key })
  } catch { return reply({},503) }
  const result = revision === 0 ? await row().insert({ owner_id: owner, slot: key, payload }).select('revision').single()
    : await row().update({ payload, revision: revision+1, updated_at: new Date().toISOString() })
      .eq('owner_id',owner).eq('slot',key).eq('revision',revision).select('revision').maybeSingle()
  if (result.error && result.error.code !== '23505') return reply({},503)
  return result.data ? reply(result.data) : reply({},409)
}
