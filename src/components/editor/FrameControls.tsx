import type { Theme } from '../../lib/theme'
import type { Settings } from '../../lib/types'
import { Segmented } from '../choices'
import { Moon, Sun } from '../icons'

/**
 * The frame's background, shown above the preview beside the sizes. Light or Dark. Until it's chosen it is picked to suit the logo (the
 * `auto` setting), and that pick shows as selected; a new logo is picked for again.
 */
export function FrameControls({ settings, resolvedTheme, onChange }: { settings: Settings; resolvedTheme: Theme; onChange: (next: Settings) => void }) {
  const picked = settings.theme === 'auto'
  const hint = (name: string) => `${name} background${picked && resolvedTheme.name === name.toLowerCase() ? ', picked to suit this logo' : ''}`
  return (
    <div className="bar appearance-bar">
        <Segmented<'light' | 'dark'>
          label="Background"
          value={picked ? resolvedTheme.name : settings.theme === 'dark' ? 'dark' : 'light'}
          onChange={(theme) => onChange({ ...settings, theme })}
          options={[
            {
              value: 'light',
              label: (
                <>
                  <Sun />
                  Light
                </>
              ),
              title: hint('Light'),
            },
            {
              value: 'dark',
              label: (
                <>
                  <Moon />
                  Dark
                </>
              ),
              title: hint('Dark'),
            },
          ]}
        />
    </div>
  )
}
