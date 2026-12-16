import { assertDb, type ManagedAccess } from './workspace'

// Search only the owner's active note workspace. Never query journals, contacts or files.
export async function noteMemory({admin,userId}:ManagedAccess,message:string){
  const space=await admin.from('cognitive_workspaces').select('id').eq('owner_id',userId).maybeSingle()
  assertDb(space.error)
  if(!space.data)return []
  const terms=[...new Set(message.toLowerCase().match(/[\p{L}\d]{3,40}/gu)??[])]
    .filter(word=>!['and','the','that','what','how','can','you','with','for','from','this','about','notes','please','help'].includes(word)).slice(0,12)
  const query=()=>admin.from('cognitive_items').select('id,title,body').eq('owner_id',userId)
    .eq('workspace_id',space.data!.id).in('kind',['note','idea','resource']).neq('state','archived')
    .order('updated_at',{ascending:false}).limit(8)
  const recent=await query()
  assertDb(recent.error)
  const relevant=terms.length?await query().textSearch('search_vector',terms.join(' | '),{config:'simple'}):recent
  assertDb(relevant.error)
  return [...new Map([...(relevant.data??[]),...(recent.data??[])].map(n=>[n.id,n])).values()]
    .slice(0,8).map(n=>({title:n.title,text:n.body?.slice(0,1500)}))
}
