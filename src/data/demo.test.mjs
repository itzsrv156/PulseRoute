import assert from 'node:assert/strict'
import test from 'node:test'
import { createDemoSnapshot } from './demo.ts'
import { GeofenceService } from '../../backend/src/geofence.ts'

test('demo scenarios use explicit units and keep synthetic events explainable', () => {
  const demo = createDemoSnapshot('multi-risk', 0)
  const speedingVehicle = demo.vehicles[1]
  const lowFuelVehicle = demo.vehicles[3]
  assert.equal(speedingVehicle?.telemetry.speedUnit, 'km/h')
  assert.equal(lowFuelVehicle?.telemetry.fuelLevelUnit, '%')
  assert.ok(demo.events.length > 0)
  for (const event of demo.events) {
    const vehicle = demo.vehicles.find((candidate) => candidate.id === event.vehicleId)
    assert.ok(vehicle)
    assert.equal(event.severity, vehicle.severity === 'critical' ? 'critical' : 'warning')
    assert.match(event.explanation, /Demo/)
  }
})

test('demo geofence transitions are labelled synthetic and isolated from live state', () => {
  const demo = createDemoSnapshot('geofence-entry', 8)
  assert.ok(demo.geofenceEvents.some((event) => event.source === 'demo' && event.transition === 'entry'))
  const liveService = new GeofenceService()
  assert.deepEqual(liveService.getEvents(), [])
  for (const event of demo.geofenceEvents) assert.equal(event.source, 'demo')
})

test('geofence demo scenarios distinguish entry, exit, multi-zone and normal travel', () => {
  const entry = createDemoSnapshot('geofence-entry', 8)
  const exit = createDemoSnapshot('geofence-exit', 8)
  const multi = createDemoSnapshot('geofence-multi', 12)
  const normalStart = createDemoSnapshot('normal-journey', 0)
  const normalLater = createDemoSnapshot('normal-journey', 10)
  assert.ok(entry.geofenceEvents.every((event) => event.transition === 'entry'))
  assert.ok(exit.geofenceEvents.every((event) => event.transition === 'exit'))
  assert.ok(multi.geofenceEvents.some((event) => event.transition === 'entry'))
  assert.ok(multi.geofenceEvents.some((event) => event.transition === 'exit'))
  assert.equal(normalLater.geofenceEvents.length, 0)
  assert.notDeepEqual(normalStart.vehicles[0]?.coordinates, normalLater.vehicles[0]?.coordinates)
})
