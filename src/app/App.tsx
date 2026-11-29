import { useEffect, useMemo, useRef, useState } from 'react'
import { getVehicleHistory } from '../api/fleet'
import { ActivityChart } from '../components/ActivityChart'
import { DemoControl } from '../components/DemoControl'
import { FleetMap } from '../components/FleetMap'
import { FleetTable } from '../components/FleetTable'
import { GeofencingPage } from '../components/GeofencingPage'
import { Icon } from '../components/Icon'
import { GeofenceActivityPanel } from '../components/GeofenceActivityPanel'
import { RiskEventList } from '../components/RiskEventList'
import { ThemeToggle } from '../components/ThemeToggle'
import { VehicleDetail } from '../components/VehicleDetail'
import { useFleetData } from '../hooks/useFleetData'
import type { RiskSeverity, Vehicle } from '../types/fleet'
import { isVehicleStale } from '../utils/freshness'
import { applyTheme, type PulseRouteTheme } from '../utils/theme'

 type Page = 'Overview' | 'Fleet' | 'Geofencing' | 'Risk Events' | 'Analytics' | 'Settings'
 type SeverityFilter = 'all' | RiskSeverity
 const navItems: { label: Page; icon: 'overview' | 'fleet' | 'alerts' | 'analytics' | 'settings' | 'map' }[] = [
  { label: 'Overview', icon: 'overview' }, { label: 'Fleet', icon: 'fleet' }, { label: 'Geofencing', icon: 'map' }, { label: 'Risk Events', icon: 'alerts' }, { label: 'Analytics', icon: 'analytics' }, { label: 'Settings', icon: 'settings' },
 ]
 const pageSlugs: Record<Page, string> = { Overview: 'overview', Fleet: 'fleet', Geofencing: 'geofencing', 'Risk Events': 'risk-events', Analytics: 'analytics', Settings: 'settings' }
 function pageFromLocation(): Page {
  const slug = window.location.hash.replace(/^#\/?/, '').toLowerCase()
  return navItems.find((item) => pageSlugs[item.label] === slug)?.label ?? 'Overview'
 }

 function useCurrentTime() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const timer = window.setInterval(() => setNow(new Date()), 30_000); return () => window.clearInterval(timer) }, [])
  return now
 }

 export default function App({ initialTheme }: { initialTheme: PulseRouteTheme }) {
  const fleet = useFleetData()
  const { source, connection, apiHealth, status, vehicles, riskEvents, activity, lastMessageAt } = fleet
  const [page, setPage] = useState<Page>(pageFromLocation)
  const [theme, setTheme] = useState<PulseRouteTheme>(initialTheme)
  const [search, setSearch] = useState('')
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(vehicles.find((vehicle) => vehicle.severity === 'critical' || vehicle.severity === 'warning')?.id ?? vehicles[0]?.id ?? null)
  const [selectedGeofenceId, setSelectedGeofenceId] = useState<string | null>(null)
  const [selectedHistory, setSelectedHistory] = useState<Vehicle['history']>([])
  const [historyVehicleId, setHistoryVehicleId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const now = useCurrentTime()
  const selectedVehicle = vehicles.find((vehicle) => vehicle.id === selectedId) ?? vehicles[0]
  const navigateTo = (nextPage: Page) => {
    const nextHash = `#/${pageSlugs[nextPage]}`
    if (window.location.hash !== nextHash) window.history.pushState({ page: nextPage }, '', nextHash)
    setPage(nextPage)
  }
  const toggleTheme = () => {
    const nextTheme = theme === 'midnight' ? 'daylight' : 'midnight'
    setTheme(nextTheme)
    applyTheme(nextTheme)
  }

  useEffect(() => {
    const syncPage = () => setPage(pageFromLocation())
    window.addEventListener('popstate', syncPage)
    window.addEventListener('hashchange', syncPage)
    return () => { window.removeEventListener('popstate', syncPage); window.removeEventListener('hashchange', syncPage) }
  }, [])

  useEffect(() => {
    const root = contentRef.current
    if (!root) return
    const targets = root.querySelectorAll<HTMLElement>('.content-heading, .connection-banner, .demo-banner, .metric-card, .map-panel, .events-panel, .detail-panel, .analytics-panel, .settings-card, .geo-monitor-state, .geo-map-panel, .geo-zones-panel, .geo-editor-panel, .geo-events-panel')
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || !('IntersectionObserver' in window)) {
      targets.forEach((target) => target.setAttribute('data-revealed', 'true'))
      return
    }
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          (entry.target as HTMLElement).setAttribute('data-revealed', 'true')
          observer.unobserve(entry.target)
        }
      }
    }, { rootMargin: '0px 0px -32px 0px', threshold: 0.04 })
    targets.forEach((target) => {
      if (target.getAttribute('data-revealed') !== 'true') {
        target.setAttribute('data-reveal', 'true')
        observer.observe(target)
      }
    })
    return () => observer.disconnect()
  }, [page, source])

  useEffect(() => {
    if (!vehicles.some((vehicle) => vehicle.id === selectedId)) setSelectedId(vehicles[0]?.id ?? null)
  }, [vehicles, selectedId])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchRef.current?.focus() }
      if (event.key === 'Escape' && document.activeElement === searchRef.current) { setSearch(''); searchRef.current?.blur() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (source === 'snapshot') return
    setSelectedHistory([])
    setHistoryVehicleId(null)
    if (source !== 'kafka' || !selectedId) return
    let disposed = false
    let pending = false
    const refresh = async () => {
      if (pending) return
      pending = true
      try {
        const result = await getVehicleHistory(selectedId)
        if (!disposed) { setSelectedHistory(result.points); setHistoryVehicleId(selectedId) }
      } catch { if (!disposed) setSelectedHistory([]) }
      finally { pending = false }
    }
    void refresh()
    const timer = window.setInterval(() => void refresh(), 5_000)
    return () => { disposed = true; window.clearInterval(timer) }
  }, [selectedId, source])

  const filteredVehicles = useMemo(() => vehicles.filter((vehicle) => {
    const matchesQuery = `${vehicle.id} ${vehicle.model} ${vehicle.locationName} ${vehicle.coordinates.lat} ${vehicle.coordinates.lng}`.toLowerCase().includes(search.toLowerCase().trim())
    return matchesQuery && (severityFilter === 'all' || vehicle.severity === severityFilter)
  }), [vehicles, search, severityFilter])
  const metrics = useMemo(() => ({
    total: vehicles.length,
    reporting: vehicles.filter((vehicle) => !isVehicleStale(vehicle)).length,
    stale: vehicles.filter((vehicle) => isVehicleStale(vehicle)).length,
    warning: vehicles.filter((vehicle) => vehicle.severity === 'warning').length,
    critical: vehicles.filter((vehicle) => vehicle.severity === 'critical').length,
    unassessed: vehicles.filter((vehicle) => vehicle.severity === 'unassessed').length,
    averageSpeed: (() => { const values = vehicles.map((vehicle) => vehicle.telemetry.speedKph).filter((value): value is number => value !== null); return values.length ? Math.round(values.reduce((total, value) => total + value, 0) / values.length) : null })(),
  }), [vehicles])
  const selectedForDetail = selectedVehicle ? { ...selectedVehicle, history: source === 'demo' ? selectedVehicle.history : (source === 'kafka' || source === 'snapshot') && historyVehicleId === selectedVehicle.id ? selectedHistory : undefined } : undefined
  const statusText = connection === 'connected' ? source === 'kafka' ? 'Kafka receiving' : 'Kafka connected · view isolated' : connection === 'connecting' || connection === 'reconnecting' ? connection === 'connecting' ? 'Kafka connecting' : 'Reconnecting to Kafka' : connection === 'configuration_error' ? 'Configuration required' : connection === 'unavailable' ? 'API unavailable' : 'Kafka disconnected'
  const sourceLabel = source === 'kafka' ? 'LIVE KAFKA' : source === 'snapshot' ? 'KAFKA SNAPSHOT' : source === 'demo' ? 'DEMO SCENARIO' : 'SIMULATED FALLBACK'
  const sourceClass = source === 'kafka' ? 'stream-chip' : source === 'snapshot' ? 'snapshot-chip' : 'simulated-chip'

  const selectVehicle = (vehicle: Vehicle) => setSelectedId(vehicle.id)
  const openVehicle = (vehicle: Vehicle) => { selectVehicle(vehicle); navigateTo('Fleet') }


  const renderMain = () => {
    if (page === 'Fleet') return <>
      <div className="page-toolbar"><label className="filter-control"><span>Risk assessment</span><select value={severityFilter} onChange={(event) => setSeverityFilter(event.target.value as SeverityFilter)}><option value="all">All states</option><option value="unassessed">Not assessed</option><option value="normal">Normal</option><option value="warning">Warning</option><option value="critical">Critical</option></select></label><span className={sourceClass}>{sourceLabel}</span></div>
      <FleetTable vehicles={filteredVehicles} selectedId={selectedVehicle?.id ?? null} onSelect={selectVehicle} dataSource={source} />
      <VehicleDetail vehicle={selectedForDetail} dataSource={source} />
    </>
    if (page === 'Geofencing') return <GeofencingPage dataSource={source} connection={connection} vehicles={source === 'simulation' ? [] : vehicles} selectedVehicle={source === 'simulation' ? undefined : selectedVehicle} onSelectVehicle={selectVehicle} demoZones={fleet.demoGeofenceZones} demoEvents={fleet.demoGeofenceEvents} configuredZones={fleet.geofences} configuredEvents={fleet.geofenceEvents} apiAvailable={fleet.geofenceApiAvailable} mutationEnabled={fleet.geofenceMutationEnabled} initialSelectedZoneId={selectedGeofenceId} refreshGeofences={fleet.refreshGeofences} />
    if (page === 'Risk Events') return <div className="events-page-layout"><RiskEventList events={riskEvents} vehicles={vehicles} dataSource={source} searchQuery={search} onSelectVehicle={openVehicle} /><VehicleDetail vehicle={selectedForDetail} dataSource={source} /></div>
    if (page === 'Analytics') {
      const severityCounts = (['unassessed', 'normal', 'warning', 'critical'] as const).map((severity) => ({ severity, count: vehicles.filter((vehicle) => vehicle.severity === severity).length }))
      const rpmBuckets = [
        { label: '< 1,000', count: vehicles.filter((vehicle) => vehicle.telemetry.rpm !== undefined && vehicle.telemetry.rpm < 1000).length },
        { label: '1,000–1,999', count: vehicles.filter((vehicle) => vehicle.telemetry.rpm !== undefined && vehicle.telemetry.rpm >= 1000 && vehicle.telemetry.rpm < 2000).length },
        { label: '2,000–2,999', count: vehicles.filter((vehicle) => vehicle.telemetry.rpm !== undefined && vehicle.telemetry.rpm >= 2000 && vehicle.telemetry.rpm < 3000).length },
        { label: '3,000+', count: vehicles.filter((vehicle) => vehicle.telemetry.rpm !== undefined && vehicle.telemetry.rpm >= 3000).length },
      ]
      return <div className="analytics-workspace">
        <div className="page-toolbar"><span className={sourceClass}>{sourceLabel}</span><span className="subtle-copy">Snapshot: {source === 'kafka' ? 'latest accepted state' : source === 'snapshot' ? 'last accepted state; stream may be disconnected' : source === 'demo' ? 'synthetic, advancing scenario' : 'local fallback'} · no persistence</span></div>
        <ActivityChart activity={activity} source={source} />
        <div className="analytics-grid">
          <section className="panel analytics-panel"><div className="eyebrow">RISK ASSESSMENT</div><h2>Fleet by assessment</h2>{severityCounts.map(({ severity, count }) => <div className="distribution-row" key={severity}><span className={`table-status ${severity}`}><i className={`legend-dot ${severity}-dot`} />{severity === 'unassessed' ? 'Not assessed' : severity}</span><div className="distribution-track"><i className={severity} style={{ width: `${vehicles.length ? count / vehicles.length * 100 : 0}%` }} /></div><strong>{count}</strong></div>)}</section>
          <section className="panel analytics-panel"><div className="eyebrow">CURRENT TELEMETRY</div><h2>Observed fleet snapshot</h2><div className="analytics-facts"><div><span>Average speed</span><strong>{metrics.averageSpeed ?? '—'} <small>{metrics.averageSpeed === null ? 'unit unverified' : 'km/h'}</small></strong></div><div><span>Reporting ≤ 5 min</span><strong>{metrics.reporting} <small>/ {metrics.total}</small></strong></div><div><span>Stale vehicles</span><strong>{metrics.stale}</strong></div><div><span>RPM values observed</span><strong>{vehicles.filter((vehicle) => vehicle.telemetry.rpm !== undefined).length} <small>/ {metrics.total}</small></strong></div></div><p className="panel-note">RPM uses the simulator's named rpm field. Speed statistics are omitted until speed units are verified.</p></section>
          <section className="panel analytics-panel"><div className="eyebrow">RPM DISTRIBUTION</div><h2>Latest reported engine RPM</h2>{rpmBuckets.map(({ label, count }) => <div className="distribution-row" key={label}><span className="rpm-label">{label}</span><div className="distribution-track"><i className="rpm-bar" style={{ width: `${vehicles.length ? count / vehicles.length * 100 : 0}%` }} /></div><strong>{count}</strong></div>)}<p className="panel-note">Based on current snapshots only; no RPM value is invented when absent.</p></section>
        </div>
      </div>
    }
    if (page === 'Settings') return <div className="settings-workspace">
      <div className="page-toolbar"><span className={sourceClass}>{sourceLabel}</span><span className="subtle-copy">Updated every 3 seconds while the app is open</span></div>
      <div className="settings-layout">
        <section className="panel settings-card"><div className="eyebrow">SERVICE HEALTH</div><h2>PulseRoute API</h2><div className="health-row"><i className={`health-indicator ${apiHealth}`} /><strong>{apiHealth === 'healthy' ? 'API responding' : apiHealth === 'checking' ? 'Checking API' : 'API unavailable'}</strong></div><p>Health checks verify the HTTP process. Kafka connectivity is reported separately and does not determine API liveness.</p><div className="settings-state"><span className={`status-square ${connection === 'connected' ? '' : 'status-simulated'}`} />{statusText}</div><p className="panel-note">Backend uptime: {status?.uptimeSeconds ? `${Math.floor(status.uptimeSeconds / 60)}m` : '—'} · {status?.messagesProcessed ?? 0} accepted messages this process session. View: {sourceLabel.toLowerCase()}.</p></section>
        <section className="panel settings-card"><div className="eyebrow">STREAM CONFIGURATION</div><h2>Condense Kafka consumer</h2><dl className="config-list"><div><dt>Topic</dt><dd>{status?.topic ?? 'Not configured'}</dd></div><div><dt>Consumer group</dt><dd>{status?.consumerGroup ?? 'Not configured'}</dd></div><div><dt>Last accepted message</dt><dd>{lastMessageAt ? new Date(lastMessageAt).toLocaleString() : '—'}</dd></div><div><dt>Consumer state</dt><dd>{connection}</dd></div></dl><p className="panel-note">No credentials or broker addresses are exposed to this page. Stream connectivity is confirmed only after the consumer joins its group.</p></section>
        <section className="panel settings-card"><div className="eyebrow">OBSERVED SCHEMA</div><h2>Fields and limitations</h2><p><strong>Observed:</strong> vehicleId, timestamp, location.lat/lon, speed, rpm and fuelLevel.</p><p><strong>Unverified:</strong> speed unit and fuelLevel unit. Temperature, harsh braking and engine warning were not observed in the verified stream payload.</p><p className="panel-note">Speed thresholds are not applied to Kafka records until the unit is confirmed. Missing fields remain unavailable, not zero.</p></section>
        <section className="panel settings-card"><div className="eyebrow">RISK MODEL</div><h2>Explainable assessments</h2><p>Risk status is based only on verified signals usable by the configured risk model. When no risk input is assessable, a vehicle is marked Not assessed.</p><p className="panel-note">Demo thresholds are synthetic and isolated from live stream metrics. In-memory history resets when the backend restarts.</p></section>
      </div>
    </div>
    return <>
      <section className="command-signal-bar" aria-label="Current fleet signal summary">
        <div className="command-signal-source"><span className={`simulation-dot ${source === 'kafka' ? 'live-dot' : ''}`} /><span>{sourceLabel}</span><small>{source === 'kafka' ? 'accepted stream state' : source === 'snapshot' ? 'last accepted state' : source === 'demo' ? 'synthetic scenario' : 'local sample fleet'}</small></div>
        <div className="command-signal-item"><strong>{metrics.total}</strong><span>vehicles in view</span></div>
        <div className="command-signal-item"><strong className="signal-good">{metrics.reporting}</strong><span>reporting recently</span></div>
        <div className="command-signal-item"><strong className="signal-warning">{metrics.warning + metrics.critical}</strong><span>elevated assessments</span></div>
        <div className="command-signal-item"><strong className="signal-muted">{metrics.unassessed}</strong><span>not assessed</span></div>
      </section>
      <div className="overview-layout">
        <div className="overview-map-column"><FleetMap vehicles={filteredVehicles} selectedId={selectedVehicle?.id ?? null} onSelect={selectVehicle} dataSource={source} zones={source === 'simulation' ? [] : fleet.geofences} selectedZoneId={selectedGeofenceId} onSelectZone={(zone) => { setSelectedGeofenceId(zone.id); navigateTo('Geofencing') }} /><VehicleDetail vehicle={selectedForDetail} dataSource={source} /></div>
        <RiskEventList events={riskEvents} vehicles={vehicles} dataSource={source} searchQuery={search} onSelectVehicle={openVehicle} compact />
      </div>
      <div className="overview-insight-grid">
        <ActivityChart activity={activity} source={source} />
        <GeofenceActivityPanel events={source === 'demo' ? fleet.demoGeofenceEvents : source === 'kafka' ? fleet.geofenceEvents : []} zones={source === 'demo' ? fleet.demoGeofenceZones : source === 'kafka' || source === 'snapshot' ? fleet.geofences : []} source={source} onOpen={() => navigateTo('Geofencing')} />
      </div>
    </>
  }

  return <div className="app-shell" data-theme={theme}>
    <aside className="sidebar">
      <a href="#/overview" className="brand" onClick={(event) => { event.preventDefault(); navigateTo('Overview') }} aria-label="PulseRoute command center"><span className="brand-mark"><i /><i /><i /></span><span className="brand-name">pulse<span>route</span><small>FLEET INTELLIGENCE</small></span></a>
      <div className="workspace-switcher"><span className="workspace-avatar">V</span><span><strong>Velocity Labs</strong><small>Configure 2026</small></span><span className="switch-chevron">⌄</span></div>
      <div className="nav-label">WORKSPACE</div>
      <nav className="primary-nav" aria-label="Primary navigation">{navItems.map((item) => <button key={item.label} type="button" className={`nav-item ${page === item.label ? 'nav-active' : ''}`} onClick={() => navigateTo(item.label)} aria-label={item.label} title={item.label} aria-current={page === item.label ? 'page' : undefined}><Icon name={item.icon} /><span>{item.label}</span>{item.label === 'Risk Events' && riskEvents.length > 0 && <b>{riskEvents.length}</b>}</button>)}</nav>
      <div className="sidebar-spacer" />
      <div className={`sidebar-simulation ${source === 'kafka' ? 'sidebar-live' : ''}`}><span className={`simulation-dot ${source === 'kafka' ? 'live-dot' : ''}`} /><div><strong>{sourceLabel}</strong><small>{statusText}</small></div></div>
      <div className="sidebar-team"><span className="team-avatar">VL</span><span><strong>Velocity Labs</strong><small>Configure 2026</small></span></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="breadcrumb"><span>Fleet intelligence</span><Icon name="chevron" /><strong>{page}</strong></div><div className="topbar-right"><div className="workspace-status"><span className={`status-dot ${connection === 'connected' ? 'status-live' : ''}`} /><span>{statusText}</span></div><span className="topbar-divider" /><span className={`source-badge ${sourceClass}`}><i />{sourceLabel}</span><ThemeToggle theme={theme} onToggle={toggleTheme} /><DemoControl active={fleet.source === 'demo'} scenario={fleet.demoScenario} running={fleet.demoRunning} onEnter={() => fleet.setDemoActive(true)} onExit={() => fleet.setDemoActive(false)} onScenario={fleet.setDemoScenario} onRunning={fleet.setDemoRunning} onReset={fleet.resetDemo} /><span className="clock-display">{now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}</span></div></header>
      <div className="content-area" ref={contentRef}>
        <div className="content-heading"><div><div className="eyebrow">VELOCITY LABS <span className="eyebrow-separator">/</span> {now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</div><h1>{page === 'Overview' ? 'Command center' : page}</h1><p>{page === 'Overview' ? 'A clear view of fleet activity, freshness and operational risk.' : page === 'Fleet' ? 'Find vehicles, review current telemetry and investigate reporting status.' : page === 'Geofencing' ? 'Configure circular boundaries and inspect verified vehicle transitions.' : page === 'Risk Events' ? 'Review explainable conditions and open the affected vehicle.' : page === 'Analytics' ? 'Explore current fleet measurements and bounded session activity.' : 'Review API health, stream state and the verified telemetry contract.'}</p></div><label className="search-box"><Icon name="search" /><input ref={searchRef} aria-label="Search vehicles and events" placeholder="Search fleet and events" value={search} onChange={(event) => setSearch(event.target.value)} /><kbd>⌘ K</kbd></label></div>
        {!fleet.demoActive && apiHealth === 'unavailable' && <div className="connection-banner"><span className="health-indicator unavailable" /><span><strong>Backend is unavailable.</strong> {source === 'snapshot' ? 'Showing the last known Kafka snapshot, which may be stale.' : 'Showing the labelled local fallback; it is not live Condense data.'}</span><button type="button" onClick={() => navigateTo('Settings')}>View status</button></div>}
        {fleet.demoActive && <div className="demo-banner"><strong>Demo scenario active</strong><span>Synthetic telemetry and events are isolated from the Kafka snapshot. Use the controls above to change, pause or exit.</span></div>}
        {renderMain()}
        <footer className="content-footer"><span>PulseRoute <i>·</i> Velocity Labs</span><span><span className={`simulation-dot ${source === 'kafka' ? 'live-dot' : ''}`} />{sourceLabel} · {vehicles.length} vehicles · {source === 'kafka' || source === 'snapshot' ? `last accepted ${lastMessageAt ? new Date(lastMessageAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '—'}` : source === 'demo' ? 'synthetic scenario · not connected to Condense' : 'local simulated fallback'}</span></footer>
      </div>
    </main>
  </div>
 }
