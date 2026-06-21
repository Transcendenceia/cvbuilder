# Security

CVBuilder is a static client-side app. It does not include authentication, a database, upload endpoints or analytics.

## Threat Model

- User data remains in the browser by default.
- Uploaded photos are read locally and stored in browser state as data URLs.
- PDF generation happens in the browser.
- No CV content is sent to the host server by the application itself.

## Deployment Recommendations

- Serve over HTTPS for public deployments.
- Put the app behind your own authentication layer if it is private.
- Use a reverse proxy such as Caddy, Nginx or Traefik for TLS.
- Avoid adding third-party scripts unless you trust their data handling.
- Keep the Docker image rebuilt periodically to receive Nginx base image updates.

## Docker Hardening

The included `compose.yaml` uses a read-only container filesystem, drops capabilities and enables `no-new-privileges`.

If you customize the container, preserve those settings where possible.
