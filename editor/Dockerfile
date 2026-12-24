FROM node:22-bookworm-slim

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

RUN mkdir -p /pnpm-store

COPY editor/package.json editor/pnpm-lock.yaml editor/.npmrc ./
COPY play-runtime ./vendor/play-runtime
COPY schema ./vendor/schema

RUN pnpm install --frozen-lockfile

RUN cd vendor/play-runtime && pnpm install --frozen-lockfile

COPY editor/index.html editor/vite.config.ts editor/tsconfig.json editor/tsconfig.node.json editor/components.json editor/postcss.config.js editor/tailwind.config.js ./
COPY editor/src ./src
COPY editor/docker-entrypoint.sh ./docker-entrypoint.sh

RUN chmod +x docker-entrypoint.sh

EXPOSE 5173

ENTRYPOINT ["sh", "./docker-entrypoint.sh"]
CMD ["pnpm", "dev"]