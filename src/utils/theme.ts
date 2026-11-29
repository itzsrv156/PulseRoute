export type PulseRouteTheme = 'midnight' | 'daylight'

const STORAGE_KEY = 'pulseroute-theme'

export function getInitialTheme(): PulseRouteTheme {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === 'daylight' || stored === 'midnight') return stored
  } catch {
    // Storage can be unavailable in hardened browser contexts; use the product default.
  }
  return 'midnight'
}

export function applyTheme(theme: PulseRouteTheme): void {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'midnight' ? '#0c0b11' : '#f4f5f8')
  try { window.localStorage.setItem(STORAGE_KEY, theme) } catch {
    // The current page still changes themes even when persistence is blocked.
  }
}
