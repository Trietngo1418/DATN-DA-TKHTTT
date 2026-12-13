# Build từ gốc repo: docker build -f web/Dockerfile .
FROM node:26.13.1-slim AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY web/package.json web/
COPY tools/models/package.json tools/models/
RUN npm ci --no-audit --no-fund
COPY web web
# Web import mặt bằng Cơ sở N, tuyến đường và kích thước điện thoại từ tools/models (src, data).
COPY tools/models tools/models
RUN npm run build

FROM caddy:2.11.9-alpine
COPY infra/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/web/dist /srv/web
EXPOSE 80
