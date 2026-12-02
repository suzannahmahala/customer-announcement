/** Line icons in tldraw's style (after Tabler Icons, MIT), 24-unit box, drawn at `size`. */
function Icon({ d, size = 16, stroke = 2, fill }: { d: string; size?: number; stroke?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

export const ArrowLeft = (p: { size?: number }) => <Icon {...p} d="M5 12h14M5 12l6 6M5 12l6-6" />
export const ArrowRight = (p: { size?: number }) => <Icon {...p} d="M19 12H5M19 12l-6 6M19 12l-6-6" />
export const ArrowUp = (p: { size?: number }) => <Icon {...p} d="M12 19V5M12 5l-6 6M12 5l6 6" />
export const ArrowDown = (p: { size?: number }) => <Icon {...p} d="M12 5v14M12 19l-6-6M12 19l6-6" />
export const Check = (p: { size?: number }) => <Icon {...p} stroke={2.4} d="M5 12l5 5L20 7" />
export const ChevronDown = (p: { size?: number }) => <Icon {...p} d="M6 9l6 6 6-6" />
export const Plus = (p: { size?: number }) => <Icon {...p} d="M12 5v14M5 12h14" />
export const Play = (p: { size?: number }) => <Icon {...p} fill d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
export const Pause = (p: { size?: number }) => <Icon {...p} fill d="M7 5h3.5a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm6.5 0H17a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-3.5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
export const Dots = (p: { size?: number }) => <Icon {...p} fill d="M5 10.2a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zm7 0a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6zm7 0a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6z" />
export const Download = (p: { size?: number }) => <Icon {...p} d="M12 4v11M7 10l5 5 5-5M5 20h14" />
