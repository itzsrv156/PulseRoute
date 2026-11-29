import type { GeofenceEvent, GeofenceZone } from '../types/geofence'
import type { FleetDataSource } from '../hooks/useFleetData'

interface GeofenceActivityPanelProps {
  events: GeofenceEvent[]
  zones: GeofenceZone[]
  source: FleetDataSource
  onOpen: () => void
}

export function GeofenceActivityPanel({ events, zones, source, onOpen }: GeofenceActivityPanelProps) {
  const isDemo = source === 'demo'
  const enabledZones = zones.filter((zone) => zone.enabled).length
  const recent = events.slice(0, 3)
  return <section className="panel geofence-activity-panel">
    <header className="geofence-activity-heading">
      <div><span className="eyebrow">BOUNDARY WATCH</span><h2>Geofence activity</h2></div>
      <span className={isDemo ? 'demo-chip' : source === 'kafka' ? 'stream-chip' : 'simulated-chip'}>{isDemo ? 'SIMULATED' : source === 'kafka' ? 'LIVE EVALUATION' : source === 'snapshot' ? 'SESSION SNAPSHOT' : 'INACTIVE'}</span>
    </header>
    <div className="geofence-activity-summary"><strong>{enabledZones}</strong><span>enabled zones</span><i /><strong>{events.length}</strong><span>session transitions</span></div>
    {recent.length ? <div className="geofence-activity-list">{recent.map((event) => <button key={event.id} type="button" className="geofence-activity-row" onClick={onOpen}><span className={`transition-icon ${event.transition}`}>{event.transition === 'entry' ? '↘' : '↗'}</span><span><strong>{event.vehicleId}</strong><small>{event.transition === 'entry' ? 'Entered' : 'Exited'} · {event.zoneName}</small></span><time>{new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></button>)}</div> : <div className="geofence-activity-empty">{isDemo ? 'Choose a geofence demo to see synthetic transitions.' : source === 'kafka' ? 'No boundary transitions in this backend session.' : 'No live coordinate evaluation is active.'}</div>}
    <button className="geofence-open-link" type="button" onClick={onOpen}>Open geofencing <span aria-hidden="true">↗</span></button>
  </section>
}
