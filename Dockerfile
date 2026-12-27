# syntax=docker/dockerfile:1.7
# Base image is a build argument so Dependabot / CI can bump it; pin with @sha256:<digest> in your registry mirror
# for fully reproducible builds.
ARG NODE_IMAGE=node:22-alpine

# ---- build: compile the SPA and bundle the server (dev dependencies live ONLY here)
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# ---- deps: production dependencies only, no lifecycle scripts executed
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ---- runtime: no npm/corepack/yarn, non-root numeric user, read-only friendly
FROM ${NODE_IMAGE} AS run
LABEL org.opencontainers.image.title="arasteh-api" \
      org.opencontainers.image.source="https://github.com/your-org/arasteh"
ENV NODE_ENV=production DATA_DIR=/var/lib/arasteh
WORKDIR /app
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn* /usr/local/bin/yarn* \
 && addgroup -g 10001 -S app && adduser -u 10001 -S -G app -H -s /sbin/nologin app \
 && mkdir -p /var/lib/arasteh && chown 10001:10001 /var/lib/arasteh
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
COPY --from=build /app/db ./db
COPY package.json ./
USER 10001:10001
EXPOSE 3000
STOPSIGNAL SIGTERM
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=5 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/healthz"]
CMD ["node", "dist-server/server.mjs"]
