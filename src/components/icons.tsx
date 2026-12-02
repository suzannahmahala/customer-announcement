/** Line icons in tldraw's style (after Tabler Icons, MIT), 24-unit box, drawn at `size`. */
function Icon({ d, size = 16, stroke = 2, fill }: { d: string; size?: number; stroke?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

export const ArrowLeft = (p: { size?: number }) => <Icon {...p} d="M5 12h14M5 12l6 6M5 12l6-6" />
export const Check = (p: { size?: number }) => <Icon {...p} stroke={2.4} d="M5 12l5 5L20 7" />
export const ChevronDown = (p: { size?: number }) => <Icon {...p} d="M6 9l6 6 6-6" />
export const Plus = (p: { size?: number }) => <Icon {...p} d="M12 5v14M5 12h14" />
export const Play = (p: { size?: number }) => <Icon {...p} fill d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
export const Pause = (p: { size?: number }) => <Icon {...p} fill d="M7 5h3.5a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm6.5 0H17a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-3.5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
export const Dots = (p: { size?: number }) => <Icon {...p} fill d="M5 10.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zm7 0a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zm7 0a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z" />
export const Download = (p: { size?: number }) => <Icon {...p} d="M12 4v11M7 10l5 5 5-5M5 20h14" />

/** Background choices: light and dark. */
export const Sun = (p: { size?: number }) => <Icon {...p} d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM3 12h1M12 3v1M20 12h1M12 20v1M5.6 5.6l.7.7M18.4 5.6l-.7.7M17.7 17.7l.7.7M6.3 17.7l-.7.7" />
export const Moon = (p: { size?: number }) => <Icon {...p} d="M12 3h.39a7.5 7.5 0 0 0 7.92 12.45A9 9 0 1 1 12 3z" />
