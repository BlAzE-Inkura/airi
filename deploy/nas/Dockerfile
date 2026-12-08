# syntax=docker/dockerfile:1.7
#
# NAS image for AIRI's web stage (apps/stage-web).
# Build context = repository root:  docker build -f deploy/nas/Dockerfile .
#
# Differences to apps/stage-web/Dockerfile (upstream):
#   - skips the docs site and the Histoire UI storybook (not needed on the NAS, saves build time),
#   - nginx also reverse-proxies /openclaw/v1/ (OpenClaw gateway) and /unspeech/ (ElevenLabs relay),
#   - the gateway token and the optional ElevenLabs key are injected by nginx at container start, never baked into the image,
#   - index.html loads deploy/nas/nas-defaults.js before the app, to seed first-run settings.

FROM node:24.22.1-trixie AS build-stage

WORKDIR /app

ARG VITE_ENABLE_ANALYTICS=false
ENV VITE_ENABLE_ANALYTICS=${VITE_ENABLE_ANALYTICS}

RUN apt-get update && apt-get install -y --no-install-recommends build-essential ca-certificates curl python3 python3-setuptools \
 && update-ca-certificates \
 && rm -rf /var/lib/apt/lists/*

RUN corepack enable

ENV pnpm_config_store_dir=/root/.pnpm-store

# Only the lockfile decides this layer, so a source change does not download dependencies again.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY patches/ ./patches/
RUN --mount=type=cache,id=pnpm-store,target=/root/.pnpm-store \
    pnpm fetch

COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/root/.pnpm-store \
    pnpm install --frozen-lockfile --offline

RUN pnpm -F @proj-airi/stage-web run build

FROM nginx:stable-alpine AS production-stage

COPY --from=build-stage /app/apps/stage-web/dist /usr/share/nginx/html

# The official nginx image runs envsubst over /etc/nginx/templates/*.template at start
# and writes the result to /etc/nginx/conf.d/ (only variables that exist in the environment are replaced).
COPY deploy/nas/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/nas/nas-defaults.js /usr/share/nginx/html/nas-defaults.js

# ELEVENLABS_API_KEY must exist so envsubst replaces it. Empty keeps the browser Authorization header.
ENV AIRI_LISTEN=127.0.0.1:8095 \
    OPENCLAW_UPSTREAM=http://127.0.0.1:18789 \
    UNSPEECH_UPSTREAM=http://127.0.0.1:5933 \
    ELEVENLABS_API_KEY=

EXPOSE 8095
CMD ["nginx", "-g", "daemon off;"]
