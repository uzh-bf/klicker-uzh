FROM docker.io/library/node:24.21.0-alpine AS base

# See apps/backend-docker/Dockerfile: patched Alpine packages and npm for every
# stage, including any scanned runtime image.
RUN apk upgrade --no-cache \
 && apk info --installed 'busybox>=1.37.0-r32' 'libcrypto3>=3.5.10-r0' 'libssl3>=3.5.10-r0' \
 && npm i -g --ignore-scripts npm@11.19.1

ARG NODE_ENV production
ENV NODE_ENV $NODE_ENV

FROM base AS builder
WORKDIR /app

RUN apk add --no-cache libc6-compat
RUN apk update

# pnpm 12 needs native setup for direct child-process execution on Alpine.
RUN npm i -g --ignore-scripts pnpm@12.11.2 turbo@2.10.11 \
 && node "$(npm root -g)/pnpm/install.js"

COPY . .

RUN turbo prune --scope=@klicker-uzh/auth --docker


FROM base AS installer
WORKDIR /app

RUN apk add --no-cache libc6-compat
RUN apk update

RUN npm i -g --ignore-scripts pnpm@12.11.2 turbo@2.10.11 \
 && node "$(npm root -g)/pnpm/install.js"

COPY --from=builder /app/out/json/ .
COPY --from=builder /app/out/pnpm* .

RUN pnpm i --ignore-scripts

ARG NODE_ENV="production"
ARG NEXTAUTH_URL
ARG EDUID_CLIENT_ID
ARG EDUID_WELL_KNOWN
ARG NEXT_PUBLIC_EDUID_ID
ARG NEXT_PUBLIC_ENV=production
ARG NEXT_PUBLIC_GROWTHBOOK_API_HOST
ARG NEXT_PUBLIC_GROWTHBOOK_CLIENT_KEY
ENV NEXT_PUBLIC_ENV=${NEXT_PUBLIC_ENV}
ENV NEXT_PUBLIC_GROWTHBOOK_API_HOST=${NEXT_PUBLIC_GROWTHBOOK_API_HOST}
ENV NEXT_PUBLIC_GROWTHBOOK_CLIENT_KEY=${NEXT_PUBLIC_GROWTHBOOK_CLIENT_KEY}

COPY --from=builder /app/out/full/ .
COPY --from=builder /app/apps/auth/.env.production /app/apps/auth/.env.production
COPY --from=builder /app/util/deployment-build-env.mjs /app/util/deployment-build-env.mjs
ARG KLICKER_PREVIEW_BUILD_ENV_JSON
ARG KLICKER_DEPLOYMENT_BUILD_ENV_JSON
RUN node util/deployment-build-env.mjs --app auth -- pnpm run build --filter=@klicker-uzh/auth


FROM base AS runner
WORKDIR /app

# Standalone servers run Node directly; package managers are build tools.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs
USER nextjs

COPY --from=installer /app/apps/auth/next.config.mjs .
COPY --from=installer /app/apps/auth/package.json .

COPY --from=installer --chown=nextjs:nodejs /app/apps/auth/.next/standalone ./
COPY --from=installer --chown=nextjs:nodejs --chmod=550 /app/apps/auth/.next/static ./apps/auth/.next/static
COPY --from=installer --chown=nextjs:nodejs --chmod=550 /app/apps/auth/public ./apps/auth/public

ARG NODE_ENV="production"
ENV NEXT_TELEMETRY_DISABLED 1

EXPOSE 3000

CMD node apps/auth/server.js
