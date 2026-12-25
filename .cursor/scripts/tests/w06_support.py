"""Помощники TESTS WF-06: единый прогон, test:plan и владение контейнером."""

from __future__ import annotations

from contextlib import contextmanager
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

from w01_support import (
    REPO_ROOT,
    WORKFLOW_PY,
    assert_exit_matches_status,
    assert_response_envelope,
    parse_cli_envelope,
)
from w02_support import STAND_EPIC_DIR, yaml_epic_root
from w03_support import empty_queue_state, queue_seq
from w04_support import W04Stand, guard_transition_cli, load_fixture as load_w04_fixture

W06_TASK = Path(__file__).resolve().parents[3] / ".cursor" / "tasks" / "0024-epic-_-development-workflow" / "0006-task-_-test-run"
W06_FIXTURES = W06_TASK / "media" / "0000" / "tests" / "fixtures"
PLAN_STAND_ROOT = "test/fixtures/workflow-plan-stand"
W06_CLI_OPS = frozenset({"test"})
TESTS_CONTAINER_NAME = "f-logic-tests"


@contextmanager
def stand_session(stand_cls: type):
    """Освободить стенд и Docker-фикстуру после каждого варианта, в том числе при ошибке."""
    stand = stand_cls()
    try:
        yield stand
    finally:
        stand.close()


