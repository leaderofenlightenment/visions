import { z } from 'zod'
import { agentFailure, AgentRequestError,managedAgentAccess } from '@/lib/ai/router'
import { modelFor,quotaPolicy } from '@/lib/ai/policy'
import { connection,link,managedAvailable } from '@/lib/ai/nexus-provider'
import { providerIds,type Catalog } from '@/lib/ai/models'
import { privateReply,type ManagedAccess,accountUsage } from '@/lib/ai/workspace'
import { validatedJson } from '@/lib/security/inputs'
import { byokTransport } from '@/lib/ai/hybrid'

async function catalog(access:ManagedAccess){
  const result:Catalog={connected:{}}
  if(process.env.APP_ENCRYPTION_KEY?.length===64&&process.env.GEMINI_API_KEY?.trim()&&access.tier==='annual_333')
  {
    const id=modelFor(access.tier,'coach')
    if(id&&await managedAvailable(id)&&((await accountUsage(access)).coach??0)<quotaPolicy.annual_333.coach)result.managed=id
  }
  if(access.verified)for(const p of providerIds){
    const saved=await connection(access.userId,p)
    if(saved)result.connected[p]=saved.models
  }
  return privateReply(result)
}
export async function GET(){
  try{return await catalog(await managedAgentAccess())}catch(error){return agentFailure(error)}
}
export async function POST(request:Request){
  try{
    const access=await managedAgentAccess()
    if(!access.verified||!byokTransport(request.url,process.env.NODE_ENV==='development'))throw new AgentRequestError(403)
    const data=await validatedJson(request,z.strictObject({provider:z.enum(providerIds),key:z.union([z.literal(''),z.string().regex(/^[!-~]{12,512}$/)])}),2000)
    if(!data)throw new AgentRequestError(400)
    await link(access.userId,data.provider,data.key)
    return await catalog(access)
  }catch(error){return agentFailure(error)}
}
