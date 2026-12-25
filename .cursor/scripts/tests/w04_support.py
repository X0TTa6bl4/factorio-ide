"""Помощники TESTS WF-04: режимы STRICT/STANDARD/LIGHT и переходы."""

from __future__ import annotations

import copy
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from w01_support import (
    CLI_CONTRACT_EXIT_CODES,
    DEFAULT_CAPABILITIES,
    WORKFLOW_PY,
    assert_exit_matches_status,
    assert_response_envelope,
    parse_cli_envelope,
)
from w02_support import STAND_EPIC_DIR, STAND_EPIC_SLUG, parse_yaml_front_matter, yaml_epic_root
from w03_support import (
    empty_queue_state,
    journal_event_names,
    load_fixture as load_w03_fixture,
    product_content_revision_digest,
    queue_seq,
    require_product_content_digest,
    snapshot_bytes,
)
from w13_support import assert_reject_envelope

W04_FIXTURES = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0004-task-_-transitions"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
)

REQUEST_REL = ".cursor/w04-request.json"
QUEUE_REL = f"{STAND_EPIC_DIR}/media/queue"
EVENTS_REL = f"{QUEUE_REL}/events"
STATE_REL = f"{QUEUE_REL}/state.json"
HANDLER_REL = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/test-event-handler.json"
ADMISSION_REL = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/admission-fixed.json"
REVIEW_PORT_REL = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/port-reviews-fixed.json"
MANIFEST_PORT_REL = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/port-manifest-fixed.json"
EXTERNAL_PORT_REL = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/port-external-fixed.json"

STAND_TASK_DIR = f"{STAND_EPIC_DIR}/0001-task-_-transitions-stand"
STAND_TASK_ROOT = f"{STAND_TASK_DIR}/0000-transitions-stand.md"
STAND_STEP_TESTS = f"{STAND_TASK_DIR}/0100-tests.md"
STAND_STEP_CORE = f"{STAND_TASK_DIR}/0200-core.md"
STAND_STEP_BOUNDARY = f"{STAND_TASK_DIR}/0300-boundary.md"

STAND_LIGHT_DIR = f"{STAND_EPIC_DIR}/0002-task-_-light-stand"
STAND_LIGHT_ROOT = f"{STAND_LIGHT_DIR}/0000-light-stand.md"
STAND_LIGHT_STEP = f"{STAND_LIGHT_DIR}/0100-tests.md"

W04_CLI_OPS = frozenset(
    {
        "next",
        "resume",
        "step-start",
        "step-complete",
        "approve",
        "block",
        "return",
        "close",
        "new-launch",
        "review",
    }
)


