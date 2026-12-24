FROM node:22-bookworm-slim

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

RUN mkdir -p /pnpm-store

COPY api/package.json api/pnpm-lock.yaml api/.npmrc ./
COPY schema ./vendor/schema

RUN pnpm install --frozen-lockfile

COPY api/tsconfig.json api/vitest.config.ts api/drizzle.config.ts ./
COPY api/drizzle ./drizzle
COPY api/src ./src
COPY api/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x docker-entrypoint.sh

EXPOSE 3000

ENTRYPOINT ["sh", "./docker-entrypoint.sh"]
CMD ["pnpm", "dev"]