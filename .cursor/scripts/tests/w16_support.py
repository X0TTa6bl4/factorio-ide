"""Помощники TESTS WF-16: фактический запуск, Docker и доказательства (launch 1, попытка 5)."""

from __future__ import annotations

import copy
import hashlib
import importlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any

from w01_support import (
    REPO_ROOT,
    WORKFLOW_PY,
    assert_exit_matches_status,
    assert_response_envelope,
    parse_cli_envelope,
)
from w02_support import STAND_EPIC_DIR, parse_yaml_front_matter, yaml_step
from w03_support import queue_seq, require_product_content_digest
from w04_support import guard_transition_cli
from w05_support import default_next_payload
from w06_support import (
    PLAN_STAND_ROOT,
    TESTS_CONTAINER_NAME,
    case_key,
    compare_discovery_to_plan,
    dispose_tests_container_fixture,
    guard_test_cli,
    inspect_tests_container_by_name,
    mutate_plan_field,
    run_field_paired_control,
    start_foreign_tests_container_fixture,
)
from w07_support import (
    detect_evidence_tamper,
    finished_keys_from_events,
    import_evidence_port,
    run_evidence_key_paired_control,
    synthesize_results_report,
)

from w15_support import (
    W15Stand,
    assert_cli,
    assert_no_review_pass,
    assert_ok_without_approve_effect,
    budget_view,
    count_epic_events,
    journal_event_kinds,
    load_epic_state,
    task_yaml_status,
)

W16_TASK = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0016-task-_-test-evidence"
)
W16_FIXTURES = W16_TASK / "media" / "0000" / "tests" / "fixtures"
W16_MEDIA_TESTS = W16_TASK / "media" / "0000" / "tests"
W16_TASK_REL = ".cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence"
W16_CLI_OPS = frozenset({"test", "submit", "step-start", "step-complete"})

TESTS_CONTAINER = TESTS_CONTAINER_NAME
SERVER_CONTAINER = "f-logic-server"
PLAN_ENV_REAL = {"F_LOGIC_PLAN_FAST": ""}


def _verify_results_report(report: dict[str, Any]) -> list[str]:
    try:
        mod = importlib.import_module("workflow_v2.evidence")
    except ModuleNotFoundError:
        scripts = Path(__file__).resolve().parents[1]
        if str(scripts) not in sys.path:
            sys.path.insert(0, str(scripts))
        try:
            mod = importlib.import_module("workflow_v2.evidence")
        except ModuleNotFoundError:
            return ["evidence_module_missing"]
    fn = getattr(mod, "verify_results_report", None)
    if not callable(fn):
        return ["verify_results_report_missing"]
    return fn(report)


def load_fixture(name: str) -> dict[str, Any]:
    path = W16_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W16_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


def _marker_test_body(full_name: str, case_id: str) -> str:
    return (
        f"// plan-timeout: 30\n"
        'import test from "node:test";\n'
        'import { mkdirSync, writeFileSync } from "node:fs";\n'
        'import path from "node:path";\n'
        f"test({json.dumps(full_name)}, () => {{\n"
        "  const dir = process.env.F_LOGIC_PLAN_MARKER_DIR;\n"
        '  if (!dir) throw new Error("F_LOGIC_PLAN_MARKER_DIR missing");\n'
        "  mkdirSync(dir, { recursive: true });\n"
        f'  writeFileSync(path.join(dir, "{case_id}.marker"), "ran\\n");\n'
        "});\n"
    )


def _link_test_tooling(stand: Any) -> None:
    dev_dst = stand.root / "dev"
    if not dev_dst.exists():
        shutil.copytree(
            REPO_ROOT / "dev",
            dev_dst,
            ignore=shutil.ignore_patterns("artifacts", "node_modules", "__pycache__"),
        )
    test_dst = stand.root / "test" / "unit"
    if not test_dst.exists():
        test_dst.parent.mkdir(parents=True, exist_ok=True)
        if (REPO_ROOT / "test" / "unit").is_dir():
            shutil.copytree(REPO_ROOT / "test" / "unit", test_dst)


