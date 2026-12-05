export type ColorStops = readonly [string, string, string]
export const auroraColors = ['#00F5D4', '#7B2CBF', '#FF007F'] as const

export const themes = {
  aurora: { name: 'Aurora', colors: auroraColors },
  evergreen: { name: 'Evergreen', colors: ['#FFE153', '#AAEF31', '#FF791F'] },
  sacramental: { name: 'Sacramental', colors: ['#57F0EC', '#9876FF', '#FF5F86'] },
  noir: { name: 'Noir', colors: ['#FFFFFF', '#838383', '#D5D5D5'] },
  custom: { name: 'Custom', colors: auroraColors },
} as const

export type Theme = keyof typeof themes
export type Palette = { theme: Theme; colors: ColorStops; gradient: string; spectrum: readonly string[] }

const fullSpectrum = ['#FF565D', '#FFA442', '#FFE86A', '#86F367', '#57F0EC', '#6D94FF', '#9876FF', '#FF5FBE'] as const

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && Object.hasOwn(themes, value)
}

export function readCustomColors(value: unknown): ColorStops {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(color => typeof color === 'string' && /^#[\da-f]{6}$/i.test(color))) return auroraColors
  return [value[0], value[1], value[2]]
}

export function paletteFor(theme: Theme, custom: ColorStops = auroraColors): Palette {
  const colors = theme === 'custom' ? custom : themes[theme].colors
  const spectrum = theme === 'sacramental' ? fullSpectrum : colors
  const stops = spectrum.length === 3 ? [`${colors[0]} 0%`, `${colors[1]} 50%`, `${colors[2]} 100%`] : spectrum
  return { theme, colors, spectrum, gradient: `linear-gradient(135deg, ${stops.join(', ')})` }
}

export const aurora = paletteFor('aurora')
