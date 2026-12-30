FROM docker.io/library/node:24.21.0-alpine AS base

# The pinned Node tag ships Alpine packages and an npm whose vendored dependency
# tree carry fixable HIGH/CRITICAL advisories (openssl 3.5.7, tar, undici,
# brace-expansion, ip-address). "apk add" never upgrades a package that the base
# image already installed, so the OS packages and npm are upgraded explicitly.
# Every stage inherits this layer, including the scanned runtime image.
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

RUN turbo prune --scope=@klicker-uzh/backend-docker --docker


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
RUN pnpm run build --filter=@klicker-uzh/backend-docker


FROM base AS runtime
WORKDIR /app

ARG NODE_ENV="production"
ENV NODE_ENV=${NODE_ENV}

RUN npm i -g --ignore-scripts pnpm@12.11.2 turbo@2.10.11 \
 && node "$(npm root -g)/pnpm/install.js"

COPY --from=deps /app/out/json/ .
COPY --from=deps /app/out/pnpm* .

# pnpm and turbo only install production dependencies; the runtime entrypoint is
# plain `node`. They are removed, together with the pnpm store, its metadata
# cache and npm's cache, in the same RUN that installs: a separate layer would
# keep the ~1.7 GB of build state in the image, and the tooling teardown would
# only white it out. Removing build-only package managers also keeps their
# vendored dependencies out of the scanned runtime image. Toolchain upgrades
# need a coordinated trusted-v3 Playwright action rollout: those remote actions
# and the candidate package.json must agree on pnpm before setup can succeed.
# npm itself goes last: no published npm release (11.20.0, 12.1.0 included)
# vendors a patched brace-expansion (>=5.0.11) or undici (>=6.28.1) yet, and the
# runtime never calls npm or npx, so the scanned image ships without it.
RUN pnpm i --prod --ignore-scripts \
 && npm rm -g --ignore-scripts pnpm turbo \
 && rm -rf /root/.cache/pnpm /root/.local/share/pnpm /root/.npm \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nodejs

COPY --from=builder /app/packages/audit/dist/ /app/packages/audit/dist/
COPY --from=builder /app/packages/prisma/dist/ /app/packages/prisma/dist/
COPY --from=builder /app/packages/grading/dist/ /app/packages/grading/dist/
COPY --from=builder /app/packages/feature-flags/dist/ /app/packages/feature-flags/dist/
COPY --from=builder /app/packages/doc-query-client/dist/ /app/packages/doc-query-client/dist/
COPY --from=builder /app/packages/graphql/dist/ /app/packages/graphql/dist/
# The GraphQL bundle imports these adaptive workspace packages at runtime.
COPY --from=builder /app/packages/adaptive-contract/dist/ /app/packages/adaptive-contract/dist/
COPY --from=builder /app/packages/adaptive-client/dist/ /app/packages/adaptive-client/dist/
COPY --from=builder /app/packages/doc-query-client/dist/ /app/packages/doc-query-client/dist/
COPY --from=builder /app/packages/knowledge-graph/dist/ /app/packages/knowledge-graph/dist/
COPY --from=builder /app/packages/types/dist/ /app/packages/types/dist/
COPY --from=builder /app/packages/util/dist/ /app/packages/util/dist/
COPY --from=builder /app/packages/hatchet/dist/ /app/packages/hatchet/dist/
COPY --from=builder /app/packages/logging/dist/ /app/packages/logging/dist/
COPY --from=builder /app/apps/backend-docker/dist/ /app/apps/backend-docker/dist/

USER nodejs

EXPOSE 3000

CMD node /app/apps/backend-docker/dist/index.js
