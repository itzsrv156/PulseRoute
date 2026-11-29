import { calculateRisk } from './risk.js'
import type { ActivityBucket, EventCategory, EventSeverity, RiskEvent, TelemetryHistoryPoint, TelemetryMessage, Vehicle } from './types.js'

const eventKey = (vehicleId: string, category: EventCategory) => `${vehicleId}:${category}`
const MAX_HISTORY_POINTS = 20_000
const MAX_VEHICLE_HISTORY = 120

export class FleetStore {
  private readonly vehicles = new Map<string, Vehicle>()
  private readonly activeEvents = new Map<string, RiskEvent>()
  private readonly history: TelemetryHistoryPoint[] = []

  upsert(message: TelemetryMessage): boolean {
    const previous = this.vehicles.get(message.vehicleId)
    const messageTime = Date.parse(message.timestamp)
    if (previous && messageTime < Date.parse(previous.timestamp)) return false

    const receivedAt = new Date().toISOString()
    this.history.push({ vehicleId: message.vehicleId, timestamp: message.timestamp, receivedAt, speed: message.speed, speedKph: message.speedKph, rpm: message.rpm, fuelLevel: message.fuelLevel })
    if (this.history.length > MAX_HISTORY_POINTS) this.history.splice(0, this.history.length - MAX_HISTORY_POINTS)

    const risk = calculateRisk({ ...message, temperatureC: null, harshBrakingCount: null, engineWarning: null })
    this.vehicles.set(message.vehicleId, {
      id: message.vehicleId,
      model: 'Telematics vehicle',
      locationName: 'Reported coordinates',
      coordinates: { lat: message.latitude, lng: message.longitude },
      telemetry: {
        speed: message.speed,
        speedKph: message.speedKph,
        speedUnit: message.speedUnit,
        rpm: message.rpm,
        fuelLevel: message.fuelLevel,
        temperatureC: null,
        harshBrakingCount: null,
        engineWarning: null,
      },
      lastReportedMinutesAgo: Math.max(0, Math.floor((Date.now() - messageTime) / 60_000)),
      riskScore: risk.score,
      severity: risk.severity,
      riskReasons: risk.reasons,
      timestamp: message.timestamp,
    })

    const active: { category: EventCategory; severity: EventSeverity; explanation: string; telemetryValue: string }[] = []
    if (message.speedKph !== null && message.speedKph > 80) {
      active.push({ category: 'Excessive speed', severity: risk.severity === 'critical' ? 'critical' : 'warning', explanation: 'Vehicle speed exceeded the configured urban threshold.', telemetryValue: `${message.speedKph} km/h` })
    }

    const activeCategories = new Set(active.map(({ category }) => category))
    for (const category of ['Temperature anomaly', 'Excessive speed', 'Harsh braking', 'Engine warning'] as const) {
      const key = eventKey(message.vehicleId, category)
      if (!activeCategories.has(category)) this.activeEvents.delete(key)
    }
    for (const event of active) {
      const key = eventKey(message.vehicleId, event.category)
      this.activeEvents.set(key, {
        id: key,
        vehicleId: message.vehicleId,
        severity: event.severity,
        category: event.category,
        timestamp: message.timestamp,
        minutesAgo: Math.max(0, Math.floor((Date.now() - messageTime) / 60_000)),
        explanation: event.explanation,
        telemetryValue: event.telemetryValue,
      })
    }
    return true
  }

  getVehicles(): Vehicle[] {
    const now = Date.now()
    return [...this.vehicles.values()]
      .map((vehicle) => ({ ...vehicle, lastReportedMinutesAgo: Math.max(0, Math.floor((now - Date.parse(vehicle.timestamp)) / 60_000)) }))
      .sort((a, b) => a.id.localeCompare(b.id))
  }

  getEvents(): RiskEvent[] {
    const now = Date.now()
    return [...this.activeEvents.values()]
      .map((event) => ({ ...event, minutesAgo: Math.max(0, Math.floor((now - Date.parse(event.timestamp)) / 60_000)) }))
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))
  }

  getVehicleHistory(vehicleId: string): TelemetryHistoryPoint[] {
    return this.history.filter((point) => point.vehicleId === vehicleId).slice(-MAX_VEHICLE_HISTORY)
  }

  getActivityHistory(now = Date.now(), bucketCount = 30): ActivityBucket[] {
    const bucketMs = 60_000
    const firstBucket = Math.floor(now / bucketMs) - bucketCount + 1
    const buckets = Array.from({ length: bucketCount }, (_, index) => ({ timestamp: new Date((firstBucket + index) * bucketMs).toISOString(), messages: 0 }))
    for (const point of this.history) {
      const bucket = Math.floor(Date.parse(point.receivedAt) / bucketMs) - firstBucket
      const current = buckets[bucket]
      if (current) current.messages += 1
    }
    return buckets
  }
}
