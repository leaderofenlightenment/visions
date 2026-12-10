import Link from 'next/link'

export function AgentNavigation() {
  return <nav aria-label="VISIONS workspaces">
    <Link href="/">Home</Link>
    <Link href="/agent">Personal Codex</Link>
    <Link href="/business">Business Studio</Link>
    <Link href="/lifestyle">Lifestyle Lab</Link>
    <Link href="/relationships">Relationships Studio</Link>
    <Link href="/codex-book">Visions of Divinity</Link>
    <Link href="/#course">Course</Link>
  </nav>
}
