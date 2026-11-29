import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { deleteGeofence, saveGeofence } from '../api/fleet'
import type { FleetDataSource } from '../hooks/useFleetData'
import type { Vehicle } from '../types/fleet'
import type { GeofenceEvent, GeofenceTransition, GeofenceType, GeofenceZone, GeofenceZoneInput } from '../types/geofence'
import { GeofenceMap } from './GeofenceMap'
import { VehicleDetail } from './VehicleDetail'

interface GeofencingPageProps {
  dataSource: FleetDataSource
  connection: string
  vehicles: Vehicle[]
  selectedVehicle: Vehicle | undefined
  onSelectVehicle: (vehicle: Vehicle) => void
  demoZones: GeofenceZone[]
  demoEvents: GeofenceEvent[]
  configuredZones: GeofenceZone[]
  configuredEvents: GeofenceEvent[]
  apiAvailable: boolean | null
  mutationEnabled: boolean
  initialSelectedZoneId: string | null
  refreshGeofences: () => Promise<boolean>
}

const typeLabels: Record<GeofenceType, string> = { restricted: 'Restricted', safe: 'Safe', operational: 'Operational', destination: 'Destination' }
const emptyInput = (vehicle?: Vehicle): GeofenceZoneInput => ({
  name: '', type: 'operational', center: vehicle ? { lat: vehicle.coordinates.lat, lon: vehicle.coordinates.lng } : { lat: Number.NaN, lon: Number.NaN },
  radiusMeters: 500, enabled: true, description: '',
})

