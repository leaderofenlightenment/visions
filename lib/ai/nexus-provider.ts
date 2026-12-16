import 'server-only'
import { cookies } from 'next/headers'
import { encryptPrivateRecord, decryptPrivateRecord } from '../security/crypto'
import { chatModels,type Provider } from './models'
import { AgentRequestError } from './router'

const roots={openai:'https://api.openai.com/v1',anthropic:'https://api.anthropic.com/v1',google:'https://generativelanguage.googleapis.com/v1beta'}
type Connection={key:string;models:string[];expires:number}
function scope(userId:string,recordId:Provider){return {userId,recordId,table:'nexus_keys' as const}}
export async function connection(user:string,p:Provider){
  const raw=(await cookies()).get('visions-'+p)?.value
  if(!raw)return
  try{
    const c:Connection=JSON.parse(decryptPrivateRecord(raw,scope(user,p)))
    if(c.expires>Date.now())return c
  }catch{return}
}
export async function link(user:string,p:Provider,key:string){
  const models=key?chatModels(p,await request(p,key,'/models')):[]
  if(key&&!models.length)throw new AgentRequestError(422)
  const value=key?encryptPrivateRecord(JSON.stringify({key,models,expires:Date.now()+86400000}),scope(user,p)):''
  const jar=await cookies()
  jar.set('visions-'+p,value,{path:'/api/agent',httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',maxAge:key?86400:0})
}
async function request(p:Provider,key:string,path:string,body?:unknown){
  const headers=new Headers({'content-type':'application/json'})
  if(p==='openai')headers.set('authorization','Bearer '+key)
  if(p==='anthropic'){headers.set('anthropic-version','2023-06-01');headers.set('x-api-key',key)}
  if(p==='google')headers.set('x-goog-api-key',key)
  try{
    const res=await fetch(roots[p]+path,{headers,method:body?'POST':'GET',body:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(body?90000:12000)})
    if(!res.ok)throw new AgentRequestError(res.status===429?429:422)
    return await res.json()
  }catch(err){throw err instanceof AgentRequestError?err:new AgentRequestError(502)}
}
// Only cache availability for the server's managed model. Never cache a member's key.
let check:{id:string;until:number;available:Promise<boolean>}|undefined
export function managedAvailable(id:string){
  if(check?.id===id&&check.until>Date.now())return check.available
  const available=request('google',process.env.GEMINI_API_KEY!.trim(),'/models/'+encodeURIComponent(id))
    .then(info=>Boolean(info.supportedGenerationMethods?.includes('generateContent'))).catch(()=>false)
  check={id,until:Date.now()+60000,available}
  return available
}
export async function personalReply(user:string,p:Provider,model:string,system:string,input:string){
  const c=await connection(user,p)
  if(!c?.models.includes(model))throw new AgentRequestError(422)
  let result:unknown
  if(p==='google'){
    const res=await request(p,c.key,'/models/'+encodeURIComponent(model)+':generateContent',{
      systemInstruction:{parts:[{text:system}]},contents:[{role:'user',parts:[{text:input}]}],generationConfig:{maxOutputTokens:3600}})
    result=res.candidates?.[0]?.content?.parts?.filter((v:{thought?:boolean})=>!v.thought).map((v:{text:string})=>v.text).join('\n')
  }else if(p==='anthropic'){
    const res=await request(p,c.key,'/messages',{model,system,messages:[{role:'user',content:input}],max_tokens:1800})
    result=res.content?.map((v:{text:string})=>v.text).join('\n')
  }else{
    const res=await request(p,c.key,'/responses',{model,instructions:system,input,store:false,max_output_tokens:3600})
    result=res.output?.flatMap((v:{content?:unknown[]})=>v.content??[]).map((v:{text:string})=>v.text).join('\n')
  }
  if(typeof result!=='string'||!result.trim()||result.length>16000)throw new AgentRequestError(502)
  return result.trim()
}
