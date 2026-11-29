import { calculateRisk } from '../domain/risk'
import { vehicles as sampleFleet } from './simulation'
import type { RiskEvent, RiskSeverity, Vehicle } from '../types/fleet'

export const demoScenarios = [
  { id: 'balanced', label: 'Balanced fleet', description: 'A steady fleet baseline with varied reporting activity.' },
  { id: 'speeding', label: 'Elevated speed', description: 'A vehicle crosses the demo-only 80 km/h threshold.' },
  { id: 'acceleration', label: 'Rapid acceleration', description: 'A demo-only acceleration signal calls for review.' },
  { id: 'low-fuel', label: 'Low fuel', description: 'Fuel is shown as a synthetic percentage for this scenario.' },
  { id: 'temperature', label: 'Engine temperature', description: 'A demo-only engine temperature anomaly appears.' },
  { id: 'offline', label: 'Vehicle offline', description: 'One vehicle stops reporting and becomes stale.' },
  { id: 'multi-risk', label: 'Multiple conditions', description: 'Several independent demo signals need attention.' },
] as const

export type DemoScenarioId = (typeof demoScenarios)[number]['id']

function withAssessment(vehicle: Vehicle, extraPoints = 0, extraReasons: string[] = []): Vehicle {
  const risk = calculateRisk(vehicle.telemetry)
  const score = Math.min(100, (risk.score ?? 0) + extraPoints)
  const severity: RiskSeverity = score >= 70 ? 'critical' : score >= 35 ? 'warning' : 'normal'
  return { ...vehicle, riskScore: score, severity, riskReasons: [...risk.reasons, ...extraReasons] }
}

export function createDemoSnapshot(scenario: DemoScenarioId, frame: number): { vehicles: Vehicle[]; events: RiskEvent[]; activity: { timestamp: string; messages: number }[] } {
  const now = Date.now()
  const demoVehicles = sampleFleet.map((vehicle, index) => {
    const speed = Math.max(8, Math.round(30 + (index * 7) % 31 + Math.sin((frame + index) / 3) * 4))
    const ageMinutes = scenario === 'offline' && index === 5 ? 48 : 0
    const row: Vehicle = {
      ...vehicle,
      telemetry: { ...vehicle.telemetry, speed, speedKph: speed, speedUnit: 'km/h', temperatureC: 72 + (index * 3) % 13, harshBrakingCount: 0, engineWarning: false, rpm: 900 + ((frame * 17 + index * 137) % 2200), fuelLevel: 35 + ((index * 11 + frame) % 55), fuelLevelUnit: '%', accelerationMps2: undefined },
      lastReportedMinutesAgo: ageMinutes,
      timestamp: new Date(now - ageMinutes * 60_000).toISOString(),
      history: Array.from({ length: 18 }, (_, point) => {
        const historySpeed = Math.max(8, Math.round(speed + Math.sin(point / 2) * 5))
        return {
          timestamp: new Date(now - ageMinutes * 60_000 - (17 - point) * 30_000).toISOString(),
          speed: historySpeed,
          speedKph: historySpeed,
          rpm: 900 + ((frame * 17 + index * 137 + point * 19) % 2200),
          fuelLevel: 35 + ((index * 11 + frame) % 55),
        }
      }),
    }
    return row
  })

  const events: RiskEvent[] = []
  const addEvent = (vehicle: Vehicle, category: RiskEvent['category'], severity: 'warning' | 'critical', explanation: string, telemetryValue: string) => {
    events.push({ id: `demo:${scenario}:${vehicle.id}:${category}`, vehicleId: vehicle.id, severity, category, minutesAgo: 0, explanation, telemetryValue })
  }
  const adjusted = demoVehicles.map((base, index) => {
    let vehicle = base
    let extraPoints = 0
    const extraReasons: string[] = []

    if ((scenario === 'speeding' && index === 1) || (scenario === 'multi-risk' && index === 1)) {
      const speed = scenario === 'multi-risk' ? 92 : 88
      vehicle = { ...vehicle, telemetry: { ...vehicle.telemetry, speed, speedKph: speed } }
      addEvent(vehicle, 'Excessive speed', 'warning', 'Demo scenario: speed exceeded the synthetic 80 km/h threshold.', `${speed} km/h · demo`)
    }
    if ((scenario === 'acceleration' && index === 2) || (scenario === 'multi-risk' && index === 2)) {
      vehicle = { ...vehicle, telemetry: { ...vehicle.telemetry, accelerationMps2: 4.2 } }
      extraPoints += 35
      extraReasons.push('Demo scenario: acceleration exceeded the synthetic 3.0 m/s² threshold.')
      addEvent(vehicle, 'Rapid acceleration', 'warning', 'Demo-only acceleration signal exceeded its synthetic threshold.', '4.2 m/s² · demo')
    }
    if ((scenario === 'low-fuel' && index === 3) || (scenario === 'multi-risk' && index === 3)) {
      vehicle = { ...vehicle, telemetry: { ...vehicle.telemetry, fuelLevel: 8 } }
      extraPoints += 35
      extraReasons.push('Demo scenario: fuel level fell below the synthetic 15% threshold.')
      addEvent(vehicle, 'Low fuel', 'warning', 'Demo-only fuel percentage is below the synthetic reserve threshold.', '8% · demo')
    }
    if ((scenario === 'temperature' && index === 4) || (scenario === 'multi-risk' && index === 1)) {
      const temperatureC = scenario === 'multi-risk' ? 103 : 106
      vehicle = { ...vehicle, telemetry: { ...vehicle.telemetry, temperatureC, harshBrakingCount: scenario === 'multi-risk' ? 2 : 0 } }
      if (scenario === 'multi-risk') vehicle = { ...vehicle, telemetry: { ...vehicle.telemetry, engineWarning: true } }
      addEvent(vehicle, 'Temperature anomaly', 'warning', 'Demo scenario: synthetic engine temperature exceeded the 95°C threshold.', `${temperatureC}°C · demo`)
      if (scenario === 'multi-risk') addEvent(vehicle, 'Engine warning', 'critical', 'Demo scenario: synthetic engine warning is active.', 'Active · demo')
    }
    const assessed = withAssessment(vehicle, extraPoints, extraReasons)
    for (const event of events) {
      if (event.vehicleId === assessed.id) event.severity = assessed.severity === 'critical' ? 'critical' : 'warning'
    }
    return assessed
  })

  const activity = Array.from({ length: 30 }, (_, index) => ({
    timestamp: new Date(now - (29 - index) * 60_000).toISOString(),
    messages: Math.max(0, Math.round(3 + Math.sin((index + frame) / 3) * 2 + (scenario === 'offline' && index > 22 ? -2 : 0))),
  }))
  return { vehicles: adjusted, events: events.sort((a, b) => Number(b.severity === 'critical') - Number(a.severity === 'critical')), activity }
}
