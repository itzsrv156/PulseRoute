import type { RiskSeverity, TelemetryMessage } from './types.js'

export function calculateRisk(telemetry: Pick<TelemetryMessage, 'speedKph'> & { temperatureC: number | null; harshBrakingCount: number | null; engineWarning: boolean | null }): {
  score: number | null
  severity: RiskSeverity
  reasons: string[]
} {
  let score = 0
  const reasons: string[] = []
  const hasAssessableSignal = telemetry.speedKph !== null || telemetry.temperatureC !== null || telemetry.harshBrakingCount !== null || telemetry.engineWarning !== null

  if (telemetry.speedKph !== null && telemetry.speedKph > 80) {
    score += 35
    reasons.push(`Speed ${telemetry.speedKph} km/h exceeds the 80 km/h threshold`)
  }
  if (telemetry.temperatureC !== null && telemetry.temperatureC >= 95) {
    score += 40
    reasons.push(`Engine temperature ${telemetry.temperatureC}°C is above the 95°C threshold`)
  }
  if (telemetry.harshBrakingCount !== null && telemetry.harshBrakingCount >= 2) {
    score += Math.min(25, telemetry.harshBrakingCount * 8)
    reasons.push(`${telemetry.harshBrakingCount} harsh braking events recorded in the last hour`)
  }
  if (telemetry.engineWarning === true) {
    score += 35
    reasons.push('Engine warning signal is active')
  }

  const boundedScore = hasAssessableSignal ? Math.min(100, score) : null
  const severity: RiskSeverity = boundedScore === null ? 'unassessed' : boundedScore >= 70 ? 'critical' : boundedScore >= 35 ? 'warning' : 'normal'
  return { score: boundedScore, severity, reasons }
}
