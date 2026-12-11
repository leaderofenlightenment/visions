'use client'

import { useEffect } from 'react'
import { isTheme, paletteFor, readCustomColors } from '@/lib/appearance'

const cards = '.panel, .neon-card, .workspace-card, .reality-card, .agent-result, .workspace-dialog'

export function CardAppearance() {
  useEffect(() => {
    const root = document.documentElement
    function applyTheme() {
      let preferences
      try {
        preferences = JSON.parse(localStorage.getItem('visions.nexus.v1') ?? '{}')?.preferences
      } catch {}
      const theme = isTheme(preferences?.theme) ? preferences.theme : 'aurora'
      const { colors, gradient } = paletteFor(theme, readCustomColors(preferences?.customColors))
      root.style.setProperty('--theme-a', colors[0])
      root.style.setProperty('--theme-b', colors[1])
      root.style.setProperty('--theme-c', colors[2])
      root.style.setProperty('--theme-gradient', gradient)
    }

    let active: HTMLElement | undefined
    function clearSpotlight() {
      active?.removeAttribute('data-spotlight')
      active = undefined
    }
    function moveSpotlight(event: PointerEvent) {
      const card = event.target instanceof Element ? event.target.closest(cards) : null
      if (event.pointerType === 'touch' || !(card instanceof HTMLElement)) {
        clearSpotlight()
        return
      }
      if (card !== active) {
        clearSpotlight()
        active = card
        card.setAttribute('data-spotlight', '')
      }
      const rect = card.getBoundingClientRect()
      card.style.setProperty('--spot-x', event.clientX - rect.left + 'px')
      card.style.setProperty('--spot-y', event.clientY - rect.top + 'px')
    }
    function leaveSpotlight(event: PointerEvent) {
      if (active && (!(event.relatedTarget instanceof Node) || !active.contains(event.relatedTarget))) {
        clearSpotlight()
      }
    }

    applyTheme()
    window.addEventListener('visions-preferences', applyTheme)
    window.addEventListener('storage', applyTheme)
    document.addEventListener('pointermove', moveSpotlight, { passive: true })
    document.addEventListener('pointerout', leaveSpotlight)
    return () => {
      window.removeEventListener('visions-preferences', applyTheme)
      window.removeEventListener('storage', applyTheme)
      document.removeEventListener('pointermove', moveSpotlight)
      document.removeEventListener('pointerout', leaveSpotlight)
      clearSpotlight()
    }
  }, [])
  return null
}
