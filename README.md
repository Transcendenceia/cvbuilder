# CVBuilder

CVBuilder is a lightweight, self-hosted resume builder for creating polished CVs in the browser and exporting them as PDF.

It can run in two modes:

- Hosted mode: Node.js server with authenticated private Cloud versions.
- Static mode: browser-only editor with local drafts and JSON import/export.

## Features

- Professional CV editor with live preview.
- Browser-based PDF export.
- Profile photo upload with crop, zoom and positioning controls.
- Editable sections for personal data, profile, experience, education, skills and aptitudes.
- Multiple templates, themes, typography controls and layout options.
- Local browser drafts plus JSON import/export.
- Optional authenticated multi-user Cloud versions for self-hosted deployments.
- Optional charts and visual indicators.
- Docker-ready hosted deployment.
- Installable desktop app builds for Windows, macOS and Linux.

## Quick Start

### Docker Compose

```bash
git clone https://github.com/Transcendenceia/cvbuilder.git
cd cvbuilder
CVBUILDER_ADMIN_USER=admin \
CVBUILDER_ADMIN_PASSWORD='change-this-password' \
docker compose up -d --build
```

Open:

```text
http://localhost:8766
```

Change the published port:

```bash
CVBUILDER_PORT=3000 docker compose up -d --build
```

### Local Hosted Server

```bash
corepack enable
pnpm install
CVBUILDER_DATA_DIR=.cvbuilder-data pnpm start:host
```

Open `http://localhost:8766`.

### Static Hosting

Upload the contents of `public/` to any static web server. Static mode does not include accounts or Cloud versions; users can save browser-local drafts and export/import JSON backups.

### Local Development

```bash
corepack enable
pnpm install
pnpm vendor:sync
pnpm dev
```

Run validation:

```bash
pnpm check
```

## Desktop App

Run it locally:

```bash
pnpm desktop
```

Build installers for the current platform:

```bash
pnpm dist
```

Platform-specific builds:

```bash
pnpm dist:win
pnpm dist:mac
pnpm dist:linux
```

Generated desktop artifacts are written to `release/`.

## Data And Privacy

Browser drafts are stored in `localStorage` under browser-local keys. Hosted Cloud versions are stored as JSON files under `CVBUILDER_DATA_DIR`, separated by authenticated user.

Images uploaded into the editor are embedded in CV JSON snapshots as data URLs. Large images can make browser storage and hosted snapshots heavier, so optimized profile images are recommended.

Use **Respaldar** to export the current CV configuration as JSON. Use **Importar** to restore a JSON backup in another browser or deployment.

## Hosted Configuration

On first visit, create the first administrator in the access screen. For unattended deployments, set:

```bash
CVBUILDER_ADMIN_USER=admin
CVBUILDER_ADMIN_PASSWORD='change-this-password'
CVBUILDER_ADMIN_NAME='Admin'
```

Useful environment variables:

- `CVBUILDER_PORT`: HTTP port, default `8766` locally and `8080` in Docker.
- `CVBUILDER_HOST`: bind host, default `0.0.0.0`.
- `CVBUILDER_DATA_DIR`: stores users and per-user versions.
- `CVBUILDER_COOKIE_SECURE`: set `1` when the app is served through HTTPS and the proxy does not set `X-Forwarded-Proto: https`.
- `CVBUILDER_ALLOW_REGISTRATION`: set `1` to allow public self-registration. Default is closed registration.
- `CVBUILDER_SESSION_TTL_MS`: session lifetime in milliseconds.
- `CVBUILDER_MAX_BODY_BYTES`: maximum JSON snapshot size.

## Docker Security Defaults

The provided Compose setup runs the Node host server with:

- non-root `node` user
- persistent `/data` volume
- read-only container filesystem
- dropped Linux capabilities
- `no-new-privileges`
- healthcheck against `/api/health`

## Project Structure

```text
.
├── public/
│   ├── index.html
│   ├── app.js
│   ├── styles.css
│   └── vendor/
├── electron/
│   └── main.cjs
├── build/
│   ├── icon.ico
│   └── icon.png
├── scripts/
│   ├── generate-icons.mjs
│   ├── smoke-host.mjs
│   └── sync-vendor-assets.mjs
├── server.mjs
├── Dockerfile
├── compose.yaml
└── package.json
```

## Customization

Edit `public/index.html`, `public/styles.css` and `public/app.js`.

The starter example data lives at the top of `public/app.js` in `DEFAULT_CV_DATA`. Do not commit private CVs, phone numbers, credentials or live deployment config; import private CV JSON through the UI or seed it in the host data directory.

## License

MIT
