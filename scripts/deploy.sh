#!/usr/bin/env bash
# Server-side deploy: verifies the cosign signature of every image BEFORE starting it, waits for health,
# and rolls back automatically to the previous release if the new one does not become healthy.
# usage: ./scripts/deploy.sh vX.Y.Z owner/repo      (run from the deployment directory; needs docker + cosign)
set -euo pipefail

TAG="${1:?usage: deploy.sh vX.Y.Z owner/repo}"
REPO="${2:?usage: deploy.sh vX.Y.Z owner/repo}"
[[ "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "refusing: invalid tag '$TAG'" >&2; exit 2; }
[[ "$REPO" =~ ^[a-z0-9._-]+/[a-z0-9._-]+$ ]] || { echo "refusing: invalid repository '$REPO'" >&2; exit 2; }

cd "$(dirname "$0")/.."
API="ghcr.io/${REPO}-api:${TAG}"
GW="ghcr.io/${REPO}-gateway:${TAG}"
STATE=.deploy-current

echo "▶ verifying signatures (keyless, issued by this repo's release workflow)…"
for img in "$API" "$GW"; do
  cosign verify \
    --certificate-identity-regexp "^https://github\.com/${REPO}/\.github/workflows/release\.yml@refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$" \
    --certificate-oidc-issuer https://token.actions.githubusercontent.com \
    "$img" >/dev/null
  echo "  ✓ $img"
done

PREV_API=""; PREV_GW=""
[ -f "$STATE" ] && read -r PREV_API PREV_GW < "$STATE" || true

deploy() { # $1 api image, $2 gateway image
  export API_IMAGE="$1" GATEWAY_IMAGE="$2"
  docker compose --profile edge pull app gateway
  docker compose --profile edge up -d --no-build --remove-orphans
}
healthy() {
  local cid status
  cid="$(docker compose ps -q app)"
  for _ in $(seq 1 60); do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$cid" 2>/dev/null || echo missing)"
    [ "$status" = "healthy" ] && return 0
    sleep 2
  done
  return 1
}

echo "▶ deploying $TAG…"
deploy "$API" "$GW"
if healthy; then
  echo "$API $GW" > "$STATE"
  echo "✅ $TAG is healthy"
else
  echo "✖ $TAG did not become healthy" >&2
  if [ -n "$PREV_API" ]; then
    echo "↩ rolling back to $PREV_API" >&2
    deploy "$PREV_API" "$PREV_GW"
    healthy && echo "rollback healthy" >&2 || echo "ROLLBACK ALSO UNHEALTHY — intervene manually" >&2
  fi
  exit 1
fi
