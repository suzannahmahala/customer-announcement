import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PreparedLogo } from '../../lib/logo'
import { getFormat, type Settings } from '../../lib/types'
import { LivePreview } from '../LivePreview'
import { ArrowLeft } from '../icons'
import { useWidth } from '../useWidth'

/**
 * The editor on a phone (3 Dec 2026): the announcement's video playing at full width, and a
 * plain note that editing and export need a computer, with a way to send the link on and a way
 * into the full editor for tablets.
 */
export function PhoneView({ name, settings, logo, onOpenEditor }: { name: string; settings: Settings; logo: PreparedLogo | null; onOpenEditor: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const width = useWidth(ref)
  const frame = getFormat(settings.previewFormat)
  const [sent, setSent] = useState<string | null>(null)
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator

  const sendLink = async () => {
    const url = window.location.href
    try {
      if (canShare) {
        await navigator.share({ title: name, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setSent('Link copied')
      setTimeout(() => setSent(null), 2000)
    } catch {
      // Closing the share sheet isn't an error worth showing.
    }
  }

  return (
    <div className="phone-view">
      <header className="phone-top">
        <Link to="/" className="back" aria-label="Back to announcements">
          <ArrowLeft />
        </Link>
        <b title={name}>{name}</b>
      </header>
      <main className="phone-body">
        <div className="phone-video" ref={ref}>
          {logo && width > 0 ? <LivePreview settings={settings} logo={logo} frame={frame} width={width} /> : <div className="phone-empty">No logo yet</div>}
        </div>
        <h1>Edit on a computer</h1>
        <p>The editor and export are made for a laptop or desktop screen. Open this page on a computer to change the motion, caption or size, and to export the video.</p>
        <button className="btn-dark phone-send" onClick={sendLink}>
          {sent ?? (canShare ? 'Share link' : 'Copy link')}
        </button>
        <button className="link phone-anyway" onClick={onOpenEditor}>
          Open the editor anyway
        </button>
      </main>
    </div>
  )
}
