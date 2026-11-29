import type { Vehicle } from '../types/fleet'
import { isVehicleStale } from '../utils/freshness'

interface VehicleDetailProps { vehicle: Vehicle | undefined; dataSource: 'simulation' | 'kafka' | 'snapshot' | 'demo' }

export function VehicleDetail({ vehicle, dataSource }: VehicleDetailProps) {
  if (!vehicle) {
    return <section className="panel detail-panel detail-empty"><span className="eyebrow">VEHICLE INVESTIGATION</span><h2>Select a vehicle</h2><p>Choose a row, map marker or risk event to inspect telemetry and assessment details.</p></section>
  }
  const stale = isVehicleStale(vehicle)
  const history = vehicle.history ?? []
  const speedValues = history.map((point) => point.speedKph ?? point.speed)
  const min = Math.min(...speedValues, 0)
  const max = Math.max(...speedValues, 1)
  const points = speedValues.map((value, index) => `${(index / Math.max(speedValues.length - 1, 1)) * 300},${42 - ((value - min) / Math.max(max - min, 1)) * 34}`).join(' ')
  const speedLabel = (dataSource === 'kafka' || dataSource === 'snapshot') && vehicle.telemetry.speedKph === null ? 'Raw · unit unverified' : vehicle.telemetry.speedUnit ?? (dataSource === 'demo' ? 'km/h · demo' : 'km/h')
  const fuelLabel = vehicle.telemetry.fuelLevelUnit ? `${vehicle.telemetry.fuelLevelUnit} · demo` : (dataSource === 'kafka' || dataSource === 'snapshot') ? 'unit unverified' : 'raw'

  return (
    <section className="panel detail-panel">
      <div className="detail-title-row">
        <div><div className="eyebrow">VEHICLE INVESTIGATION</div><h2>{vehicle.id}</h2><span className="detail-model">{vehicle.model}</span></div>
        <div className={`risk-score score-${vehicle.severity}`}><strong>{vehicle.riskScore ?? '—'}</strong><span>{vehicle.severity === 'unassessed' ? 'N/A' : 'RISK / 100'}</span></div>
      </div>
      <div className="detail-status"><span className={`freshness-pill ${stale ? 'stale' : 'fresh'}`}>{stale ? 'Stale telemetry' : 'Reporting'}</span><span>Last report {vehicle.lastReportedMinutesAgo}m ago</span>{vehicle.timestamp && <time>{new Date(vehicle.timestamp).toLocaleString()}</time>}</div>
      <div className="telemetry-grid">
        <div><span>LOCATION</span><strong>{vehicle.locationName}</strong></div>
        <div><span>COORDINATES</span><strong>{vehicle.coordinates.lat.toFixed(5)}, {vehicle.coordinates.lng.toFixed(5)}</strong></div>
        <div><span>SPEED</span><strong>{vehicle.telemetry.speedKph !== null ? Math.round(vehicle.telemetry.speedKph) : vehicle.telemetry.speed ?? '—'} <small>{speedLabel}</small></strong></div>
        <div><span>ENGINE RPM</span><strong>{vehicle.telemetry.rpm ?? '—'} <small>{vehicle.telemetry.rpm === undefined ? 'unavailable' : 'rpm'}</small></strong></div>
        <div><span>FUEL LEVEL</span><strong>{vehicle.telemetry.fuelLevel ?? '—'} <small>{vehicle.telemetry.fuelLevel === undefined ? 'unavailable' : fuelLabel}</small></strong></div>
        {vehicle.telemetry.accelerationMps2 !== undefined && <div><span>ACCELERATION</span><strong>{vehicle.telemetry.accelerationMps2} <small>m/s² · demo</small></strong></div>}
        <div><span>ENGINE TEMP</span><strong>{vehicle.telemetry.temperatureC === null ? 'Unavailable' : <>{vehicle.telemetry.temperatureC} <small>°C</small></>}</strong></div>
        <div><span>HARSH BRAKING</span><strong>{vehicle.telemetry.harshBrakingCount === null ? 'Unavailable' : <>{vehicle.telemetry.harshBrakingCount} <small>events / hour</small></>}</strong></div>
        <div><span>ENGINE WARNING</span><strong>{vehicle.telemetry.engineWarning === null ? 'Unavailable' : vehicle.telemetry.engineWarning ? 'Active' : 'None'}</strong></div>
      </div>
      <div className="detail-reasons">
        <span>RISK ASSESSMENT</span>
        {vehicle.riskReasons.length > 0 ? vehicle.riskReasons.map((reason) => <p key={reason}><i />{reason}</p>) : <p className="calm-reason">{vehicle.severity === 'unassessed' ? 'No verified risk signal is available for this telemetry record.' : 'No active conditions in the available telemetry fields.'}</p>}
      </div>
      {history.length > 1 && <div className="vehicle-history"><div className="history-heading"><span>{(dataSource === 'kafka' || dataSource === 'snapshot') && vehicle.telemetry.speedKph === null ? 'RECENT RAW SPEED' : 'RECENT SPEED'}</span><small>{history.length} in-memory samples · {(dataSource === 'kafka' || dataSource === 'snapshot') && vehicle.telemetry.speedKph === null ? 'unit unverified' : dataSource === 'demo' ? 'synthetic history' : 'session history'}</small></div><svg viewBox="0 0 300 48" role="img" aria-label="Recent vehicle speed samples"><polyline points={points} fill="none" stroke="#177d79" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg><div className="history-range"><span>{new Date(history[0].timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><span>{new Date(history[history.length - 1].timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div></div>}
      {history.length <= 1 && <p className="panel-note">{dataSource === 'kafka' ? 'Session history will appear as more messages are accepted. History is in memory and resets when the backend restarts.' : dataSource === 'snapshot' ? 'Showing the last known Kafka state. Cached session history is not available for this vehicle.' : dataSource === 'demo' ? 'History advances with this synthetic demo scenario.' : 'The static fallback has no telemetry history. Enter Demo Mode to explore a synthetic timeline.'}</p>}
    </section>
  )
}
