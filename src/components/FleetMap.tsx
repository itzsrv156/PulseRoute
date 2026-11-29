import { useState } from 'react'
import type { Vehicle } from '../types/fleet'

interface FleetMapProps {
  vehicles: Vehicle[]
  selectedId: string | null
  onSelect: (vehicle: Vehicle) => void
  dataSource: 'simulation' | 'kafka' | 'snapshot' | 'demo'
}

const bounds = { west: 77.50, east: 77.79, south: 12.81, north: 13.075 }

function project(lat: number, lng: number) {
  return {
    x: 42 + ((lng - bounds.west) / (bounds.east - bounds.west)) * 716,
    y: 36 + ((bounds.north - lat) / (bounds.north - bounds.south)) * 450,
  }
}

const roads = [
  'M-30 95 C130 135 160 95 275 145 S470 198 830 120',
  'M-20 275 C100 220 185 260 300 238 S565 274 820 220',
  'M-10 420 C110 350 220 390 330 342 S580 390 830 300',
  'M120 -20 C150 115 110 180 185 285 S220 430 280 560',
  'M330 -20 C290 110 375 180 345 280 S390 410 350 550',
  'M565 -30 C510 85 570 170 540 270 S570 400 520 550',
  'M-30 180 C170 190 210 160 340 185 S550 180 820 165',
  'M-30 350 C155 300 205 330 360 300 S560 330 820 360',
  'M80 520 C210 420 300 455 415 410 S630 410 780 520',
]

export function FleetMap({ vehicles, selectedId, onSelect, dataSource }: FleetMapProps) {
  const [zoom, setZoom] = useState(1)
  const selected = vehicles.find((vehicle) => vehicle.id === selectedId)
  const isLive = dataSource === 'kafka' || dataSource === 'snapshot'
  const isSimulation = !isLive
  const liveBounds = vehicles.reduce((result, vehicle) => ({
    west: Math.min(result.west, vehicle.coordinates.lng), east: Math.max(result.east, vehicle.coordinates.lng),
    south: Math.min(result.south, vehicle.coordinates.lat), north: Math.max(result.north, vehicle.coordinates.lat),
  }), { west: Infinity, east: -Infinity, south: Infinity, north: -Infinity })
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

  return (
    <section className="panel map-panel">
      <div className="panel-heading map-heading">
        <div>
          <div className="eyebrow">FLEET GEOGRAPHY</div>
          <h2>Vehicle map <span className="subtle-inline">· {isLive ? 'reported coordinates' : 'Bengaluru schematic'}</span></h2>
        </div>
        <span className="map-mode"><span className="legend-dot neutral-dot" /> {isLive ? 'Coordinate plot' : 'Schematic map'}</span>
      </div>
      <div className="map-canvas">
        <svg className="map-svg" viewBox="0 0 800 520" role="img" aria-label={isLive ? 'Coordinate plot of vehicles from the Kafka stream' : `Schematic map of ${dataSource === 'demo' ? 'synthetic demo' : 'simulated'} vehicles in Bengaluru`}>
          <defs>
            <pattern id="mapGrid" width="34" height="34" patternUnits="userSpaceOnUse">
              <path d="M 34 0 L 0 0 0 34" fill="none" stroke="#dce6e8" strokeWidth="0.7" opacity=".72" />
            </pattern>
          </defs>
          <rect width="800" height="520" fill="#f4f8f8" />
          <rect width="800" height="520" fill="url(#mapGrid)" />
          {isSimulation && <g transform={`translate(${400 - 400 * zoom} ${260 - 260 * zoom}) scale(${zoom})`}>
            <path d="M110 235 C135 194 198 185 224 208 C241 226 222 266 186 277 C148 287 105 271 110 235Z" fill="#e4f1e9" stroke="#c9dfd0" strokeWidth="1.2" />
            <path d="M515 62 C550 45 590 55 597 82 C599 104 570 121 543 113 C518 108 500 82 515 62Z" fill="#e4f0f1" stroke="#c9dcde" strokeWidth="1.2" />
            <path d="M640 327 C663 308 694 317 699 339 C698 360 675 371 652 364 C635 358 628 341 640 327Z" fill="#e4f0f1" stroke="#c9dcde" strokeWidth="1.2" />
            <path d="M-30 95 C130 135 160 95 275 145 S470 198 830 120" fill="none" stroke="#c4d2d6" strokeWidth="8" opacity=".6" />
            {roads.map((road, index) => <path key={road} d={road} fill="none" stroke={index < 3 ? '#c3d1d5' : '#d7e1e4'} strokeWidth={index < 3 ? 2.2 : 1.4} opacity=".96" />)}
            <path d="M135 450 C220 380 275 320 350 278 S485 205 615 155" fill="none" stroke="#4d9b91" strokeWidth="2" strokeDasharray="5 7" opacity=".8" />
            <text x="126" y="240" className="map-label small-map-label">CUBBON PARK</text>
            <text x="493" y="90" className="map-label small-map-label">HEBBAL LAKE</text>
            <text x="174" y="213" className="map-label">MAJESTIC</text>
            <text x="324" y="141" className="map-label">MALLESHWARAM</text>
            <text x="489" y="157" className="map-label">INDIRANAGAR</text>
            <text x="558" y="227" className="map-label">MARATHAHALLI</text>
            <text x="531" y="380" className="map-label">ELECTRONIC CITY</text>
            <text x="278" y="358" className="map-label">JAYANAGAR</text>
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
        <div className="map-scale">{isLive ? 'Latitude / longitude · auto-fit' : 'Bengaluru · schematic'}</div>
        {selected && <div className="map-selection"><span className={`legend-dot ${selected.severity}-dot`} /><div><strong>{selected.id}</strong><span>{isLive ? `${selected.coordinates.lat.toFixed(5)}, ${selected.coordinates.lng.toFixed(5)} · ${selected.severity === 'unassessed' ? 'Not assessed' : `Risk ${selected.riskScore ?? '—'}`}` : `${selected.locationName} · Risk ${selected.riskScore ?? '—'}`}</span></div></div>}
      </div>
      <div className="map-footer">
        <div className="map-legend"><span><i className="legend-dot unassessed-dot" /> Not assessed</span><span><i className="legend-dot normal-dot" /> Normal</span><span><i className="legend-dot warning-dot" /> Warning</span><span><i className="legend-dot critical-dot" /> Critical</span></div>
        <span className="map-note">{isLive ? 'Coordinates auto-fit from telemetry · plotted only · not a street map' : `${dataSource === 'demo' ? 'Synthetic demo' : 'Simulated fallback'} locations · Bengaluru schematic · not for navigation`}</span>
      </div>
    </section>
  )
}
