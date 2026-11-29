import assert from 'node:assert/strict'
import test from 'node:test'
import { createDemoSnapshot } from './demo.ts'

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
