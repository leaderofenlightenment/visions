import Link from 'next/link'
export const metadata = { title: 'Privacy and terms | VISIONS' }

export default function Legal() {
  const email = process.env.VISIONS_SUPPORT_EMAIL || 'leaderofenlightenment@gmail.com'
  const operator = process.env.VISIONS_OPERATOR
  return <main className="book-page"><article className="quantum-book">
    <nav className="book-toolbar"><Link href="/start">VISIONS</Link><a href="#privacy">Privacy</a><a href="#terms">Terms</a><a href="#refunds">Refunds</a></nav>
    <h1>Privacy and terms</h1>
    <p>Version 1 · {operator || 'VISIONS'} · South Africa · <a href={'mailto:'+email}>{email}</a></p>
    {process.env.VISIONS_OFFERS_LIVE !== 'true' && <p>Draft for review. Paid checkout is disabled.</p>}
    <section id="privacy" className="book-text neon-card"><div className="book-chapter">
      <h2>Privacy notice</h2>
      <h3>What we use and why</h3>
      <p>We use email and account identifiers to sign you in, verify access and respond to support requests. We use your saved answers, drafts, notes, files, links, goals and course work to provide the features you choose. Access and usage records support entitlement checks, service limits, abuse prevention and aggregate measurement of onboarding and repeat use.</p>
      <p>You can describe a general goal without providing personal information about health or religion. Reflections about beliefs, health, habits and relationships may be sensitive. You may skip a question or use general language. A skipped core answer delays the completion bonus. Use initials or fictional examples. Do not upload another person’s private messages, medical details or images without appropriate rights and permission.</p>
      <h3>Where information goes</h3>
      <p>Vercel hosts the application and Supabase supplies account, database and file services. They may process technical information such as IP addresses and timestamps. Authorised operators may need access to maintain the service, meet legal obligations or investigate support requests. Access restrictions do not make this a confidential professional service.</p>
      <p>AI is optional. Copying a prompt to the clipboard does not submit it to a provider. When you choose generation, the selected provider may receive your prompt, relevant context, images or audio. Google Gemini powers managed features. Connected tools may use other providers, including OpenAI and Eden. Review each selection and the provider’s terms. Voice requires microphone permission. Saving a voice transcript is optional.</p>
      <p>Processing may occur outside your country. Provider retention and transfer practices vary. Review <a href="https://vercel.com/legal/privacy-policy">Vercel</a>, <a href="https://supabase.com/privacy">Supabase</a> and <a href="https://ai.google.dev/gemini-api/terms">Gemini</a> before sharing sensitive material.</p>
      <h3>Storage and choices</h3>
      <p>Cookies maintain your session. Local storage remembers display preferences and a conversation identifier. Nexus stores connected API keys in encrypted, account-bound HTTP-only cookies for up to 24 hours. Disconnect in AI Database or sign out to clear them. Sending a chat shares your message and recent turns with the selected provider (Google, OpenAI or Anthropic). Enabling VISIONS Context Database also sends accessible saved framework answers and excerpts from up to eight active notes, ideas or resources. It excludes journals, private contact records and files. Start a new conversation to exclude earlier turns. Browser dictation may send audio to your device or browser speech service. Review the transcript before sending it. Disconnect it on shared devices. Development builds without account storage may keep framework answers in the browser.</p>
      <p>Account content persists between visits. You can delete individual daily entries and drafts, export your knowledge library in settings, or request access, correction or account deletion. Signing out does not erase records. Requests are reviewed manually. Some billing, security or backup records may remain where required. A deletion request cannot retract information already shared with outside services.</p>
      <p>Use <Link href="/#account">Support and privacy</Link> to exercise your rights or withdraw permission for future processing. Under South Africa’s Protection of Personal Information Act (POPIA), you may request access to or correction of your personal information, object to processing where applicable and lodge a complaint with the <a href="https://inforegulator.org.za/">Information Regulator of South Africa</a>. Withdrawing consent does not affect prior lawful processing. If you cannot sign in, use the contact above or recover access through the sign-in form.</p>
    </div></section>
    <section id="terms" className="book-text neon-card"><div className="book-chapter">
      <h2>Terms of use</h2>
      <p>VISIONS is intended for adults. Keep your credentials private. Use the service lawfully, respect others’ privacy and do not bypass access limits or publish material you lack permission to use.</p>
      <p>You retain your rights in original contributions. You permit us to store, process and display them as needed to provide the features you request. VISIONS course materials, books and frameworks are licensed for your personal use. You may use your own resulting work commercially if you have the necessary rights. Check sources, releases and provider terms. AI output can be inaccurate, non-exclusive or subject to third-party rights.</p>
      <p>These tools support education, creative work and reflection. They cannot diagnose, prescribe, replace a clinician, therapist, financial adviser or priest, or promise income, reconciliation or spiritual progress. Seek qualified support for personal decisions. Contact local emergency services in a crisis.</p>
      <h3>Plans</h3>
      <p>VISIONS OS requires no payment. Your own AI services may charge separately. Expansion Codex costs US$333 for a year of access including the course, expansions and limited managed AI. Individual usage limits apply. Existing separate course enrollments remain valid.</p>
      <p>Ascension is three monthly payments of US$777, totalling US$2,331 for three individual calls with Eric per month over three months (nine calls in total). Illumination is US$999 per month for ongoing support. Confirm scheduling, deliverables and scope in writing before paying. Enquiries do not start a subscription. Review the price, taxes, renewal schedule and provider terms before confirming payment.</p>
    </div></section>
    <section id="refunds" className="book-text neon-card"><div className="book-chapter">
      <h2>Cancellations and refunds</h2>
      <p>For recurring billing, use the billing provider’s cancellation controls before renewal and retain its confirmation. If unavailable, request cancellation through Support and privacy. Deleting a VISIONS account alone does not cancel a third-party subscription.</p>
      <p>For a duplicate payment, access failure or disputed charge, request a refund in your account. We may ask for the receipt and transaction date to verify the payment. Never send card numbers. Refunds and any remaining instalment obligations depend on the agreed purchase terms and applicable law. Mandatory consumer rights, including applicable withdrawal rights, remain unaffected.</p>
    </div></section>
  </article></main>
}
