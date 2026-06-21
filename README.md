# CVBuilder

CVBuilder is a lightweight, self-hosted resume builder for creating polished CVs directly in the browser and exporting them as PDF.

It is a static web app: no database, no backend, no account system, and no tracking. Drafts are stored locally in the user's browser.

## Features

- Professional CV editor with live preview.
- Browser-based PDF export.
- Profile photo upload with crop, zoom and positioning controls.
- Editable sections for personal data, profile, experience, education, skills and aptitudes.
- Multiple templates, themes, typography controls and layout options.
- JSON import/export for backups and portability.
- Optional charts and visual indicators.
- Docker-ready deployment with Nginx.

## Quick Start

### Docker Compose

```bash
git clone https://github.com/Transcendenceia/cvbuilder.git
cd cvbuilder
docker compose up -d --build
```

Open:

```text
http://localhost:8080
```

Change the published port:

```bash
CVBUILDER_PORT=8766 docker compose up -d --build
```

### Docker

```bash
docker build -t cvbuilder:local .
docker run --rm -p 8080:8080 cvbuilder:local
```

### Local Development

Requirements:

- Node.js 22 or newer
- pnpm, npm or another Node package manager

Using pnpm:

```bash
pnpm install
pnpm dev
```

Run the basic syntax check:

```bash
pnpm check
```

## Deployment Notes

CVBuilder is static. Any static host can serve the `public/` directory:

- Nginx
- Caddy
- Apache
- GitHub Pages
- Cloudflare Pages
- Netlify
- Vercel
- Docker behind a reverse proxy

For production, put it behind HTTPS if users will upload photos or export PDFs with remote assets.

## Data and Privacy

CVBuilder stores drafts in `localStorage` under browser-local keys. Nothing is sent to a server by default.

Images uploaded into the editor are embedded in browser state as data URLs. Large images can make browser storage heavier, so optimized profile images are recommended.

## Backup and Portability

Use **Respaldar** to export the current CV configuration as JSON.

Use **Importar** to restore a previous JSON backup in another browser or deployment.

## Docker Security Defaults

The provided Compose setup runs Nginx with:

- unprivileged Nginx image
- read-only filesystem
- dropped Linux capabilities
- `no-new-privileges`
- tmpfs mounts only where Nginx needs runtime write space

## Project Structure

```text
.
├── public/
│   ├── index.html
│   ├── app.js
│   └── styles.css
├── deploy/
│   └── nginx/
│       └── default.conf
├── Dockerfile
├── compose.yaml
└── package.json
```

## Customization

Edit `public/index.html`, `public/styles.css` and `public/app.js`.

The default example data lives at the top of `public/app.js` in `DEFAULT_CV_DATA`.

## License

MIT
