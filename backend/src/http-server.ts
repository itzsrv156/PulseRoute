import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { readFile, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import type { FleetStore } from './fleet-store.js'
import type { KafkaIngestor } from './kafka-consumer.js'
import { GeofenceService, validateGeofenceInput, type GeofenceTransition } from './geofence.js'

class RequestBodyError extends Error {
  constructor(readonly statusCode: number, message: string) { super(message) }
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > 16_384) throw new RequestBodyError(413, 'Request body is too large')
    chunks.push(buffer)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown }
  catch { throw new RequestBodyError(400, 'Request body must be valid JSON') }
}

function sendJson(response: ServerResponse, statusCode: number, body: unknown): void {
  response.writeHead(statusCode, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  response.end(JSON.stringify(body))
}

function getOrigin(request: IncomingMessage): string | undefined {
  const origin = request.headers.origin
  return typeof origin === 'string' ? origin : undefined
}

const contentTypes: Record<string, string> = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp', '.woff2': 'font/woff2',
}

async function serveFrontend(response: ServerResponse, pathname: string, webDistDir: string): Promise<void> {
  const root = resolve(webDistDir)
  let requestedPath: string
  try {
    requestedPath = resolve(root, `.${decodeURIComponent(pathname)}`)
  } catch {
    sendJson(response, 400, { error: 'Invalid path' })
    return
  }
  if (requestedPath !== root && !requestedPath.startsWith(`${root}${sep}`)) {
    sendJson(response, 400, { error: 'Invalid path' })
    return
  }
  try {
    const info = await stat(requestedPath)
    if (info.isFile()) {
      const body = await readFile(requestedPath)
      response.writeHead(200, { 'content-type': contentTypes[extname(requestedPath)] ?? 'application/octet-stream', 'cache-control': extname(requestedPath) === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable' })
      response.end(body)
      return
    }
  } catch {
    // Client-side routes intentionally fall back to the SPA entry point.
  }
  if (extname(requestedPath)) {
    sendJson(response, 404, { error: 'Asset not found' })
    return
  }
  const index = await readFile(resolve(root, 'index.html'))
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' })
  response.end(index)
}

export function createHttpServer(options: {
  port: number
  corsOrigin: string
  configured: boolean
  configurationError: boolean
  geofenceWriteEnabled: boolean
  host?: string
  webDistDir?: string
  store: FleetStore
  ingestor: KafkaIngestor
  geofences: GeofenceService
}) {
  const server = createServer((request, response) => {
    const origin = getOrigin(request)
    if (origin === options.corsOrigin) {
      response.setHeader('access-control-allow-origin', options.corsOrigin)
      response.setHeader('vary', 'Origin')
      response.setHeader('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS')
      response.setHeader('access-control-allow-headers', 'Content-Type')
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204)
      response.end()
      return
    }
    if (!['GET', 'POST', 'PUT', 'DELETE'].includes(request.method ?? '')) {
      sendJson(response, 405, { error: 'Method not allowed' })
      return
    }

    const url = new URL(request.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/api/geofences' && request.method === 'GET') {
      const zones = options.geofences.getZones()
      sendJson(response, 200, { zones, count: zones.length, persisted: false, mutationEnabled: options.geofenceWriteEnabled })
      return
    }
    if (url.pathname === '/api/geofences' && request.method === 'POST') {
      if (!options.geofenceWriteEnabled) { sendJson(response, 403, { error: 'Geofence changes are disabled on this deployment' }); return }
      void readJsonBody(request).then((body) => {
        const input = validateGeofenceInput(body)
        if (!input) { sendJson(response, 400, { error: 'Invalid geofence; check name, type, coordinates, radius and description' }); return }
        sendJson(response, 201, { zone: options.geofences.create(input), persisted: false })
      }).catch((error: unknown) => sendJson(response, error instanceof RequestBodyError ? error.statusCode : 400, { error: error instanceof RequestBodyError ? error.message : 'Unable to read request body' }))
      return
    }
    if (url.pathname.startsWith('/api/geofences/') && ['PUT', 'DELETE'].includes(request.method ?? '')) {
      if (!options.geofenceWriteEnabled) { sendJson(response, 403, { error: 'Geofence changes are disabled on this deployment' }); return }
      let id: string
      try { id = decodeURIComponent(url.pathname.slice('/api/geofences/'.length)) } catch { sendJson(response, 400, { error: 'Invalid zone ID' }); return }
      if (!id || id.includes('/')) { sendJson(response, 400, { error: 'Invalid zone ID' }); return }
      if (request.method === 'DELETE') {
        if (!options.geofences.delete(id)) { sendJson(response, 404, { error: 'Geofence not found' }); return }
        sendJson(response, 200, { deleted: true, id, persisted: false })
        return
      }
      void readJsonBody(request).then((body) => {
        const input = validateGeofenceInput(body)
        if (!input) { sendJson(response, 400, { error: 'Invalid geofence; check name, type, coordinates, radius and description' }); return }
        const zone = options.geofences.update(id, input)
        if (!zone) { sendJson(response, 404, { error: 'Geofence not found' }); return }
        sendJson(response, 200, { zone, persisted: false })
      }).catch((error: unknown) => sendJson(response, error instanceof RequestBodyError ? error.statusCode : 400, { error: error instanceof RequestBodyError ? error.message : 'Unable to read request body' }))
      return
    }
    if (url.pathname === '/api/geofence-events' && request.method === 'GET') {
      const transitionValue = url.searchParams.get('transition')
      const transition = transitionValue === 'entry' || transitionValue === 'exit' ? transitionValue as GeofenceTransition : undefined
      const zoneId = url.searchParams.get('zoneId')
      const vehicleId = url.searchParams.get('vehicleId')
      const filters = { ...(transition ? { transition } : {}), ...(zoneId ? { zoneId } : {}), ...(vehicleId ? { vehicleId } : {}) }
      const events = options.geofences.getEvents(filters)
      sendJson(response, 200, { events, count: events.length, persisted: false })
      return
    }
    if (request.method !== 'GET') { sendJson(response, 405, { error: 'Method not allowed' }); return }
    if (url.pathname === '/health') {
      sendJson(response, 200, { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) })
      return
    }
    if (url.pathname === '/api/status') {
      const status = options.ingestor.getStatus(options.configured)
      if (options.configurationError) status.kafka = 'configuration_error'
      sendJson(response, 200, status)
      return
    }
    if (url.pathname === '/api/vehicles') {
      const query = url.searchParams.get('q')?.trim().toLowerCase() ?? ''
      const severity = url.searchParams.get('severity')
      let vehicles = options.store.getVehicles()
      if (query) vehicles = vehicles.filter((vehicle) => `${vehicle.id} ${vehicle.model} ${vehicle.locationName}`.toLowerCase().includes(query))
      if (severity === 'normal' || severity === 'warning' || severity === 'critical') {
        vehicles = vehicles.filter((vehicle) => vehicle.severity === severity)
      }
      sendJson(response, 200, { vehicles, count: vehicles.length, generatedAt: new Date().toISOString() })
      return
    }
    if (url.pathname === '/api/events') {
      const severity = url.searchParams.get('severity')
      let events = options.store.getEvents()
      if (severity === 'warning' || severity === 'critical') events = events.filter((event) => event.severity === severity)
      sendJson(response, 200, { events, count: events.length, generatedAt: new Date().toISOString() })
      return
    }
    if (url.pathname === '/api/analytics') {
      sendJson(response, 200, { activity: options.store.getActivityHistory(), historyLimit: 20_000, persisted: false, generatedAt: new Date().toISOString() })
      return
    }
    if (url.pathname === '/api/history') {
      const vehicleId = url.searchParams.get('vehicleId')?.trim()
      if (!vehicleId) {
        sendJson(response, 400, { error: 'vehicleId is required' })
        return
      }
      const points = options.store.getVehicleHistory(vehicleId)
      sendJson(response, 200, { vehicleId, points, count: points.length, persisted: false })
      return
    }
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      sendJson(response, 404, { error: 'Not found' })
      return
    }
    if (options.webDistDir) {
      void serveFrontend(response, url.pathname, options.webDistDir).catch(() => {
        if (!response.headersSent) sendJson(response, 500, { error: 'Unable to serve application' })
      })
      return
    }
    sendJson(response, 404, { error: 'Not found' })
  })

  return {
    server,
    listen(): Promise<AddressInfo> {
      return new Promise((resolve, reject) => {
        server.once('error', (error: NodeJS.ErrnoException) => {
          if (error.code === 'EADDRINUSE') reject(Object.assign(new Error(`EADDRINUSE: port ${options.port} is already occupied. Check for an existing PulseRoute backend or use the platform PORT.`), { code: 'EADDRINUSE' }))
          else reject(error)
        })
        server.listen(options.port, options.host ?? '0.0.0.0', () => {
          server.removeListener('error', reject)
          resolve(server.address() as AddressInfo)
        })
      })
    },
    close(): Promise<void> {
      return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    },
  }
}
