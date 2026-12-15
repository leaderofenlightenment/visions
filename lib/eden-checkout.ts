import type { EdenOffers } from './plans'

function httpsLink(value: string | undefined) {
  if (!value) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch { /* Leave the offer unavailable until its URL is configured. */ }
}

export function edenOfferLinks(env: Record<string, string | undefined> = process.env): EdenOffers {
  if (env.VISIONS_OFFERS_LIVE !== 'true' || !env.VISIONS_SUPPORT_EMAIL || !env.VISIONS_OPERATOR) return {}
  return {
    codex: httpsLink(env.VISIONS_CODEX_CHECKOUT_URL),
    ascension: httpsLink(env.VISIONS_ASCENSION_APPLICATION_URL),
    illumination: httpsLink(env.VISIONS_ILLUMINATION_APPLICATION_URL),
  }
}

export function edenAnnualCheckout() {
  return edenOfferLinks().codex ?? '/start#plans'
}
