FROM docker.io/library/node:24.21.0-alpine AS base

# See apps/backend-docker/Dockerfile: patched Alpine packages and npm for every
# stage, including any scanned runtime image.
RUN apk upgrade --no-cache \
 && apk info --installed 'busybox>=1.37.0-r32' 'libcrypto3>=3.5.10-r0' 'libssl3>=3.5.10-r0' \
 && npm i -g --ignore-scripts npm@11.19.1


FROM base AS deps
WORKDIR /app

RUN apk add --no-cache libc6-compat
RUN apk update

# pnpm 12 needs native setup for direct child-process execution on Alpine.
RUN npm i -g --ignore-scripts pnpm@12.11.2 turbo@2.10.11 \
 && node "$(npm root -g)/pnpm/install.js"

COPY . .

RUN turbo prune --scope=@klicker-uzh/hatchet-worker-general --docker


FROM base AS builder
WORKDIR /app

RUN apk add --no-cache libc6-compat
RUN apk update

RUN npm i -g --ignore-scripts pnpm@12.11.2 turbo@2.10.11 \
 && node "$(npm root -g)/pnpm/install.js"

COPY --from=deps /app/out/json/ .
COPY --from=deps /app/out/pnpm* .

RUN pnpm i --ignore-scripts

ARG NODE_ENV="production"

COPY --from=deps /app/out/full/ .
RUN pnpm run build --filter=@klicker-uzh/hatchet-worker-general


FROM base AS runtime
WORKDIR /app

ARG NODE_ENV="production"
ENV NODE_ENV=${NODE_ENV}

RUN npm i -g --ignore-scripts pnpm@12.11.2 turbo@2.10.11 \
 && node "$(npm root -g)/pnpm/install.js"

COPY --from=deps /app/out/json/ .
COPY --from=deps /app/out/pnpm* .

# See apps/backend-docker/Dockerfile: the install, the toolchain teardown and
# the cache removal share one RUN so no build state lands in a committed layer.
RUN pnpm i --prod --ignore-scripts \
 && npm rm -g --ignore-scripts pnpm turbo \
 && rm -rf /root/.cache/pnpm /root/.local/share/pnpm /root/.npm \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nodejs

COPY --from=builder /app/packages/audit/dist/ /app/packages/audit/dist/
COPY --from=builder /app/packages/hatchet/dist/ /app/packages/hatchet/dist/
COPY --from=builder /app/packages/feature-flags/dist/ /app/packages/feature-flags/dist/
COPY --from=builder /app/packages/graphql/dist/ /app/packages/graphql/dist/
# The GraphQL bundle imports these adaptive workspace packages at runtime.
COPY --from=builder /app/packages/adaptive-contract/dist/ /app/packages/adaptive-contract/dist/
COPY --from=builder /app/packages/adaptive-client/dist/ /app/packages/adaptive-client/dist/
COPY --from=builder /app/packages/doc-query-client/dist/ /app/packages/doc-query-client/dist/
COPY --from=builder /app/packages/knowledge-graph/dist/ /app/packages/knowledge-graph/dist/
COPY --from=builder /app/packages/prisma/dist/ /app/packages/prisma/dist/
COPY --from=builder /app/packages/types/dist/ /app/packages/types/dist/
COPY --from=builder /app/packages/util/dist/ /app/packages/util/dist/
COPY --from=builder /app/packages/grading/dist/ /app/packages/grading/dist/
COPY --from=builder /app/packages/logging/dist/ /app/packages/logging/dist/
COPY --from=builder /app/apps/hatchet-worker-general/dist/ /app/apps/hatchet-worker-general/dist/

USER nodejs

EXPOSE 3000

CMD ["node", "/app/apps/hatchet-worker-general/dist/index.js"]
