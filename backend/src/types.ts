export type RiskSeverity = 'unassessed' | 'normal' | 'warning' | 'critical'
export type EventSeverity = 'warning' | 'critical'
export type EventCategory = 'Temperature anomaly' | 'Excessive speed' | 'Harsh braking' | 'Engine warning'

/** Application's normalized telemetry contract. It is not asserted to be the simulator's wire schema. */
export interface TelemetryMessage {
  vehicleId: string
  timestamp: string
  latitude: number
  longitude: number
  speed: number
  speedKph: number | null
  speedUnit: 'km/h' | 'mph' | 'm/s' | null
  rpm: number
  fuelLevel: number
}

export interface Vehicle {
  id: string
  model: string
  locationName: string
  coordinates: { lat: number; lng: number }
  telemetry: {
    speed: number
    speedKph: number | null
    speedUnit: 'km/h' | 'mph' | 'm/s' | null
    rpm: number
    fuelLevel: number
    temperatureC: null
    harshBrakingCount: null
    engineWarning: null
  }
  lastReportedMinutesAgo: number
  riskScore: number | null
  severity: RiskSeverity
  riskReasons: string[]
  timestamp: string
}

export interface RiskEvent {
  id: string
  vehicleId: string
  severity: EventSeverity
  category: EventCategory
  timestamp: string
  minutesAgo: number
  explanation: string
  telemetryValue: string
}

export interface ApiStatus {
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

export interface TelemetryHistoryPoint {
  vehicleId: string
  timestamp: string
  receivedAt: string
  speed: number
  speedKph: number | null
  rpm: number
  fuelLevel: number
}

export interface ActivityBucket {
  timestamp: string
  messages: number
}
