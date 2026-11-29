import { randomUUID } from 'node:crypto'
import type { TelemetryMessage } from './types.js'

export type GeofenceType = 'restricted' | 'safe' | 'operational' | 'destination'
export type GeofenceTransition = 'entry' | 'exit'

export interface GeofenceZone {
  id: string
  name: string
  type: GeofenceType
  center: { lat: number; lon: number }
  radiusMeters: number
  enabled: boolean
  description: string
  createdAt: string
  updatedAt: string
}

export interface GeofenceEvent {
  id: string
  vehicleId: string
  zoneId: string
  zoneName: string
  transition: GeofenceTransition
  timestamp: string
  coordinates: { lat: number; lon: number }
  source: 'live' | 'demo'
}

export interface GeofenceInput {
  name: string
  type: GeofenceType
  center: { lat: number; lon: number }
  radiusMeters: number
  enabled: boolean
  description: string
}

const EARTH_RADIUS_METERS = 6_371_000
const MAX_EVENTS = 1_000

export function isValidCoordinate(lat: number, lon: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
}

export function haversineMeters(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const radians = (degrees: number) => degrees * Math.PI / 180
  const dLat = radians(b.lat - a.lat)
  const dLon = radians(b.lon - a.lon)
  const lat1 = radians(a.lat)
  const lat2 = radians(b.lat)
  const haversine = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(1, haversine)))
}

export function isInsideGeofence(zone: Pick<GeofenceZone, 'center' | 'radiusMeters' | 'enabled'>, coordinates: { lat: number; lon: number }): boolean {
  return zone.enabled && isValidCoordinate(coordinates.lat, coordinates.lon)
    && haversineMeters(coordinates, zone.center) <= zone.radiusMeters
}

export function validateGeofenceInput(input: unknown): GeofenceInput | null {
  if (!input || typeof input !== 'object') return null
  const value = input as Record<string, unknown>
  const center = value.center as Record<string, unknown> | null
  const supportedTypes: GeofenceType[] = ['restricted', 'safe', 'operational', 'destination']
  if (typeof value.name !== 'string' || value.name.trim().length < 2 || value.name.trim().length > 80) return null
  if (typeof value.type !== 'string' || !supportedTypes.includes(value.type as GeofenceType)) return null
  if (!center || typeof center !== 'object' || typeof center.lat !== 'number' || typeof center.lon !== 'number' || !isValidCoordinate(center.lat, center.lon)) return null
  if (typeof value.radiusMeters !== 'number' || !Number.isFinite(value.radiusMeters) || value.radiusMeters < 50 || value.radiusMeters > 100_000) return null
  if (typeof value.enabled !== 'boolean') return null
  if (typeof value.description !== 'string' || value.description.length > 500) return null
  return {
    name: value.name.trim(),
    type: value.type as GeofenceType,
    center: { lat: center.lat, lon: center.lon },
    radiusMeters: value.radiusMeters,
    enabled: value.enabled,
    description: value.description.trim(),
  }
}

export class GeofenceService {
  private readonly zones = new Map<string, GeofenceZone>()
  private readonly vehicleStates = new Map<string, boolean>()
  private readonly lastTelemetry = new Map<string, string>()
  private readonly events: GeofenceEvent[] = []

  getZones(): GeofenceZone[] {
    return [...this.zones.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  create(input: GeofenceInput): GeofenceZone {
    const now = new Date().toISOString()
    const zone = { ...input, id: randomUUID(), center: { ...input.center }, createdAt: now, updatedAt: now }
    this.zones.set(zone.id, zone)
    return zone
  }

  update(id: string, input: GeofenceInput): GeofenceZone | undefined {
    const existing = this.zones.get(id)
    if (!existing) return undefined
    const zone = { ...input, id, center: { ...input.center }, createdAt: existing.createdAt, updatedAt: new Date().toISOString() }
    this.zones.set(id, zone)
    this.clearZoneState(id)
    return zone
  }

  delete(id: string): boolean {
    if (!this.zones.delete(id)) return false
    this.clearZoneState(id)
    return true
  }

  getEvents(filters: { transition?: GeofenceTransition; zoneId?: string; vehicleId?: string } = {}): GeofenceEvent[] {
    return this.events.filter((event) => (!filters.transition || event.transition === filters.transition)
      && (!filters.zoneId || event.zoneId === filters.zoneId)
      && (!filters.vehicleId || event.vehicleId.toLowerCase().includes(filters.vehicleId.toLowerCase())))
  }

  processLive(message: TelemetryMessage): GeofenceEvent[] {
    if (!isValidCoordinate(message.latitude, message.longitude) || !Number.isFinite(Date.parse(message.timestamp))) return []
    const events: GeofenceEvent[] = []
    for (const zone of this.zones.values()) {
      const key = `${message.vehicleId}\u0000${zone.id}`
      const previousTimestamp = this.lastTelemetry.get(key)
      if (previousTimestamp === message.timestamp) continue
      if (previousTimestamp && Date.parse(message.timestamp) < Date.parse(previousTimestamp)) continue
      this.lastTelemetry.set(key, message.timestamp)

      if (!zone.enabled) {
        this.vehicleStates.delete(key)
        continue
      }
      const inside = isInsideGeofence(zone, { lat: message.latitude, lon: message.longitude })
      const previousInside = this.vehicleStates.get(key)
      this.vehicleStates.set(key, inside)
      // The first observation establishes a baseline and does not imply a transition.
      if (previousInside === undefined || previousInside === inside) continue
      events.push({
        id: randomUUID(), vehicleId: message.vehicleId, zoneId: zone.id, zoneName: zone.name,
        transition: inside ? 'entry' : 'exit', timestamp: message.timestamp,
        coordinates: { lat: message.latitude, lon: message.longitude }, source: 'live',
      })
    }
    if (events.length) {
      this.events.unshift(...events)
      if (this.events.length > MAX_EVENTS) this.events.length = MAX_EVENTS
    }
    return events
  }

  private clearZoneState(zoneId: string): void {
    for (const key of this.vehicleStates.keys()) if (key.endsWith(`\u0000${zoneId}`)) this.vehicleStates.delete(key)
    for (const key of this.lastTelemetry.keys()) if (key.endsWith(`\u0000${zoneId}`)) this.lastTelemetry.delete(key)
  }
}
