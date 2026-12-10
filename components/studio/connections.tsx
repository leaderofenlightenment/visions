'use client'

import { useState } from 'react'
import { edenKeyHelp } from '@/lib/eden'
import { providerLabels, studioProviders, type Provider } from '@/lib/studio/types'
import { studioRequest } from './client'

const permissions: Record<Provider, string> = {
  anthropic: 'Writes the idea and creative brief.',
  openai: 'Generates the editorial thumbnail.',
  elevenlabs: 'Optional ElevenLabs Music connection for soundtrack generation in the Artifact Library. Requires ElevenLabs Music API access.',
  eden: 'Saves approved writing to your default Eden workspace. Use a custom key with Library Edit access.',
}

export function StudioConnections({ connected, onChange, open }: {
  connected: Provider[]
  onChange: () => void
  open: boolean
}) {
  return <details className="studio-connections" open={open || undefined}>
    <summary>Provider settings</summary>
    <p className="muted">Bring your own API keys. Providers may charge your account. A connection test checks API access without creating content.</p>
    <ul className="studio-providers">{studioProviders.map(provider =>
      <li key={provider}><ProviderConnection provider={provider} saved={connected.includes(provider)} onChange={onChange}/></li>)}</ul>
  </details>
}

function ProviderConnection({ provider, saved, onChange }: { provider: Provider; saved: boolean; onChange: () => void }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const label = providerLabels[provider]

  async function submit(action: 'test-key' | 'save-key' | 'disconnect-key') {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      await studioRequest('', { action, provider, ...(key.trim() ? { key } : {}) })
      setNotice(action === 'test-key' ? 'Connection verified.' : action === 'save-key' ? 'Key saved.' : 'Connection removed.')
      if (action !== 'test-key') { setKey(''); onChange() }
    } catch (exception) {
      setError(exception instanceof Error ? exception.message : 'Could not complete the connection.')
    } finally { setBusy(false) }
  }

  return <form onSubmit={event => { event.preventDefault(); void submit('save-key') }}>
    <label><strong>{label} API key</strong>
      <input type="password" name={provider + '-api-key'} autoComplete="off" spellCheck={false}
        placeholder={saved ? 'Key saved' : 'Enter key'} value={key} maxLength={512}
        onChange={event => { setKey(event.target.value); setNotice(''); setError('') }}/>
    </label>
    <p className="muted">{permissions[provider]} {provider === 'eden' && <a href={edenKeyHelp} target="_blank" rel="noreferrer">Get an Eden key</a>}</p>
    <div className="studio-actions">
      <button className="secondary-button" type="submit" disabled={busy || !key.trim()}>Save key</button>
      <button className="secondary-button" type="button" disabled={busy || (!saved && !key.trim())} onClick={() => void submit('test-key')}>Test connection</button>
      {saved && <button className="secondary-button" type="button" disabled={busy} onClick={() => void submit('disconnect-key')}>Remove</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p role="alert">{error}</p>}
  </form>
}
