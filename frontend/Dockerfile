# =============================================================================
# Smart City — Frontend
# Multi-stage Dockerfile: build 3 apps → single nginx container
#
# Stage 1 (base):      install all dependencies via pnpm workspaces
# Stage 2 (builder):   build citizen, technician, admin
# Stage 3 (production):nginx serves the 3 static builds
# =============================================================================

# ── Stage 1: base ─────────────────────────────────────────────────────────────
FROM node:20-alpine AS base

# Enable pnpm via corepack (built into Node 20)
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Copy workspace manifests first (better layer cache)
COPY package.json pnpm-workspace.yaml ./

# Copy all package.json files before installing
COPY packages/types/package.json      ./packages/types/
COPY packages/api-client/package.json ./packages/api-client/
COPY packages/ui/package.json         ./packages/ui/
COPY packages/auth-ui/package.json    ./packages/auth-ui/
COPY apps/citizen/package.json        ./apps/citizen/
COPY apps/technician/package.json     ./apps/technician/
COPY apps/admin/package.json          ./apps/admin/

# Install all dependencies (no postinstall scripts for ci speed)
RUN pnpm install --frozen-lockfile --ignore-scripts 2>/dev/null || pnpm install --ignore-scripts

# ── Stage 2: builder ──────────────────────────────────────────────────────────
FROM base AS builder

# Copy full source
COPY . .

# Build args — API URL injected at build time
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}

# Build shared packages first, then the 3 apps
RUN pnpm --filter @smartcity/types      run build 2>/dev/null || true && \
    pnpm --filter @smartcity/api-client run build 2>/dev/null || true && \
    pnpm --filter @smartcity/ui         run build 2>/dev/null || true && \
    pnpm --filter @smartcity/citizen    run build && \
    pnpm --filter @smartcity/technician run build && \
    pnpm --filter @smartcity/admin      run build

# ── Stage 3: production ──────────────────────────────────────────────────────
FROM node:20-alpine AS production

WORKDIR /app

COPY --from=builder /app/apps/citizen/dist ./citizen
COPY --from=builder /app/apps/technician/dist ./technician
COPY --from=builder /app/apps/admin/dist ./admin
COPY server.mjs .

ENV NODE_ENV=production
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1

CMD ["node", "server.mjs"]
