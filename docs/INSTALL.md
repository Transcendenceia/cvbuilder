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
