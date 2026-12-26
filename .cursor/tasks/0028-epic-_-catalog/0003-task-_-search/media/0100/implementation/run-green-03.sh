#!/bin/sh
set -eu
ROOT="/Users/maksimbazlov/My projects/f logic"
exec docker run --rm --init --user "$(id -u):$(id -g)" \
  -e HOME=/tmp \
  -v "${ROOT}:/workspace" \
  -w "/workspace/.cursor/tasks/0028-epic-_-catalog/0003-task-_-search/media/0100/implementation" \
  f-logic-dev:1.56.1 node compute-green-03.mjs