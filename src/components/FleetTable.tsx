import { useMemo, useState } from 'react'
import type { RiskSeverity, Vehicle } from '../types/fleet'
import { isVehicleStale } from '../utils/freshness'

interface FleetTableProps {
  vehicles: Vehicle[]
  selectedId: string | null
  onSelect: (vehicle: Vehicle) => void
  dataSource: 'simulation' | 'kafka' | 'snapshot' | 'demo'
}

type SortKey = 'vehicle' | 'risk' | 'freshness'

export function FleetTable({ vehicles, selectedId, onSelect, dataSource }: FleetTableProps) {
  const [sort, setSort] = useState<{ key: SortKey; direction: 'asc' | 'desc' }>({ key: 'freshness', direction: 'asc' })
  const sortedVehicles = useMemo(() => [...vehicles].sort((a, b) => {
    const direction = sort.direction === 'asc' ? 1 : -1
    if (sort.key === 'vehicle') return a.id.localeCompare(b.id) * direction
    if (sort.key === 'risk') return ((a.riskScore ?? -1) - (b.riskScore ?? -1)) * direction
    return (a.lastReportedMinutesAgo - b.lastReportedMinutesAgo) * direction
  }), [vehicles, sort])
  const toggleSort = (key: SortKey) => setSort((current) => current.key === key ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' } : { key, direction: key === 'risk' ? 'desc' : 'asc' })
  const sortButton = (label: string, key: SortKey) => <button className="sort-button" type="button" onClick={() => toggleSort(key)} aria-label={`Sort by ${label}`} aria-pressed={sort.key === key}>{label}{sort.key === key && <span>{sort.direction === 'asc' ? '↑' : '↓'}</span>}</button>

  return (
    <section className="panel fleet-table-panel">
      <div className="fleet-table-scroll">
        <table>
          <thead><tr><th>{sortButton('Vehicle', 'vehicle')}</th><th>Assessment</th><th>{sortButton('Risk score', 'risk')}</th><th>Location / coordinates</th><th>Speed</th><th>RPM</th><th>Fuel</th><th>Engine temp</th><th>{sortButton('Last report', 'freshness')}</th></tr></thead>
          <tbody>
            {sortedVehicles.map((vehicle) => {
              const severity: RiskSeverity = vehicle.severity
              const stale = isVehicleStale(vehicle)
              return <tr key={vehicle.id} className={selectedId === vehicle.id ? 'row-selected' : ''} onClick={() => onSelect(vehicle)} tabIndex={0} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(vehicle) } }} aria-selected={selectedId === vehicle.id}>
                <td><strong>{vehicle.id}</strong><span className="table-model">{vehicle.model}</span></td>
                <td><span className={`table-status ${severity}`}><i className={`legend-dot ${severity}-dot`} />{severity === 'unassessed' ? 'Not assessed' : severity}</span></td>
                <td><strong className={`table-score ${severity}`}>{vehicle.riskScore ?? '—'}</strong>{vehicle.riskScore !== null && <span className="table-score-max"> / 100</span>}</td>
                <td><span>{vehicle.locationName}</span><small className="table-coordinates">{vehicle.coordinates.lat.toFixed(4)}, {vehicle.coordinates.lng.toFixed(4)}</small></td>
                <td>{vehicle.telemetry.speedKph !== null ? `${Math.round(vehicle.telemetry.speedKph)} km/h` : vehicle.telemetry.speed !== undefined ? `${vehicle.telemetry.speed} raw` : '—'}{(dataSource === 'kafka' || dataSource === 'snapshot') && vehicle.telemetry.speedKph === null && <small className="table-score-max"> unit unknown</small>}</td>
                <td>{vehicle.telemetry.rpm ?? '—'}{vehicle.telemetry.rpm !== undefined && <small className="table-score-max"> rpm</small>}</td>
                <td>{vehicle.telemetry.fuelLevel ?? '—'}{vehicle.telemetry.fuelLevel !== undefined && <small className="table-score-max"> {dataSource === 'demo' ? '%' : 'raw'}</small>}</td>
                <td>{vehicle.telemetry.temperatureC === null ? '—' : `${vehicle.telemetry.temperatureC}°C`}</td>
                <td><span className={`freshness-pill ${stale ? 'stale' : 'fresh'}`}>{stale ? 'Stale' : 'Reporting'}</span><small className="table-model">{vehicle.lastReportedMinutesAgo}m ago</small></td>
              </tr>
            })}
          </tbody>
        </table>
        {vehicles.length === 0 && <div className="empty-state">No vehicles match your search and filters. Clear a filter or search by another vehicle ID.</div>}
      </div>
      <div className="table-footnote">{vehicles.length} vehicles shown · Select a row to investigate · {dataSource === 'kafka' ? 'latest accepted telemetry' : dataSource === 'snapshot' ? 'last known Kafka session data' : dataSource === 'demo' ? 'synthetic demonstration dataset' : 'simulated fallback dataset'}</div>
    </section>
  )
}