def full_cli_review_summary(
    *,
    task: str,
    phase: str,
    package: dict[str, Any] | None = None,
    verdict: str = "PASS",
    findings: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    package = package or {}
    findings = list(findings or [])
    phase_name = "TESTS" if phase == "TESTS" else "COMBINED" if phase == "COMBINED" else "IMPLEMENTATION"
    counts = {
        "BLOCKER": sum(1 for item in findings if item.get("severity") == "BLOCKER"),
        "MAJOR": sum(1 for item in findings if item.get("severity") == "MAJOR"),
        "MINOR": 0,
        "SUGGESTION": 0,
    }
    return {
        "schema": 1,
        "task": task,
        "phase": phase_name,
        "launch": package.get("launch") or "L1",
        "assignment": package.get("assignment") or "A-1",
        "executorId": "composer-2.5",
        "reviewerId": package.get("modelId") or "grok",
        "attempt": int(package.get("attempt") or 1),
        "reviewIndex": int(package.get("reviewIndex") or 1),
        "revision": package.get("revision") or "stand-admission-v1",
        "base": "rev-pass-0",
        "previous": None,
        "verdict": verdict,
        "relatedChecksComplete": True,
        "filesChecked": [
            ".cursor/scripts/workflow_v2/envelope.py",
            ".cursor/scripts/workflow_v2/operations.py",
            ".cursor/scripts/workflow.py",
        ],
        "omitted": [],
        "criteria": ["AC-01", "AC-02"],
        "cases": ["W04-01-c", "W05-01-x"],
        "counts": counts,
        "findings": findings,
    }


def agreed_green_results(*, task: str, results_rel: str) -> dict[str, Any]:
    keys = ["W90-02|base|P(02)|1", "W90-02|contradict|P(02)|1"]
    return {
        "schema": 1,
        "revision": "stand-admission-v1",
        "runId": f"w05-{task}-green",
        "selectionId": "SEL-W90-02",
        "profile": "P(02)",
        "command": "stand-agreed-result",
        "deadlines": {"plan": 180, "outer": 600},
        "attempt": 1,
        "assignedKeys": keys,
        "discoveredKeys": list(keys),
        "finishedKeys": list(keys),
        "terminal": {"outcome": "PASS", "exitCode": 0},
        "counters": {"assigned": 2, "discovered": 2, "finished": 2},
        "outcomes": {key: "PASS" for key in keys},
        "digest": None,
        "proofPaths": {"events": None, "results": results_rel, "log": None},
        "task": task,
        "status": "GREEN",
    }

_STEP_MAP_LINE = re.compile(
    r"^(\s*-\s*)\[[ xX]\](\s+\[.+?\]\(.+?\)\s*)$",
    re.MULTILINE,
)


def load_fixture(name: str) -> dict[str, Any]:
    path = W04_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W04_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


def yaml_task(
    *,
    workflow: str,
    status: str = "planned",
    title: str = "Stand transitions",
) -> str:
    steps = (
        "- [ ] [0100. TESTS](./0100-tests.md)\n"
        "- [ ] [0200. Core](./0200-core.md)\n"
        "- [ ] [0300. Boundary](./0300-boundary.md)\n"
    )
    if workflow == "LIGHT":
        steps = "- [ ] [0100. TESTS](./0100-tests.md)\n"
    return (
        f"---\n"
        f"type: task\n"
        f"status: {status}\n"
        f"priority: high\n"
        f"created: 2026-12-24\n"
        f"updated: 2026-12-24\n"
        f"module: workflow-stand\n"
        f"workflow: {workflow}\n"
        f"parent: ../{STAND_EPIC_SLUG}/0000-stand.md\n"
        f"---\n\n"
        f"# Stand task journal\n\n"
        f"| Готово | Критерий |\n"
        f"|---|---|\n"
        f"| [ ] | AC-stand — критерий фикстуры |\n\n"
        f"{steps}"
    )


def yaml_subtask(step: str, *, parent: str, status: str = "planned") -> str:
    return (
        "---\n"
        "type: subtask\n"
        f"status: {status}\n"
        "priority: high\n"
        "created: 2026-12-24\n"
        "updated: 2026-12-24\n"
        "module: workflow-stand\n"
        "workflow: STANDARD\n"
        f"parent: {parent}\n"
        "---\n\n"
        f"# Step {step}\n"
    )


def merge_admissions(state: dict[str, Any], task: str, patch: dict[str, Any]) -> dict[str, Any]:
    out = copy.deepcopy(state)
    admissions = out.setdefault("admissions", {})
    bucket = admissions.setdefault(task, {})
    bucket.update(patch)
    return out


class W04Stand:
    def __init__(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.last_proc: subprocess.CompletedProcess[str] | None = None
        self._req_counter = 0
        self._init_git()
        self.materialize_epic_queue_shell()

    def close(self) -> None:
        self._tmp.cleanup()

    def _init_git(self) -> None:
        import os

        env = {**os.environ, "GIT_AUTHOR_NAME": "w04", "GIT_AUTHOR_EMAIL": "w04@test"}
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True, capture_output=True)
        subprocess.run(["git", "config", "user.email", "w04@test"], cwd=self.root, check=True)
        subprocess.run(["git", "config", "user.name", "w04"], cwd=self.root, check=True)
        (self.root / ".cursor").mkdir(parents=True, exist_ok=True)
        (self.root / "README.md").write_text("w04 stand\n", encoding="utf-8")
        self.write_workflow_json()
        subprocess.run(["git", "add", "."], cwd=self.root, check=True, capture_output=True)
        subprocess.run(
            ["git", "commit", "-qm", "init"],
            cwd=self.root,
            check=True,
            capture_output=True,
            env=env,
        )

    def write_workflow_json(self) -> None:
        cfg = load_fixture("workflow-base.json")
        self.write_text(
            ".cursor/workflow.json",
            json.dumps(cfg, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        )

    def write_text(self, rel: str, text: str) -> None:
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def read_text(self, rel: str) -> str:
        return (self.root / rel).read_text(encoding="utf-8")

    def read_bytes(self, rel: str) -> bytes:
        return (self.root / rel).read_bytes()

    def materialize_epic_queue_shell(self) -> None:
        (self.root / STAND_EPIC_DIR).mkdir(parents=True, exist_ok=True)
        self.write_text(f"{STAND_EPIC_DIR}/0000-stand.md", yaml_epic_root())
        (self.root / EVENTS_REL).mkdir(parents=True, exist_ok=True)
        self.write_text(STATE_REL, json.dumps(empty_queue_state(), indent=2, sort_keys=True) + "\n")
        fixtures = self.root / STAND_EPIC_DIR / "media" / "0000" / "tests" / "fixtures"
        fixtures.mkdir(parents=True, exist_ok=True)
        for name in (
            "workflow-base.json",
            "admission-fixed.json",
            "test-event-handler.json",
            "port-reviews-fixed.json",
            "port-manifest-fixed.json",
            "port-external-fixed.json",
            "transition-forbidden-edges.json",
        ):
            rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/{name}"
            payload = load_fixture(name) if (W04_FIXTURES / name).is_file() else load_w03_fixture(name)
            self.write_text(
                rel,
                json.dumps(payload, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            )

    def materialize_three_mode_tasks(self) -> None:
        self.write_text(STAND_TASK_ROOT, yaml_task(workflow="STRICT", status="in-progress"))
        self.write_text(STAND_STEP_TESTS, yaml_subtask("0100", parent="./0000-transitions-stand.md"))
        self.write_text(STAND_STEP_CORE, yaml_subtask("0200", parent="./0000-transitions-stand.md"))
        self.write_text(STAND_STEP_BOUNDARY, yaml_subtask("0300", parent="./0000-transitions-stand.md"))
        self.write_text(STAND_LIGHT_ROOT, yaml_task(workflow="LIGHT", status="planned", title="LIGHT stand"))
        light_step = yaml_subtask("0100", parent="./0000-light-stand.md").replace(
            "workflow: STANDARD", "workflow: LIGHT"
        )
        self.write_text(STAND_LIGHT_STEP, light_step)

    def materialize_standard_planned(self) -> None:
        std_dir = f"{STAND_EPIC_DIR}/0003-task-_-standard-stand"
        root = f"{std_dir}/0000-standard-stand.md"
        self.write_text(root, yaml_task(workflow="STANDARD", status="planned", title="STANDARD stand"))
        self.write_text(f"{std_dir}/0100-tests.md", yaml_subtask("0100", parent="./0000-standard-stand.md"))
        self.write_text(f"{std_dir}/0200-core.md", yaml_subtask("0200", parent="./0000-standard-stand.md"))
        epic_map = self.read_text(f"{STAND_EPIC_DIR}/0000-stand.md")
        if "0003-task" not in epic_map:
            self.write_text(
                f"{STAND_EPIC_DIR}/0000-stand.md",
                epic_map.rstrip() + f"\n- [ ] [0003. STANDARD](./{std_dir}/0000-standard-stand.md)\n",
            )

    def save_state(self, data: dict[str, Any]) -> None:
        self.write_text(STATE_REL, json.dumps(data, indent=2, sort_keys=True) + "\n")

    def load_state(self) -> dict[str, Any]:
        return json.loads(self.read_text(STATE_REL))

    def seed_admissions(self, task: str, patch: dict[str, Any]) -> None:
        self.save_state(merge_admissions(self.load_state(), task, patch))

    def seed_tests_pass(self, task: str = "0001", *, review: bool = True) -> None:
        ver = product_content_revision_digest(self, STAND_STEP_TESTS) or ""
        task_digest = product_content_revision_digest(self, STAND_TASK_ROOT) or ""
        self.seed_admissions(
            task,
            {
                "testsPass": True,
                "testsReviewPass": review,
                "testsLog": f"{STAND_TASK_DIR}/media/0000/tests/runs/0100/1-p04/p04.log",
                "testsVerificationDigest": ver,
                "testsTaskDigest": task_digest,
            },
        )

    def seed_manifest_checked(self, task: str = "0001", *, saved: bool = True, checked: bool = True) -> None:
        import hashlib
        import sys

        fixture_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/workflow-base.json"
        fixture_digest = ""
        fixture_path = self.root / fixture_rel
        if fixture_path.is_file():
            fixture_digest = hashlib.sha256(fixture_path.read_bytes()).hexdigest()
        cfg_digest = ""
        wf_path = self.root / ".cursor/workflow.json"
        if wf_path.is_file():
            scripts = Path(__file__).resolve().parents[1]
            if str(scripts) not in sys.path:
                sys.path.insert(0, str(scripts))
            from workflow_v2.config import load_config_file
            from workflow_v2.digest import digest_for_config

            cfg_digest = digest_for_config(load_config_file(wf_path))
        self.seed_admissions(
            task,
            {
                "manifestSaved": saved,
                "manifestChecked": checked,
                "manifestPath": f"{STAND_TASK_DIR}/media/0000/tests/manifest.json",
                "manifestPort": MANIFEST_PORT_REL,
                "testsFixturePath": fixture_rel,
                "testsFixtureDigest": fixture_digest,
                "testsConfigDigest": cfg_digest,
            },
        )

    def seed_local_green(self, task: str, step: str, *, scope: str = "step") -> None:
        rel = f"{STAND_TASK_DIR}/media/0200/implementation/p04-green.json" if step == "0200" else f"{STAND_TASK_DIR}/media/0300/implementation/p04-green.json"
        payload = {"schema": 1, "status": "GREEN", "step": step, "scope": scope}
        self.write_text(rel, json.dumps(payload, sort_keys=True) + "\n")
        self.seed_admissions(task, {f"localGreen_{step}": True, f"localGreenPath_{step}": rel})

    def seed_final_green(self, task: str = "0003") -> None:
        rel = f"{STAND_EPIC_DIR}/0003-task-_-standard-stand/media/0000/implementation/final-green.json"
        self.write_text(rel, json.dumps({"schema": 1, "status": "GREEN", "scope": "task"}, sort_keys=True) + "\n")
        self.seed_admissions(task, {"finalGreen": True, "finalGreenPath": rel})

    def seed_review_pending(self, task: str = "0003") -> None:
        self.seed_admissions(task, {"combinedReviewPass": False, "combinedReviewPort": REVIEW_PORT_REL})

    def seed_review_pass(self, task: str, *, phase: str) -> None:
        port = copy.deepcopy(load_fixture("port-reviews-fixed.json"))
        port["phase"] = phase
        rel = f"{STAND_TASK_DIR}/media/0000/tests/reviews/w04-fixed-{phase.lower()}.json"
        self.write_text(rel, json.dumps(port, sort_keys=True) + "\n")
        key = "testsReviewPass" if phase == "TESTS" else "implementationReviewPass" if phase == "IMPLEMENTATION" else "combinedReviewPass"
        self.seed_admissions(task, {key: True, f"{key}Path": rel})

    def seed_light_evidence(self, task: str = "0002", *, assigned: bool = True) -> None:
        rel = f"{STAND_LIGHT_DIR}/media/0000/tests/light-evidence.json"
        payload = {"schema": 1, "assigned": assigned, "observation": "manual-confirmed"}
        self.write_text(rel, json.dumps(payload, sort_keys=True) + "\n")
        self.seed_admissions(task, {"lightEvidence": assigned, "lightEvidencePath": rel})

    def seed_journal_task_start(self, task: str = "0001", *, request_id: str = "w04-task-start") -> None:
        seq = queue_seq(self) + 1
        body = {
            "schema": 1,
            "seq": seq,
            "requestId": request_id,
            "actor": "orchestrator",
            "kind": "next",
            "scope": {"task": task, "step": "0100"},
            "handlerPath": HANDLER_REL,
            "admissionPath": ADMISSION_REL,
            "result": {"status": "accepted"},
            "prevSeq": seq - 1 if seq > 0 else None,
        }
        path = self.root / EVENTS_REL / f"{seq:04d}-{request_id}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(body, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
        state = self.load_state()
        state["seq"] = seq
        self.save_state(state)

    def seed_blocked(self, task: str, *, reason: str, resumeWhen: str) -> None:
        state = self.load_state()
        state["blocked"] = {"task": task, "reason": reason, "resumeWhen": resumeWhen}
        self.save_state(state)
        self.save_state(state)

    def run_op(
        self,
        op: str,
        payload: dict[str, Any],
        *,
        actor: str = "orchestrator",
        epic: str | None = "9001",
        task: str | None = None,
        step: str | None = None,
        request_id: str | None = None,
        expected_seq: int | None = 0,
    ) -> dict[str, Any]:
        if not WORKFLOW_PY.is_file():
            return {
                "schema": 1,
                "status": "ERROR",
                "reason": "workflow_entry_missing",
                "data": {},
                "next": [],
            }
        request: dict[str, Any] = {
            "schema": 1,
            "epic": epic,
            "actor": actor,
            "requestId": request_id or f"w04-{op}-{self._req_counter}",
            "expectedSeq": expected_seq,
            "payload": payload,
        }
        self._req_counter += 1
        if task is not None:
            request["task"] = task
        if step is not None:
            request["step"] = step
        req_path = self.root / REQUEST_REL
        req_path.write_text(json.dumps(request, ensure_ascii=False), encoding="utf-8")
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), op, "--request", REQUEST_REL],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.last_proc = proc
        parsed = parse_cli_envelope(proc.stdout)
        if parsed is not None and proc.returncode in CLI_CONTRACT_EXIT_CODES:
            return parsed
        detail = proc.stdout.strip() or proc.stderr.strip() or f"exit {proc.returncode}"
        return {
            "schema": 1,
            "status": "ERROR",
            "reason": "workflow_cli_failed",
            "data": {"detail": detail},
            "next": [],
        }

    def next(self, **kwargs: Any) -> dict[str, Any]:
        payload = {
            "launch": kwargs.pop("launch", "L1"),
            "configPath": ".cursor/workflow.json",
            "capabilities": DEFAULT_CAPABILITIES,
        }
        payload.update(kwargs.pop("extra_payload", {}) or {})
        if "expected_seq" not in kwargs:
            kwargs["expected_seq"] = queue_seq(self)
        return self.run_op("next", payload, **kwargs)

    def close_intent(self, *, task: str, request_id: str) -> dict[str, Any]:
        payload = {
            "task": task,
            "launch": "L1",
            "revision": "w04-close-v1",
            "evidence": {"digest": "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff"},
        }
        return self.run_op("close", payload, task=task, request_id=request_id, expected_seq=queue_seq(self))

    def new_launch(self, *, request_id: str, previous_launch: str = "L1") -> dict[str, Any]:
        payload = {
            "previousLaunch": previous_launch,
            "reason": "w04-test-new-launch",
            "ownerDecision": True,
            "externalPort": EXTERNAL_PORT_REL,
        }
        return self.run_op("new-launch", payload, request_id=request_id, expected_seq=queue_seq(self))

    def resume(self, **kwargs: Any) -> dict[str, Any]:
        payload = {"launch": "L1", "queuePath": QUEUE_REL, "action": kwargs.pop("action", "recover")}
        return self.run_op("resume", payload, expected_seq=kwargs.pop("expected_seq", queue_seq(self)), **kwargs)


def guard_transition_cli(response: dict[str, Any], *, variant_id: str, op: str) -> None:
    reason = response.get("reason")
    if reason == "unknown_command":
        if op not in W04_CLI_OPS:
            raise AssertionError(f"{variant_id}: неожиданная операция {op!r}")
        raise AssertionError(f"{variant_id}: операция {op!r} ещё не реализована: {response!r}")
    if reason in ("workflow_entry_missing", "workflow_cli_failed"):
        raise AssertionError(f"{variant_id}: сбой входа workflow.py: {response!r}")


def assert_gate_blocked(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W04Stand,
    op: str = "next",
    expect_reason: str,
    expect_action: str | None = None,
    events_before: int | None = None,
) -> None:
    guard_transition_cli(response, variant_id=variant_id, op=op)
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != "BLOCKED":
        raise AssertionError(f"{variant_id}: ожидался BLOCKED ({expect_reason}): {response!r}")
    reason = str(response.get("reason") or "")
    if reason != expect_reason:
        raise AssertionError(f"{variant_id}: reason {reason!r} != {expect_reason!r}: {response!r}")
    data = response.get("data") or {}
    if expect_action is not None and data.get("action") != expect_action:
        raise AssertionError(f"{variant_id}: action {data.get('action')!r} != {expect_action!r}")
    if events_before is not None and len(list((stand.root / EVENTS_REL).glob("*.json"))) != events_before:
        raise AssertionError(f"{variant_id}: seq/журнал изменился при блокировке")


def assert_transition_assignment(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W04Stand,
    expect_status: str = "OK",
    expect_action: str,
    expect_phase: str,
    expect_step: str | None = None,
    expect_role: str | None = None,
) -> dict[str, Any]:
    guard_transition_cli(response, variant_id=variant_id, op="next")
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != expect_status:
        raise AssertionError(f"{variant_id}: ожидался {expect_status}: {response!r}")
    data = response.get("data") or {}
    if data.get("action") != expect_action:
        raise AssertionError(f"{variant_id}: action {data.get('action')!r} != {expect_action!r}")
    if data.get("phase") != expect_phase:
        raise AssertionError(f"{variant_id}: phase {data.get('phase')!r} != {expect_phase!r}")
    if expect_step is not None and data.get("step") != expect_step:
        raise AssertionError(f"{variant_id}: step {data.get('step')!r} != {expect_step!r}")
    if expect_role is not None and data.get("role") != expect_role:
        raise AssertionError(f"{variant_id}: role {data.get('role')!r} != {expect_role!r}")
    if not data.get("assignment"):
        raise AssertionError(f"{variant_id}: нет assignment в ответе next")
    return data


def assert_close_blocked(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W04Stand,
    expect_reason: str,
) -> None:
    if response.get("reason") == "unknown_command":
        guard_transition_cli(response, variant_id=variant_id, op="close")
        return
    assert_response_envelope(response)
    if response.get("status") not in frozenset({"BLOCKED", "DENIED", "INVALID"}):
        raise AssertionError(f"{variant_id}: close без допуска ожидает отказ: {response!r}")
    if response.get("reason") not in {expect_reason, "unknown_command"}:
        raise AssertionError(f"{variant_id}: reason {response.get('reason')!r} != {expect_reason!r}")


def assert_executor_green_not_closing(
    stand: W04Stand,
    *,
    variant_id: str,
    task: str,
    step: str,
) -> None:
    resp = stand.run_op(
        "step-complete",
        {"step": step, "path": STAND_STEP_CORE, "evidence": {"status": "GREEN"}},
        actor="executor",
        task=task,
        step=step,
        request_id=f"{variant_id}-complete",
        expected_seq=queue_seq(stand),
    )
    guard_transition_cli(resp, variant_id=variant_id, op="step-complete")
    assert_response_envelope(resp)
    if resp.get("status") == "OK" and parse_yaml_front_matter(stand.read_text(STAND_TASK_ROOT)).get("status") == "done":
        raise AssertionError(f"{variant_id}: локальный GREEN закрыл задачу без независимого PASS")


def assert_budget_preserved(stand: W04Stand, *, variant_id: str, before: dict[str, Any]) -> None:
    after = stand.load_state().get("budgets") or stand.load_state().get("admissions") or {}
    before_budget = before.get("budgets") or before.get("admissions") or {}
    if after != before_budget:
        raise AssertionError(f"{variant_id}: бюджеты/допуски сброшены {before_budget!r} -> {after!r}")


def run_transition_gate_paired_control(variant_id: str) -> None:
    good = {
        "schema": 1,
        "seq": 1,
        "status": "BLOCKED",
        "action": "NONE",
        "reason": "tests_not_ready",
        "data": {"action": "EXECUTE_TESTS", "phase": "TESTS"},
        "next": [],
    }
    bad = {**good, "status": "OK", "reason": "reserved", "data": {"assignment": "A1"}}
    stand = W04Stand()
    try:
        assert_gate_blocked(good, variant_id=f"{variant_id}-good", stand=stand, expect_reason="tests_not_ready")
        try:
            assert_gate_blocked(bad, variant_id=f"{variant_id}-bad", stand=stand, expect_reason="tests_not_ready")
        except AssertionError:
            return
        raise AssertionError(f"{variant_id}: искажённый OK не отклонён assert_gate_blocked")
    finally:
        stand.close()


def run_assignment_shape_paired_control(variant_id: str) -> None:
    good = {
        "schema": 1,
        "seq": 2,
        "status": "OK",
        "action": "EXECUTE",
        "reason": "reserved",
        "data": {"assignment": "A1", "action": "EXECUTE", "phase": "IMPLEMENTATION", "step": "0200", "role": "executor"},
        "next": [],
    }
    bad = {**good, "data": {**good["data"], "phase": "TESTS", "step": "0200"}}
    stand = W04Stand()
    try:
        assert_transition_assignment(
            good,
            variant_id=f"{variant_id}-good",
            stand=stand,
            expect_action="EXECUTE",
            expect_phase="IMPLEMENTATION",
            expect_step="0200",
            expect_role="executor",
        )
        try:
            assert_transition_assignment(
                bad,
                variant_id=f"{variant_id}-bad",
                stand=stand,
                expect_action="EXECUTE",
                expect_phase="IMPLEMENTATION",
                expect_step="0200",
            )
        except AssertionError:
            return
        raise AssertionError(f"{variant_id}: неверная фаза не отклонена")
    finally:
        stand.close()


def assert_w04_content_revision_stable(
    stand: W04Stand,
    *,
    variant_id: str,
    before_text: str,
    before_digest: str,
) -> None:
    after_text = stand.read_text(STAND_TASK_ROOT)
    if before_text.encode() == after_text.encode():
        raise AssertionError(f"{variant_id}: сырой текст задачи не изменился")
    after_digest = require_product_content_digest(stand, STAND_TASK_ROOT, variant_id=variant_id)
    if before_digest != after_digest:
        raise AssertionError(
            f"{variant_id}: содержательная версия изменилась {before_digest!r} -> {after_digest!r}"
        )


def assert_w04_content_revision_changed(
    stand: W04Stand,
    *,
    variant_id: str,
    before_digest: str,
) -> None:
    after_digest = require_product_content_digest(stand, STAND_TASK_ROOT, variant_id=variant_id)
    if after_digest == before_digest:
        raise AssertionError(f"{variant_id}: содержательная версия должна измениться")


def run_close_intent_paired_control(variant_id: str) -> None:
    blocked = {
        "schema": 1,
        "seq": 0,
        "status": "BLOCKED",
        "action": "NONE",
        "reason": "missing_evidence",
        "data": {"missing": "lightEvidence"},
        "next": [],
    }
    ok = {**blocked, "status": "OK", "reason": "close_ready"}
    stand = W04Stand()
    try:
        assert_close_blocked(blocked, variant_id=f"{variant_id}-good", stand=stand, expect_reason="missing_evidence")
        try:
            assert_close_blocked(ok, variant_id=f"{variant_id}-bad", stand=stand, expect_reason="missing_evidence")
        except AssertionError:
            return
        raise AssertionError(f"{variant_id}: OK close не отклонён assert_close_blocked")
    finally:
        stand.close()