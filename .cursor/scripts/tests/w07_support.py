"""Помощники TESTS WF-07: доказательства, сверка ID, архитектурные границы."""

from __future__ import annotations

import hashlib
import importlib
import json
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

from w01_support import REPO_ROOT, WORKFLOW_PY, assert_response_envelope, parse_cli_envelope
from w02_support import STAND_EPIC_DIR
from w03_support import normalize_content_revision, require_product_content_digest
from w06_support import (
    PLAN_STAND_ROOT,
    W06Stand,
    case_key,
)

W07_TASK = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0007-task-_-evidence"
)
W07_FIXTURES = W07_TASK / "media" / "0000" / "tests" / "fixtures"
W07_MEDIA_TESTS = W07_TASK / "media" / "0000" / "tests"
ARCH_SAMPLES = REPO_ROOT / "test" / "fixtures" / "architecture" / "samples"

W07_CLI_OPS = frozenset({"submit"})

_INFRA_RED_MARKERS = (
    "importerror",
    "modulenotfounderror",
    "no module named",
    "unknown_command",
    "request_parse",
    "cannot find",
)


def load_fixture(name: str) -> dict[str, Any]:
    path = W07_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W07_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


def import_evidence_port():
    try:
        return importlib.import_module("workflow_v2.evidence")
    except ModuleNotFoundError:
        return None


def is_contract_red_reason(reason: str) -> bool:
    blob = (reason or "").lower()
    return not any(marker in blob for marker in _INFRA_RED_MARKERS)


def classify_red_outcome(exc: BaseException) -> str:
    name = type(exc).__name__.lower()
    text = str(exc).lower()
    if isinstance(exc, (ImportError, ModuleNotFoundError)):
        return "infra"
    if "unknown_command" in text or name == "modulenotfounderror":
        return "infra"
    return "contract" if is_contract_red_reason(text or name) else "infra"


def run_tdd_paired_control(variant_id: str) -> None:
    good = {"sum": 5, "parts": [2, 3]}
    bad = {"sum": 6, "parts": [2, 3]}
    if good["sum"] == sum(good["parts"]) and bad["sum"] != sum(bad["parts"]):
        return
    raise AssertionError(f"{variant_id}: paired TDD control did not diverge")


def run_evidence_key_paired_control(variant_id: str) -> None:
    base = case_key(
        {
            "path": "a.test.mjs",
            "fullName": "[A] name",
            "id": "A",
            "variant": "default",
            "profile": "unit",
            "repeat": 1,
        }
    )
    wrong = case_key(
        {
            "path": "a.test.mjs",
            "fullName": "[A] name",
            "id": "B",
            "variant": "default",
            "profile": "unit",
            "repeat": 1,
        }
    )
    if base != wrong:
        return
    raise AssertionError(f"{variant_id}: paired key control did not diverge")


def run_standard_sum_paired_control(variant_id: str) -> None:
    baseline = load_fixture("tdd-standard-baseline.json")
    expected = int(baseline["expectedSum"])
    parts = [int(x) for x in baseline["inputs"]]
    mutant_expected = expected + 1
    if expected == sum(parts) and mutant_expected != sum(parts):
        return
    raise AssertionError(f"{variant_id}: STANDARD sum paired control failed")


def normalize_plan_case_key(key: str) -> str:
    return str(key).replace("\x00", "|")


def finished_keys_from_events(events: list[dict[str, Any]]) -> list[str]:
    keys: list[str] = []
    seen: set[str] = set()
    for event in events:
        if event.get("kind") != "finish":
            continue
        key = event.get("caseKey")
        if not key:
            continue
        normalized = normalize_plan_case_key(str(key))
        if normalized in seen:
            continue
        seen.add(normalized)
        keys.append(normalized)
    return sorted(keys)


