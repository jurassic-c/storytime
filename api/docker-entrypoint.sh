#!/bin/sh
set -e

pnpm install --frozen-lockfile

if [ -n "${DATABASE_URL:-}" ]; then
  pnpm exec tsx src/scripts/startup-migrate.ts -- "$@"
fi

exec "$@"