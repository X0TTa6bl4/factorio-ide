#!/bin/sh
set -eu
log="$1"
timeout_sec="$2"
shift 2
cd /workspace
{
  echo "f-logic: лимит запуска ${timeout_sec} с, затем до 10 с на остановку" >&2
  timeout --verbose --kill-after=10s "${timeout_sec}s" node dev/commands.mjs test:select "$@"
} >"$log" 2>&1