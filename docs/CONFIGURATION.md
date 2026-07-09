# Configuration

CVBuilder can run as a static browser-only app or as a hosted Node.js app with authenticated Cloud versions.

## Static Mode

Static mode serves `public/` from any web server. There is no account system and no server-side storage. Users keep drafts in browser `localStorage` and move data with JSON import/export.

## Hosted Mode

Run the Node host server when you want private versions stored on the CVBuilder host:

```bash
CVBUILDER_PORT=8766 \
CVBUILDER_DATA_DIR=/opt/cvbuilder-data \
pnpm start:host
```

The host stores Cloud versions under `users/<user-id>/versions/` inside `CVBUILDER_DATA_DIR`.

## Docker Compose

The container listens on port `8080`; `CVBUILDER_PORT` controls the host-published port:

```bash
CVBUILDER_PORT=8766 docker compose up -d --build
```

Compose persists host data in the `cvbuilder-data` volume mounted at `/data`.

## First Admin

On first visit, CVBuilder asks you to create the first administrator. For unattended deployments, bootstrap it with:

```bash
CVBUILDER_ADMIN_USER=admin \
CVBUILDER_ADMIN_PASSWORD='change-this-password' \
CVBUILDER_ADMIN_NAME='Admin' \
pnpm start:host
```

## Environment Variables

- `CVBUILDER_HOST`: bind address. Default `0.0.0.0`.
- `CVBUILDER_PORT`: HTTP port. Default `8766` locally and `8080` in Docker.
- `CVBUILDER_PUBLIC_DIR`: static assets directory. Default `public/`.
- `CVBUILDER_DATA_DIR`: stores users and per-user versions.
- `CVBUILDER_ADMIN_USER`: optional first admin username.
- `CVBUILDER_ADMIN_PASSWORD`: optional first admin password.
- `CVBUILDER_ADMIN_NAME`: optional first admin display name.
- `CVBUILDER_ALLOW_REGISTRATION`: set `1` to allow public self-registration. Default `0`.
- `CVBUILDER_COOKIE_SECURE`: set `1` to force `Secure` cookies when behind HTTPS.
- `CVBUILDER_SESSION_TTL_MS`: session lifetime in milliseconds.
- `CVBUILDER_MAX_BODY_BYTES`: maximum JSON snapshot size.
- `CVBUILDER_API_TOKEN`: optional bearer token for automation. Browser users should use cookie sessions.

## Browser Storage

Drafts are stored in `localStorage`:

- `curriculum_studio_data`
- `curriculum_studio_design`
- `curriculum_studio_migration`

Authenticated hosted users get browser-local draft keys prefixed by their user id, so local drafts do not bleed between users on the same browser.

## Backups

Use **Respaldar** to export JSON settings. Use **Importar** to restore them.

Host data should be backed up from `CVBUILDER_DATA_DIR` or from the `cvbuilder-data` Docker volume.
