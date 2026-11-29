import { loadConfig } from './config.js'
import { createHttpServer } from './http-server.js'
import { FleetStore } from './fleet-store.js'
import { KafkaIngestor } from './kafka-consumer.js'
import { GeofenceService } from './geofence.js'
import { safeErrorLabel } from './safe-error.js'
import { resolve } from 'node:path'

async function main(): Promise<void> {
  const config = loadConfig()
  const configurationError = config.configurationErrors.length > 0
  for (const error of config.configurationErrors) console.error(`[config] ${error}`)

  const store = new FleetStore()
  const geofences = new GeofenceService()
  const ingestor = new KafkaIngestor(config.kafka, store, geofences, config.speedUnit)
  const api = createHttpServer({
    port: config.port,
    host: config.host,
    corsOrigin: config.corsOrigin,
    configured: Boolean(config.kafka),
    configurationError,
    geofenceWriteEnabled: config.geofenceWriteEnabled,
    ...(process.env.NODE_ENV === 'production' ? { webDistDir: resolve(process.cwd(), 'dist') } : {}),
    store,
    ingestor,
    geofences,
  })
  const address = await api.listen()
  console.info(`[api] listening on ${config.host}:${address.port}`)

  if (config.kafka) {
    void ingestor.start().catch((error: unknown) => {
      console.error(`[kafka] startup stopped (${safeErrorLabel(error)})`)
    })
  } else if (configurationError) {
    console.error('[kafka] disabled because configuration is invalid; see variable names above')
  } else {
    console.info('[kafka] disabled; set KAFKA_ENABLED=true after verifying the cluster settings')
  }

  let shuttingDown = false
  const shutdown = async (signal: string) => {
    if (shuttingDown) return
    shuttingDown = true
    console.info(`[api] received ${signal}; shutting down`)
    await Promise.allSettled([api.close(), ingestor.stop()])
    process.exit(0)
  }
  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('SIGTERM', () => void shutdown('SIGTERM'))
}

void main().catch((error: unknown) => {
  console.error(`[api] startup failed (${safeErrorLabel(error)})`)
  process.exitCode = 1
})
