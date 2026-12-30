#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

unformatted="$(gofmt -l .)"
if test -n "$unformatted"; then
  echo "gofmt needed on:" >&2
  echo "$unformatted" >&2
  exit 1
fi

go vet ./...
go test ./...
if [ ! -d frontend/node_modules ]; then
  pnpm --dir frontend install --frozen-lockfile
fi
pnpm --dir frontend test -- --run