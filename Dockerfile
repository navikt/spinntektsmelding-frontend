# Install dependencies only when needed
FROM cgr.dev/chainguard/node:latest-dev AS deps
USER root
WORKDIR /app

# Copy only dependency-related files for better layer caching
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./

RUN npm install -g --force --ignore-scripts "$(node -p "require('./package.json').packageManager.split('+')[0]")"

RUN --mount=type=secret,id=NODE_AUTH_TOKEN \
    printf '//npm.pkg.github.com/:_authToken=%s\n' "$(cat /run/secrets/NODE_AUTH_TOKEN)" > /root/.npmrc && \
    pnpm install --frozen-lockfile --ignore-scripts && \
    rm -f /root/.npmrc

# Rebuild the source code only when needed
FROM cgr.dev/chainguard/node:latest-dev AS builder
USER root
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules

# Copy source files (tests excluded via .dockerignore)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml next.config.js tsconfig.json ./
COPY public ./public
COPY pages ./pages
COPY components ./components
COPY state ./state
COPY utils ./utils
COPY validators ./validators
COPY schema ./schema
COPY config ./config
COPY styles ./styles
COPY next-logger.config.mjs ./

ARG BUILDMODE
ENV BUILDMODE=${BUILDMODE}

# Next.js collects completely anonymous telemetry data about general usage.
# Learn more here: https://nextjs.org/telemetry
# Uncomment the following line in case you want to disable telemetry during the build.
ENV NEXT_TELEMETRY_DISABLED=1

ENV NODE_ENV=${BUILDMODE}

RUN echo "BUILDMODE" "${BUILDMODE}"

COPY ${BUILDMODE}.env .env

RUN npm install -g --force --ignore-scripts "$(node -p "require('./package.json').packageManager.split('+')[0]")"

RUN --mount=type=cache,target=/app/.next/cache \
    pnpm build

# Production image, copy all the files and run next
FROM cgr.dev/chainguard/node:latest AS runner
WORKDIR /app

ENV NODE_ENV=production
# Uncomment the following line in case you want to disable telemetry during runtime.
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=builder --chown=node:node --chmod=0555 /app/public ./public

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=node:node --chmod=0555 /app/.next/standalone ./
COPY --from=builder --chown=node:node --chmod=0555 /app/.next/static ./.next/static

USER node

RUN --network=none --mount=type=bind,source=scripts/smoke-test-pino-socket.mjs,target=/app/smoke-test-pino-socket.mjs \
    ["node", "/app/smoke-test-pino-socket.mjs"]

EXPOSE 3000

ENV PORT=3000

CMD ["server.js"]
