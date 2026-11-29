import type { TelemetryMessage } from './types.js'

export type SpeedUnit = 'kmh' | 'mph' | 'mps'

export class TelemetryValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TelemetryValidationError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function parseTimestamp(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const milliseconds = Math.abs(value) < 100_000_000_000 ? value * 1000 : value
    const date = new Date(milliseconds)
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  if (typeof value === 'string') {
    const numeric = Number(value)
    if (value.trim() !== '' && Number.isFinite(numeric)) return parseTimestamp(numeric)
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  return null
}

function convertToKph(speed: number, unit: SpeedUnit | undefined): number | null {
  if (unit === 'kmh') return speed
  if (unit === 'mph') return speed * 1.609344
  if (unit === 'mps') return speed * 3.6
  return null
}

/** Maps the observed Condense simulator fields to PulseRoute's model. Speed units remain unknown unless explicitly configured. */
export function parseTelemetryMessage(raw: Buffer | string, speedUnit?: SpeedUnit): TelemetryMessage {
  let decoded: unknown
  try {
    decoded = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8')) as unknown
  } catch {
    throw new TelemetryValidationError('message is not valid JSON')
  }

  if (!isRecord(decoded)) throw new TelemetryValidationError('message must be a JSON object')
  const location = decoded.location
  if (typeof decoded.vehicleId !== 'string' || decoded.vehicleId.trim().length === 0 || decoded.vehicleId.length > 120) {
    throw new TelemetryValidationError('vehicleId must be a non-empty string of at most 120 characters')
  }
  const timestamp = parseTimestamp(decoded.timestamp)
  if (!timestamp) throw new TelemetryValidationError('timestamp must be a valid date string or epoch value')
  if (!isRecord(location) || !finiteNumber(location.lat) || location.lat < -90 || location.lat > 90) {
    throw new TelemetryValidationError('location.lat must be a number between -90 and 90')
  }
  if (!finiteNumber(location.lon) || location.lon < -180 || location.lon > 180) {
    throw new TelemetryValidationError('location.lon must be a number between -180 and 180')
  }
  if (!finiteNumber(decoded.speed) || decoded.speed < 0) {
    throw new TelemetryValidationError('speed must be a non-negative finite number')
  }
  if (!finiteNumber(decoded.rpm) || decoded.rpm < 0) {
    throw new TelemetryValidationError('rpm must be a non-negative finite number')
  }
  if (!finiteNumber(decoded.fuelLevel) || decoded.fuelLevel < 0) {
    throw new TelemetryValidationError('fuelLevel must be a non-negative finite number')
  }

  return {
    vehicleId: decoded.vehicleId.trim(),
    timestamp,
    latitude: location.lat,
    longitude: location.lon,
    speed: decoded.speed,
    speedKph: convertToKph(decoded.speed, speedUnit),
    speedUnit: speedUnit === 'kmh' ? 'km/h' : speedUnit === 'mph' ? 'mph' : speedUnit === 'mps' ? 'm/s' : null,
    rpm: decoded.rpm,
    fuelLevel: decoded.fuelLevel,
  }
}
