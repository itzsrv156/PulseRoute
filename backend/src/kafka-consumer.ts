import { Kafka, type Consumer } from 'kafkajs'
import type { KafkaRuntimeConfig } from './config.js'
import { FleetStore } from './fleet-store.js'
import { parseTelemetryMessage, TelemetryValidationError } from './telemetry-parser.js'
import type { SpeedUnit } from './telemetry-parser.js'
import { safeErrorLabel } from './safe-error.js'
import type { ApiStatus } from './types.js'
import type { GeofenceService } from './geofence.js'

export class KafkaIngestor {
  private consumer: Consumer | undefined
  private stopping = false
  private state: ApiStatus['kafka'] = 'disabled'
  private messagesProcessed = 0
  private lastMessageAt: string | null = null
  private started = false

  constructor(private readonly config: KafkaRuntimeConfig | undefined, private readonly store: FleetStore, private readonly geofences: GeofenceService, private readonly speedUnit?: SpeedUnit) {
    if (config) this.state = 'connecting'
  }

  getStatus(configured: boolean): ApiStatus {
    return {
      status: 'ok',
      kafka: this.state,
      source: this.state === 'connected' ? 'kafka' : 'no_stream',
      connected: this.state === 'connected',
      messagesProcessed: this.messagesProcessed,
      lastMessageAt: this.lastMessageAt,
      configured,
      topic: this.config?.topic ?? null,
      consumerGroup: this.config?.groupId ?? null,
      uptimeSeconds: Math.floor(process.uptime()),
    }
  }

  async start(): Promise<void> {
    if (!this.config || this.started || this.stopping) return
    this.started = true
    const kafka = new Kafka({
      clientId: 'pulseroute-backend',
      brokers: this.config.brokers,
      ssl: this.config.ssl,
      ...(this.config.sasl ? { sasl: this.config.sasl } : {}),
      logLevel: 0,
    })
    this.consumer = kafka.consumer({ groupId: this.config.groupId })
    this.consumer.on(this.consumer.events.CRASH, ({ payload }) => {
      this.state = 'reconnecting'
      console.error(`[kafka] consumer crashed (${safeErrorLabel(payload.error)}); retrying`)
    })
    this.consumer.on(this.consumer.events.GROUP_JOIN, () => {
      this.state = 'connected'
      console.info('[kafka] consumer joined its configured group')
    })

    let delayMs = 1_000
    let attemptedConnection = false
    while (!this.stopping) {
      try {
        this.state = attemptedConnection ? 'reconnecting' : 'connecting'
        attemptedConnection = true
        console.info(`[kafka] connecting to configured brokers; topic=${this.config.topic}`)
        await this.consumer.connect()
        await this.consumer.subscribe({ topic: this.config.topic, fromBeginning: false })
        console.info('[kafka] broker connection and topic subscription established; awaiting group join')
        delayMs = 1_000

        await this.consumer.run({
          eachMessage: async ({ topic, partition, message }) => {
            if (!message.value) {
              console.warn(`[kafka] ignored empty message; topic=${topic} partition=${partition} offset=${message.offset}`)
              return
            }
            try {
              const parsed = parseTelemetryMessage(message.value, this.speedUnit)
              const accepted = this.store.upsert(parsed)
              if (!accepted) {
                console.warn(`[kafka] ignored out-of-order telemetry; topic=${topic} partition=${partition} offset=${message.offset}`)
                return
              }
              this.geofences.processLive(parsed)
              this.messagesProcessed += 1
              this.lastMessageAt = new Date().toISOString()
              console.info(`[kafka] processed telemetry; vehicle=${parsed.vehicleId} partition=${partition} offset=${message.offset}`)
            } catch (error) {
              const reason = error instanceof TelemetryValidationError ? error.message : 'unexpected message processing error'
              console.warn(`[kafka] rejected telemetry; topic=${topic} partition=${partition} offset=${message.offset}; reason=${reason}`)
            }
          },
        })
        return
      } catch (error) {
        this.state = this.stopping ? 'stopped' : 'reconnecting'
        console.error(`[kafka] consumer unavailable (${safeErrorLabel(error)}); retrying in ${delayMs}ms`)
        try {
          await this.consumer.disconnect()
        } catch {
          // Disconnect can fail if the broker was never reached.
        }
        if (!this.stopping) await new Promise((resolve) => setTimeout(resolve, delayMs))
        delayMs = Math.min(delayMs * 2, 30_000)
      }
    }
    this.state = 'stopped'
  }

  async stop(): Promise<void> {
    this.stopping = true
    if (this.consumer) {
      try {
        await this.consumer.disconnect()
      } catch {
        // Shutdown remains best-effort when the broker connection has already failed.
      }
    }
    this.state = 'stopped'
  }
}
