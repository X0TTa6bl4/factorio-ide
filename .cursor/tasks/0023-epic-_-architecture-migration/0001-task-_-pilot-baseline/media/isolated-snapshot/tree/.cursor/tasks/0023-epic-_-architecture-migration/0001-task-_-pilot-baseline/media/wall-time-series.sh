#!/bin/sh
# Три сопоставимые серии wall time для ./dev/f-logic test (unit contour).
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/../../../../.." && pwd)
OUT="$ROOT/.cursor/tasks/0023-epic-_-architecture-migration/0001-task-_-pilot-baseline/media/wall-time-unit.json"
cd "$ROOT"
series=""
for n in 1 2 3; do
  start=$(date +%s.%N)
  log="/tmp/f-logic-wall-$n.log"
  ./dev/f-logic test 2>&1 | tee "$log" >/dev/null
  end=$(date +%s.%N)
  wall=$(awk -v s="$start" -v e="$end" 'BEGIN { printf "%.3f", e - s }')
  tests=$(awk '/^ℹ tests / { print $3 }' "$log" | tail -1)
  series="${series}{\"run\":${n},\"wallSeconds\":${wall},\"tests\":${tests:-0}},"
done
series=${series%,}
cat >"$OUT" <<EOF
{
  "capturedAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "command": "./dev/f-logic test",
  "series": [${series}]
}
EOF
echo "wrote $OUT"