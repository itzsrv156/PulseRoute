import { useEffect, useRef, useState } from 'react'
import type { Vehicle } from '../types/fleet'
import type { GeofenceZone } from '../types/geofence'

interface FleetMapProps {
  vehicles: Vehicle[]
  selectedId: string | null
  onSelect: (vehicle: Vehicle) => void
  dataSource: 'simulation' | 'kafka' | 'snapshot' | 'demo'
  zones?: GeofenceZone[]
  selectedZoneId?: string | null
  onSelectZone?: (zone: GeofenceZone) => void
}

const fallbackBounds = { west: 77.5, east: 77.79, south: 12.81, north: 13.075 }
const metersPerDegree = 111_320

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function FleetMap({ vehicles, selectedId, onSelect, dataSource, zones = [], selectedZoneId, onSelectZone }: FleetMapProps) {
  const [zoom, setZoom] = useState(1)
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 520 })
  const canvasRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const updateAspect = () => {
      const { width, height } = canvas.getBoundingClientRect()
      if (width > 0 && height > 0) {
        const next = { width: Math.round(width), height: Math.round(height) }
        setCanvasSize((current) => current.width === next.width && current.height === next.height ? current : next)
      }
    }
    updateAspect()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateAspect)
      return () => window.removeEventListener('resize', updateAspect)
    }
    const observer = new ResizeObserver(updateAspect)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])
  const viewWidth = canvasSize.width
  const viewHeight = canvasSize.height
  const centerX = viewWidth / 2
  const centerY = viewHeight / 2
  const mapView = { left: 48, right: viewWidth - 24, top: 28, bottom: viewHeight - 32 }
  const selected = vehicles.find((vehicle) => vehicle.id === selectedId)
  const live = dataSource === 'kafka' || dataSource === 'snapshot'
  const coordinates = [
    ...vehicles.map((vehicle) => vehicle.coordinates),
    ...zones.filter((zone) => zone.enabled).map((zone) => ({ lat: zone.center.lat, lng: zone.center.lon })),
  ]
  const rawBounds = coordinates.length ? coordinates.reduce((result, point) => ({
    west: Math.min(result.west, point.lng), east: Math.max(result.east, point.lng),
    south: Math.min(result.south, point.lat), north: Math.max(result.north, point.lat),
  }), { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity }) : fallbackBounds
  const centerLatitude = (rawBounds.south + rawBounds.north) / 2
  const latitudeSpan = Math.max(rawBounds.north - rawBounds.south, 0.002)
  const longitudeSpan = Math.max(rawBounds.east - rawBounds.west, 0.002)
  const maxRadius = Math.max(0, ...zones.filter((zone) => zone.enabled).map((zone) => zone.radiusMeters))
  const longitudeCos = Math.max(Math.cos(centerLatitude * Math.PI / 180), 0.1)
  const latitudePadding = Math.max(latitudeSpan * 0.12, maxRadius / metersPerDegree * 1.25, 0.0015)
  const longitudePadding = Math.max(longitudeSpan * 0.12, maxRadius / (metersPerDegree * longitudeCos) * 1.25, 0.0015)
  let fittedLatitudeSpan = Math.max(latitudeSpan + latitudePadding * 2, 0.003)
  let fittedLongitudeSpan = Math.max(longitudeSpan + longitudePadding * 2, 0.003)
  const plotAspect = (mapView.right - mapView.left) / (mapView.bottom - mapView.top)
  const geographicAspect = fittedLongitudeSpan * longitudeCos / fittedLatitudeSpan
  if (geographicAspect < plotAspect) fittedLongitudeSpan = fittedLatitudeSpan * plotAspect / longitudeCos
  else fittedLatitudeSpan = fittedLongitudeSpan * longitudeCos / plotAspect
  const latitudeCenter = (rawBounds.north + rawBounds.south) / 2
  const longitudeCenter = (rawBounds.east + rawBounds.west) / 2
  const bounds = {
    west: longitudeCenter - fittedLongitudeSpan / 2, east: longitudeCenter + fittedLongitudeSpan / 2,
    south: latitudeCenter - fittedLatitudeSpan / 2, north: latitudeCenter + fittedLatitudeSpan / 2,
  }
  const project = (lat: number, lng: number) => ({
    x: mapView.left + ((lng - bounds.west) / (bounds.east - bounds.west)) * (mapView.right - mapView.left),
    y: mapView.top + ((bounds.north - lat) / (bounds.north - bounds.south)) * (mapView.bottom - mapView.top),
  })
  const zoneRadius = (zone: GeofenceZone) => ({
    rx: zone.radiusMeters / (metersPerDegree * Math.max(Math.cos(zone.center.lat * Math.PI / 180), 0.1)) / (bounds.east - bounds.west) * (mapView.right - mapView.left),
    ry: zone.radiusMeters / metersPerDegree / (bounds.north - bounds.south) * (mapView.bottom - mapView.top),
  })
  const selectedPoint = selected ? project(selected.coordinates.lat, selected.coordinates.lng) : undefined
  const selectedScreenPoint = selectedPoint ? { x: centerX + (selectedPoint.x - centerX) * zoom, y: centerY + (selectedPoint.y - centerY) * zoom } : undefined
  const labelWidth = Math.min(174, viewWidth - 16)
  const labelHeight = 48
  const label = selectedScreenPoint ? {
    x: clamp(selectedScreenPoint.x < viewWidth - labelWidth - 30 ? selectedScreenPoint.x + 15 : selectedScreenPoint.x - labelWidth - 15, 8, viewWidth - labelWidth - 8),
    y: clamp(selectedScreenPoint.y < 68 ? Math.max(selectedScreenPoint.y + 14, 62) : selectedScreenPoint.y - labelHeight - 14, 8, viewHeight - labelHeight - 8),
  } : undefined
  const labelAnchor = label && selectedScreenPoint ? {
    x: clamp(selectedScreenPoint.x, label.x, label.x + labelWidth),
    y: clamp(selectedScreenPoint.y, label.y, label.y + labelHeight),
  } : undefined

  return <section className="panel map-panel">
    <div className="panel-heading map-heading">
      <div><div className="eyebrow">FLEET GEOGRAPHY</div><h2>Fleet position <span className="subtle-inline">· {live ? 'reported coordinates' : 'synthetic coordinate plot'}</span></h2></div>
      <span className="map-mode"><i className="map-mode-mark" /> Latitude / longitude</span>
    </div>
    <div className="map-canvas" ref={canvasRef}>
      <svg className="map-svg" viewBox={`0 0 ${viewWidth} ${viewHeight}`} role="group" aria-label={`${live ? dataSource === 'snapshot' ? 'Cached Kafka telemetry' : 'Accepted live telemetry' : dataSource === 'demo' ? 'Simulated demo' : 'Simulated fallback'} coordinate plot showing ${vehicles.length} vehicles and ${zones.filter((zone) => zone.enabled).length} enabled geofences`}>
        <defs>
          <pattern id="mapGrid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="var(--map-grid)" strokeWidth=".8" opacity=".7" /></pattern>
          <linearGradient id="mapCanvasGlow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--map-glow-a)" /><stop offset="1" stopColor="var(--map-glow-b)" /></linearGradient>
        </defs>
        <rect width={viewWidth} height={viewHeight} className="map-background" />
        <rect width={viewWidth} height={viewHeight} fill="url(#mapGrid)" />
        <rect width={viewWidth} height={viewHeight} fill="url(#mapCanvasGlow)" pointerEvents="none" />
        <g className="map-coordinate-grid" aria-hidden="true">
          {Array.from({ length: 5 }, (_, index) => {
            const x = mapView.left + index * (mapView.right - mapView.left) / 4
            const y = mapView.top + index * (mapView.bottom - mapView.top) / 4
            const longitude = bounds.west + index * (bounds.east - bounds.west) / 4
            const latitude = bounds.north - index * (bounds.north - bounds.south) / 4
            return <g key={index}><line x1={x} y1={mapView.top} x2={x} y2={mapView.bottom} /><line x1={mapView.left} y1={y} x2={mapView.right} y2={y} /><text x={x} y={viewHeight - 9} textAnchor="middle">{longitude.toFixed(3)}°</text><text x="43" y={y + 3} textAnchor="end">{latitude.toFixed(3)}°</text></g>
          })}
        </g>
        <g transform={`translate(${centerX - centerX * zoom} ${centerY - centerY * zoom}) scale(${zoom})`}>
          {zones.filter((zone) => zone.enabled).map((zone) => {
            const point = project(zone.center.lat, zone.center.lon)
            const radius = zoneRadius(zone)
            const zoneLabelX = clamp(point.x + Math.min(radius.rx, 28) + 8, mapView.left + 4, mapView.right - 90)
            const zoneLabelY = clamp(point.y - Math.min(radius.ry * .7, 16) - 5, mapView.top + 12, mapView.bottom - 6)
            return <g key={zone.id} className={`map-zone map-zone-${zone.type} ${zone.id === selectedZoneId ? 'map-zone-selected' : ''}`} onClick={() => onSelectZone?.(zone)} role={onSelectZone ? 'button' : undefined} tabIndex={onSelectZone ? 0 : undefined} aria-label={onSelectZone ? `Select ${zone.name}, ${zone.type} zone, ${zone.radiusMeters} metres radius` : undefined} onKeyDown={(event) => { if (onSelectZone && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onSelectZone(zone) } }}><ellipse cx={point.x} cy={point.y} rx={radius.rx} ry={radius.ry} /><circle cx={point.x} cy={point.y} r="3.5" className="map-zone-center" /><text className="map-zone-label" x={zoneLabelX} y={zoneLabelY}>{zone.name.length > 22 ? `${zone.name.slice(0, 21)}…` : zone.name}</text></g>
          })}
          {vehicles.map((vehicle) => {
            const point = project(vehicle.coordinates.lat, vehicle.coordinates.lng)
            const isSelected = vehicle.id === selectedId
            const severityLabel = vehicle.severity === 'unassessed' ? 'not assessed' : vehicle.severity
            return <g key={vehicle.id} transform={`translate(${point.x} ${point.y})`} className={`vehicle-marker marker-${vehicle.severity} ${isSelected ? 'marker-selected' : ''}`} onClick={() => onSelect(vehicle)} role="button" tabIndex={0} aria-label={`Select ${vehicle.id}, coordinates ${vehicle.coordinates.lat.toFixed(5)}, ${vehicle.coordinates.lng.toFixed(5)}, ${severityLabel} risk`} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(vehicle) } }}>
              <circle r="17" className="marker-hit-area" />{isSelected && <circle r="20" className="marker-halo" />}<circle r={isSelected ? 10.5 : 8.5} className="marker-ring" /><circle r={isSelected ? 4 : 3.2} className="marker-core" />
            </g>
          })}
        </g>
        {selected && selectedScreenPoint && label && labelAnchor && <g className={`map-marker-label marker-label-${selected.severity}`} aria-hidden="true">
          <path d={`M ${selectedScreenPoint.x} ${selectedScreenPoint.y} L ${labelAnchor.x} ${labelAnchor.y}`} />
          <rect x={label.x} y={label.y} width={labelWidth} height={labelHeight} rx="8" />
          <circle cx={label.x + 13} cy={label.y + 16} r="4" />
          <text x={label.x + 23} y={label.y + 19} className="map-label-vehicle">{selected.id.length > 18 ? `${selected.id.slice(0, 17)}…` : selected.id}</text>
          <text x={label.x + 12} y={label.y + 36} className="map-label-status">{selected.severity === 'unassessed' ? 'NOT ASSESSED' : selected.severity.toUpperCase()} · {selected.riskScore === null || selected.riskScore === undefined ? 'SCORE —' : `RISK ${selected.riskScore}`}</text>
        </g>}
      </svg>
      {vehicles.length === 0 && <div className="map-empty-state"><strong>No vehicles in this view</strong><span>Adjust the search or filters to show fleet positions.</span></div>}
      <div className="map-controls" aria-label="Map controls">
        <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom >= 1.8} onClick={() => setZoom((value) => Math.min(1.8, Number((value + .2).toFixed(1))))}>+</button>
        <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom <= .8} onClick={() => setZoom((value) => Math.max(.8, Number((value - .2).toFixed(1))))}>−</button>
        <button type="button" aria-label="Fit all vehicles and zones" title="Fit all vehicles and zones" onClick={() => setZoom(1)}><span aria-hidden="true">⌖</span></button>
      </div>
      <div className="map-scale"><span className="map-scale-mark" /> <span>LAT / LON</span><i /> <span>{vehicles.length} vehicles · {zones.filter((zone) => zone.enabled).length} zones</span></div>
    </div>
    <div className="map-footer">
      <div className="map-legend" aria-label="Map legend"><span><i className="legend-dot normal-dot" /> Normal</span><span><i className="legend-dot warning-dot" /> Elevated</span><span><i className="legend-dot critical-dot" /> Critical</span><span><i className="legend-dot unassessed-dot" /> Not assessed</span><span><i className="map-legend-zone" /> Geofence</span></div>
      <span className="map-note">{dataSource === 'kafka' ? 'Accepted live telemetry · plotted only · not a street map' : dataSource === 'snapshot' ? 'Cached Kafka coordinates · not currently monitored' : `${dataSource === 'demo' ? 'Synthetic demo' : 'Simulated fallback'} coordinates · not for navigation`}</span>
    </div>
  </section>
}
