'use client'

import Markdown, { defaultUrlTransform } from 'react-markdown'
import gfm from 'remark-gfm'
import math from 'remark-math'
import katex from 'rehype-katex'
import type { ItemCard } from '@/lib/cognitive'
import { wikiTitle } from '@/lib/cognitive'

type Node = { type: string; value?: string; url?: string; children?: Node[] }

export function NotePreview({ markdown, cards, names, onOpen }: {
  markdown: string
  cards: ItemCard[]
  names: { item_id: string; name_key: string }[]
  onOpen: (id: string) => void
}) {
  function wikiLinks() {
    const titles = new Map(cards.map(card => [card.id, card.title]))
    const byName = new Map(names.map(name => [name.name_key, name.item_id]))
    function visit(tree: Node) {
      if (!tree.children || tree.type === 'link' || tree.type === 'image') return
      tree.children = tree.children.flatMap(child => {
        if (child.type !== 'text' || !child.value?.includes('[[')) {
          visit(child)
          return [child]
        }
        const result: Node[] = []
        let from = 0
        for (const match of child.value.matchAll(/!?\[\[([^\]\n]+)\]\]/g)) {
          const id = byName.get(wikiTitle(match[1]))
          if (!id || !titles.has(id)) continue
          const at = match.index ?? 0
          const label = match[1].split('|')[1] || titles.get(id)!
          result.push({ type: 'text', value: child.value.slice(from, at) })
          result.push({ type: 'link', url: '#item-' + id, children: [{ type: 'text', value: label }] })
          from = at + match[0].length
        }
        result.push({ type: 'text', value: child.value.slice(from) })
        return result
      })
    }
    return visit
  }

  return <div className="knowledge-preview course-reading">
    <Markdown skipHtml remarkPlugins={[gfm, math, wikiLinks]} rehypePlugins={[katex]} urlTransform={defaultUrlTransform} components={{
      a({ href, children }) {
        if (href?.startsWith('#item-')) {
          const id = href.slice(6)
          if (cards.some(card => card.id === id)) return <button type="button" className="course-inline-link" onClick={() => onOpen(id)}>{children}</button>
        }
        return <a href={href} target={href?.startsWith('#') ? undefined : '_blank'} rel="noreferrer">{children}</a>
      },
      img({ alt }) { return <span>{alt ? '[Image: ' + alt + ']' : '[Image]'}</span> },
    }}>{markdown}</Markdown>
  </div>
}
