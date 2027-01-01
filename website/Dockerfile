# Stage 1: Build
FROM oven/bun:alpine AS builder

WORKDIR /app

COPY package.json bun.lock* ./

RUN bun install

COPY . .

# Build with node adapter
ENV ADAPTER=node

# Shown on the About page
ARG CI_COMMIT_SHORT_SHA=

RUN bun run build

# The build bundles the devDependencies it uses, so only the rest are needed to run it
RUN rm -rf node_modules && bun install --production --ignore-scripts

# Stage 2: Runtime
FROM oven/bun:alpine

WORKDIR /app

COPY --from=builder /app/build ./build
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules

ENV PORT=3000
EXPOSE 3000

# PUBLIC_* and ORIGIN env vars are read at runtime by SvelteKit's dynamic env module
CMD ["bun", "/app/build/index.js"]
