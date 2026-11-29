import { useMemo, useState } from 'react'
import type { RiskEvent, Vehicle } from '../types/fleet'

interface RiskEventListProps {
  events: RiskEvent[]
  vehicles: Vehicle[]
  onSelectVehicle: (vehicle: Vehicle) => void
  dataSource: 'simulation' | 'kafka' | 'snapshot' | 'demo'
  searchQuery?: string
  compact?: boolean
}

type EventFilter = 'all' | 'critical' | 'warning'

export function RiskEventList({ events, vehicles, onSelectVehicle, dataSource, searchQuery = '', compact = false }: RiskEventListProps) {
  const [filter, setFilter] = useState<EventFilter>('all')
  const shownEvents = useMemo(() => events.filter((event) => {
    const matchesSeverity = filter === 'all' || event.severity === filter
    const vehicle = vehicles.find((item) => item.id === event.vehicleId)
    const searchText = `${event.vehicleId} ${event.category} ${event.explanation} ${vehicle?.locationName ?? ''}`.toLowerCase()
    return matchesSeverity && searchText.includes(searchQuery.toLowerCase().trim())
  }), [events, filter, searchQuery, vehicles])
  const sourceLabel = dataSource === 'kafka' ? 'KAFKA STREAM' : dataSource === 'snapshot' ? 'KAFKA SNAPSHOT' : dataSource === 'demo' ? 'DEMO SCENARIO' : 'SIMULATED FALLBACK'

  return (
    <section className={`panel events-panel ${compact ? 'events-compact' : ''}`}>
      <div className="panel-heading events-heading">
        <div><div className="eyebrow">PRIORITY QUEUE</div><h2>Risk events <span className="count-pill">{shownEvents.length}</span></h2></div>
        <span className={dataSource === 'kafka' ? 'stream-chip' : 'simulated-chip'}>{sourceLabel}</span>
      </div>
      <div className="event-filters" role="group" aria-label="Filter risk events">
        {(['all', 'critical', 'warning'] as const).map((value) => (
          <button key={value} className={filter === value ? 'filter-active' : ''} type="button" onClick={() => setFilter(value)} aria-pressed={filter === value}>
            {value === 'all' ? 'All events' : value === 'critical' ? 'Critical' : 'Warning'}
          </button>
        ))}
      </div>
      <div className="event-list">
        {shownEvents.map((event) => {
          const vehicle = vehicles.find((item) => item.id === event.vehicleId)
          return (
            <button className="event-item" type="button" key={event.id} onClick={() => vehicle && onSelectVehicle(vehicle)} disabled={!vehicle}>
              <span className={`event-severity-bar ${event.severity}`} />
              <span className="event-content">
                <span className="event-topline"><strong>{event.vehicleId}</strong><time>{event.minutesAgo === 0 ? 'Now' : `${event.minutesAgo}m ago`}</time></span>
                <span className="event-category"><span className={`severity-tag ${event.severity}`}>{event.severity}</span>{event.category}<span className="event-value">{event.telemetryValue}</span></span>
                <span className="event-explanation">{event.explanation}{dataSource === 'demo' && ' · Synthetic scenario'}</span>
              </span>
            </button>
          )
        })}
        {shownEvents.length === 0 && <div className="empty-state">{searchQuery.trim() ? 'No events match this search and severity filter.' : dataSource === 'kafka' || dataSource === 'snapshot' ? 'No active risk events from the verified telemetry signals.' : 'No events match this filter.'}</div>}
      </div>
      <div className="event-footnote">{dataSource === 'kafka' ? 'Conditions derived only from the verified stream fields.' : dataSource === 'snapshot' ? 'Latest session event state from Kafka; the consumer may be disconnected.' : dataSource === 'demo' ? 'Synthetic events are isolated from live fleet metrics.' : 'Events are derived from the local simulated fallback.'}</div>
    </section>
  )
}
