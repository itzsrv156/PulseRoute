export type RiskSeverity = 'unassessed' | 'normal' | 'warning' | 'critical'
export type EventCategory = 'Temperature anomaly' | 'Excessive speed' | 'Harsh braking' | 'Engine warning' | 'Low fuel' | 'Rapid acceleration'

export interface Coordinates {
  lat: number
  lng: number
}

export interface VehicleTelemetry {
  speedKph: number | null
  speed?: number
  speedUnit?: 'km/h' | 'mph' | 'm/s' | null
  rpm?: number
  fuelLevel?: number
  fuelLevelUnit?: '%'
  accelerationMps2?: number
  temperatureC: number | null
  harshBrakingCount: number | null
  engineWarning: boolean | null
}

export interface Vehicle {
  id: string
  model: string
  locationName: string
  coordinates: Coordinates
  telemetry: VehicleTelemetry
  lastReportedMinutesAgo: number
  riskScore: number | null
  severity: RiskSeverity
  riskReasons: string[]
  timestamp?: string
  history?: { timestamp: string; speed: number; speedKph: number | null; rpm: number; fuelLevel: number }[]
}

export interface RiskEvent {
  id: string
  vehicleId: string
  severity: 'warning' | 'critical'
  category: EventCategory
  minutesAgo: number
  explanation: string
  telemetryValue: string
}
