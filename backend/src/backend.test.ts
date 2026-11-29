import assert from 'node:assert/strict'
import test from 'node:test'
import { parseTelemetryMessage } from './telemetry-parser.js'
import { calculateRisk } from './risk.js'
import { FleetStore } from './fleet-store.js'
import { GeofenceService, haversineMeters, isInsideGeofence } from './geofence.js'
import { KafkaIngestor } from './kafka-consumer.js'
import { createHttpServer } from './http-server.js'
import { loadConfig } from './config.js'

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

const zoneInput = {
  name: 'Test zone', type: 'operational' as const, center: { lat: 0, lon: 0 }, radiusMeters: 200,
  enabled: true, description: '',
}
const locationMessage = (timestamp: string, latitude: number, longitude: number) => ({ ...telemetry(timestamp), latitude, longitude })

test('Haversine distance measures geographic metres', () => {
  const distance = haversineMeters({ lat: 0, lon: 0 }, { lat: 0, lon: 0.001 })
  assert.ok(distance > 110 && distance < 112)
})

test('circular classification includes the boundary and rejects invalid coordinates', () => {
  const zone = { center: { lat: 0, lon: 0 }, radiusMeters: 200, enabled: true }
  assert.equal(isInsideGeofence(zone, { lat: 0, lon: 0.001 }), true)
  assert.equal(isInsideGeofence(zone, { lat: 0, lon: 0.003 }), false)
  assert.equal(isInsideGeofence(zone, { lat: 95, lon: 0 }), false)
})

test('first location establishes baseline without a misleading entry event', () => {
  const service = new GeofenceService()
  service.create(zoneInput)
  assert.deepEqual(service.processLive(locationMessage('2026-11-29T08:00:00.000Z', 0, 0)), [])
  assert.deepEqual(service.getEvents(), [])
})

test('outside-to-inside and inside-to-outside transitions emit one live event each', () => {
  const service = new GeofenceService()
  const zone = service.create(zoneInput)
  service.processLive(locationMessage('2026-11-29T08:00:00.000Z', 0, 0.01))
  const entry = service.processLive(locationMessage('2026-11-29T08:01:00.000Z', 0, 0))
  const exit = service.processLive(locationMessage('2026-11-29T08:02:00.000Z', 0, 0.01))
  assert.equal(entry[0]?.transition, 'entry')
  assert.equal(entry[0]?.zoneId, zone.id)
  assert.equal(entry[0]?.source, 'live')
  assert.equal(exit[0]?.transition, 'exit')
  assert.equal(service.getEvents().length, 2)
})

test('stationary and repeated telemetry does not repeat boundary alerts', () => {
  const service = new GeofenceService()
  service.create(zoneInput)
  service.processLive(locationMessage('2026-11-29T08:00:00.000Z', 0, 0.01))
  assert.equal(service.processLive(locationMessage('2026-11-29T08:01:00.000Z', 0, 0))[0]?.transition, 'entry')
  assert.deepEqual(service.processLive(locationMessage('2026-11-29T08:01:00.000Z', 0, 0)), [])
  assert.deepEqual(service.processLive(locationMessage('2026-11-29T08:02:00.000Z', 0, 0)), [])
  assert.equal(service.getEvents().length, 1)
})

test('invalid coordinates are ignored safely', () => {
  const service = new GeofenceService()
  service.create(zoneInput)
  assert.deepEqual(service.processLive(locationMessage('2026-11-29T08:00:00.000Z', Number.NaN, 0)), [])
  assert.deepEqual(service.processLive(locationMessage('invalid', 0, 0)), [])
  assert.deepEqual(service.getEvents(), [])
})

test('geofence HTTP API supports validated in-memory CRUD and event retrieval', async () => {
  const geofences = new GeofenceService()
  const api = createHttpServer({
    port: 0, host: '127.0.0.1', corsOrigin: 'http://localhost:5173', configured: false,
    configurationError: false, geofenceWriteEnabled: true, store: new FleetStore(), ingestor: new KafkaIngestor(undefined, new FleetStore(), geofences), geofences,
  })
  const address = await api.listen()
  const base = `http://127.0.0.1:${address.port}`
  try {
    const empty = await fetch(`${base}/api/geofences`).then((response) => response.json()) as { count: number }
    assert.equal(empty.count, 0)
    const invalid = await fetch(`${base}/api/geofences`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...zoneInput, center: { lat: 91, lon: 0 } }) })
    assert.equal(invalid.status, 400)
    const createdResponse = await fetch(`${base}/api/geofences`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(zoneInput) })
    assert.equal(createdResponse.status, 201)
    const created = await createdResponse.json() as { zone: { id: string; enabled: boolean }; persisted: boolean }
    assert.equal(created.persisted, false)
    assert.ok(created.zone.id)
    const updatedResponse = await fetch(`${base}/api/geofences/${created.zone.id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...zoneInput, enabled: false }) })
    assert.equal(updatedResponse.status, 200)
    const updated = await updatedResponse.json() as { zone: { enabled: boolean } }
    assert.equal(updated.zone.enabled, false)
    const removed = await fetch(`${base}/api/geofences/${created.zone.id}`, { method: 'DELETE' })
    assert.equal(removed.status, 200)
    assert.equal((await fetch(`${base}/api/geofence-events`)).status, 200)
    assert.equal((await fetch(`${base}/api/geofences`)).status, 200)
  } finally { await api.close() }
})

test('geofence mutations fail closed when the deployment disables writes', async () => {
  const geofences = new GeofenceService()
  const store = new FleetStore()
  const api = createHttpServer({
    port: 0, host: '127.0.0.1', corsOrigin: 'http://localhost:5173', configured: false,
    configurationError: false, geofenceWriteEnabled: false, store, ingestor: new KafkaIngestor(undefined, store, geofences), geofences,
  })
  const address = await api.listen()
  const base = `http://127.0.0.1:${address.port}`
  try {
    const listing = await fetch(`${base}/api/geofences`).then((response) => response.json()) as { mutationEnabled: boolean }
    assert.equal(listing.mutationEnabled, false)
    const response = await fetch(`${base}/api/geofences`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(zoneInput) })
    assert.equal(response.status, 403)
  } finally { await api.close() }
})

test('geofence mutations default to disabled unless explicitly enabled', () => {
  assert.equal(loadConfig({ KAFKA_ENABLED: 'false' }).geofenceWriteEnabled, false)
  assert.equal(loadConfig({ KAFKA_ENABLED: 'false', GEOFENCE_WRITE_ENABLED: 'true' }).geofenceWriteEnabled, true)
})
