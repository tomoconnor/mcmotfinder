# MOT Finder

**Find your nearest UK MOT test centre.** A searchable finder for 23,000+ active DVSA MOT stations — filter by town, postcode, or test class (motorcycles, cars, buses, class 7 goods vehicles).

React SPA backed by a tiny in-memory Go API. No database, no external services — the whole thing ships as a single ~20 MB Docker image.

## Quick start

```bash
docker compose up -d
```

Then open <http://localhost:3006>.

The bundled [docker-compose.yml](docker-compose.yml) pulls [`devopstom/mcmotfinder`](https://hub.docker.com/r/devopstom/mcmotfinder) from Docker Hub and binds to loopback only (`127.0.0.1:3006`) — intended to sit behind a reverse proxy or Cloudflare tunnel. Or run it directly:

```bash
docker run -d --name mcmotfinder --restart=unless-stopped \
  -p 3006:3006 devopstom/mcmotfinder:latest
```

## Features

- **Free-text search** across trading name, address, town, and postcode
- **Town filter** with autocomplete (2,400+ towns)
- **Postcode prefix matching** — `S17`, `BS16 3`, full codes all work
- **Test class filtering** with any/all matching when multiple classes are selected
- Click any result row for full address, phone (tap-to-call), and bay counts per class

### MOT test classes

| Class | Vehicles |
|-------|----------|
| 1 | Motorbikes up to 200cc |
| 2 | Motorbikes over 200cc |
| 3 | 3-wheeled vehicles up to 450kg |
| 4 | Cars and vans up to 3,000kg |
| 5 | Private passenger vehicles with 13+ seats |
| 7 | Goods vehicles 3,000–3,500kg |

## API

The Go backend exposes two JSON endpoints.

### `GET /api/meta`

Dataset summary: total station count, sorted list of towns, and available class codes.

### `GET /api/centres`

Search and filter stations.

| Parameter | Description |
|-----------|-------------|
| `q` | Free-text substring match across name, address, town, postcode |
| `town` | Exact town match (case-insensitive) |
| `postcode` | Prefix match, spaces ignored (`S17`, `s174qw`) |
| `class` | Class code (`1`–`5`, `7`); repeatable |
| `match` | `all` requires every listed class; default is any |
| `limit` | Page size, default 50, max 500 |
| `offset` | Pagination offset |

```bash
# Class 5 + class 7 stations in Bristol
curl 'http://localhost:3006/api/centres?town=BRISTOL&class=5&class=7&match=all'

# Anything in the S17 postcode district
curl 'http://localhost:3006/api/centres?postcode=S17'
```

Responses include `total`, `offset`, `limit`, and a `results` array. Class values in results are bay counts — any value above zero means the station tests that class.

## Building from source

Requires Go 1.23+. The backend has no dependencies outside the standard library.

```bash
cd backend
go run . -addr :3006
```

Flags: `-addr` (listen address), `-csv` (path to the stations CSV), `-frontend` (static files directory; the same process serves the SPA).

The frontend is plain React with no build step — JSX is compiled in the browser by Babel standalone, and all libraries are vendored under [frontend/vendor/](frontend/vendor/) so there are no runtime CDN dependencies.

### Docker

```bash
docker build -t mcmotfinder .

# cross-compile from Apple Silicon for an amd64 host
docker build --platform linux/amd64 -t mcmotfinder .
```

The image is a multi-stage build: Go compiles natively on the build host and cross-compiles to the target platform, with the result layered onto a distroless static base running as non-root.

## Data

Station data comes from the DVSA's [published list](https://www.gov.uk/government/publications/active-mot-test-stations) of active MOT test stations ([active-mot-stations.csv](active-mot-stations.csv)), loaded into memory at startup. The bundled snapshot was published 26 February 2026. To update it, replace the CSV and rebuild the image — or mount a newer file over the baked-in copy:

```bash
docker run -d -p 3006:3006 \
  -v ./active-mot-stations.csv:/app/data/active-mot-stations.csv:ro \
  devopstom/mcmotfinder:latest
```

Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

## Project layout

```
backend/    Go API server (stdlib only) — also serves the frontend
frontend/   React SPA: index.html, app.jsx, styles.css, vendored libs
Dockerfile  Multi-stage, cross-platform build → distroless image
```

## License

[MIT](LICENSE) — © 2026 Tom O'Connor
