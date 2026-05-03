# Live Location Tracker

Real-time live location tracking system where authenticated users share browser geolocation over Socket.IO, location events flow through Kafka, and live users update on a Leaflet map.

## Tech Stack

- Frontend: React, Vite, Leaflet, React Leaflet, Socket.IO client, OIDC Authorization Code flow
- Backend: Node.js, Express, Socket.IO, JOSE JWT verification
- Streaming: Apache Kafka via KafkaJS
- Processor: Separate Kafka consumer group that simulates persistence with JSONL history
- Local infra: Docker Compose for Kafka and Keycloak

## Architecture

```mermaid
flowchart LR
  A["Browser user"] --> B["OIDC login"]
  A --> C["Socket.IO authenticated connection"]
  C --> D["Server validates user token"]
  D --> E["Publish location.updated to Kafka topic: location-updates"]
  E --> F["Consumer group: socket-broadcaster"]
  E --> G["Consumer group: location-history-writer"]
  F --> H["Socket.IO broadcast to connected users"]
  G --> I["JSONL location history store"]
  H --> J["Leaflet marker updates"]
```

Kafka is not an optional side dependency here. The socket server publishes every valid location update to the `location-updates` topic first. A Kafka consumer in the socket server then broadcasts consumed events to browsers. A separate processor consumes the same topic with a different consumer group and writes history records.

## Project Structure

```text
apps/
  server/      Express + Socket.IO + Kafka producer + live broadcast consumer
  processor/   Separate Kafka consumer for location history persistence
  web/         React + Leaflet frontend
packages/
  shared/      Shared validation, event creation and duplicate-event cache
```

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy environment files:

```bash
cp .env.example .env
cp apps/web/.env.example apps/web/.env
cp apps/server/.env.example apps/server/.env
cp apps/processor/.env.example apps/processor/.env
```

3. Start Kafka and Keycloak:

```bash
npm run docker:up
```

