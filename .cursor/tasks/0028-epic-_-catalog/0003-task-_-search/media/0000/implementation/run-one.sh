#!/bin/sh
set -eu
id="$1"
timeout_sec="$2"
shift 2
IMPL=".cursor/tasks/0028-epic-_-catalog/0003-task-_-search/media/0000/implementation"
cd /workspace
log="$IMPL/${id}.log"
{
  echo "f-logic: лимит запуска ${timeout_sec} с, затем до 10 с на остановку" >&2
  timeout --verbose --kill-after=10s "${timeout_sec}s" node dev/commands.mjs test:select "$@"
} >"$log" 2>&1