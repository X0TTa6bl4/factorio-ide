#!/bin/sh
set -eu
IMPL=".cursor/tasks/0028-epic-_-catalog/0003-task-_-search/media/0000/implementation"
cd /workspace
run_one() {
  id="$1"
  timeout_sec="$2"
  shift 2
  log="$IMPL/${id}.log"
  {
    echo "f-logic: лимит запуска ${timeout_sec} с, затем до 10 с на остановку" >&2
    timeout --verbose --kill-after=10s "${timeout_sec}s" node dev/commands.mjs test:select "$@"
  } >"$log" 2>&1
}
run_one cases 600 --file test/contract/catalog/search.test.mjs
run_one regression 600 --file test/module/catalog/profile.test.mjs --file test/module/catalog/channels.test.mjs
run_one architecture 180 --file test/unit/architecture.test.mjs
run_one registry 600 --file test/integration/runner-acceptance.test.mjs --name "RUN-F4 — полный набор без фикстур"
echo done