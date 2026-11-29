import { useEffect, useMemo, useState } from 'react'
import { getAnalyticsSnapshot, getApiHealth, getBackendStatus, getFleetSnapshot, getGeofenceEvents, getGeofences, getRiskEventSnapshot, type AnalyticsSnapshot, type BackendStatus } from '../api/fleet'
import { createDemoSnapshot, type DemoScenarioId } from '../data/demo'
import { riskEvents as simulatedEvents, vehicles as simulatedVehicles } from '../data/simulation'
import type { RiskEvent, Vehicle } from '../types/fleet'
import type { GeofenceEvent, GeofenceZone } from '../types/geofence'

export type FleetDataSource = 'simulation' | 'kafka' | 'snapshot' | 'demo'
export type BackendConnectionState = BackendStatus['kafka'] | 'unavailable'
export type ApiHealthState = 'checking' | 'healthy' | 'unavailable'

export function useFleetData() {
  const [liveSource, setLiveSource] = useState<Exclude<FleetDataSource, 'demo'>>('simulation')
  const [demoActive, setDemoActive] = useState(false)
  const [demoScenario, setDemoScenario] = useState<DemoScenarioId>('multi-risk')
  const [demoRunning, setDemoRunning] = useState(true)
  const [demoFrame, setDemoFrame] = useState(0)
  const [connection, setConnection] = useState<BackendConnectionState>('disabled')
  const [apiHealth, setApiHealth] = useState<ApiHealthState>('checking')
  const [status, setStatus] = useState<BackendStatus | null>(null)
  const [liveVehicles, setLiveVehicles] = useState<Vehicle[]>(simulatedVehicles)
  const [liveRiskEvents, setLiveRiskEvents] = useState<RiskEvent[]>(simulatedEvents)
  const [analytics, setAnalytics] = useState<AnalyticsSnapshot | null>(null)
  const [lastMessageAt, setLastMessageAt] = useState<string | null>(null)
  const [liveGeofences, setLiveGeofences] = useState<GeofenceZone[]>([])
  const [liveGeofenceEvents, setLiveGeofenceEvents] = useState<GeofenceEvent[]>([])
  const [geofenceApiAvailable, setGeofenceApiAvailable] = useState<boolean | null>(null)
  const [geofenceMutationEnabled, setGeofenceMutationEnabled] = useState(false)

  const refreshGeofences = async () => {
    try {
      const [zoneSnapshot, eventSnapshot] = await Promise.all([getGeofences(), getGeofenceEvents()])
      setLiveGeofences(zoneSnapshot.zones)
      setLiveGeofenceEvents(eventSnapshot.events)
      setGeofenceMutationEnabled(zoneSnapshot.mutationEnabled)
      setGeofenceApiAvailable(true)
      return true
    } catch {
      setGeofenceApiAvailable(false)
      setGeofenceMutationEnabled(false)
      return false
    }
  }

  useEffect(() => {
    if (!demoRunning || !demoActive) return
    const timer = window.setInterval(() => setDemoFrame((frame) => frame + 1), 2_500)
    return () => window.clearInterval(timer)
  }, [demoActive, demoRunning])

  useEffect(() => {
    let disposed = false
    let refreshing = false
    let hasKafkaSnapshot = false
    const refresh = async () => {
      if (refreshing) return
      refreshing = true
      try {
        void refreshGeofences()
        const [health, backendStatus] = await Promise.all([getApiHealth(), getBackendStatus()])
        if (disposed) return
        setApiHealth(health.status === 'ok' ? 'healthy' : 'unavailable')
        setStatus(backendStatus)
        setConnection(backendStatus.kafka)
        setLastMessageAt(backendStatus.lastMessageAt)

        if (backendStatus.connected && backendStatus.messagesProcessed > 0) {
          const [vehicleSnapshot, eventSnapshot, analyticsSnapshot] = await Promise.all([getFleetSnapshot(), getRiskEventSnapshot(), getAnalyticsSnapshot()])
          if (disposed) return
          setLiveVehicles(vehicleSnapshot.vehicles ?? [])
          setLiveRiskEvents(eventSnapshot.events ?? [])
          setAnalytics(analyticsSnapshot)
          setLiveSource('kafka')
          hasKafkaSnapshot = true
        } else if (!hasKafkaSnapshot || (backendStatus.connected && backendStatus.messagesProcessed === 0)) {
          setLiveVehicles(simulatedVehicles)
          setLiveRiskEvents(simulatedEvents)
          setAnalytics(null)
          setLiveSource('simulation')
        }
      } catch {
        if (disposed) return
        setApiHealth('unavailable')
        setConnection('unavailable')
        if (!hasKafkaSnapshot) {
          setLastMessageAt(null)
          setLiveVehicles(simulatedVehicles)
          setLiveRiskEvents(simulatedEvents)
          setAnalytics(null)
          setLiveSource('simulation')
        }
      } finally {
        refreshing = false
      }
    }

    void refresh()
    const interval = window.setInterval(() => void refresh(), 3_000)
    return () => {
      disposed = true
      window.clearInterval(interval)
    }
  }, [])

  const demoSnapshot = useMemo(() => createDemoSnapshot(demoScenario, demoFrame), [demoScenario, demoFrame])
  const source: FleetDataSource = demoActive ? 'demo' : liveSource === 'kafka' && connection !== 'connected' ? 'snapshot' : liveSource
  return {
    source,
    demoActive,
    connection,
    apiHealth,
    status,
    vehicles: demoActive ? demoSnapshot.vehicles : liveVehicles,
    riskEvents: demoActive ? demoSnapshot.events : liveRiskEvents,
    activity: demoActive ? demoSnapshot.activity : analytics?.activity ?? [],
    activityIsSimulated: demoActive,
    lastMessageAt,
    demoScenario,
    demoRunning,
    demoFrame,
    demoGeofenceZones: demoSnapshot.geofenceZones,
    demoGeofenceEvents: demoSnapshot.geofenceEvents,
    geofences: demoActive ? demoSnapshot.geofenceZones : liveGeofences,
    geofenceEvents: demoActive ? demoSnapshot.geofenceEvents : liveGeofenceEvents,
    geofenceApiAvailable,
    geofenceMutationEnabled,
    refreshGeofences,
    setDemoActive,
    setDemoScenario: (scenario: DemoScenarioId) => { setDemoScenario(scenario); setDemoFrame(0) },
    setDemoRunning,
    resetDemo: () => setDemoFrame(0),
  }
}
