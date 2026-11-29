import assert from 'node:assert/strict'
import test from 'node:test'
import { parseTelemetryMessage } from './telemetry-parser.js'
import { calculateRisk } from './risk.js'
import { FleetStore } from './fleet-store.js'

const telemetry = (timestamp: string, speedKph: number | null = null) => ({
  vehicleId: 'unit-test-vehicle', timestamp, latitude: 12.97, longitude: 77.59,
  speed: 42, speedKph, speedUnit: speedKph === null ? null : 'km/h' as const,
  rpm: 1500, fuelLevel: 50,
})

test('parser maps verified coordinates and preserves unverified raw units', () => {
  const parsed = parseTelemetryMessage(JSON.stringify({
    vehicleId: 'bus-01', timestamp: '2026-11-29T08:00:00.000Z',
    location: { lat: 12.97, lon: 77.59 }, speed: 42, rpm: 1500, fuelLevel: 51,
  }))
  assert.equal(parsed.latitude, 12.97)
  assert.equal(parsed.longitude, 77.59)
  assert.equal(parsed.speed, 42)
  assert.equal(parsed.speedKph, null)
  assert.equal(parsed.speedUnit, null)
})

test('risk remains unassessed without a verified scoring signal', () => {
  const result = calculateRisk({ speedKph: null, temperatureC: null, harshBrakingCount: null, engineWarning: null })
  assert.equal(result.score, null)
  assert.equal(result.severity, 'unassessed')
  assert.deepEqual(result.reasons, [])
})

test('verified speed creates an explainable warning assessment', () => {
  const result = calculateRisk({ speedKph: 86, temperatureC: null, harshBrakingCount: null, engineWarning: null })
  assert.equal(result.score, 35)
  assert.equal(result.severity, 'warning')
  assert.match(result.reasons[0] ?? '', /86 km\/h/)
})

test('fleet store rejects older records and bounds vehicle history responses', () => {
  const store = new FleetStore()
  const latestTime = new Date().toISOString()
  const oldTime = new Date(Date.now() - 120_000).toISOString()
  assert.equal(store.upsert(telemetry(latestTime)), true)
  assert.equal(store.upsert(telemetry(oldTime)), false)
  assert.equal(store.getVehicles().length, 1)
  assert.equal(store.getVehicleHistory('unit-test-vehicle').length, 1)
  assert.equal(store.getActivityHistory(Date.now() + 60_000).reduce((total, bucket) => total + bucket.messages, 0), 1)
})
