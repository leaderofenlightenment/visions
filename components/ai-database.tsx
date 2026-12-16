'use client'
import { useEffect,useState } from 'react'
import { providerIds,providers,type Catalog,type Provider } from '@/lib/ai/models'
import { agentFetch,ManagedError } from './agent/client'

const endpoint='/api/agent/models'
export function useCatalog(active:boolean){
  const [catalog,set]=useState<Catalog>({connected:{}})
  const [error,report]=useState('')
  useEffect(()=>{
    if(!active)return
    let live=true
    agentFetch<Catalog>(endpoint).then(data=>{if(live&&data.connected)set(data)})
      .catch(()=>{if(live)report('Could not check AI connections.')})
    return ()=>{live=false}
  },[active])
  return {catalog,set,error,report}
}
export function AiDatabase(){
  const {catalog,set,error,report}=useCatalog(true)
  const [busy,wait]=useState(false)
  async function update(provider:Provider,key:string){
    wait(true);report('')
    try{
      set(await agentFetch<Catalog>(endpoint,{provider,key}))
      report(key?'Connection verified. Choose a model in Nexus.':'Disconnected.')
    }catch(err){
      report(err instanceof ManagedError && err.status===422?'No accessible chat models found. Check your key and permissions.':(err as Error).message)
    }finally{wait(false)}
  }
  return <div className="ai-database">
    <p>Connect a personal API key for 24 hours on this browser. Your provider bills you for usage. Disconnect before leaving a shared device.</p>
    {catalog.managed&&<p>Included with VISIONS · {catalog.managed}</p>}
    {providerIds.map(p=><form key={p} onSubmit={e=>{
      e.preventDefault()
      const form=e.currentTarget
      const key=String(new FormData(form).get('key')??'').trim()
      form.reset()
      void update(p,key)
    }}>
      <label>{providers[p]}{!catalog.connected[p]&&<input type="password" aria-label={providers[p]+' API key'} placeholder="API key" name="key" minLength={12} maxLength={512} autoComplete="off" required/>}</label>
      <button className="secondary-button" disabled={busy}>{catalog.connected[p]?'Disconnect':'Connect'}</button>
      {catalog.connected[p]&&<small>{catalog.connected[p]?.join(' · ')}</small>}
    </form>)}
    <p role="status">{error}</p>
    <a className="secondary-button" href="#studio/providers">Artifact provider settings</a>
  </div>
}
