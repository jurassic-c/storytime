FROM mcr.microsoft.com/playwright:v1.49.1-noble

RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY playwright.config.ts ./
COPY auth-helpers.ts ./
COPY helpers ./helpers/
COPY *.spec.ts ./

CMD ["pnpm", "exec", "playwright", "test"]