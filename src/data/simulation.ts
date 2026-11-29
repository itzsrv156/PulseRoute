import { calculateRisk } from '../domain/risk'
import type { EventCategory, RiskEvent, Vehicle, VehicleTelemetry } from '../types/fleet'

interface SimulatedVehicle {
  id: string
  model: string
  locationName: string
  lat: number
  lng: number
  telemetry: VehicleTelemetry
  lastReportedMinutesAgo: number
}

const simulatedVehicles: SimulatedVehicle[] = [
  { id: 'KA-03-MN-4821', model: 'Tata Ace EV', locationName: 'Indiranagar', lat: 12.9784, lng: 77.6408, telemetry: { speedKph: 42, temperatureC: 72, harshBrakingCount: 0, engineWarning: false }, lastReportedMinutesAgo: 1 },
  { id: 'KA-05-AB-1937', model: 'Ashok Leyland Dost', locationName: 'Koramangala', lat: 12.9352, lng: 77.6245, telemetry: { speedKph: 86, temperatureC: 81, harshBrakingCount: 1, engineWarning: false }, lastReportedMinutesAgo: 2 },
  { id: 'KA-01-CD-7504', model: 'Mahindra Jeeto', locationName: 'Whitefield', lat: 12.9698, lng: 77.75, telemetry: { speedKph: 38, temperatureC: 101, harshBrakingCount: 0, engineWarning: false }, lastReportedMinutesAgo: 1 },
  { id: 'KA-51-EF-2640', model: 'Tata 407', locationName: 'Electronic City', lat: 12.8399, lng: 77.677, telemetry: { speedKph: 44, temperatureC: 84, harshBrakingCount: 2, engineWarning: true }, lastReportedMinutesAgo: 3 },
  { id: 'KA-02-GH-8806', model: 'Eicher Pro 2049', locationName: 'Yeshwanthpur', lat: 13.0285, lng: 77.5402, telemetry: { speedKph: 51, temperatureC: 78, harshBrakingCount: 0, engineWarning: false }, lastReportedMinutesAgo: 2 },
  { id: 'KA-04-JK-3172', model: 'Tata Ace Gold', locationName: 'Jayanagar', lat: 12.925, lng: 77.5838, telemetry: { speedKph: 29, temperatureC: 74, harshBrakingCount: 0, engineWarning: false }, lastReportedMinutesAgo: 4 },
  { id: 'KA-53-LM-6029', model: 'Mahindra Bolero Pik-Up', locationName: 'Hebbal', lat: 13.0358, lng: 77.597, telemetry: { speedKph: 88, temperatureC: 96, harshBrakingCount: 2, engineWarning: false }, lastReportedMinutesAgo: 1 },
  { id: 'KA-41-NP-1458', model: 'Ashok Leyland Bada Dost', locationName: 'Banashankari', lat: 12.9255, lng: 77.5468, telemetry: { speedKph: 33, temperatureC: 79, harshBrakingCount: 3, engineWarning: false }, lastReportedMinutesAgo: 3 },
  { id: 'KA-03-QR-9911', model: 'Tata Intra V30', locationName: 'Malleshwaram', lat: 13.0068, lng: 77.5713, telemetry: { speedKph: 47, temperatureC: 76, harshBrakingCount: 0, engineWarning: false }, lastReportedMinutesAgo: 1 },
  { id: 'KA-50-ST-4307', model: 'Eicher Pro 2055', locationName: 'Marathahalli', lat: 12.9591, lng: 77.6974, telemetry: { speedKph: 54, temperatureC: 88, harshBrakingCount: 0, engineWarning: false }, lastReportedMinutesAgo: 5 },
  { id: 'KA-02-UV-5273', model: 'Tata Ace EV', locationName: 'Majestic', lat: 12.9767, lng: 77.5713, telemetry: { speedKph: 36, temperatureC: 73, harshBrakingCount: 0, engineWarning: false }, lastReportedMinutesAgo: 2 },
  { id: 'KA-51-WX-8146', model: 'Mahindra Jeeto Plus', locationName: 'Bellandur', lat: 12.925, lng: 77.676, telemetry: { speedKph: 41, temperatureC: 77, harshBrakingCount: 0, engineWarning: false }, lastReportedMinutesAgo: 1 },
]

export const vehicles: Vehicle[] = simulatedVehicles.map((vehicle) => {
  const risk = calculateRisk(vehicle.telemetry)
  return {
    id: vehicle.id,
    model: vehicle.model,
    locationName: vehicle.locationName,
    coordinates: { lat: vehicle.lat, lng: vehicle.lng },
    telemetry: vehicle.telemetry,
    lastReportedMinutesAgo: vehicle.lastReportedMinutesAgo,
    riskScore: risk.score,
    severity: risk.severity,
    riskReasons: risk.reasons,
  }
})

function deriveEvents(): RiskEvent[] {
  const events: RiskEvent[] = []
  for (const vehicle of vehicles) {
    const telemetry = vehicle.telemetry
    const add = (category: EventCategory, severity: 'warning' | 'critical', explanation: string, telemetryValue: string) => {
      events.push({
        id: `${vehicle.id}-${category.toLowerCase().replaceAll(' ', '-')}`,
        vehicleId: vehicle.id,
        severity,
        category,
        minutesAgo: vehicle.lastReportedMinutesAgo,
        explanation,
        telemetryValue,
      })
    }

    if (telemetry.temperatureC !== null && telemetry.temperatureC >= 95) {
      add('Temperature anomaly', vehicle.severity === 'critical' ? 'critical' : 'warning', 'Engine temperature is above the operating threshold.', `${telemetry.temperatureC}°C`)
    }
    if (telemetry.speedKph !== null && telemetry.speedKph > 80) {
      add('Excessive speed', vehicle.severity === 'critical' ? 'critical' : 'warning', 'Vehicle speed exceeded the configured urban threshold.', `${telemetry.speedKph} km/h`)
    }
    if (telemetry.harshBrakingCount !== null && telemetry.harshBrakingCount >= 2) {
      add('Harsh braking', vehicle.severity === 'critical' ? 'critical' : 'warning', 'Repeated high-deceleration events recorded in the last hour.', `${telemetry.harshBrakingCount} events / 1h`)
    }
    if (telemetry.engineWarning) {
      add('Engine warning', vehicle.severity === 'critical' ? 'critical' : 'warning', 'An engine warning signal is active; inspection is recommended.', 'Warning active')
    }
  }
  return events.sort((a, b) => a.minutesAgo - b.minutesAgo || (a.severity === 'critical' ? -1 : 1))
}

export const riskEvents = deriveEvents()

export const simulationSnapshot = {
  source: 'Static simulated snapshot',
  capturedAt: new Date(),
}
