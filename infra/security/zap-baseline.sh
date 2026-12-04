#!/usr/bin/env bash
# OWASP ZAP baseline scan (ATOL-641): passive scan of a running API and, optionally, the built web app.
#
#   API_URL=http://host.docker.internal:3100 WEB_URL=http://host.docker.internal:4173 \
#   OUT_DIR=/path/outside/the/repo infra/security/zap-baseline.sh
#
# The ZAP container reaches the host as host.docker.internal. Reports (HTML, MD, JSON) are written to OUT_DIR, which
# must be OUTSIDE the repository (they are not committed). Rules and justified ignores: .zap/rules.tsv.
# Exit code: 0 = no FAIL-level (High) alert, 1 = at least one, 2 = ZAP could not run.
# How to start the targets: docs/process/04-test-strategy.md, "Permission, IDOR and ZAP baseline".
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
IMAGE="${ZAP_IMAGE:-ghcr.io/zaproxy/zaproxy:stable}"
API_URL="${API_URL:-http://host.docker.internal:3000}"
WEB_URL="${WEB_URL:-}"
OUT_DIR="${OUT_DIR:?set OUT_DIR to a folder outside the repository}"
MINUTES="${ZAP_MINUTES:-2}"

mkdir -p "$OUT_DIR"
case "$(cd "$OUT_DIR" 2>/dev/null && pwd)" in
  "$ROOT"/*) echo "OUT_DIR must be outside the repository" >&2; exit 2 ;;
esac
mkdir -p "$OUT_DIR"
# absolute path Docker understands (Git Bash: C:/...; Linux/macOS: plain)
ABS_OUT="$(cd "$OUT_DIR" && { pwd -W 2>/dev/null || pwd; })"
cp "$ROOT/.zap/rules.tsv" "$OUT_DIR/rules.tsv"

# Git Bash on Windows rewrites /zap/... paths unless told not to
export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
docker image inspect "$IMAGE" >/dev/null 2>&1 || docker pull "$IMAGE" || { echo "cannot pull $IMAGE" >&2; exit 2; }

status=0
scan() { # name url
  local name="$1" url="$2"
  echo "== ZAP baseline: $name ($url)"
  docker run --rm --add-host=host.docker.internal:host-gateway \
    -v "$ABS_OUT:/zap/wrk:rw" "$IMAGE" \
    zap-baseline.py -t "$url" -c rules.tsv -m "$MINUTES" -I \
    -r "$name.html" -w "$name.md" -J "$name.json"
  local rc=$?
  echo "== $name exit code $rc (0 clean, 1 FAIL alert, 2 WARN only)"
  # 0 clean, 1 FAIL-level alert, 2 warnings only; anything else means ZAP itself did not run
  case "$rc" in 0|2) ;; 1) status=1 ;; *) status=2 ;; esac
  # release gate: no High (riskcode 3) alert in the JSON report
  local high
  high=$(grep -o '"riskcode": *"3"' "$OUT_DIR/$name.json" 2>/dev/null | wc -l | tr -d ' ')
  echo "== $name High alerts: ${high:-?}"
  [ "${high:-0}" != 0 ] && [ "$status" = 0 ] && status=1
  return 0
}

[ -z "${SKIP_API:-}" ] && scan api "${API_URL%/}/api/v1/health"
[ -n "$WEB_URL" ] && scan web "${WEB_URL%/}/"
exit "$status"
