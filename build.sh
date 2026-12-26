#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
npm ci --no-audit --no-fund
node --test src/api.test.js
npm run build
export CGO_ENABLED=0 GOFLAGS=-buildvcs=false
go mod verify
go test -count=1 ./...
GOOS=linux GOARCH=amd64 go build -trimpath -ldflags='-s -w' -o wellnesslog .
sha256sum wellnesslog >SHA256SUMS
