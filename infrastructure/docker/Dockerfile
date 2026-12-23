# syntax=docker/dockerfile:1.7
FROM node:22.23.3-bookworm AS manifests
ENV NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1 PATH=/opt/tools/node_modules/.bin:$PATH
RUN npm install --prefix /opt/tools --no-audit --no-fund pnpm@10.28.2
WORKDIR /workspace
COPY package.json pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/config/package.json packages/config/
COPY packages/shared/package.json packages/shared/

FROM manifests AS resolve
RUN pnpm install --lockfile-only --ignore-scripts

FROM scratch AS lockfile
COPY --from=resolve /workspace/pnpm-lock.yaml /

FROM manifests AS tools
COPY pnpm-lock.yaml ./
RUN --mount=type=cache,id=ordex-bi-pnpm,target=/store pnpm install --store-dir=/store --frozen-lockfile
COPY . .
RUN pnpm db:generate && chown -R node:node /workspace/apps
USER node

FROM tools AS web-dev
WORKDIR /workspace/apps/web
CMD ["pnpm","exec","next","dev","-H","0.0.0.0","-p","3100"]

FROM tools AS api-dev
WORKDIR /workspace/apps/api
CMD ["pnpm","dev"]

FROM tools AS web-build
RUN pnpm --filter @ordex-bi/web build

FROM tools AS api-build
RUN pnpm --filter @ordex-bi/api build

FROM tools AS web-prod
ENV NODE_ENV=production
WORKDIR /workspace/apps/web
COPY --from=web-build --chown=node:node /workspace/apps/web/.next .next
CMD ["pnpm","exec","next","start","-H","0.0.0.0","-p","3100"]

FROM tools AS api-prod
ENV NODE_ENV=production
WORKDIR /workspace/apps/api
COPY --from=api-build --chown=node:node /workspace/apps/api/dist dist
CMD ["node","dist/main.js"]
