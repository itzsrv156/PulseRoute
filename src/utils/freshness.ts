import type { Vehicle } from '../types/fleet'

const FRESHNESS_LIMIT_MS = 5 * 60_000

export function isVehicleStale(vehicle: Vehicle, now = Date.now()): boolean {
  if (vehicle.timestamp) {
    const reportedAt = Date.parse(vehicle.timestamp)
    if (Number.isFinite(reportedAt)) return now - reportedAt > FRESHNESS_LIMIT_MS
  }
  return vehicle.lastReportedMinutesAgo > 5
}
