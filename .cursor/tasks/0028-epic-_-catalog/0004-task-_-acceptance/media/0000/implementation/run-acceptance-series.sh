#!/bin/sh
set -eu
ROOT="/Users/maksimbazlov/My projects/f logic"
IMPL="$ROOT/.cursor/tasks/0028-epic-_-catalog/0004-task-_-acceptance/media/0000/implementation"
cd "$ROOT"

run_one() {
  name=$1
  shift
  docker ps --no-trunc
  echo "=== START $name $(date -u +%Y-%m-%dT%H:%M:%SZ) ===" >&2
  set +e
  "$@" > "$IMPL/$name.log" 2>&1
  code=$?
  set -e
  echo "=== END $name exit=$code ===" >&2
  echo "$code" > "$IMPL/$name.exit"
  return "$code"
}

run_one suite ./dev/f-logic --timeout 600 test:select \
  --file test/module/catalog/profile.test.mjs \
  --file test/module/catalog/channels.test.mjs \
  --file test/contract/catalog/search.test.mjs \
  --file test/unit/signal-catalog/chooser-review.test.mjs \
  --file test/unit/signal-catalog/contract.test.mjs \
  --file test/unit/signal-catalog/errors.test.mjs \
  --file test/unit/signal-catalog/format.test.mjs \
  --file test/unit/signal-catalog/runtime-evidence.test.mjs \
  --file test/unit/signal-catalog/snapshot.test.mjs

run_one full ./dev/f-logic --timeout 1800 test:full

run_one architecture ./dev/f-logic --timeout 180 test:select --file test/unit/architecture.test.mjs

run_one registry ./dev/f-logic --timeout 600 test:select \
  --file test/integration/runner-acceptance.test.mjs \
  --name "RUN-F4 — полный набор без фикстур"

echo ALL_DONE