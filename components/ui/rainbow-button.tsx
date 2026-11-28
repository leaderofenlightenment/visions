import type { ComponentPropsWithoutRef } from 'react'

type RainbowButtonProps = ComponentPropsWithoutRef<'a'> & { href: string }
  | (ComponentPropsWithoutRef<'button'> & { href?: never })

// Adapted from the Magic UI registry. See docs/magic-ui-license.md.
export function RainbowButton({ className, ...attributes }: RainbowButtonProps) {
  const styling = ['visions-rainbow-button', className].filter(Boolean).join(' ')
  if (attributes.href !== undefined) return <a className={styling} {...attributes}/>
  return <button className={styling} type="button" {...attributes}/>
}
