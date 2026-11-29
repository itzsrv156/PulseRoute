# PulseRoute

PulseRoute is a fleet intelligence command center by **Velocity Labs**, built for Configure 2026. It helps fleet operators inspect reported vehicles, understand supported risk signals and prioritize interventions.

The interface uses a deep charcoal and violet command-center theme. Overview, fleet, risk, analytics and settings continue to use the existing frontend and API data contracts.

The interface offers **Midnight** and **Daylight** themes. The theme switch is available in the top bar and the selection is saved in browser storage. Headings use Space Grotesk and body text uses DM Sans when the Google Fonts stylesheet is reachable; local system fallbacks keep the interface usable offline. Motion is limited to section entry and state feedback and respects reduced-motion preferences.

Overview prioritizes source status, current fleet assessments, the coordinate plot, current risk events, bounded telemetry activity and geofence transitions. Fleet, Geofencing, Risk Events, Analytics and Settings are available through hash routes, so refresh and browser history retain the selected page. The map is a coordinate plot, not a road/navigation map.

## Run locally

Requires Node.js 20.19+ or 22.12+ and npm.

```sh
npm install
npm run dev
```

Run the API separately in another terminal:

```sh
npm run backend:dev
```

The Vite development server proxies `/api/*` and `/health` to `http://127.0.0.1:8788`. If that port is already in use, identify the existing process before stopping it, or set `PORT` for the backend and update the Vite proxy for that local session.

## Data modes

- **Live Kafka** is selected only after the backend reports a joined consumer group and at least one accepted telemetry message.
- **Kafka snapshot** keeps the last known Kafka data visible during a transient backend/consumer outage and labels it as a snapshot.
- **Simulated fallback** is a static local dataset shown when no Kafka snapshot is available. It is always labelled and is not connected to Condense.
- **Demo scenario** is an explicit, separate synthetic environment. Use the header controls to choose, pause/resume, reset or exit a scenario. Its synthetic speed is km/h, fuel is percent, temperature is °C and acceleration is m/s². Demo events and analytics never enter the Kafka data store.

The observed Telematics Data Simulator payload is `vehicleId`, `timestamp`, `location.lat`, `location.lon`, `speed`, `rpm` and `fuelLevel`. Speed and fuel units remain unverified. Until `TELEMETRY_SPEED_UNIT` is confirmed, the real-data speed threshold is not applied. Temperature, harsh braking and engine warning were not present in the verified payload and remain unavailable for Kafka records. Vehicles without an assessable risk input show **Not assessed**.

## API

- `GET /health` — HTTP process liveness (intentionally independent of Kafka readiness).
- `GET /api/status` — consumer state, accepted message count, safe topic/group identifiers and process uptime.
- `GET /api/vehicles?q=&severity=` — latest accepted vehicle state, with freshness derived at request time.
- `GET /api/events?severity=` — current supported risk conditions; repeated messages update conditions rather than creating duplicates.
- `GET /api/analytics` — one-minute receive activity buckets for the latest 30 minutes.
- `GET /api/history?vehicleId=` — bounded latest telemetry samples for a selected vehicle.
- `GET /api/geofences` — configured circular zones for the current backend session.
- `POST /api/geofences`, `PUT /api/geofences/:id`, `DELETE /api/geofences/:id` — validate and manage circular zones.
- `GET /api/geofence-events?transition=&zoneId=&vehicleId=` — bounded transition events for the current backend session.

Vehicle history, activity, geofence zones and geofence events are held in memory only. Telemetry history is capped at 20,000 accepted samples overall and 120 samples per vehicle response; geofence events are capped at 1,000. A backend restart clears them.

Geofences are circular WGS84 latitude/longitude zones with a 50 m–100 km radius. Detection uses Haversine distance and evaluates each accepted Kafka record once. A vehicle's first coordinate establishes its inside/outside baseline without creating an entry or exit event; subsequent state changes create events. Invalid coordinates are ignored. Cached Kafka snapshots and fallback coordinates are never sent to the live detector. Demo geofence scenarios use a separate synthetic event feed and are labelled as simulated.

The map is a coordinate plot rather than a street map. Its synthetic demo positions and boundaries are not suitable for navigation.

## Kafka configuration

`npm run backend:dev` and `npm run backend:start` load `backend/.env` if it exists. The ignored `backend/.env.example` documents variable names; do not put secrets in templates or source. Kafka access uses the verified topic `velocity-labs_pulseroute_telemetry`, `SASL_PLAINTEXT`, and `SCRAM-SHA-512`. The consumer group must use the permitted `velocity-labs_` prefix. Bootstrap server, username and password are supplied at runtime. Set `TELEMETRY_SPEED_UNIT` only after confirming the stream's unit.

## Build and quality checks

```sh
npm run backend:build
npm run lint
npm run build
```

## Deploy for teammate review (Render)

The root `Dockerfile` builds the frontend and backend into one web service. The backend binds to `HOST`/`PORT`, serves the Vite `dist/` assets in production and keeps `/api` same-origin. `render.yaml` uses one instance and `/health` so the process can serve the interactive Demo Mode even before Kafka credentials are configured. The configured compute plan is an always-on paid plan; review current pricing and account requirements before creating the service.

1. Push this repository to a Git provider accessible to your teammate and Render.
2. In Render, create a **Blueprint** from the repository and apply `render.yaml`.
3. Wait for the first deploy to pass `/health`; Render will provide the public `onrender.com` URL.
4. In the service's Environment page, add the verified `KAFKA_BOOTSTRAP_SERVERS`, `KAFKA_USERNAME`, and `KAFKA_PASSWORD` as server-side variables. Keep `KAFKA_PASSWORD` secret. Set `KAFKA_ENABLED=true`; keep `KAFKA_TOPIC=velocity-labs_pulseroute_telemetry`, `KAFKA_SECURITY_PROTOCOL=SASL_PLAINTEXT`, `KAFKA_SASL_MECHANISM=SCRAM-SHA-512`, and an authorized consumer group ID beginning `velocity-labs_`. Do not set `TELEMETRY_SPEED_UNIT` until verified.
5. Redeploy, then open **Settings** and confirm API health, consumer group join and accepted-message count before calling the view live. Share the URL only after checking it in a separate browser session.

The deployed API currently has no user authentication. `render.yaml` therefore disables zone writes with `GEOFENCE_WRITE_ENABLED=false`; the UI remains read-only there, and synthetic Demo Mode is still available. Local development can set `GEOFENCE_WRITE_ENABLED=true` in `backend/.env`. Enable writes on a public service only after adding suitable write authorization. Keep Kafka disabled for public review unless fleet IDs, coordinates and telemetry are approved for anyone with the URL to view. Do not put Kafka credentials in frontend variables; they belong only in the hosting service's server environment.

No hosting account, repository remote, deployment credentials or public URL is configured in this workspace, so no online deployment has been performed.
