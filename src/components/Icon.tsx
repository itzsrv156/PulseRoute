import type { SVGProps } from 'react'

type IconName = 'overview' | 'fleet' | 'alerts' | 'analytics' | 'settings' | 'search' | 'pin' | 'clock' | 'chevron' | 'arrow' | 'map' | 'close' | 'sun' | 'moon'

const paths: Record<IconName, string> = {
  overview: 'M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z',
  fleet: 'M3 7h12l3 4v7H3z M15 7V4H7v3 M6 18a1.5 1.5 0 1 0 0 .01 M16 18a1.5 1.5 0 1 0 0 .01 M3 12h15',
  alerts: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  analytics: 'M4 19V5 M4 19h17 M8 15l4-5 3 2 5-7 M8 8v7 M12 10v5 M16 12v3',
  settings: 'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.8.5h-.1l-3.3-.8v-.2a1.7 1.7 0 0 0-1-1.5h-.2l-1.1-3.2h.2a1.7 1.7 0 0 0 .6-1.7v-.2l2.3-2.4.2.1a1.7 1.7 0 0 0 1.8-.3l.1-.1 3.1 1.3v.2a1.7 1.7 0 0 0 .9 1.5l.2.1z',
  search: 'm20 20-4.3-4.3 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z M12 10a2.5 2.5 0 1 0 0 .01',
  clock: 'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  chevron: 'm9 18 6-6-6-6',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  close: 'M18 6 6 18 M6 6l12 12',
  sun: 'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5.64 5.64l1.42 1.42 M16.94 16.94l1.42 1.42 M18.36 5.64l-1.42 1.42 M7.06 16.94l-1.42 1.42 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  moon: 'M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.6 8.6 0 1 0 20.5 14.2z',
}

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return (
    <svg aria-hidden="true" width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d={paths[name]} />
    </svg>
  )
}
