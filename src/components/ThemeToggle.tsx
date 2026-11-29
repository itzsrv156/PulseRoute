import { Icon } from './Icon'
import type { PulseRouteTheme } from '../utils/theme'

interface ThemeToggleProps {
  theme: PulseRouteTheme
  onToggle: () => void
}

export function ThemeToggle({ theme, onToggle }: ThemeToggleProps) {
  const nextTheme = theme === 'midnight' ? 'daylight' : 'midnight'
  return <button
    type="button"
    className="theme-toggle"
    onClick={onToggle}
    aria-label={`Switch to ${nextTheme} theme`}
    aria-pressed={theme === 'daylight'}
    title={`Switch to ${nextTheme} theme`}
  >
    <Icon name={theme === 'midnight' ? 'sun' : 'moon'} />
    <span>{theme === 'midnight' ? 'Daylight' : 'Midnight'}</span>
  </button>
}
