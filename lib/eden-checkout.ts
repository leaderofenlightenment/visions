import type { EdenOffers } from './plans'

function httpsLink(value: string | undefined) {
  if (!value) return
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href
  } catch { /* Leave the offer unavailable until its URL is configured. */ }
}

export function edenOfferLinks(env: Record<string, string | undefined> = process.env): EdenOffers {
  return {
    course: httpsLink(env.VISIONS_EDEN_COURSE_CHECKOUT_URL),
    ai: httpsLink(env.VISIONS_EDEN_AI_CHECKOUT_URL),
    concierge: httpsLink(env.VISIONS_EDEN_COACHING_APPLICATION_URL),
  }
}

export function edenAnnualCheckout() {
  return httpsLink(process.env.VISIONS_EDEN_ANNUAL_CHECKOUT_URL)
}
