import type { RiskEvent, RiskSeverity, Vehicle } from '../types/fleet'

export interface BackendStatus {
  status: 'ok'
  kafka: 'disabled' | 'connecting' | 'connected' | 'reconnecting' | 'configuration_error' | 'stopped'
  source: 'kafka' | 'no_stream'
  connected: boolean
  messagesProcessed: number
  lastMessageAt: string | null
  configured: boolean
  topic: string | null
  consumerGroup: string | null
  uptimeSeconds: number
}

export interface TelemetryActivity {
  timestamp: string
  messages: number
}

export interface AnalyticsSnapshot {
  activity: TelemetryActivity[]
  historyLimit: number
  persisted: false
  generatedAt: string
}

export interface VehicleHistorySnapshot {
  vehicleId: string
  points: { timestamp: string; speed: number; speedKph: number | null; rpm: number; fuelLevel: number }[]
  count: number
  persisted: false
}

export interface Snapshot<T> {
  count: number
  generatedAt: string
  vehicles?: T[]
  events?: T[]
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: { Accept: 'application/json' } })
  if (!response.ok) throw new Error(`PulseRoute API request failed (${response.status})`)
  return response.json() as Promise<T>
}

export function getBackendStatus(): Promise<BackendStatus> {
  return getJson<BackendStatus>('/api/status')
}

export function getApiHealth(): Promise<{ status: 'ok'; uptimeSeconds: number }> {
  return getJson('/health')
}

export function getAnalyticsSnapshot(): Promise<AnalyticsSnapshot> {
  return getJson('/api/analytics')
}

export function getVehicleHistory(vehicleId: string): Promise<VehicleHistorySnapshot> {
  const params = new URLSearchParams({ vehicleId })
  return getJson(`/api/history?${params.toString()}`)
}

export function getFleetSnapshot(options: { query?: string; severity?: RiskSeverity } = {}): Promise<Snapshot<Vehicle>> {
  const params = new URLSearchParams()
  if (options.query) params.set('q', options.query)
  if (options.severity) params.set('severity', options.severity)
  const suffix = params.size > 0 ? `?${params.toString()}` : ''
  return getJson<Snapshot<Vehicle>>(`/api/vehicles${suffix}`)
}

export function getRiskEventSnapshot(options: { severity?: 'warning' | 'critical' } = {}): Promise<Snapshot<RiskEvent>> {
  const params = new URLSearchParams()
  if (options.severity) params.set('severity', options.severity)
  const suffix = params.size > 0 ? `?${params.toString()}` : ''
  return getJson<Snapshot<RiskEvent>>(`/api/events${suffix}`)
}