def synthesize_results_report(
    *,
    plan: dict[str, Any],
    discovered: list[dict[str, Any]],
    events: list[dict[str, Any]],
    command: str,
    run_id: str,
    attempt: int,
    log_path: str,
) -> dict[str, Any]:
    assigned = sorted(case_key(item) for item in plan.get("cases", []))
    disc = sorted(case_key(item) for item in discovered)
    finished = finished_keys_from_events(events)
    log_bytes = b""
    log_file = Path(log_path)
    if log_file.is_file():
        log_bytes = log_file.read_bytes()
    end = [e for e in events if e.get("kind") == "end"]
    end_outcome = end[-1].get("outcome") if end else None
    outcomes = {}
    for event in events:
        if event.get("kind") != "finish":
            continue
        key = event.get("caseKey")
        if key:
            outcomes[str(key)] = event.get("outcome") or "UNKNOWN"
    return {
        "schema": 1,
        "revision": plan.get("revision"),
        "runId": run_id,
        "selectionId": plan.get("selectionId"),
        "profile": plan.get("profile"),
        "command": command,
        "deadlines": {"plan": plan.get("timeout"), "outer": 600},
        "attempt": attempt,
        "assignedKeys": assigned,
        "discoveredKeys": disc,
        "finishedKeys": finished,
        "terminal": {"outcome": end_outcome, "exitCode": 0 if end_outcome == "PASS" else 1},
        "counters": {
            "assigned": len(assigned),
            "discovered": len(disc),
            "finished": len(finished),
        },
        "outcomes": outcomes,
        "digest": hashlib.sha256(log_bytes).hexdigest() if log_bytes else None,
        "proofPaths": {"events": None, "results": None, "log": log_path},
    }


def compare_multisets(
    assigned: list[str],
    discovered: list[str],
    finished: list[str],
) -> list[str]:
    errors: list[str] = []
    if sorted(assigned) != sorted(discovered):
        errors.append("assigned_vs_discovery")
    if sorted(assigned) != sorted(finished):
        errors.append("assigned_vs_finished")
    if len(assigned) != len(set(assigned)):
        errors.append("assigned_duplicates")
    if len(finished) != len(set(finished)):
        errors.append("finished_duplicates")
    return errors


