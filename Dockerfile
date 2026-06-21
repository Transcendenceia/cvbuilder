FROM nginxinc/nginx-unprivileged:1.29-alpine

LABEL org.opencontainers.image.title="CVBuilder"
LABEL org.opencontainers.image.description="Static resume builder with browser PDF export"
LABEL org.opencontainers.image.source="https://github.com/Transcendenceia/cvbuilder"

COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY public/ /usr/share/nginx/html/

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
