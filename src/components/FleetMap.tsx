import { useState } from 'react'
import type { Vehicle } from '../types/fleet'
import type { GeofenceZone } from '../types/geofence'

interface FleetMapProps {
  vehicles: Vehicle[]
  selectedId: string | null
  onSelect: (vehicle: Vehicle) => void
  dataSource: 'simulation' | 'kafka' | 'snapshot' | 'demo'
  zones?: GeofenceZone[]
  onSelectZone?: (zone: GeofenceZone) => void
}

const bounds = { west: 77.50, east: 77.79, south: 12.81, north: 13.075 }

function project(lat: number, lng: number) {
  return {
    x: 42 + ((lng - bounds.west) / (bounds.east - bounds.west)) * 716,
    y: 36 + ((bounds.north - lat) / (bounds.north - bounds.south)) * 450,
  }
}

export function FleetMap({ vehicles, selectedId, onSelect, dataSource, zones = [], onSelectZone }: FleetMapProps) {
  const [zoom, setZoom] = useState(1)
  const selected = vehicles.find((vehicle) => vehicle.id === selectedId)
  const isLive = dataSource === 'kafka' || dataSource === 'snapshot'
  const isSimulation = !isLive
  const liveBounds = vehicles.length ? vehicles.reduce((result, vehicle) => ({
    west: Math.min(result.west, vehicle.coordinates.lng), east: Math.max(result.east, vehicle.coordinates.lng),
    south: Math.min(result.south, vehicle.coordinates.lat), north: Math.max(result.north, vehicle.coordinates.lat),
  }), { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity }) : bounds
  const projectLive = (lat: number, lng: number) => {
    const longitudeSpan = Math.max(liveBounds.east - liveBounds.west, 0.002)
    const latitudeSpan = Math.max(liveBounds.north - liveBounds.south, 0.002)
    const paddingX = longitudeSpan * 0.08
    const paddingY = latitudeSpan * 0.08
    return {
      x: 48 + ((lng - (liveBounds.west - paddingX)) / (longitudeSpan + paddingX * 2)) * 704,
      y: 36 + (((liveBounds.north + paddingY) - lat) / (latitudeSpan + paddingY * 2)) * 448,
    }
  }
  const liveLongitudeSpan = Math.max(liveBounds.east - liveBounds.west, 0.002) * 1.16
  const liveLatitudeSpan = Math.max(liveBounds.north - liveBounds.south, 0.002) * 1.16
  const radius = (zone: GeofenceZone, live: boolean) => ({
    rx: zone.radiusMeters / (111_320 * Math.max(Math.cos(zone.center.lat * Math.PI / 180), 0.1)) / (live ? liveLongitudeSpan : bounds.east - bounds.west) * (live ? 704 : 716),
    ry: zone.radiusMeters / 111_320 / (live ? liveLatitudeSpan : bounds.north - bounds.south) * (live ? 448 : 450),
  })

  return (
    <section className="panel map-panel">
      <div className="panel-heading map-heading">
        <div>
          <div className="eyebrow">FLEET GEOGRAPHY</div>
          <h2>Vehicle map <span className="subtle-inline">· {isLive ? 'reported coordinates' : 'synthetic coordinate plot'}</span></h2>
        </div>
        <span className="map-mode"><span className="legend-dot neutral-dot" /> Coordinate plot</span>
      </div>
      <div className="map-canvas">
        <svg className="map-svg" viewBox="0 0 800 520" role="img" aria-label={isLive ? 'Coordinate plot of vehicles from the Kafka stream' : `Coordinate plot of ${dataSource === 'demo' ? 'synthetic demo' : 'simulated'} vehicles`}>
          <defs>
            <pattern id="mapGrid" width="34" height="34" patternUnits="userSpaceOnUse">
              <path d="M 34 0 L 0 0 0 34" fill="none" stroke="var(--map-grid)" strokeWidth="0.7" opacity=".72" />
            </pattern>
          </defs>
          <rect width="800" height="520" className="map-background" />
          <rect width="800" height="520" fill="url(#mapGrid)" />
          {isSimulation && <g transform={`translate(${400 - 400 * zoom} ${260 - 260 * zoom}) scale(${zoom})`}>
            <text x="32" y="30" className="map-label">LONGITUDE →</text><text x="32" y="50" className="map-label">LATITUDE ↑</text>
            {zones.filter((zone) => zone.enabled).map((zone) => { const point = project(zone.center.lat, zone.center.lon); const size = radius(zone, false); return <g key={zone.id} className={`map-zone map-zone-${zone.type}`} onClick={() => onSelectZone?.(zone)} role={onSelectZone ? 'button' : undefined} tabIndex={onSelectZone ? 0 : undefined}><ellipse cx={point.x} cy={point.y} rx={size.rx} ry={size.ry} /><circle cx={point.x} cy={point.y} r="3" /><title>{zone.name} · {zone.radiusMeters} m</title></g> })}
            {vehicles.map((vehicle) => {
              const point = project(vehicle.coordinates.lat, vehicle.coordinates.lng)
              const selectedVehicle = vehicle.id === selectedId
              return (
                <g key={vehicle.id} transform={`translate(${point.x} ${point.y})`} className={`vehicle-marker marker-${vehicle.severity} ${selectedVehicle ? 'marker-selected' : ''}`} onClick={() => onSelect(vehicle)} role="button" tabIndex={0} aria-label={`Select ${vehicle.id}, ${vehicle.severity} risk`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(vehicle) } }}>
                  {selectedVehicle && <circle r="17" className="marker-halo" />}
                  <circle r="9" className="marker-ring" />
                  <circle r="3.3" className="marker-core" />
                  <title>{vehicle.id} · {vehicle.severity} · risk {vehicle.riskScore}</title>
                </g>
              )
            })}
          </g>}
          {!isSimulation && <g transform={`translate(${400 - 400 * zoom} ${260 - 260 * zoom}) scale(${zoom})`}>
            <text x="32" y="30" className="map-label">LONGITUDE →</text><text x="32" y="50" className="map-label">LATITUDE ↑</text>
            {zones.filter((zone) => zone.enabled).map((zone) => { const point = projectLive(zone.center.lat, zone.center.lon); const size = radius(zone, true); return <g key={zone.id} className={`map-zone map-zone-${zone.type}`} onClick={() => onSelectZone?.(zone)} role={onSelectZone ? 'button' : undefined} tabIndex={onSelectZone ? 0 : undefined}><ellipse cx={point.x} cy={point.y} rx={size.rx} ry={size.ry} /><circle cx={point.x} cy={point.y} r="3" /><title>{zone.name} · {zone.radiusMeters} m</title></g> })}
            {vehicles.map((vehicle) => {
              const point = projectLive(vehicle.coordinates.lat, vehicle.coordinates.lng)
              const selectedVehicle = vehicle.id === selectedId
              return <g key={vehicle.id} transform={`translate(${point.x} ${point.y})`} className={`vehicle-marker marker-${vehicle.severity} ${selectedVehicle ? 'marker-selected' : ''}`} onClick={() => onSelect(vehicle)} role="button" tabIndex={0} aria-label={`Select ${vehicle.id}, coordinates ${vehicle.coordinates.lat}, ${vehicle.coordinates.lng}, ${vehicle.severity} risk`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(vehicle) } }}>
                {selectedVehicle && <circle r="17" className="marker-halo" />}<circle r="9" className="marker-ring" /><circle r="3.3" className="marker-core" /><title>{vehicle.id} · {vehicle.coordinates.lat.toFixed(5)}, {vehicle.coordinates.lng.toFixed(5)} · {vehicle.severity === 'unassessed' ? 'not assessed' : vehicle.severity}</title>
              </g>
            })}
          </g>}
        </svg>
        <div className="map-controls" aria-label="Map controls">
          <button type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(1.8, value + 0.2))}>+</button>
          <button type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(0.8, value - 0.2))}>−</button>
          <button type="button" aria-label="Fit fleet to map" onClick={() => setZoom(1)}>⌖</button>
        </div>
        <div className="map-scale">{isLive ? 'Latitude / longitude · auto-fit' : `${dataSource === 'demo' ? 'Synthetic demo' : 'Simulated'} coordinates`}</div>
        {selected && <div className="map-selection"><span className={`legend-dot ${selected.severity}-dot`} /><div><strong>{selected.id}</strong><span>{isLive ? `${selected.coordinates.lat.toFixed(5)}, ${selected.coordinates.lng.toFixed(5)} · ${selected.severity === 'unassessed' ? 'Not assessed' : `Risk ${selected.riskScore ?? '—'}`}` : `${selected.locationName} · Risk ${selected.riskScore ?? '—'}`}</span></div></div>}
      </div>
      <div className="map-footer">
        <div className="map-legend"><span><i className="legend-dot unassessed-dot" /> Not assessed</span><span><i className="legend-dot normal-dot" /> Normal</span><span><i className="legend-dot warning-dot" /> Warning</span><span><i className="legend-dot critical-dot" /> Critical</span></div>
        <span className="map-note">{dataSource === 'kafka' ? 'Accepted live telemetry coordinates · plotted only · not a street map' : dataSource === 'snapshot' ? 'Cached Kafka coordinates · plotted only · not currently monitored' : `${dataSource === 'demo' ? 'Synthetic demo' : 'Simulated fallback'} coordinates · not for navigation`}</span>
      </div>
    </section>
  )
}
