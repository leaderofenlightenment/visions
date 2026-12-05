'use client'

import { auroraColors, paletteFor, themes, type ColorStops, type Theme } from '@/lib/appearance'

export function AppearanceSettings({ theme, colors, onChange }: {
  theme: Theme
  colors: ColorStops
  onChange: (theme: Theme, colors: ColorStops) => void
}) {
  return <section className="panel workspace-surface appearance-settings">
    <h2>Appearance</h2>
    <fieldset className="theme-options" aria-label="Color theme">
      {(Object.keys(themes) as Theme[]).map(id => <label className="theme-option" key={id}>
        <input type="radio" name="visions-theme" value={id} checked={id === theme} onChange={() => onChange(id, colors)}/>
        <span className="theme-swatch" style={{ background: paletteFor(id, colors).gradient }}/>
        <span>{themes[id].name}</span>
      </label>)}
    </fieldset>
    {theme === 'custom' && <div className="custom-colors">
      {(['Start', 'Middle', 'End'] as const).map((label, index) => <label key={label}>
        <input type="color" value={colors[index]} onChange={event => {
          const edited: [string, string, string] = [...colors]
          edited[index] = event.target.value
          onChange('custom', edited)
        }}/>
        <span>{label}<small>{colors[index].toUpperCase()}</small></span>
      </label>)}
      <button type="button" className="secondary-button" onClick={() => onChange('custom', auroraColors)}>Reset colors</button>
    </div>}
  </section>
}
