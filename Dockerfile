FROM node:22-alpine

LABEL org.opencontainers.image.title="CVBuilder"
LABEL org.opencontainers.image.description="Self-hosted resume builder with private Cloud versions"
LABEL org.opencontainers.image.source="https://github.com/Transcendenceia/cvbuilder"

WORKDIR /app

ENV NODE_ENV=production
ENV CVBUILDER_HOST=0.0.0.0
ENV CVBUILDER_PORT=8080
ENV CVBUILDER_DATA_DIR=/data

COPY public/ /app/public/
COPY server.mjs package.json LICENSE README.md /app/

RUN mkdir -p /data && chown -R node:node /app /data

USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.mjs"]