4. Configure Keycloak at [http://localhost:8080](http://localhost:8080).

Default admin login:

```text
username: admin
password: admin
```

The included Docker setup auto-imports a ready `live-location` realm with registration enabled. It also creates two demo users:

```text
alice / demo123
bob / demo123
```

If you configure Keycloak manually, create:

- Realm: `live-location`
- Client: `live-location-web`
- Client type: public
- Valid redirect URI: `http://localhost:5173/*`
- Web origin: `http://localhost:5173`
- Audience/client for API: `live-location-api`
- Realm setting: user registration enabled
- Users: create at least two users for a two-browser demo

Make sure access tokens include the `live-location-api` audience. In Keycloak this is usually done with a client scope or audience mapper.

5. Start the app:

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Environment Variables

| Variable | Used by | Description |
| --- | --- | --- |
| `KAFKA_BROKERS` | server, processor | Kafka broker list, for example `localhost:9092` |
| `KAFKA_CLIENT_ID` | server, processor | Kafka client identifier |
| `KAFKA_LOCATION_TOPIC` | server, processor | Topic name, defaults to `location-updates` |
| `PORT` | server | API and Socket.IO server port |
| `CLIENT_ORIGIN` | server | Allowed frontend origin |
| `OIDC_ISSUER` | server | OIDC issuer URL |
| `OIDC_AUDIENCE` | server | Expected JWT audience |
| `STALE_USER_MS` | server | Removes users from map when updates stop |
| `VITE_SOCKET_URL` | web | Socket.IO server URL |
| `VITE_OIDC_AUTHORITY` | web | OIDC authority URL |
| `VITE_OIDC_CLIENT_ID` | web | Public OIDC client ID |
| `VITE_LOCATION_INTERVAL_MS` | web | Minimum interval between browser location updates |
| `HISTORY_STORE_PATH` | processor | JSONL history output path |

## Deployment

Live deployment is optional for this assignment (`if possible`). This project includes Kafka and Keycloak, so a full public deployment needs a VPS or another platform that supports multiple long-running stateful services. Because no paid infrastructure is assumed, the submitted demo can be run and verified locally with Docker Compose.

The repository includes a VPS-friendly production deployment using Docker Compose and Caddy:

- `Dockerfile` builds the web, server and processor images.
- `docker-compose.prod.yml` runs web, API/socket server, Kafka, Keycloak and the processor.
- `deploy/Caddyfile` serves the React app over HTTPS and proxies `/socket.io`, `/health` and `/auth`.
- `.env.production.example` lists the required production variables.

On a server with Docker installed and a domain pointed to the server IP:

```bash
cp .env.production.example .env.production
```

Edit `.env.production`:

```text
PUBLIC_HOSTNAME=your-domain.com
ACME_EMAIL=your-email@example.com
KEYCLOAK_ADMIN_PASSWORD=a-strong-password
```

Then deploy:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
```

Open:

```text
https://your-domain.com
```

Browser geolocation generally requires HTTPS outside localhost, so the Caddy TLS proxy is important for the deployed demo.

For this submission, if no VPS/free cloud capacity is available:

```text
Live deployed link: Not provided. The project requires Kafka + Keycloak infrastructure, and the full working system is demonstrated locally in the YouTube demo.
```

## OIDC Auth Setup

The frontend uses OIDC Authorization Code flow through `oidc-client-ts`. After login, the browser connects to Socket.IO with:

```js
io(socketUrl, { auth: { token: user.access_token } });
```

The Socket.IO server verifies the JWT with the OIDC provider JWKS. Location events are accepted only after the token is verified. Events use `sub` as `userId`; socket IDs are treated as transport details only.

Users can self-register through the **Create account** button on the landing screen. That button sends the user to Keycloak's registration action, and after account creation Keycloak returns to the app through the same OIDC callback flow.

## Socket Event Flow

1. User logs in with OIDC.
2. Browser asks for geolocation permission.
3. Browser sends `location:update` every `VITE_LOCATION_INTERVAL_MS`.
4. Server validates authentication, coordinates and duplicate `eventId`.
5. Server publishes the location event to Kafka.
6. Socket broadcast consumer receives the Kafka event.
7. Server emits `location:broadcast` to connected clients.
8. Frontend creates or moves Leaflet markers.

Disconnect handling:

- `presence.offline` is emitted when a socket disconnects.
- `presence.stale` removes users who stop sending updates.
- Invalid coordinates return an acknowledgement error and emit `location:error`.
- Duplicate `eventId` values are ignored.

## Kafka Event Flow

Topic: `location-updates`

Producer:

- `apps/server` publishes validated location events with `userId` as Kafka key.

Consumer groups:

- `socket-broadcaster`: consumes location events and broadcasts them to Socket.IO clients.
- `location-history-writer`: consumes the same events independently and writes history to JSONL.

Because these are separate consumer groups, both processors receive every location update. If the broadcast consumer had multiple instances in the same group, Kafka would distribute partitions among them. If the history writer had multiple instances in its own group, Kafka would distribute persistence work separately.

## Persistence Strategy

The processor currently simulates database persistence by appending compact records to `apps/processor/data/location-history.jsonl`.

In a production app, every socket event should not directly run heavy database writes in the hot socket path. High-frequency GPS updates can create a large write load, slow down socket handling, and make user movement feel laggy. Kafka buffers events, lets consumers process them at their own pace, and allows independent scaling for live broadcast, storage, analytics, alerts and replay.

Typical rider/customer tracking systems use event streams in the same style: the freshest location updates drive live maps, while another consumer stores sampled history, trip paths, ETA analytics or audit logs.

## Demo Checklist

The demo video should show:

- Login/authentication flow
- Browser location permission
- Two users or two browser profiles connected at once
- Live Leaflet marker updates
- Kafka server logs showing published/consumed location events
- Processor logs showing history records being stored

Demo video link: [https://youtu.be/rwfq_1018S0](https://youtu.be/rwfq_1018S0)

Live deployed link: `Not provided. Deployment is optional in the assignment and requires VPS/free cloud capacity for Kafka + Keycloak.`

Public GitHub repository: `TODO: add repository URL`

## Assumptions and Limitations

- Local development uses Keycloak as the OIDC provider.
- The browser must allow geolocation permission.
- On desktop, movement can be tested with browser devtools location overrides or two physical devices.
- Persistence is simulated with JSONL to keep setup lightweight; a production version should use a database such as PostgreSQL with partitioning or retention policies.
- OpenStreetMap tile usage is suitable for demos; production should use a proper tile provider plan.
- Kafka auto-topic creation is enabled in Docker Compose for easier local setup.
- Live deployment is not required by the assignment wording and is not included unless suitable free VPS/cloud capacity is available.
