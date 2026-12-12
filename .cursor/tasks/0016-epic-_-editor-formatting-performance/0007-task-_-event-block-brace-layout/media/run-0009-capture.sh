#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/../../../../.." && pwd)
cd "$ROOT"
MEDIA=".cursor/tasks/0016-epic-_-editor-formatting-performance/0007-task-_-event-block-brace-layout/media"
PREFIX=0009
SHA=$(git rev-parse HEAD)
CAPTURE_ID="${PREFIX}-$(echo "$SHA" | cut -c1-12)-$(date -u +%Y-%m-%dT%H-%M-%S-%3NZ)"
LOG_ORCH="$MEDIA/${PREFIX}-capture-orchestrator.log"
uid=$(id -u)
gid=$(id -g)
IMAGE=f-logic-dev:1.56.1

docker_run() {
  docker run --rm --init --ipc=host --user "${uid}:${gid}" \
    -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
    -v "$ROOT:/workspace" -w /workspace "$IMAGE" "$@"
}

write_record() {
  role=$1
  slug=$2
  log=$3
  exitf=$4
  code=$5
  cmd=$6
  rec="$MEDIA/${PREFIX}-${slug}-run.record.json"
  docker_run node test/browser/performance/editor-timing/write-acceptance-capture-record.mjs \
    "$rec" "$CAPTURE_ID" "$SHA" "$role" "$log" "$exitf" "$code" "$cmd"
}

: >"$LOG_ORCH"
{
  echo "captureId=$CAPTURE_ID"
  echo "expectedSha=$SHA"
} >>"$LOG_ORCH"

echo ">>> unit-matrix" | tee -a "$LOG_ORCH"
UM_LOG="$MEDIA/${PREFIX}-unit-matrix-run.log"
UM_EXIT="$MEDIA/${PREFIX}-unit-matrix-run.exit"
UM_CMD="node --test --test-reporter=spec test/unit/editor/event-editing.test.mjs test/unit/editor/event-formatting-matrix.test.mjs"
set +e
docker_run node --test --test-reporter=spec \
  test/unit/editor/event-editing.test.mjs \
  test/unit/editor/event-formatting-matrix.test.mjs >"$UM_LOG" 2>&1
code=$?
set -e
printf '%s\n' "$code" >"$UM_EXIT"
echo "exit=$code log=$UM_LOG" >>"$LOG_ORCH"

echo ">>> u-matrix" | tee -a "$LOG_ORCH"
U_LOG="$MEDIA/${PREFIX}-u-matrix-run.log"
U_EXIT="$MEDIA/${PREFIX}-u-matrix-run.exit"
U_CMD="node --test --test-concurrency=1 --test-name-pattern=матрица U test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs"
set +e
docker_run node --test --test-concurrency=1 --test-reporter=spec --test-name-pattern="матрица U" \
  test/browser/event-page.test.mjs test/browser/events-editor-ui.test.mjs >"$U_LOG" 2>&1
code=$?
set -e
printf '%s\n' "$code" >"$U_EXIT"
echo "exit=$code log=$U_LOG" >>"$LOG_ORCH"

echo ">>> test" | tee -a "$LOG_ORCH"
TEST_LOG="$MEDIA/${PREFIX}-test-run.log"
TEST_EXIT="$MEDIA/${PREFIX}-test-run.exit"
TEST_CMD="./dev/f-logic test"
set +e
./dev/f-logic test >"$TEST_LOG" 2>&1
code=$?
set -e
printf '%s\n' "$code" >"$TEST_EXIT"
echo "exit=$code log=$TEST_LOG" >>"$LOG_ORCH"
write_record test test "$TEST_LOG" "$TEST_EXIT" "$code" "$TEST_CMD"

echo ">>> profile" | tee -a "$LOG_ORCH"
PROFILE_LOG="$MEDIA/${PREFIX}-profile-run.log"
PROFILE_EXIT="$MEDIA/${PREFIX}-profile-run.exit"
PROFILE_CMD="node --test --test-concurrency=1 --test-reporter=spec test/browser/events-editor-ui.test.mjs test/browser/code-paint-wrap-incremental.test.mjs test/browser/editor-analysis.test.mjs test/browser/display-settings.test.mjs test/browser/draft-persistence.test.mjs test/browser/event-page.test.mjs test/browser/section-navigation.test.mjs test/browser/format-preferences.test.mjs test/unit/editor/config-format.test.mjs test/unit/editor/single-scheme-format.test.mjs"
set +e
docker_run node --test --test-concurrency=1 --test-reporter=spec \
  test/browser/events-editor-ui.test.mjs \
  test/browser/code-paint-wrap-incremental.test.mjs \
  test/browser/editor-analysis.test.mjs \
  test/browser/display-settings.test.mjs \
  test/browser/draft-persistence.test.mjs \
  test/browser/event-page.test.mjs \
  test/browser/section-navigation.test.mjs \
  test/browser/format-preferences.test.mjs \
  test/unit/editor/config-format.test.mjs \
  test/unit/editor/single-scheme-format.test.mjs >"$PROFILE_LOG" 2>&1
code=$?
set -e
printf '%s\n' "$code" >"$PROFILE_EXIT"
echo "exit=$code log=$PROFILE_LOG" >>"$LOG_ORCH"
write_record profile profile "$PROFILE_LOG" "$PROFILE_EXIT" "$code" "$PROFILE_CMD"

