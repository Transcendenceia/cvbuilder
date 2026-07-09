# Security

CVBuilder can run as a static client-side app, or with the hosted Node.js server for private multi-user Cloud versions.

It does not include analytics or upload endpoints. Uploaded photos are embedded inside CV JSON snapshots as browser data URLs.

## Threat Model

- User data remains in the browser when using static mode only.
- Host-backed versions are stored on the configured CVBuilder host, separated by authenticated user.
- PDF generation happens in the browser.
- CV content is sent to the host only when the user saves or replaces a Cloud version.
- Local users are stored in `CVBUILDER_DATA_DIR/users.json` with `scrypt` password hashes.
- Sessions are kept in memory and delivered through an `HttpOnly`, `SameSite=Lax` cookie.

## Host Protections

The hosted server includes:

- first-admin setup flow
- public registration disabled by default
- admin-only user creation
- per-user version directories
- atomic JSON writes for users and versions
- request body size limit
- basic login/setup/register rate limiting
- Origin check for mutating browser requests
- `X-Content-Type-Options`, `Referrer-Policy` and `X-Frame-Options` headers
- optional `Secure` cookies through `CVBUILDER_COOKIE_SECURE=1` or `X-Forwarded-Proto: https`

## Deployment Recommendations

- Serve production deployments over HTTPS.
- Set `CVBUILDER_ADMIN_USER` and `CVBUILDER_ADMIN_PASSWORD` for unattended first-admin bootstrap, or create the first admin from the browser setup screen.
- Keep `CVBUILDER_ALLOW_REGISTRATION=0` unless public self-registration is intentional.
- Set `CVBUILDER_COOKIE_SECURE=1` when HTTPS is terminated before the app and the proxy does not set `X-Forwarded-Proto: https`.
- Put the app behind your own authentication layer if it is private and exposed to the internet.
- Back up `CVBUILDER_DATA_DIR` or the `cvbuilder-data` Docker volume.
- Avoid adding third-party scripts unless you trust their data handling.
- Keep the Docker image rebuilt periodically to receive Node base image updates.

## Host Data

The host server stores:

- `users.json` for local accounts.
- `users/<user-id>/versions/*.json` for per-user CV versions.

Legacy root-level `*.json` versions are copied into the first user's version directory on first access. The original files are not deleted.

## Limitations

- Sessions are in memory, so server restart logs users out.
- Hosted snapshots are stored as JSON files, not encrypted application-side.
- The built-in auth is suitable for small self-hosted deployments. For high-risk public deployments, put CVBuilder behind a mature identity provider or reverse-proxy auth.

## Docker Hardening

The included `compose.yaml` uses a non-root container user, a read-only filesystem, dropped capabilities and `no-new-privileges`.

If you customize the container, preserve those settings where possible.
