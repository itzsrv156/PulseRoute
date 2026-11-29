export type GeofenceType = 'restricted' | 'safe' | 'operational' | 'destination'
export type GeofenceTransition = 'entry' | 'exit'
export type GeofenceSource = 'live' | 'demo'

export interface GeofenceZone {
  id: string
  name: string
  type: GeofenceType
  center: { lat: number; lon: number }
  radiusMeters: number
  enabled: boolean
  description: string
  createdAt: string
  updatedAt: string
}

export interface GeofenceEvent {
  id: string
  vehicleId: string
  zoneId: string
  zoneName: string
  transition: GeofenceTransition
  timestamp: string
  coordinates: { lat: number; lon: number }
  source: GeofenceSource
}

export interface GeofenceZoneInput {
  name: string
  type: GeofenceType
  center: { lat: number; lon: number }
  radiusMeters: number
  enabled: boolean
  description: string
}
