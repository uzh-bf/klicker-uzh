FROM docker.io/library/node:24.21.0-alpine AS base

RUN apk upgrade --no-cache \
 && apk info --installed 'busybox>=1.37.0-r32' 'libcrypto3>=3.5.10-r0' 'libssl3>=3.5.10-r0'


FROM base AS deps
WORKDIR /app

RUN apk add --no-cache libc6-compat
# pnpm 12 needs native setup for direct child-process execution on Alpine.
RUN npm i -g --ignore-scripts pnpm@12.11.2 turbo@2.10.11 \
 && node "$(npm root -g)/pnpm/install.js"

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/mcp-lecturer ./apps/mcp-lecturer
COPY packages/prisma ./packages/prisma
COPY packages/adaptive-persistence ./packages/adaptive-persistence
COPY packages/adaptive-client ./packages/adaptive-client
COPY packages/adaptive-contract ./packages/adaptive-contract
COPY packages/prisma-data ./packages/prisma-data
COPY packages/util ./packages/util

RUN turbo prune --scope=@klicker-uzh/mcp-lecturer --docker


FROM base AS builder
WORKDIR /app

RUN apk add --no-cache libc6-compat
RUN npm i -g --ignore-scripts pnpm@12.11.2 turbo@2.10.11 \
 && node "$(npm root -g)/pnpm/install.js"

COPY --from=deps /app/out/json/ .
COPY --from=deps /app/out/pnpm* .

RUN pnpm install --frozen-lockfile --ignore-scripts

COPY --from=deps /app/out/full/ .
RUN pnpm run build --filter=@klicker-uzh/mcp-lecturer


FROM base AS runtime
WORKDIR /app

RUN npm i -g --ignore-scripts pnpm@12.11.2 \
 && node "$(npm root -g)/pnpm/install.js"

COPY --from=deps /app/out/json/ .
COPY --from=deps /app/out/pnpm* .

RUN pnpm install --prod --frozen-lockfile --ignore-scripts \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/pnpm \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/pnpm /usr/local/bin/pnpx

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nodejs

COPY --from=builder /app/apps/mcp-lecturer/dist/ /app/apps/mcp-lecturer/dist/
COPY --from=builder /app/packages/prisma/dist/ /app/packages/prisma/dist/
COPY --from=builder /app/packages/util/dist/ /app/packages/util/dist/

USER nodejs

ENV NODE_ENV=production \
    MCP_LECTURER_HOST=0.0.0.0 \
    MCP_LECTURER_PORT=7081

EXPOSE 7081

CMD ["node", "/app/apps/mcp-lecturer/dist/index.js"]
