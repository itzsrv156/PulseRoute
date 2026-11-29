import { useEffect, useMemo, useState } from 'react'
import type { Vehicle } from '../types/fleet'
import type { GeofenceZone } from '../types/geofence'

interface GeofenceMapProps {
  zones: GeofenceZone[]
  vehicles: Vehicle[]
  selectedVehicleId: string | null
  selectedZoneId: string | null
  focusSequence: number
  dataSource: 'simulation' | 'kafka' | 'snapshot' | 'demo'
  onSelectVehicle: (vehicle: Vehicle) => void
  onSelectZone: (zone: GeofenceZone) => void
}

const width = 800
const height = 520
const metersPerLatitudeDegree = 111_320

export function GeofenceMap({ zones, vehicles, selectedVehicleId, selectedZoneId, focusSequence, dataSource, onSelectVehicle, onSelectZone }: GeofenceMapProps) {
  const [zoom, setZoom] = useState(1)
  const [fitAll, setFitAll] = useState(true)
  useEffect(() => { setFitAll(false) }, [focusSequence])
  const hasKafkaData = dataSource === 'kafka' || dataSource === 'snapshot'
  const points = useMemo(() => {
    const all = [
      ...vehicles.map((vehicle) => ({ lat: vehicle.coordinates.lat, lon: vehicle.coordinates.lng })),
      ...zones.map((zone) => ({ lat: zone.center.lat, lon: zone.center.lon })),
    ]
    if (!all.length) return { west: 77.5, east: 77.79, south: 12.81, north: 13.075 }
    const latitudeMargin = Math.max(...zones.map((zone) => zone.radiusMeters / metersPerLatitudeDegree), 0.005)
    const longitudeMargin = Math.max(...zones.map((zone) => zone.radiusMeters / (metersPerLatitudeDegree * Math.max(Math.cos(zone.center.lat * Math.PI / 180), 0.1))), 0.005)
    return {
      west: Math.min(...all.map((point) => point.lon)) - longitudeMargin,
      east: Math.max(...all.map((point) => point.lon)) + longitudeMargin,
      south: Math.min(...all.map((point) => point.lat)) - latitudeMargin,
      north: Math.max(...all.map((point) => point.lat)) + latitudeMargin,
    }
  }, [vehicles, zones])
  const lonSpan = Math.max(points.east - points.west, 0.003)
  const latSpan = Math.max(points.north - points.south, 0.003)
  const project = (lat: number, lon: number) => ({ x: 45 + (lon - points.west) / lonSpan * 710, y: 35 + (points.north - lat) / latSpan * 450 })
  const focusZone = zones.find((zone) => zone.id === selectedZoneId)
  const focusVehicle = vehicles.find((vehicle) => vehicle.id === selectedVehicleId)
  const center = !fitAll && focusZone ? project(focusZone.center.lat, focusZone.center.lon) : !fitAll && focusVehicle ? project(focusVehicle.coordinates.lat, focusVehicle.coordinates.lng) : { x: 400, y: 260 }
  const radiusY = (meters: number) => meters / metersPerLatitudeDegree / latSpan * 450
  const radiusX = (meters: number, lat: number) => meters / (metersPerLatitudeDegree * Math.max(Math.cos(lat * Math.PI / 180), 0.1)) / lonSpan * 710

  return <section className="panel geo-map-panel">
    <div className="panel-heading geo-map-heading"><div><div className="eyebrow">COORDINATE PLOT</div><h2>Geofence coverage</h2></div><span className={dataSource === 'kafka' ? 'stream-chip' : dataSource === 'demo' ? 'demo-chip' : 'simulated-chip'}>{dataSource === 'kafka' ? 'LIVE KAFKA' : dataSource === 'snapshot' ? 'KAFKA SNAPSHOT' : dataSource === 'demo' ? 'SYNTHETIC SCENARIO' : 'CONFIGURED ZONES'}</span></div>
    <div className="geo-map-canvas">
      <svg className="geo-map-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${hasKafkaData ? 'Kafka coordinate plot' : 'Schematic coordinate plot'} showing ${zones.filter((zone) => zone.enabled).length} enabled geofences and ${vehicles.length} vehicles`}>
        <defs><pattern id="geoMapGrid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" fill="none" stroke="var(--map-grid)" strokeWidth=".8" /></pattern></defs>
        <rect width={width} height={height} className="geo-map-base" /><rect width={width} height={height} fill="url(#geoMapGrid)" />
        <g transform={`translate(${400 - center.x * zoom} ${260 - center.y * zoom}) scale(${zoom})`}>
          {zones.map((zone) => {
            const point = project(zone.center.lat, zone.center.lon)
            return <g key={zone.id} className={`geo-zone geo-zone-${zone.type} ${zone.id === selectedZoneId ? 'geo-zone-selected' : ''} ${zone.enabled ? '' : 'geo-zone-disabled'}`} onClick={() => { setFitAll(false); onSelectZone(zone) }} role="button" tabIndex={0} aria-label={`Select ${zone.name}, ${zone.type}, radius ${zone.radiusMeters} meters`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFitAll(false); onSelectZone(zone) } }}>
              <ellipse cx={point.x} cy={point.y} rx={radiusX(zone.radiusMeters, zone.center.lat)} ry={radiusY(zone.radiusMeters)} />
              <circle cx={point.x} cy={point.y} r="4" className="geo-zone-center" />
              <text x={point.x + 8} y={point.y - 8}>{zone.name}</text>
            </g>
          })}
          {vehicles.map((vehicle) => {
            const point = project(vehicle.coordinates.lat, vehicle.coordinates.lng)
            return <g key={vehicle.id} transform={`translate(${point.x} ${point.y})`} className={`geo-vehicle-marker marker-${vehicle.severity} ${vehicle.id === selectedVehicleId ? 'geo-vehicle-selected' : ''}`} onClick={() => { setFitAll(false); onSelectVehicle(vehicle) }} role="button" tabIndex={0} aria-label={`Select vehicle ${vehicle.id}`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setFitAll(false); onSelectVehicle(vehicle) } }}>
              <circle r="8" className="geo-marker-ring" /><circle r="2.8" className="geo-marker-core" /><title>{vehicle.id} · {vehicle.coordinates.lat.toFixed(5)}, {vehicle.coordinates.lng.toFixed(5)}</title>
            </g>
          })}
        </g>
      </svg>
      <div className="map-controls" aria-label="Geofence map controls"><button type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(2.5, value + .2))}>+</button><button type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(.7, value - .2))}>−</button><button type="button" aria-label="Fit all zones and vehicles" onClick={() => { setZoom(1); setFitAll(true) }}>⌖</button></div>
      <span className="geo-map-caption">{dataSource === 'kafka' ? 'Live accepted Kafka coordinates · plotted, not a street map' : dataSource === 'snapshot' ? 'Cached Kafka coordinates · not currently evaluated' : dataSource === 'demo' ? 'Synthetic demo coordinates · not for navigation' : 'Configured zones · no live telemetry currently evaluated'}</span>
      {zones.length === 0 && <div className="geo-map-empty"><strong>No zones configured</strong><span>Add a circular boundary to begin monitoring coordinates.</span></div>}
    </div>
    <div className="geo-map-legend"><span><i className="zone-legend restricted" /> Restricted</span><span><i className="zone-legend safe" /> Safe</span><span><i className="zone-legend operational" /> Operational</span><span><i className="zone-legend destination" /> Destination</span><span><i className="vehicle-legend" /> Vehicle</span></div>
  </section>
}