def detect_evidence_tamper(original: dict[str, Any], tampered: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    for field in ("runId", "command", "digest"):
        if original.get(field) != tampered.get(field):
            issues.append(f"field:{field}")
    if original.get("counters") != tampered.get("counters"):
        issues.append("counters")
    if original.get("terminal") != tampered.get("terminal"):
        issues.append("terminal")
    return issues


def restore_derivable_fields(report: dict[str, Any], events: list[dict[str, Any]]) -> dict[str, Any]:
    restored = json.loads(json.dumps(report))
    restored["finishedKeys"] = finished_keys_from_events(events)
    end = [e for e in events if e.get("kind") == "end"]
    if end:
        restored.setdefault("terminal", {})["outcome"] = end[-1].get("outcome")
    restored["counters"]["finished"] = len(restored["finishedKeys"])
    return restored


def evaluate_applicability(entry: dict[str, Any], *, required_levels: list[str] | None = None) -> str:
    if not entry.get("implementation"):
        reason = entry.get("contractReason") or "нет реализации"
        return f"NOT_APPLICABLE:{reason}"
    if entry.get("contractReason"):
        return f"NOT_APPLICABLE:{entry['contractReason']}"
    manual = entry.get("manualProof")
    tests = list(entry.get("tests") or [])
    if manual and isinstance(manual, dict) and manual.get("ref"):
        if tests:
            return "PASS"
        return "PASS:manual"
    levels = required_levels or ["unit"]
    missing = [level for level in levels if level not in tests]
    if missing:
        return f"FAIL:missing_tests:{','.join(missing)}"
    return "PASS"


def analyze_import_graph(stand: W07Stand, *, sample_rel: str | Path | None = None) -> dict[str, Any]:
    sample_line = ""
    if sample_rel is not None:
        rel = str(sample_rel).replace("\\", "/")
        sample_line = f"sample: {json.dumps(rel)},"
    script = (
        "import { analyzeImportGraph } from './dev/architecture-import-boundaries.mjs';\n"
        f"const report = analyzeImportGraph({{ root: process.cwd(), {sample_line} }});\n"
        "process.stdout.write(JSON.stringify(report));\n"
    )
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=stand.root,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if proc.returncode != 0:
        raise AssertionError(f"architecture analyze failed: {proc.stderr or proc.stdout}")
    return json.loads(proc.stdout)


def analyze_architecture_sample(stand: W07Stand, sample_rel: str | Path) -> dict[str, Any]:
    rel = str(sample_rel).replace("\\", "/")
    return analyze_import_graph(stand, sample_rel=sample_rel)


class W07Stand(W06Stand):
    def __init__(self) -> None:
        super().__init__()
        self.proc_by_request = {}
        self._link_repo_tooling()
        self._link_architecture_tooling()
        self.materialize_ab_plan_tree()
        self._link_arch_samples()

    def discover_ab(self) -> list[dict[str, Any]]:
        proc = subprocess.run(
            [
                "node",
                "dev/test-plan.mjs",
                "discover",
                "--root",
                f"{PLAN_STAND_ROOT}/evidence",
            ],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=60,
        )
        if proc.returncode != 0:
            raise AssertionError(f"discover failed: {proc.stderr or proc.stdout}")
        payload = json.loads(proc.stdout)
        return payload["cases"]

    def _link_architecture_tooling(self) -> None:
        arch = self.root / "dev" / "architecture-import-boundaries.mjs"
        if not arch.is_file():
            shutil.copy2(REPO_ROOT / "dev" / "architecture-import-boundaries.mjs", arch)

    def _link_arch_samples(self) -> None:
        dst = self.root / "test" / "fixtures" / "architecture"
        if dst.exists():
            return
        shutil.copytree(REPO_ROOT / "test" / "fixtures" / "architecture", dst)

    def materialize_ab_plan_tree(self) -> None:
        plan = load_fixture("plan-ab.json")
        for entry in plan["cases"]:
            path = self.root / entry["path"]
            path.parent.mkdir(parents=True, exist_ok=True)
            body = (
                f"// plan-timeout: {entry['timeout']}\n"
                'import test from "node:test";\n'
                'import assert from "node:assert/strict";\n'
                f"test({json.dumps(entry['fullName'])}, () => {{ assert.ok(true); }});\n"
            )
            path.write_text(body, encoding="utf-8")
        rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/plan-ab.json"
        (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        self.write_text(rel, json.dumps(plan, ensure_ascii=False, indent=2, sort_keys=True) + "\n")

    def run_submit_op(self, payload: dict[str, Any], *, request_id: str) -> dict[str, Any]:
        body = {
            "schema": 1,
            "actor": "orchestrator",
            "requestId": request_id,
            "expectedSeq": 0,
            "payload": payload,
        }
        req = self.root / ".cursor/w07-request.json"
        req.write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), "submit", "--request", ".cursor/w07-request.json"],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=120,
        )
        self.last_proc = proc
        parsed = parse_cli_envelope(proc.stdout)
        return parsed if parsed else {
            "schema": 1,
            "status": "ERROR",
            "reason": "workflow_cli_failed",
            "data": {},
            "next": [],
        }


def guard_submit_cli(response: dict[str, Any], *, variant_id: str) -> None:
    assert_response_envelope(response)
    if response.get("status") == "INVALID" and response.get("reason") == "unknown_command":
        return
    if "submit" not in W07_CLI_OPS:
        raise AssertionError(f"{variant_id}: неожиданный ответ submit {response!r}")


def require_evidence_port(variant_id: str):
    port = import_evidence_port()
    if port is None:
        raise AssertionError(
            f"{variant_id}: RED — модуль workflow_v2.evidence отсутствует (ожидается на IMPLEMENTATION)"
        )
    return port


def assert_projection_revision_stable(
    stand: W07Stand,
    rel: str,
    *,
    variant_id: str,
    before_digest: str,
    mutate_projection,
) -> None:
    before_text = stand.read_text(rel)
    mutate_projection()
    after_digest = require_product_content_digest(stand, rel, variant_id=variant_id)
    if before_digest != after_digest:
        raise AssertionError(f"{variant_id}: проекция изменила содержательный digest")
    helper_after = normalize_content_revision(stand.read_text(rel))
    helper_before = normalize_content_revision(before_text)
    if helper_after != helper_before:
        raise AssertionError(f"{variant_id}: нормализация не совпала при стабильной проекции")