export function GeofencingPage({ dataSource, connection, vehicles, selectedVehicle, onSelectVehicle, demoZones, demoEvents, configuredZones, configuredEvents, apiAvailable, mutationEnabled, initialSelectedZoneId, refreshGeofences }: GeofencingPageProps) {
  const [form, setForm] = useState<GeofenceZoneInput>(() => emptyInput(dataSource === 'kafka' || dataSource === 'snapshot' ? selectedVehicle : undefined))
  const [editingId, setEditingId] = useState<string | undefined>()
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null)
  const [focusSequence, setFocusSequence] = useState(0)
  const [transitionFilter, setTransitionFilter] = useState<'all' | GeofenceTransition>('all')
  const [zoneFilter, setZoneFilter] = useState('all')
  const [vehicleFilter, setVehicleFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState<'all' | 'live' | 'demo'>('all')
  const initialFocusHandled = useRef(false)

  const inDemo = dataSource === 'demo'
  const zones = inDemo ? demoZones : configuredZones
  const events = inDemo ? demoEvents : configuredEvents
  const apiError = !inDemo && apiAvailable === false ? 'The geofence API is unavailable. Start the backend to manage and load zones.' : ''
  const loading = !inDemo && apiAvailable === null
  const canManageZones = !inDemo && apiAvailable === true && mutationEnabled
  const liveMonitoring = dataSource === 'kafka' && connection === 'connected'

  useEffect(() => {
    if (selectedZoneId && !zones.some((zone) => zone.id === selectedZoneId)) setSelectedZoneId(null)
  }, [selectedZoneId, zones])

  useEffect(() => {
    if (!initialFocusHandled.current && initialSelectedZoneId && zones.some((zone) => zone.id === initialSelectedZoneId)) {
      initialFocusHandled.current = true
      setSelectedZoneId(initialSelectedZoneId)
      setFocusSequence((value) => value + 1)
    }
  }, [initialSelectedZoneId, zones])

  const shownEvents = useMemo(() => events.filter((event) =>
    (transitionFilter === 'all' || event.transition === transitionFilter)
    && (zoneFilter === 'all' || event.zoneId === zoneFilter)
    && (!vehicleFilter.trim() || event.vehicleId.toLowerCase().includes(vehicleFilter.trim().toLowerCase()))
    && (sourceFilter === 'all' || event.source === sourceFilter)), [events, sourceFilter, transitionFilter, vehicleFilter, zoneFilter])

  const beginCreate = () => {
    setEditingId(undefined)
    setForm(emptyInput(dataSource === 'kafka' || dataSource === 'snapshot' ? selectedVehicle : undefined))
    setFeedback('')
  }
  const beginEdit = (zone: GeofenceZone) => {
    setEditingId(zone.id)
    setSelectedZoneId(zone.id)
    setForm({ name: zone.name, type: zone.type, center: { ...zone.center }, radiusMeters: zone.radiusMeters, enabled: zone.enabled, description: zone.description })
    setFeedback('')
  }
  const updateForm = <K extends keyof GeofenceZoneInput>(key: K, value: GeofenceZoneInput[K]) => setForm((current) => ({ ...current, [key]: value }))
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (inDemo) return
    setSaving(true)
    setFeedback('')
    try {
      const result = await saveGeofence(form, editingId)
      await refreshGeofences()
      setSelectedZoneId(result.zone.id)
      setFocusSequence((value) => value + 1)
      setFeedback(`${result.zone.name} ${editingId ? 'updated' : 'created'}. Changes are stored in this backend session only.`)
      setEditingId(undefined)
      setForm(emptyInput(dataSource === 'kafka' || dataSource === 'snapshot' ? selectedVehicle : undefined))
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Unable to save the geofence.')
    } finally { setSaving(false) }
  }
  const toggleZone = async (zone: GeofenceZone) => {
    try {
      await saveGeofence({ name: zone.name, type: zone.type, center: zone.center, radiusMeters: zone.radiusMeters, enabled: !zone.enabled, description: zone.description }, zone.id)
      await refreshGeofences()
    } catch (error) { setFeedback(error instanceof Error ? error.message : 'Unable to change zone state.') }
  }
  const removeZone = async (zone: GeofenceZone) => {
    if (!window.confirm(`Delete “${zone.name}”? Existing event history will remain visible for this session.`)) return
    try {
      await deleteGeofence(zone.id)
      await refreshGeofences()
      if (selectedZoneId === zone.id) setSelectedZoneId(null)
      if (editingId === zone.id) beginCreate()
      setFeedback(`${zone.name} deleted.`)
    } catch (error) { setFeedback(error instanceof Error ? error.message : 'Unable to delete the geofence.') }
  }

  const monitoringText = liveMonitoring ? 'Live monitoring active' : inDemo ? 'Demo monitoring · synthetic coordinates only' : dataSource === 'snapshot' ? 'Paused · cached coordinates are not evaluated' : 'Inactive · waiting for accepted Kafka telemetry'

  return <div className="geofence-workspace">
    <div className={`geo-monitor-state ${liveMonitoring ? 'geo-monitor-live' : inDemo ? 'geo-monitor-demo' : ''}`}><span className="simulation-dot" /><div><strong>{monitoringText}</strong><small>{inDemo ? 'This scenario is isolated from configured live zones and Kafka state.' : liveMonitoring ? 'Every accepted Kafka coordinate is evaluated once against enabled circular zones.' : 'No simulated fallback coordinates are evaluated by the live geofence engine.'}</small></div><span className={liveMonitoring ? 'stream-chip' : inDemo ? 'demo-chip' : 'simulated-chip'}>{inDemo ? 'DEMO' : liveMonitoring ? 'LIVE KAFKA' : dataSource === 'snapshot' ? 'SNAPSHOT' : 'NO LIVE STREAM'}</span></div>
    <div className="geofence-main-grid">
      <GeofenceMap zones={zones} vehicles={vehicles} selectedVehicleId={selectedVehicle?.id ?? null} selectedZoneId={selectedZoneId} focusSequence={focusSequence} dataSource={dataSource} onSelectVehicle={onSelectVehicle} onSelectZone={(zone) => { setSelectedZoneId(zone.id); setEditingId(undefined) }} />
      <aside className="geo-side-column">
        <VehicleDetail vehicle={selectedVehicle} dataSource={dataSource} />
        <section className="panel geo-zones-panel">
          <div className="geo-section-heading"><div><div className="eyebrow">ZONE CONTROL</div><h2>Configured zones <span className="count-pill">{zones.length}</span></h2></div><button type="button" className="button-primary" onClick={() => { beginCreate(); document.getElementById('geofence-name')?.focus() }} disabled={!canManageZones}>Add zone <span aria-hidden="true">＋</span></button></div>
          <p className="geo-storage-note">{inDemo ? 'Synthetic scenario zones · read-only' : 'Stored in backend memory · cleared on restart'}</p>
          {apiError && <div className="inline-error" role="status">{apiError}</div>}
          {!inDemo && apiAvailable && !mutationEnabled && <div className="geo-readonly-note" role="status">Zone management is disabled by this deployment configuration. Zones remain visible; Demo Mode remains available for exploration.</div>}
          {loading && <div className="geo-empty">Loading configured zones…</div>}
          {!loading && !apiError && zones.length === 0 && <div className="geo-empty"><strong>No zones yet</strong><span>Create a circular zone to evaluate accepted vehicle coordinates.</span></div>}
          <div className="geo-zone-list">{zones.map((zone) => <article key={zone.id} className={`geo-zone-row ${selectedZoneId === zone.id ? 'geo-zone-row-selected' : ''}`}>
            <button type="button" className="geo-zone-summary" onClick={() => { setSelectedZoneId(zone.id); setFocusSequence((value) => value + 1); setEditingId(undefined) }}><span className={`zone-type-mark ${zone.type}`} /><span><strong>{zone.name}</strong><small>{typeLabels[zone.type]} · {zone.radiusMeters.toLocaleString()} m · {zone.center.lat.toFixed(4)}, {zone.center.lon.toFixed(4)}</small><small className="geo-zone-description">{zone.description || 'No description'} · Updated {new Date(zone.updatedAt).toLocaleDateString()}</small></span><i className={`zone-state-dot ${zone.enabled ? 'enabled' : ''}`} title={zone.enabled ? 'Enabled' : 'Disabled'} /></button>
            {canManageZones && <div className="geo-zone-actions"><button type="button" onClick={() => void toggleZone(zone)}>{zone.enabled ? 'Disable' : 'Enable'}</button><button type="button" onClick={() => beginEdit(zone)}>Edit</button><button type="button" className="danger-action" onClick={() => void removeZone(zone)}>Delete</button></div>}
          </article>)}</div>
        </section>
      </aside>
    </div>
    {canManageZones && <section className="panel geo-editor-panel">
      <div className="geo-section-heading"><div><div className="eyebrow">ZONE CONFIGURATION</div><h2>{editingId ? 'Edit circular geofence' : 'Create a circular geofence'}</h2></div>{editingId && <button type="button" className="button-quiet" onClick={beginCreate}>Cancel edit</button>}</div>
      <form className="geo-form" onSubmit={(event) => void handleSubmit(event)}>
        <label className="geo-field geo-field-name"><span>Zone name</span><input id="geofence-name" required minLength={2} maxLength={80} value={form.name} onChange={(event) => updateForm('name', event.target.value)} placeholder="e.g. Central restricted perimeter" /></label>
        <label className="geo-field"><span>Zone type</span><select value={form.type} onChange={(event) => updateForm('type', event.target.value as GeofenceType)}><option value="restricted">Restricted</option><option value="safe">Safe</option><option value="operational">Operational</option><option value="destination">Destination</option></select></label>
        <label className="geo-field"><span>Center latitude</span><input required type="number" min="-90" max="90" step="any" value={Number.isFinite(form.center.lat) ? form.center.lat : ''} onChange={(event) => updateForm('center', { ...form.center, lat: event.target.value === '' ? Number.NaN : Number(event.target.value) })} /></label>
        <label className="geo-field"><span>Center longitude</span><input required type="number" min="-180" max="180" step="any" value={Number.isFinite(form.center.lon) ? form.center.lon : ''} onChange={(event) => updateForm('center', { ...form.center, lon: event.target.value === '' ? Number.NaN : Number(event.target.value) })} /></label>
        <label className="geo-field"><span>Radius · metres</span><input required type="number" min="50" max="100000" step="10" value={form.radiusMeters} onChange={(event) => updateForm('radiusMeters', Number(event.target.value))} /></label>
        <label className="geo-field geo-field-description"><span>Description</span><input maxLength={500} value={form.description} onChange={(event) => updateForm('description', event.target.value)} placeholder="Optional operational context" /></label>
        <label className="geo-enabled-control"><input type="checkbox" checked={form.enabled} onChange={(event) => updateForm('enabled', event.target.checked)} /> Enabled for live monitoring</label>
        <button className="button-primary geo-save-button" type="submit" disabled={saving || apiAvailable !== true}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Create zone'}</button>
      </form>
      {feedback && <p className="geo-feedback" role="status">{feedback}</p>}
      <p className="panel-note">Coordinates use WGS84 latitude/longitude. Radius must be between 50 m and 100 km. The map is a coordinate plot, not a street map.</p>
    </section>}
    {inDemo && <section className="panel geo-demo-note"><strong>Demo zones are intentionally read-only.</strong><span>Choose Restricted zone entry, Safe zone exit, Multiple zone transitions or Normal journey from the demo controls. Reset returns the synthetic feed to its initial state; live zone configuration remains separate.</span></section>}
    <section className="panel geo-events-panel">
      <div className="geo-section-heading"><div><div className="eyebrow">BOUNDARY TRANSITIONS</div><h2>Geofence event feed <span className="count-pill">{shownEvents.length}</span></h2></div><span className={inDemo ? 'demo-chip' : liveMonitoring ? 'stream-chip' : 'simulated-chip'}>{inDemo ? 'SIMULATED EVENTS' : liveMonitoring ? 'LIVE EVENTS' : 'NO LIVE EVENTS'}</span></div>
      <div className="geo-filter-row"><label><span>Transition</span><select value={transitionFilter} onChange={(event) => setTransitionFilter(event.target.value as 'all' | GeofenceTransition)}><option value="all">All transitions</option><option value="entry">Entry</option><option value="exit">Exit</option></select></label><label><span>Zone</span><select value={zoneFilter} onChange={(event) => setZoneFilter(event.target.value)}><option value="all">All zones</option>{zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></label><label><span>Vehicle</span><input placeholder="Filter vehicle ID" value={vehicleFilter} onChange={(event) => setVehicleFilter(event.target.value)} /></label><label><span>Source</span><select value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value as 'all' | 'live' | 'demo')}><option value="all">All sources</option><option value="live">Live</option><option value="demo">Demo</option></select></label></div>
      {shownEvents.length > 0 ? <div className="geo-event-list">{shownEvents.map((event) => <button type="button" key={event.id} className="geo-event-row" onClick={() => { setSelectedZoneId(event.zoneId); setFocusSequence((value) => value + 1); const vehicle = vehicles.find((item) => item.id === event.vehicleId); if (vehicle) onSelectVehicle(vehicle) }}><span className={`transition-icon ${event.transition}`}>{event.transition === 'entry' ? '↘' : '↗'}</span><span className="geo-event-main"><strong>{event.vehicleId}</strong><span><b className={event.transition}>{event.transition}</b> · {event.zoneName}</span><small>{event.coordinates.lat.toFixed(5)}, {event.coordinates.lon.toFixed(5)}</small></span><span className="geo-event-meta"><i className={event.source === 'live' ? 'live-dot' : 'demo-dot'} />{event.source === 'live' ? 'Live Kafka' : 'Simulated'}<time>{new Date(event.timestamp).toLocaleString()}</time></span></button>)}</div> : <div className="geo-empty"><strong>{events.length ? 'No transitions match these filters' : 'No boundary transitions yet'}</strong><span>{inDemo ? 'Advance a geofence demo scenario to produce synthetic entry and exit alerts.' : liveMonitoring ? 'Events appear on an outside-to-inside or inside-to-outside transition. The first location establishes a baseline only.' : 'Live alerts are created only while accepted Kafka coordinates are being evaluated.'}</span></div>}
    </section>
  </div>
}
