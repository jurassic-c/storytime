#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

COMPOSE=(docker compose -f docker-compose.yml)

editor_container_id() {
  "${COMPOSE[@]}" ps -q editor 2>/dev/null || true
}

EDITOR_CID="$(editor_container_id)"
if [ -z "$EDITOR_CID" ]; then
  echo "editor container is not running; start the stack with: docker compose up -d editor" >&2
  exit 1
fi

if ! docker exec "$EDITOR_CID" grep -q onNodeDoubleClick /app/src/features/story-workspace/act-scene-canvas.tsx; then
  echo "editor container does not see host bind-mounted sources (missing onNodeDoubleClick in act-scene-canvas.tsx)" >&2
  exit 1
fi

echo "compose dev mount smoke: OK"