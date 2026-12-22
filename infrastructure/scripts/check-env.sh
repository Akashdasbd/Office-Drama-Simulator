#!/usr/bin/env sh
set -eu

if [ ! -f .env ]; then
  echo "No .env found. Copy .env.example to .env and replace development secrets." >&2
  exit 1
fi

if grep -q "replace-with-at-least-32-random-characters" .env; then
  echo "WARNING: .env still contains placeholder secrets. Replace them before production use." >&2
fi

echo "Environment file exists: .env"
