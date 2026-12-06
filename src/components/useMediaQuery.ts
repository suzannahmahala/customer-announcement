import { useEffect, useState } from 'react'

/** Whether a CSS media query matches, kept up to date as the window changes. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const update = () => setMatches(list.matches)
    update()
    list.addEventListener('change', update)
    return () => list.removeEventListener('change', update)
  }, [query])
  return matches
}

/** Screens too narrow for the editor's sidebar and preview side by side (phones, small tablets). */
export const NARROW_SCREEN = '(max-width: 899px)'
/** Devices without hover (touch screens), where nothing can play "on hover". */
export const NO_HOVER = '(hover: none)'
