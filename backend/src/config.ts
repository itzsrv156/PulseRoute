import type { SASLOptions } from 'kafkajs'
import type { SpeedUnit } from './telemetry-parser.js'

const VERIFIED_TOPIC = 'velocity-labs_pulseroute_telemetry'
const VERIFIED_GROUP_PREFIX = 'velocity-labs_'
const DEFAULT_CONSUMER_GROUP = 'velocity-labs_pulseroute_debug_backend'

export type SupportedSaslMechanism = 'plain' | 'scram-sha-256' | 'scram-sha-512'

export interface KafkaRuntimeConfig {
  brokers: string[]
  topic: string
  groupId: string
  ssl: boolean
  sasl?: SASLOptions
}

export interface BackendConfig {
  port: number
  host: string
  corsOrigin: string
  kafkaEnabled: boolean
  geofenceWriteEnabled: boolean
  speedUnit?: SpeedUnit
  kafka?: KafkaRuntimeConfig
  configurationErrors: string[]
}

function parseBoolean(name: string, raw: string | undefined, required: boolean, errors: string[]): boolean | undefined {
  if (raw === undefined || raw.trim() === '') {
    if (required) errors.push(`${name} must be explicitly set to true or false`)
    return undefined
  }
  if (raw === 'true') return true
  if (raw === 'false') return false
  errors.push(`${name} must be true or false`)
  return undefined
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): BackendConfig {
  const errors: string[] = []
  const kafkaEnabled = parseBoolean('KAFKA_ENABLED', env.KAFKA_ENABLED, false, errors) ?? false
  const geofenceWriteEnabled = env.GEOFENCE_WRITE_ENABLED === 'true'
  const port = Number(env.PORT ?? '8788')
  const host = env.HOST?.trim() || '127.0.0.1'
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('PORT must be an integer from 1 to 65535')

  if (!kafkaEnabled) {
    return { port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 8788, host, corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173', kafkaEnabled, geofenceWriteEnabled, configurationErrors: errors }
  }

  const brokers = (env.KAFKA_BOOTSTRAP_SERVERS ?? '').split(',').map((broker) => broker.trim()).filter(Boolean)
  if (brokers.length === 0) errors.push('KAFKA_BOOTSTRAP_SERVERS is required when Kafka is enabled')
  const topic = env.KAFKA_TOPIC?.trim() || VERIFIED_TOPIC
  const groupId = env.KAFKA_CONSUMER_GROUP?.trim() || DEFAULT_CONSUMER_GROUP
  if (!groupId.startsWith(VERIFIED_GROUP_PREFIX)) {
    errors.push(`KAFKA_CONSUMER_GROUP must begin with the authorized prefix ${VERIFIED_GROUP_PREFIX}`)
  }

  const securityProtocol = env.KAFKA_SECURITY_PROTOCOL
  if (securityProtocol !== 'SASL_PLAINTEXT') {
    errors.push('KAFKA_SECURITY_PROTOCOL must match the verified SASL_PLAINTEXT cluster setting')
  }

  const rawSpeedUnit = env.TELEMETRY_SPEED_UNIT
  let speedUnit: SpeedUnit | undefined
  if (rawSpeedUnit) {
    if (rawSpeedUnit === 'kmh' || rawSpeedUnit === 'mph' || rawSpeedUnit === 'mps') speedUnit = rawSpeedUnit
    else errors.push('TELEMETRY_SPEED_UNIT must be kmh, mph, or mps')
  }

  const username = env.KAFKA_USERNAME
  const password = env.KAFKA_PASSWORD
  let sasl: SASLOptions | undefined
  if (!username) errors.push('KAFKA_USERNAME is required when Kafka is enabled')
  if (!password) errors.push('KAFKA_PASSWORD is missing; provide it through the environment')
  if (env.KAFKA_SASL_MECHANISM !== 'SCRAM-SHA-512') {
    errors.push('KAFKA_SASL_MECHANISM must match the verified SCRAM-SHA-512 setting')
  }
  if (username && password && env.KAFKA_SASL_MECHANISM === 'SCRAM-SHA-512') {
    sasl = { mechanism: 'scram-sha-512', username, password }
  }

  if (errors.length > 0) {
    return { port: Number.isInteger(port) && port > 0 && port <= 65535 ? port : 8788, host, corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173', kafkaEnabled, geofenceWriteEnabled, configurationErrors: errors }
  }

  return {
    port,
    host,
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
    kafkaEnabled,
    geofenceWriteEnabled,
    ...(speedUnit ? { speedUnit } : {}),
    kafka: { brokers, topic, groupId, ssl: false, ...(sasl ? { sasl } : {}) },
    configurationErrors: [],
  }
}
