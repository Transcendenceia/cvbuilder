# Installation

## Option 1: Docker Compose

```bash
git clone https://github.com/Transcendenceia/cvbuilder.git
cd cvbuilder
docker compose up -d --build
```

Open `http://localhost:8080`.

To use another host port:

```bash
CVBUILDER_PORT=3000 docker compose up -d --build
```

## Option 2: Docker Run

```bash
docker build -t cvbuilder:local .
docker run -d --name cvbuilder --restart unless-stopped -p 8080:8080 cvbuilder:local
```

## Option 3: Static Hosting

Upload the contents of `public/` to any static web server.

Example with Python for local testing:

```bash
cd public
python3 -m http.server 8080
```

## Option 4: Desktop App

Installable desktop builds are generated with Electron and electron-builder.

Requirements:

- Node.js 22 or newer
- pnpm through Corepack

```bash
git clone https://github.com/Transcendenceia/cvbuilder.git
cd cvbuilder
corepack enable
pnpm install
pnpm vendor:sync
pnpm icons:generate
pnpm check
```

Build for the current OS:

```bash
pnpm dist
```

Build platform-specific packages:

```bash
pnpm dist:win
pnpm dist:mac
pnpm dist:linux
```

Artifacts are written to `release/`:

- Windows: `CVBuilder Setup <version>.exe`
- macOS: `.dmg` and `.zip`
- Linux: `.AppImage` and `.deb`

Unsigned Windows and macOS builds may show operating-system trust warnings until you sign them with your own certificate or Apple Developer ID.

## Reverse Proxy Example: Caddy

```caddyfile
cvbuilder.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

## Reverse Proxy Example: Nginx

```nginx
server {
    listen 80;
    server_name cvbuilder.example.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