echo ">>> timing-code" | tee -a "$LOG_ORCH"
TC_LOG="$MEDIA/${PREFIX}-timing-code-run.log"
TC_EXIT="$MEDIA/${PREFIX}-timing-code-run.exit"
TC_CMD="./dev/f-logic test:editor-timing -- --phase=code --sizes=200 --widths=1024,390 --reps=3 --ui-max=1200"
set +e
./dev/f-logic test:editor-timing -- --phase=code --sizes=200 --widths=1024,390 --reps=3 --ui-max=1200 >"$TC_LOG" 2>&1
code=$?
set -e
printf '%s\n' "$code" >"$TC_EXIT"
cp dev/artifacts/editor-timing/latest.json "$MEDIA/${PREFIX}-editor-timing-code.json"
echo "exit=$code log=$TC_LOG json=$MEDIA/${PREFIX}-editor-timing-code.json" >>"$LOG_ORCH"

echo ">>> timing-events" | tee -a "$LOG_ORCH"
TE_LOG="$MEDIA/${PREFIX}-timing-events-run.log"
TE_EXIT="$MEDIA/${PREFIX}-timing-events-run.exit"
TE_CMD="./dev/f-logic test:editor-timing -- --phase=events --sizes=20 --widths=1024,390 --reps=3 --ui-max=120"
set +e
./dev/f-logic test:editor-timing -- --phase=events --sizes=20 --widths=1024,390 --reps=3 --ui-max=120 >"$TE_LOG" 2>&1
code=$?
set -e
printf '%s\n' "$code" >"$TE_EXIT"
cp dev/artifacts/editor-timing/latest.json "$MEDIA/${PREFIX}-editor-timing-events.json"
echo "exit=$code log=$TE_LOG json=$MEDIA/${PREFIX}-editor-timing-events.json" >>"$LOG_ORCH"

echo ">>> test-full" | tee -a "$LOG_ORCH"
FULL_LOG="$MEDIA/${PREFIX}-test-full-run.log"
FULL_EXIT="$MEDIA/${PREFIX}-test-full-run.exit"
FULL_CMD="./dev/f-logic test:full"
set +e
./dev/f-logic test:full >"$FULL_LOG" 2>&1
code=$?
set -e
printf '%s\n' "$code" >"$FULL_EXIT"
echo "exit=$code log=$FULL_LOG" >>"$LOG_ORCH"
write_record testFull test-full "$FULL_LOG" "$FULL_EXIT" "$code" "$FULL_CMD"

MANIFEST="$MEDIA/${PREFIX}-acceptance-manifest.json"
TEST_EXIT_CODE=$(tr -d '\n' <"$TEST_EXIT")
PROFILE_EXIT_CODE=$(tr -d '\n' <"$PROFILE_EXIT")
FULL_EXIT_CODE=$(tr -d '\n' <"$FULL_EXIT")
cat >"$MANIFEST" <<EOF
{
  "expectedSha": "$SHA",
  "captureId": "$CAPTURE_ID",
  "timing": {
    "codeJson": "$MEDIA/${PREFIX}-editor-timing-code.json",
    "eventsJson": "$MEDIA/${PREFIX}-editor-timing-events.json"
  },
  "commands": {
    "test": {
      "exitCode": $TEST_EXIT_CODE,
      "logFile": "$TEST_LOG",
      "exitFile": "$TEST_EXIT",
      "recordFile": "$MEDIA/${PREFIX}-test-run.record.json"
    },
    "profile": {
      "exitCode": $PROFILE_EXIT_CODE,
      "logFile": "$PROFILE_LOG",
      "exitFile": "$PROFILE_EXIT",
      "recordFile": "$MEDIA/${PREFIX}-profile-run.record.json"
    },
    "testFull": {
      "exitCode": $FULL_EXIT_CODE,
      "logFile": "$FULL_LOG",
      "exitFile": "$FULL_EXIT",
      "recordFile": "$MEDIA/${PREFIX}-test-full-run.record.json"
    }
  }
}
EOF

set +e
docker run --rm --init --ipc=host --user "${uid}:${gid}" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$ROOT:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node test/browser/performance/editor-timing/verify-acceptance-bundle.mjs "$MANIFEST" \
  | tee "$MEDIA/${PREFIX}-validator-ok.log"
VALID_OK=$?

BAD="$MEDIA/${PREFIX}-acceptance-manifest-bad-sha.json"
docker run --rm --init --ipc=host --user "${uid}:${gid}" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$ROOT:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node --input-type=module -e "
import { readFileSync, writeFileSync } from 'node:fs';
const bundle = JSON.parse(readFileSync('$MANIFEST', 'utf8'));
bundle.expectedSha = '0'.repeat(40);
writeFileSync('$BAD', JSON.stringify(bundle, null, 2) + '\n');
"
docker run --rm --init --ipc=host --user "${uid}:${gid}" \
  -e HOME=/tmp -e F_LOGIC_DEV_PACKAGE=/opt/f-logic-dev/package.json \
  -v "$ROOT:/workspace" -w /workspace f-logic-dev:1.56.1 \
  node test/browser/performance/editor-timing/verify-acceptance-bundle.mjs "$BAD" \
  >"$MEDIA/${PREFIX}-validator-bad.log" 2>&1
VALID_BAD=$?
set -e
echo "validator_ok=$VALID_OK validator_bad=$VALID_BAD manifest=$MANIFEST" >>"$LOG_ORCH"
test "$VALID_OK" -eq 0
test "$VALID_BAD" -ne 0
echo "capture: ok"