FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/arcivo

FROM base AS build
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/extension/package.json apps/extension/
RUN npm ci --include=dev --no-audit --no-fund
COPY apps/api/ apps/api/
COPY apps/web/ apps/web/
RUN npm run prisma:generate --workspace=apps/api && npm run build:api && npm run build:web
RUN npm prune --omit=dev --ignore-scripts --no-audit --no-fund

FROM base
ENV NODE_ENV=production ARCIVO_SERVE_WEB=true PORT=8080
COPY --from=build /srv/arcivo/node_modules ./node_modules
COPY --from=build /srv/arcivo/apps/api ./apps/api
COPY --from=build /srv/arcivo/apps/web/dist ./apps/web/dist
USER node
EXPOSE 8080
CMD ["node", "apps/api/scripts/supabase.mjs", "start"]