class W16Stand(W15Stand):
    def __init__(self) -> None:
        super().__init__()
        self.proc_by_request: dict[str, subprocess.CompletedProcess[str]] = {}
        self._tests_fixture_record: dict[str, Any] | None = None
        self.stand_env: dict[str, str] = {}
        _link_test_tooling(self)
        self.materialize_w16_fixtures()

    def __enter__(self) -> W16Stand:
        return self

    def __exit__(self, exc_type: object, exc: object, tb: object) -> bool:
        self.close()
        return False

    def materialize_w16_fixtures(self) -> None:
        fixtures_dst = self.root / W16_TASK_REL / "media" / "0000" / "tests" / "fixtures"
        fixtures_dst.mkdir(parents=True, exist_ok=True)
        for name in (
            "plan-w16-two-in-file.json",
            "plan-field-mutations-w16.json",
        ):
            src = W16_FIXTURES / name
            if src.is_file():
                rel = f"{W16_TASK_REL}/media/0000/tests/fixtures/{name}"
                self.write_text(rel, src.read_text(encoding="utf-8"))

        w16_dir = f"{PLAN_STAND_ROOT}/w16"
        shared = f"{w16_dir}/shared-two.test.mjs"
        orphan = f"{w16_dir}/orphan-outside.test.mjs"
        self.write_text(
            shared,
            (
                "// plan-timeout: 30\n"
                'import test from "node:test";\n'
                'import { mkdirSync, writeFileSync } from "node:fs";\n'
                'import path from "node:path";\n'
                "function writeMarker(caseId) {\n"
                "  const dir = process.env.F_LOGIC_PLAN_MARKER_DIR;\n"
                '  if (!dir) throw new Error("F_LOGIC_PLAN_MARKER_DIR missing");\n'
                "  mkdirSync(dir, { recursive: true });\n"
                '  writeFileSync(path.join(dir, `${caseId}.marker`), "ran\\n");\n'
                "}\n"
                'test("[W16-M1-A] marker A", () => { writeMarker("W16-M1-A"); });\n'
                'test("[W16-M1-B] marker B", () => { writeMarker("W16-M1-B"); });\n'
            ),
        )
        self.write_text(
            f"{w16_dir}/controlled-fail.test.mjs",
            _fail_body("[W16-CTL-FAIL] fail", "W16-CTL-FAIL"),
        )
        self.write_text(
            f"{w16_dir}/controlled-slow.test.mjs",
            (
                "// plan-timeout: 30\n"
                'import test from "node:test";\n'
                'import { existsSync, mkdirSync, writeFileSync } from "node:fs";\n'
                'import path from "node:path";\n'
                'test("[W16-CTL-SLOW] slow", async () => {\n'
                "  const markerDir = process.env.F_LOGIC_PLAN_MARKER_DIR;\n"
                "  if (markerDir) {\n"
                "    mkdirSync(markerDir, { recursive: true });\n"
                '    writeFileSync(path.join(markerDir, "W16-CTL-SLOW.marker"), "ran\\n");\n'
                "  }\n"
                "  const release = process.env.F_LOGIC_PLAN_HOLD_RELEASE;\n"
                "  const emergency = Number(process.env.F_LOGIC_PLAN_SLOW_MS ?? 60000);\n"
                "  const started = Date.now();\n"
                "  if (release) {\n"
                "    while (!existsSync(release)) {\n"
                "      if (Date.now() - started > emergency) break;\n"
                "      await new Promise((r) => setTimeout(r, 50));\n"
                "    }\n"
                "  } else {\n"
                "    await new Promise((r) => setTimeout(r, emergency));\n"
                "  }\n"
                "});\n"
            ),
        )
        self.write_text(
            f"{w16_dir}/controlled-slow-follow.test.mjs",
            _marker_test_body("[W16-CTL-FOLLOW] follow", "W16-CTL-FOLLOW"),
        )
        self.write_text(
            f"{w16_dir}/only-marker-a.test.mjs",
            _marker_test_body("[W16-S1-A] single marker A", "W16-S1-A"),
        )
        self.write_text(
            f"{w16_dir}/only-marker-b.test.mjs",
            _marker_test_body("[W16-S1-B] single marker B", "W16-S1-B"),
        )
        self.write_text(
            f"{w16_dir}/skip-case.test.mjs",
            (
                "// plan-timeout: 30\n"
                'import test from "node:test";\n'
                'test("[W16-SKIP-1] skipped", { skip: "w16-skip" }, () => {\n'
                '  throw new Error("must not execute");\n'
                "});\n"
            ),
        )
        self.write_text(
            f"{w16_dir}/missing-body.test.mjs",
            "// plan-timeout: 30\n// no test() declaration\n",
        )
        self.write_text(
            f"{w16_dir}/stub-pass-only.test.mjs",
            (
                "// plan-timeout: 30\n"
                'import test from "node:test";\n'
                "test('[W16-STUB] fast stub', () => {});\n"
            ),
        )
        self.write_text(
            f"{w16_dir}/cancel-case.test.mjs",
            (
                "// plan-timeout: 30\n"
                'import test from "node:test";\n'
                'test("[W16-CANCEL-1] cancelled", { timeout: 20 }, async () => {\n'
                "  await new Promise((r) => setTimeout(r, 5000));\n"
                "});\n"
            ),
        )
        self.write_text(
            f"{w16_dir}/exit-zero-no-pass.test.mjs",
            (
                "// plan-timeout: 30\n"
                'import test from "node:test";\n'
                'test("[W16-NOPASS] declared no run", () => {\n'
                '  throw new Error("body must not count as PASS");\n'
                "});\n"
                "process.exit(0);\n"
            ),
        )
        self.write_text(
            orphan,
            _marker_test_body("[W16-M1-C] orphan outside selection", "W16-M1-C"),
        )

    def discover_w16(self) -> list[dict[str, Any]]:
        proc = subprocess.run(
            ["node", "dev/test-plan.mjs", "discover", "--root", f"{PLAN_STAND_ROOT}/w16"],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=60,
        )
        if proc.returncode != 0:
            raise AssertionError(f"discover w16 failed: {proc.stderr or proc.stdout}")
        return json.loads(proc.stdout)["cases"]

    def run_test_op(
        self,
        payload: dict[str, Any],
        *,
        request_id: str,
        actor: str = "executor",
        task: str | None = None,
        epic: str = "9001",
        env: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        body = {
            "schema": 1,
            "actor": actor,
            "requestId": request_id,
            "expectedSeq": queue_seq(self) if task else 0,
            "payload": payload,
        }
        if epic:
            body["epic"] = epic
        if task:
            body["task"] = task
        for key in ("eventsPath", "resultsPath"):
            rel = payload.get(key)
            if isinstance(rel, str):
                (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        req_rel = f".cursor/w16-{request_id}.json"
        req = self.root / req_rel
        req.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        run_env = os.environ.copy()
        run_env.update(self.stand_env)
        if env:
            run_env.update(env)
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), "test", "--request", req_rel],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=660,
            env=run_env,
        )
        self.last_proc = proc
        self.proc_by_request[request_id] = proc
        parsed = parse_cli_envelope(proc.stdout)
        return parsed if parsed else {
            "schema": 1,
            "status": "ERROR",
            "reason": "workflow_cli_failed",
            "data": {"stderr": (proc.stderr or "")[-2000:]},
            "next": [],
        }

    def read_events(self, rel: str) -> list[dict[str, Any]]:
        path = self.root / rel
        if not path.is_file():
            return []
        items: list[dict[str, Any]] = []
        for line in path.read_text(encoding="utf-8").splitlines():
            if line.strip():
                items.append(json.loads(line))
        return items

    def write_plan(self, rel: str, plan: dict[str, Any]) -> None:
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(plan, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")

    def marker_dir_rel(self, variant_id: str) -> str:
        return f".cursor/tmp/w16-markers-{variant_id}"

    def enable_marker_dir(self, marker_rel: str) -> str:
        """Включить каталог маркеров стенда без planEnv в запросе CLI."""
        (self.root / marker_rel).mkdir(parents=True, exist_ok=True)
        self.stand_env["F_LOGIC_PLAN_MARKER_DIR"] = marker_rel
        self.stand_env["F_LOGIC_PLAN_FAST"] = ""
        return marker_rel

    def enable_hold_release(self, release_rel: str, *, emergency_ms: int = 60000) -> str:
        path = self.root / release_rel
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists():
            path.unlink()
        self.stand_env["F_LOGIC_PLAN_HOLD_RELEASE"] = release_rel
        self.stand_env["F_LOGIC_PLAN_SLOW_MS"] = str(emergency_ms)
        return release_rel

    def release_hold(self, release_rel: str) -> None:
        path = self.root / release_rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("release\n", encoding="utf-8")

    def wait_marker(self, marker_rel: str, case_id: str, *, timeout_s: float = 30) -> bool:
        path = self.root / marker_rel / f"{case_id}.marker"
        deadline = time.time() + timeout_s
        while time.time() < deadline:
            if path.is_file():
                return True
            time.sleep(0.05)
        return path.is_file()

    def assert_markers(self, marker_rel: str, case_ids: list[str], *, absent: list[str] | None = None) -> None:
        base = self.root / marker_rel
        for case_id in case_ids:
            path = base / f"{case_id}.marker"
            if not path.is_file():
                raise AssertionError(f"нет маркера выполнения {path.relative_to(self.root)}")
        for case_id in absent or []:
            path = base / f"{case_id}.marker"
            if path.is_file():
                raise AssertionError(f"неожиданный маркер вне выборки: {path.relative_to(self.root)}")

    def docker_inspect_server(self) -> dict[str, Any] | None:
        try:
            proc = subprocess.run(
                ["docker", "inspect", SERVER_CONTAINER],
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
        return {"id": info.get("Id"), "name": SERVER_CONTAINER, "running": info.get("State", {}).get("Running")}

    def docker_inspect_tests(self) -> dict[str, Any] | None:
        return inspect_tests_container_by_name()

    def proc_exit(self, request_id: str) -> int:
        proc = self.proc_by_request.get(request_id)
        if proc is None:
            raise AssertionError(f"нет CLI-процесса для request_id={request_id!r}")
        return proc.returncode

    def ensure_foreign_tests_container(self, owner_run_id: str) -> dict[str, Any]:
        return self.ensure_named_tests_container(owner_run_id, owner_label="foreign-stand")

    def ensure_named_tests_container(self, owner_run_id: str, *, owner_label: str) -> dict[str, Any]:
        record = start_foreign_tests_container_fixture(
            owner_run_id,
            owner_label=owner_label,
            context="W16Stand.ensure_named_tests_container",
        )
        self._tests_fixture_record = record
        return record

    def start_test_op_background(
        self,
        payload: dict[str, Any],
        *,
        request_id: str,
        actor: str = "executor",
        task: str | None = None,
        epic: str = "9001",
        env: dict[str, str] | None = None,
    ) -> subprocess.Popen[str]:
        body = {
            "schema": 1,
            "actor": actor,
            "requestId": request_id,
            "expectedSeq": queue_seq(self) if task else 0,
            "payload": payload,
        }
        if epic:
            body["epic"] = epic
        if task:
            body["task"] = task
        for key in ("eventsPath", "resultsPath"):
            rel = payload.get(key)
            if isinstance(rel, str):
                (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        req_rel = f".cursor/w16-{request_id}.json"
        (self.root / req_rel).write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        run_env = os.environ.copy()
        run_env.update(self.stand_env)
        if env:
            run_env.update(env)
        return subprocess.Popen(
            [sys.executable, "-B", str(WORKFLOW_PY), "test", "--request", req_rel],
            cwd=self.root,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            env=run_env,
        )

    def run_test_op_restarted_manager(
        self,
        payload: dict[str, Any],
        *,
        request_id: str,
        env: dict[str, str] | None = None,
        task: str | None = None,
    ) -> tuple[dict[str, Any], int]:
        body = {
            "schema": 1,
            "actor": "executor",
            "requestId": request_id,
            "expectedSeq": queue_seq(self) if task else 0,
            "epic": "9001",
            "payload": payload,
        }
        if task:
            body["task"] = task
        for key in ("eventsPath", "resultsPath"):
            rel = payload.get(key)
            if isinstance(rel, str):
                (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        req_rel = f".cursor/w16-{request_id}.json"
        (self.root / req_rel).write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        run_env = os.environ.copy()
        run_env.update(self.stand_env)
        if env:
            run_env.update(env)
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), "test", "--request", req_rel],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=660,
            env=run_env,
        )
        self.last_proc = proc
        self.proc_by_request[request_id] = proc
        parsed = parse_cli_envelope(proc.stdout)
        response = parsed if parsed else {
            "schema": 1,
            "status": "ERROR",
            "reason": "workflow_cli_failed",
            "data": {"stderr": (proc.stderr or "")[-2000:]},
            "next": [],
        }
        return response, proc.returncode

    def build_report_from_run(
        self,
        *,
        plan: dict[str, Any],
        events_rel: str,
        command: str,
        run_id: str,
        attempt: int,
        log_path: str,
    ) -> dict[str, Any]:
        assigned_paths = {str(item.get("path")) for item in plan.get("cases", [])}
        assigned_keys = {case_key(item) for item in plan.get("cases", [])}
        discovered = [
            item
            for item in self.discover_w16()
            if str(item.get("path")) in assigned_paths and case_key(item) in assigned_keys
        ]
        events = self.read_events(events_rel)
        return synthesize_results_report(
            plan=plan,
            discovered=discovered,
            events=events,
            command=command,
            run_id=run_id,
            attempt=attempt,
            log_path=str(self.root / log_path),
        )

    def write_results_report(self, rel: str, report: dict[str, Any]) -> str:
        self.write_text(rel, json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
        return hashlib.sha256((self.root / rel).read_bytes()).hexdigest()

    def write_cli_log(self, rel: str) -> str:
        proc = self.last_proc
        body = ""
        if proc is not None:
            body = (proc.stderr or "") + (proc.stdout or "")
        if not body.strip():
            raise AssertionError(f"CLI не выдал лог для {rel}")
        self.write_text(rel, body)
        return rel

    def save_and_check_tests_manifest(self, task_root: str, *, includes: list[str]) -> dict[str, Any]:
        manifest_py = REPO_ROOT / ".cursor" / "scripts" / "test_manifest.py"
        preview_cmd = [
            sys.executable,
            "-B",
            str(manifest_py),
            "preview",
            "--task",
            task_root,
            "--review",
            "1",
        ]
        for item in includes:
            preview_cmd.extend(["--include", item])
        preview = subprocess.run(
            preview_cmd,
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=60,
        )
        if preview.returncode != 0:
            raise AssertionError(f"preview манифеста стенда: {preview.stderr or preview.stdout}")
        preview_data = json.loads(preview.stdout)
        digest = preview_data.get("sha256")
        if not isinstance(digest, str) or len(digest) != 64:
            raise AssertionError(f"preview без sha256: {preview_data!r}")
        task_dir = str(Path(task_root).parent)
        report_rel = f"{task_dir}/media/0000/tests/reviews/grok-0000-tests-01.md"
        self.write_text(
            report_rel,
            "Verdict: PASS\nExecutor: composer-2.5\nTESTS PASS SHA256=" + digest + "\n",
        )
        save_cmd = [
            sys.executable,
            "-B",
            str(manifest_py),
            "save",
            "--task",
            task_root,
            "--review",
            "1",
        ]
        for item in includes:
            save_cmd.extend(["--include", item])
        saved = subprocess.run(save_cmd, cwd=self.root, capture_output=True, text=True, timeout=60)
        if saved.returncode != 0:
            raise AssertionError(f"save манифеста стенда: {saved.stderr or saved.stdout}")
        checked = subprocess.run(
            [sys.executable, "-B", str(manifest_py), "check", "--task", task_root],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=60,
        )
        if checked.returncode != 0:
            raise AssertionError(f"check манифеста стенда: {checked.stderr or checked.stdout}")
        return json.loads(checked.stdout)

    def step_status(self, step_path: str) -> str:
        meta = parse_yaml_front_matter(self.read_text(step_path))
        return str(meta.get("status") or "")

    def task_map_checked_count(self, task_root: str) -> int:
        body = self.read_text(task_root).split("---", 2)[-1]
        return len(re.findall(r"-\s+\[x\]\s+\[0\d{3}", body))

    def task_map_step_checked(self, task_root: str, step: str) -> bool:
        body = self.read_text(task_root).split("---", 2)[-1]
        return bool(re.search(rf"-\s+\[x\]\s+\[{re.escape(step)}", body))

    def prepare_strict_two_step_task(self, *, variant_id: str) -> tuple[str, str]:
        task_root = self.materialize_draft_task("STRICT", task_num="0016")
        task_num = "0016"
        task_dir = str(Path(task_root).parent)
        self.write_text(f"{task_dir}/0300-boundary.md", yaml_step().replace("TESTS", "Boundary"))
        body = self.read_text(task_root)
        if "0300-boundary.md" not in body:
            self.write_text(
                task_root,
                body.rstrip() + "\n- [ ] [0300. Boundary](./0300-boundary.md)\n",
            )
        appr = self.senior_approve(task_root, request_id=f"{variant_id}-appr")
        assert_cli(self, appr, variant_id=f"{variant_id}-appr", op="approve")
        assert task_yaml_status(self, task_root) == "planned"
        return task_root, task_num

    def close(self) -> None:
        dispose_tests_container_fixture(self._tests_fixture_record, context="W16Stand.close")
        self._tests_fixture_record = None
        super().close()

    def drive_assignment(self, task_root: str, task_num: str, *, variant_id: str) -> dict[str, Any]:
        nxt = self.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
        assert_cli(self, nxt, variant_id=f"{variant_id}-next", op="next")
        reg = self.register(
            task=task_num,
            actor="orchestrator",
            payload={
                "agentId": "ex16",
                "chatId": "C-w16",
                "modelId": (nxt.get("data") or {}).get("modelId") or "composer-2.5",
                "role": "executor",
            },
            request_id=f"{variant_id}-reg",
        )
        assert_cli(self, reg, variant_id=f"{variant_id}-reg", op="register")
        step_path = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
        start = self.run_op(
            "step-start",
            {"step": "0100", "path": step_path},
            actor="executor",
            task=task_num,
            step="0100",
            request_id=f"{variant_id}-step-start",
            expected_seq=queue_seq(self),
        )
        assert_cli(self, start, variant_id=f"{variant_id}-step-start", op="step-start")
        return nxt.get("data") or {}

    def materialize_w16_assignment_plan(
        self,
        task_root: str,
        *,
        selection_id: str = "SEL-W16-01",
        plan: dict[str, Any] | None = None,
        plan_name: str = "plan-w16-two-in-file.json",
        step_file: str = "0100-tests.md",
        scope: str = "step",
    ) -> str:
        """План назначения W16 на задаче для положительного test без planPath в payload."""
        task_dir = str(Path(task_root).parent)
        rel = f"{task_dir}/media/0000/tests/fixtures/{plan_name}"
        if plan is None:
            src = W16_FIXTURES / "plan-w16-two-in-file.json"
            if src.is_file():
                self.write_text(rel, src.read_text(encoding="utf-8"))
            assigned = json.loads(self.read_text(rel))
        else:
            assigned = dict(plan)
            assigned["selectionId"] = selection_id
            self.write_plan(rel, assigned)
        plan_path = f"{task_dir}/plan.json"
        if (self.root / plan_path).is_file():
            task_plan = json.loads(self.read_text(plan_path))
        else:
            task_plan = {"schema": 1, "selections": [], "steps": []}
        cases = [
            {"id": item.get("id"), "variant": item.get("variant", "default")}
            for item in assigned.get("cases") or []
        ]
        selections = [item for item in (task_plan.get("selections") or []) if item.get("id") != selection_id]
        selections.append(
            {
                "id": selection_id,
                "scope": scope,
                "profile": assigned.get("profile") or "P(16)",
                "planPath": rel,
                "timeout": assigned.get("timeout") or 180,
                "cases": cases,
            }
        )
        task_plan["selections"] = selections
        steps = list(task_plan.get("steps") or [])
        if scope == "step":
            found = False
            for step in steps:
                if step.get("file") == step_file:
                    step["selections"] = [selection_id]
                    found = True
            if not found:
                steps.append({"file": step_file, "after": [], "criteria": [], "selections": [selection_id]})
        if not any(step.get("file") == "0300-boundary.md" for step in steps):
            steps.append(
                {
                    "file": "0300-boundary.md",
                    "after": ["0200-core.md"],
                    "criteria": [],
                    "selections": ["SEL-W16-03"],
                }
            )
        task_plan["steps"] = steps
        self.write_text(plan_path, json.dumps(task_plan, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
        return rel

    def prepare_assigned_w16(
        self,
        *,
        variant_id: str,
        selection_id: str = "SEL-W16-01",
        plan: dict[str, Any] | None = None,
        plan_name: str = "plan-w16-two-in-file.json",
    ) -> tuple[str, str, dict[str, Any], str]:
        task_root, task_num = self.prepare_strict_two_step_task(variant_id=variant_id)
        assign_rel = self.materialize_w16_assignment_plan(
            task_root,
            selection_id=selection_id,
            plan=plan,
            plan_name=plan_name,
        )
        assign = self.drive_assignment(task_root, task_num, variant_id=variant_id)
        return task_root, task_num, assign, assign_rel


def _fail_body(full_name: str, case_id: str) -> str:
    return (
        f"// plan-timeout: 30\n"
        'import test from "node:test";\n'
        'import assert from "node:assert/strict";\n'
        f"test({json.dumps(full_name)}, () => {{ assert.equal(1, 0, {json.dumps(case_id)}); }});\n"
    )


def assert_cli_test(
    stand: W16Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    request_id: str | None = None,
    exit_code: int | None = None,
) -> dict[str, Any]:
    guard_test_cli(response, variant_id=variant_id)
    assert_response_envelope(response)
    code = exit_code
    if code is None:
        if request_id:
            code = stand.proc_exit(request_id)
        elif stand.last_proc is not None:
            code = stand.last_proc.returncode
    if code is None:
        raise AssertionError(f"{variant_id}: нет кода выхода CLI test")
    assert_exit_matches_status(response, code)
    return response


def guard_w16_cli(
    stand: W16Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    op: str,
    request_id: str | None = None,
    exit_code: int | None = None,
) -> None:
    if op == "test":
        assert_cli_test(
            stand,
            response,
            variant_id=variant_id,
            request_id=request_id,
            exit_code=exit_code,
        )
        return
    guard_transition_cli(response, variant_id=variant_id, op=op)
    assert_response_envelope(response)
    if request_id:
        assert_exit_matches_status(response, stand.proc_exit(request_id))
    elif stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)


def assert_test_completed_with_markers(
    stand: W16Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    marker_rel: str,
    case_ids: list[str],
    events_rel: str,
    results_rel: str,
    plan: dict[str, Any],
    orphan_id: str = "W16-M1-C",
) -> dict[str, Any]:
    assert_cli_test(stand, response, variant_id=variant_id)
    if response.get("status") != "OK" or response.get("reason") != "test_completed":
        raise AssertionError(f"{variant_id}: ожидался OK test_completed, получено {response!r}")
    results_path = stand.root / results_rel
    events_path = stand.root / events_rel
    if not results_path.is_file() or not events_path.is_file():
        raise AssertionError(f"{variant_id}: CLI не выдал results/events назначенного test")
    summary = json.loads(stand.read_text(results_rel))
    events = stand.read_events(events_rel)
    stand.assert_markers(marker_rel, case_ids, absent=[orphan_id])
    require_selection_respects_assignment(
        plan=plan, events=events, results_summary=summary, orphan_id=orphan_id
    )
    assert_plan_event_baseline(events, total=len(plan.get("cases", [])))
    assert_finish_progress(events, total=len(plan.get("cases", [])))
    assert_single_body_calls(summary, case_ids)
    assert_terminal_pass_events(events, case_ids)
    report = stand.build_report_from_run(
        plan=plan,
        events_rel=events_rel,
        command="workflow.test",
        run_id=str(response.get("data", {}).get("runId") or ""),
        attempt=1,
        log_path=results_rel,
    )
    verify_report_matches_events(report, events)
    return summary


def assert_ok_without_markers_rejected(
    stand: W16Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    marker_rel: str,
    case_ids: list[str],
) -> None:
    assert_cli_test(stand, response, variant_id=variant_id)
    if response.get("status") == "OK":
        stand.assert_markers(marker_rel, case_ids)


def run_w16_paired_controls(variant_id: str) -> None:
    run_field_paired_control(f"{variant_id}-case-key")
    run_evidence_key_paired_control(f"{variant_id}-evidence-key")


def assert_plan_event_baseline(events: list[dict[str, Any]], *, total: int) -> None:
    plan_events = [e for e in events if e.get("kind") == "plan"]
    if not plan_events:
        raise AssertionError("нет события plan в JSONL")
    first = plan_events[0]
    if (int(first.get("finished", -1)), int(first.get("total", -1))) != (0, total):
        raise AssertionError(f"ожидался plan 0/{total}, факт {first.get('finished')}/{first.get('total')}")


def assert_finish_progress(events: list[dict[str, Any]], *, total: int) -> None:
    progress = [
        (int(e.get("finished", 0)), int(e.get("total", 0)))
        for e in events
        if e.get("kind") == "finish" and e.get("outcome") not in ("DUPLICATE", "MISSING", "CANCELLED")
    ]
    expected_tail = [(1, total), (total, total)] if total >= 2 else [(total, total)]
    if total >= 2 and progress[: len(expected_tail)] != expected_tail:
        raise AssertionError(f"ожидался прогресс {expected_tail}, факт {progress!r}")


def assert_single_body_calls(summary: dict[str, Any], case_ids: list[str]) -> None:
    calls = summary.get("bodyCalls") or {}
    for case_id in case_ids:
        matched = [k for k in calls if case_id in str(k)]
        if len(matched) != 1:
            raise AssertionError(f"{case_id}: ожидался один bodyCall, факт {calls!r}")
        if int(calls[matched[0]]) != 1:
            raise AssertionError(f"{case_id}: двойной bodyCall {calls[matched[0]]!r}")


def assert_terminal_pass_events(events: list[dict[str, Any]], case_ids: list[str]) -> None:
    passes = {
        e.get("caseId")
        for e in events
        if e.get("kind") == "finish" and e.get("outcome") == "PASS"
    }
    for case_id in case_ids:
        if case_id not in passes:
            raise AssertionError(f"нет терминального PASS для {case_id}, финиши {passes!r}")


def marker_plan_env(marker_rel: str) -> dict[str, str]:
    return {**PLAN_ENV_REAL, "F_LOGIC_PLAN_MARKER_DIR": marker_rel}


def discover_assigned(stand: W16Stand, plan: dict[str, Any]) -> list[dict[str, Any]]:
    assigned_paths = {str(item.get("path")) for item in plan.get("cases", [])}
    return [item for item in stand.discover_w16() if str(item.get("path")) in assigned_paths]


def new_process_read_stand(stand: W16Stand, rels: list[str]) -> dict[str, Any]:
    script = (
        "import json,sys\n"
        "from pathlib import Path\n"
        "root=Path(sys.argv[1])\n"
        "out={}\n"
        "for rel in sys.argv[2:]:\n"
        "    p=root/rel\n"
        "    out[rel]=p.read_text(encoding='utf-8') if p.is_file() else None\n"
        "print(json.dumps(out, ensure_ascii=False))\n"
    )
    proc = subprocess.run(
        [sys.executable, "-B", "-c", script, str(stand.root), *rels],
        capture_output=True,
        text=True,
        timeout=30,
    )
    if proc.returncode != 0:
        raise AssertionError(f"новый процесс не прочитал стенд: {proc.stderr or proc.stdout}")
    return json.loads(proc.stdout)


def docker_unavailable_env() -> dict[str, str]:
    return {"PATH": "/usr/bin:/bin", "DOCKER_HOST": "unix:///tmp/w16-missing-docker.sock"}


def orphan_not_in_plan_keys(plan: dict[str, Any], discovered_all: list[dict[str, Any]]) -> None:
    plan_ids = {c["id"] for c in plan.get("cases", [])}
    extras = [c for c in discovered_all if c.get("id") not in plan_ids]
    if not any(c.get("id") == "W16-M1-C" for c in extras):
        raise AssertionError("orphan W16-M1-C не обнаружен независимо от плана")


def require_selection_respects_assignment(
    *,
    plan: dict[str, Any],
    events: list[dict[str, Any]],
    results_summary: dict[str, Any],
    orphan_id: str,
) -> None:
    body_calls = results_summary.get("bodyCalls") or {}
    if orphan_id in body_calls or any(orphan_id in str(k) for k in body_calls):
        raise AssertionError(f"orphan {orphan_id} выполнен вне назначения")
    finishes = [e for e in events if e.get("kind") == "finish" and e.get("outcome") == "PASS"]
    ids = {e.get("caseId") for e in finishes}
    if orphan_id in ids:
        raise AssertionError(f"терминальный PASS для внешнего кейса {orphan_id}")
    assigned = len(plan.get("cases") or [])
    if results_summary.get("finished", 0) > assigned:
        raise AssertionError("двойной подсчёт или лишние завершения")
    progress = []
    for ev in events:
        if ev.get("kind") == "finish":
            progress.append((ev.get("finished"), ev.get("total")))
    if progress and progress[-1] != (assigned, assigned):
        raise AssertionError(f"ожидался прогресс до {assigned}/{assigned}, факты {progress!r}")


def verify_report_matches_events(report: dict[str, Any], events: list[dict[str, Any]]) -> None:
    issues = _verify_results_report(report)
    if issues:
        raise AssertionError(f"results.json невалиден: {issues}")
    derived = finished_keys_from_events(events)
    if sorted(report.get("finishedKeys") or []) != sorted(derived):
        raise AssertionError("finishedKeys не совпадают с JSONL finish")


def mutate_report_field(report: dict[str, Any], field: str, value: Any) -> dict[str, Any]:
    bad = copy.deepcopy(report)
    bad[field] = value
    return bad


def concurrent_test_lock_probe(
    stand: W16Stand,
    *,
    task: str,
    selection_id: str,
    events_a: str,
    results_a: str,
    events_b: str,
    results_b: str,
    marker_a: str,
    marker_b: str,
    release_rel: str,
) -> tuple[dict[str, Any], dict[str, Any], int, int, dict[str, Any] | None, dict[str, Any]]:
    responses: dict[str, dict[str, Any]] = {}
    exits: dict[str, int] = {}
    barrier = threading.Barrier(2)
    stand.enable_hold_release(release_rel, emergency_ms=60000)

    def worker(key: str, payload: dict[str, Any], marker_rel: str) -> None:
        barrier.wait(timeout=10)
        req = f"w16-lock-{key}"
        responses[key] = stand.run_test_op(
            payload,
            request_id=req,
            task=task,
            env={"F_LOGIC_PLAN_MARKER_DIR": marker_rel, "F_LOGIC_PLAN_FAST": ""},
        )
        exits[key] = stand.proc_exit(req)

    payload_a = {
        "selectionId": selection_id,
        "eventsPath": events_a,
        "resultsPath": results_a,
        "runId": "w16-lock-a",
        "scope": "step",
        "phase": "TESTS",
    }
    payload_b = {
        "selectionId": selection_id,
        "eventsPath": events_b,
        "resultsPath": results_b,
        "runId": "w16-lock-b",
        "scope": "step",
        "phase": "TESTS",
    }
    t1 = threading.Thread(target=worker, args=("a", payload_a, marker_a))
    t2 = threading.Thread(target=worker, args=("b", payload_b, marker_b))
    t1.start()
    t2.start()
    inspect_during: dict[str, Any] | None = None
    lock_during: dict[str, Any] = {}
    deadline = time.time() + 20
    while time.time() < deadline:
        lock_path = stand.root / ".cursor/workflow-test-lock.json"
        if lock_path.is_file():
            try:
                lock_during = json.loads(lock_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                lock_during = {}
            inspect_during = stand.docker_inspect_tests()
            if inspect_during:
                break
        if responses.get("a") and responses.get("b"):
            break
        time.sleep(0.05)
    loser_deadline = time.time() + 20
    while time.time() < loser_deadline:
        if (responses.get("a") or {}).get("status") == "BLOCKED" or (
            responses.get("b") or {}
        ).get("status") == "BLOCKED":
            break
        if responses.get("a") and responses.get("b"):
            break
        time.sleep(0.05)
    stand.release_hold(release_rel)
    t1.join(timeout=300)
    t2.join(timeout=60)
    return (
        responses.get("a") or {},
        responses.get("b") or {},
        exits.get("a", -1),
        exits.get("b", -1),
        inspect_during,
        lock_during,
    )


def import_evidence_module():
    return import_evidence_port()


def reconcile_like_product(stand: W16Stand, report: dict[str, Any], events_rel: str) -> list[str]:
    port = import_evidence_module()
    if port is None:
        return ["evidence_module_missing"]
    fn = getattr(port, "reconcile_submit", None)
    if not callable(fn):
        return ["reconcile_submit_missing"]
    return fn(stand.root, report, events_path=events_rel)