def inspect_tests_container_by_name() -> dict[str, Any] | None:
    try:
        proc = subprocess.run(
            ["docker", "inspect", TESTS_CONTAINER_NAME],
            capture_output=True,
            text=True,
            timeout=20,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if proc.returncode != 0:
        return None
    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError:
        return None
    if not payload:
        return None
    info = payload[0]
    labels = info.get("Config", {}).get("Labels") or {}
    return {
        "id": info.get("Id"),
        "name": TESTS_CONTAINER_NAME,
        "ownerRunId": labels.get("f-logic.runId"),
        "ownerLabel": labels.get("f-logic.owner"),
        "running": info.get("State", {}).get("Running"),
    }


def inspect_tests_container_by_id(container_id: str) -> dict[str, Any] | None:
    try:
        proc = subprocess.run(
            ["docker", "inspect", container_id],
            capture_output=True,
            text=True,
            timeout=20,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if proc.returncode != 0:
        return None
    try:
        payload = json.loads(proc.stdout)
    except json.JSONDecodeError:
        return None
    if not payload:
        return None
    info = payload[0]
    labels = info.get("Config", {}).get("Labels") or {}
    return {
        "id": info.get("Id"),
        "name": (info.get("Name") or "").lstrip("/") or TESTS_CONTAINER_NAME,
        "ownerRunId": labels.get("f-logic.runId"),
        "ownerLabel": labels.get("f-logic.owner"),
        "running": info.get("State", {}).get("Running"),
    }


def require_free_tests_container_slot(*, context: str) -> None:
    existing = inspect_tests_container_by_name()
    if existing:
        raise AssertionError(
            f"{context}: подготовка прервана — имя {TESTS_CONTAINER_NAME} занято "
            f"(id={existing.get('id')!r}, ownerRunId={existing.get('ownerRunId')!r}, "
            f"owner={existing.get('ownerLabel')!r})"
        )


def start_foreign_tests_container_fixture(
    owner_run_id: str,
    *,
    owner_label: str,
    context: str,
) -> dict[str, Any]:
    require_free_tests_container_slot(context=context)
    run = subprocess.run(
        [
            "docker",
            "run",
            "-d",
            "--name",
            TESTS_CONTAINER_NAME,
            "--label",
            f"f-logic.runId={owner_run_id}",
            "--label",
            f"f-logic.owner={owner_label}",
            "alpine:3.20",
            "sleep",
            "3600",
        ],
        capture_output=True,
        text=True,
        timeout=60,
    )
    if run.returncode != 0:
        raise AssertionError(
            f"{context}: не удалось поднять {TESTS_CONTAINER_NAME}: {run.stderr or run.stdout}"
        )
    after = inspect_tests_container_by_name()
    if not after or after.get("ownerRunId") != owner_run_id:
        raise AssertionError(f"{context}: контейнер без ожидаемой метки владельца: {after!r}")
    return dict(after)


def dispose_tests_container_fixture(record: dict[str, Any] | None, *, context: str) -> None:
    if not record:
        return
    container_id = record.get("id")
    if not isinstance(container_id, str) or not container_id:
        return
    expected_run = record.get("ownerRunId")
    expected_owner = record.get("ownerLabel")
    current = inspect_tests_container_by_id(container_id)
    if not current:
        return
    if current.get("ownerRunId") != expected_run or current.get("ownerLabel") != expected_owner:
        return
    by_name = inspect_tests_container_by_name()
    if by_name and by_name.get("id") != container_id:
        return
    subprocess.run(["docker", "rm", "-f", container_id], capture_output=True, text=True, timeout=30)

_LEVEL_COUNTS = (
    ("unit", 80, "U"),
    ("module", 25, "M"),
    ("contract", 15, "C"),
    ("integration", 10, "I"),
    ("browser", 20, "B"),
)


def load_fixture(name: str) -> dict[str, Any]:
    path = W06_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W06_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


def case_key(entry: dict[str, Any]) -> str:
    return "|".join(
        [
            entry["path"],
            entry["fullName"],
            entry["id"],
            entry.get("variant", "default"),
            entry["profile"],
            str(entry.get("repeat", 1)),
        ]
    )


def build_cases_150() -> list[dict[str, Any]]:
    cases: list[dict[str, Any]] = []
    for level, count, code in _LEVEL_COUNTS:
        subdir = f"{PLAN_STAND_ROOT}/{level}"
        for idx in range(1, count + 1):
            case_id = f"W06-{code}-{idx:03d}"
            full_name = f"[{case_id}] {level} default"
            rel = f"{subdir}/{case_id.lower()}.test.mjs"
            cases.append(
                {
                    "path": rel,
                    "fullName": full_name,
                    "id": case_id,
                    "variant": "default",
                    "profile": level,
                    "repeat": 1,
                    "level": level,
                    "timeout": 30 if level != "browser" else 60,
                }
            )
    return cases


def _case_file_body(
    case_id: str,
    level: str,
    full_name: str,
    *,
    timeout: int = 30,
) -> str:
    extra = ""
    if case_id == "W06-I-006-FAIL":
        extra = "\ntest('should not run', () => { throw new Error('skip'); });\n"
    return (
        f"// plan-timeout: {timeout}\n"
        'import test from "node:test";\n'
        'import assert from "node:assert/strict";\n'
        f"test({json.dumps(full_name)}, () => {{ assert.ok(true); }});\n"
        f"{extra}"
    )


class W06Stand(W04Stand):
    def __init__(self) -> None:
        super().__init__()
        self.proc_by_request: dict[str, subprocess.CompletedProcess[str]] = {}
        self._tests_fixture_record: dict[str, Any] | None = None
        self._link_repo_tooling()
        self.materialize_plan_tree()

    def __enter__(self) -> W06Stand:
        return self

    def __exit__(self, exc_type: object, exc: object, tb: object) -> bool:
        self.close()
        return False

    def _link_repo_tooling(self) -> None:
        dev_dst = self.root / "dev"
        if not dev_dst.exists():
            shutil.copytree(
                REPO_ROOT / "dev",
                dev_dst,
                ignore=shutil.ignore_patterns("artifacts", "node_modules", "__pycache__"),
            )
        test_dst = self.root / "test" / "unit"
        if not test_dst.exists():
            test_dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copytree(REPO_ROOT / "test" / "unit", test_dst)

    def materialize_plan_tree(self, extra_cases: list[dict[str, Any]] | None = None) -> None:
        cases = build_cases_150()
        if extra_cases:
            cases.extend(extra_cases)
        for entry in cases:
            path = self.root / entry["path"]
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(
                _case_file_body(
                    entry["id"],
                    entry["level"],
                    entry["fullName"],
                    timeout=int(entry.get("timeout", 30)),
                ),
                encoding="utf-8",
            )
        plan = {
            "schema": 1,
            "runId": "stand-150",
            "revision": "w06-plan-v1",
            "selectionId": "SEL-150",
            "profile": "mixed",
            "timeout": 600,
            "cases": cases,
        }
        rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-150.json"
        (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        self.write_text(rel, json.dumps(plan, ensure_ascii=False, indent=2, sort_keys=True) + "\n")

    def write_plan(self, rel: str, plan: dict[str, Any]) -> None:
        self.write_text(rel, json.dumps(plan, ensure_ascii=False, indent=2, sort_keys=True) + "\n")

    def discover(self) -> list[dict[str, Any]]:
        proc = subprocess.run(
            ["node", "dev/test-plan.mjs", "discover", "--root", PLAN_STAND_ROOT],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=60,
        )
        if proc.returncode != 0:
            raise AssertionError(f"discover failed: {proc.stderr or proc.stdout}")
        payload = json.loads(proc.stdout)
        return payload["cases"]

    def run_plan_node(
        self,
        plan_rel: str,
        *,
        events_rel: str,
        results_rel: str,
        env: dict[str, str] | None = None,
        fast: bool = True,
    ) -> subprocess.CompletedProcess[str]:
        run_env = os.environ.copy()
        run_env.pop("F_LOGIC_PLAN_FAST", None)
        if fast:
            run_env["F_LOGIC_PLAN_FAST"] = "1"
        if env:
            run_env.update(env)
            if env.get("F_LOGIC_PLAN_FAST") == "":
                run_env.pop("F_LOGIC_PLAN_FAST", None)
        for rel in (events_rel, results_rel):
            (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        return subprocess.run(
            [
                "node",
                "dev/test-plan.mjs",
                "run",
                "--plan",
                plan_rel,
                "--events",
                events_rel,
                "--results",
                results_rel,
            ],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=120,
            env=run_env,
        )

    def run_f_logic_plan(
        self,
        plan_rel: str,
        *,
        events_rel: str,
        results_rel: str,
        timeout: int = 180,
        env: dict[str, str] | None = None,
    ) -> subprocess.CompletedProcess[str]:
        run_env = os.environ.copy()
        run_env.pop("F_LOGIC_PLAN_FAST", None)
        run_env["F_LOGIC_PLAN_FAST"] = "1"
        run_env["F_LOGIC_WORKSPACE_ROOT"] = str(self.root)
        if env:
            run_env.update(env)
            if env.get("F_LOGIC_PLAN_FAST") == "":
                run_env.pop("F_LOGIC_PLAN_FAST", None)
        for rel in (events_rel, results_rel):
            (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        return subprocess.run(
            [
                str(REPO_ROOT / "dev" / "f-logic"),
                "--timeout",
                str(timeout),
                "test:plan",
                "--plan",
                plan_rel,
                "--events",
                events_rel,
                "--results",
                results_rel,
            ],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=timeout + 90,
            env=run_env,
        )

    def run_test_op(self, payload: dict[str, Any], *, request_id: str) -> dict[str, Any]:
        body = {
            "schema": 1,
            "actor": "executor",
            "requestId": request_id,
            "expectedSeq": 0,
            "payload": payload,
        }
        req = self.root / ".cursor/w06-request.json"
        req.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), "test", "--request", ".cursor/w06-request.json"],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=240,
        )
        self.last_proc = proc
        self.proc_by_request[request_id] = proc
        parsed = parse_cli_envelope(proc.stdout)
        return parsed if parsed else {"schema": 1, "status": "ERROR", "reason": "workflow_cli_failed", "data": {}, "next": []}

    def read_events(self, rel: str) -> list[dict[str, Any]]:
        path = self.root / rel
        if not path.is_file():
            return []
        items = []
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                items.append(json.loads(line))
        return items

    def progress_at_finish(self, events: list[dict[str, Any]], case_id: str) -> tuple[int, int] | None:
        for event in events:
            if event.get("kind") == "finish" and event.get("caseId") == case_id:
                return int(event.get("finished", 0)), int(event.get("total", 0))
        return None

    def count_body_calls(self, results_rel: str) -> dict[str, int]:
        path = self.root / results_rel
        data = json.loads(path.read_text(encoding="utf-8"))
        calls = data.get("bodyCalls") or {}
        return {str(key): int(value) for key, value in calls.items()}

    def docker_inspect_tests(self) -> dict[str, Any] | None:
        return inspect_tests_container_by_name()

    def proc_exit(self, request_id: str) -> int:
        proc = self.proc_by_request.get(request_id)
        if proc is None:
            raise AssertionError(f"нет CLI-процесса для request_id={request_id!r}")
        return proc.returncode

    def close(self) -> None:
        dispose_tests_container_fixture(self._tests_fixture_record, context="W06Stand.close")
        self._tests_fixture_record = None
        super().close()

    def ensure_foreign_tests_container(self, owner_run_id: str) -> dict[str, Any]:
        record = start_foreign_tests_container_fixture(
            owner_run_id,
            owner_label="foreign-stand",
            context="W06Stand.ensure_foreign_tests_container",
        )
        self._tests_fixture_record = record
        return record


def guard_test_cli(response: dict[str, Any], *, variant_id: str) -> None:
    guard_transition_cli(response, variant_id=variant_id, op="test")


def assert_test_cli(
    stand: W06Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    request_id: str | None = None,
    exit_code: int | None = None,
) -> None:
    guard_test_cli(response, variant_id=variant_id)
    assert_response_envelope(response)
    code = exit_code
    if code is None:
        if request_id:
            code = stand.proc_exit(request_id)
        elif stand.last_proc is not None:
            code = stand.last_proc.returncode
    if code is None:
        raise AssertionError(f"{variant_id}: нет процесса CLI test")
    assert_exit_matches_status(response, code)


def mutate_plan_field(plan: dict[str, Any], field: str, value: Any) -> dict[str, Any]:
    mutated = json.loads(json.dumps(plan))
    mutated["cases"][0][field] = value
    return mutated


def run_field_paired_control(variant_id: str) -> None:
    base = build_cases_150()[0]
    wrong = dict(base)
    wrong["id"] = "WRONG"
    if case_key(base) == case_key(wrong):
        raise AssertionError(f"{variant_id}: paired control did not diverge")


def compare_discovery_to_plan(plan: dict[str, Any], discovered: list[dict[str, Any]]) -> list[str]:
    disc_keys = sorted(case_key(item) for item in discovered)
    plan_keys = sorted(case_key(item) for item in plan["cases"])
    errors = []
    if disc_keys != plan_keys:
        errors.append("key_sets_differ")
    return errors


def write_controlled_fixtures(stand: W06Stand) -> dict[str, Any]:
    controlled = [
        {
            "path": f"{PLAN_STAND_ROOT}/controlled/pass.test.mjs",
            "fullName": "[W06-CTL-PASS] controlled pass",
            "id": "W06-CTL-PASS",
            "variant": "default",
            "profile": "unit",
            "repeat": 1,
            "level": "unit",
            "timeout": 15,
        },
        {
            "path": f"{PLAN_STAND_ROOT}/controlled/fail.test.mjs",
            "fullName": "[W06-CTL-FAIL] controlled fail",
            "id": "W06-CTL-FAIL",
            "variant": "default",
            "profile": "unit",
            "repeat": 1,
            "level": "unit",
            "timeout": 15,
        },
        {
            "path": f"{PLAN_STAND_ROOT}/controlled/slow.test.mjs",
            "fullName": "[W06-CTL-SLOW] controlled slow",
            "id": "W06-CTL-SLOW",
            "variant": "default",
            "profile": "unit",
            "repeat": 1,
            "level": "unit",
            "timeout": 15,
        },
    ]
    for entry in controlled:
        if entry["id"] == "W06-CTL-FAIL":
            body = (
                f"// plan-timeout: {entry['timeout']}\n"
                'import test from "node:test";\n'
                'import assert from "node:assert/strict";\n'
                f'test({json.dumps(entry["fullName"])}, () => {{ assert.equal(1, 0); }});\n'
            )
        else:
            body = _case_file_body(
                entry["id"],
                entry["level"],
                entry["fullName"],
                timeout=int(entry["timeout"]),
            )
        stand.write_text(entry["path"], body)
    plan = {
        "schema": 1,
        "runId": "ctl-01",
        "selectionId": "SEL-CTL",
        "timeout": 60,
        "cases": controlled,
    }
    rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/selection-controlled.json"
    stand.write_plan(rel, plan)
    return {"planRel": rel, "cases": controlled}


def parse_subtest_counts(log: str) -> dict[str, int]:
    return {
        "subtests": len(re.findall(r"^SUBTEST ", log, flags=re.M)),
        "failures": len(re.findall(r"^FAIL:", log, flags=re.M)),
    }