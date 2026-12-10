import { redirect } from 'next/navigation'

const chapterCodes = ['v','i','s','ins','o','n','sys']

export default async function Reader({ searchParams }: { searchParams: Promise<{ chapter?: string }> }) {
  const { chapter } = await searchParams
  const number = /^(0?[1-7])(?:-|$)/.exec(chapter ?? '')?.[1]
  redirect('/#framework/book' + (number ? '/' + chapterCodes[Number(number) - 1] : ''))
}
