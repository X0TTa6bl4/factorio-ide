"""Помощники TESTS WF-12: сквозная приёмка, регрессия A1–A6, пакет 10.10."""

from __future__ import annotations

import importlib
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from w01_support import DEFAULT_CAPABILITIES, REPO_ROOT, WORKFLOW_PY
from w02_support import SCRIPTS_DIR, ensure_scripts_on_path
from w03_support import count_journal_events, journal_event_names, queue_seq
from w04_support import (
    STAND_EPIC_DIR,
    STAND_LIGHT_ROOT,
    STAND_TASK_ROOT,
    W04Stand,
    assert_close_blocked,
    assert_gate_blocked,
    assert_transition_assignment,
    guard_transition_cli,
    load_fixture as load_w04_fixture,
)
from w05_support import W05Stand, default_next_payload
from w09_support import GitRepoStand, digest_bytes
from w13_support import run_cli

ensure_scripts_on_path()

W12_TASK = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0012-task-_-acceptance"
)


def import_acceptance_port():
    try:
        return importlib.import_module("workflow_v2.acceptance")
    except ModuleNotFoundError:
        return None


def is_contract_red_reason(reason: str) -> bool:
    port = import_acceptance_port()
    if port is None:
        blob = (reason or "").lower()
        return "importerror" not in blob and "no module named" not in blob
    return port.is_contract_red_reason(reason)


def classify_red_outcome(exc: BaseException) -> str:
    port = import_acceptance_port()
    if port is None:
        return "infra" if isinstance(exc, (ImportError, ModuleNotFoundError)) else "contract"
    return port.classify_red_outcome(exc)


def run_e2e_paired_control(variant_id: str) -> None:
    from w15_support import run_slug_naming_paired_control

    run_slug_naming_paired_control(variant_id)


def run_resume_paired_control(variant_id: str) -> None:
    """Парный контроль на пути resume: фактический CLI и искажённый конверт."""
    from w05_support import default_next_payload
    from w16_support import W16Stand
    from w03_support import queue_seq

    stand = W16Stand()
    try:
        path = stand.materialize_draft_task("STANDARD", task_num="0022")
        stand.validate_task(path, request_id=f"{variant_id}-val")
        stand.senior_approve(path, request_id=f"{variant_id}-appr")
        nxt = stand.next(request_id=f"{variant_id}-n1", extra_payload=default_next_payload())
        if nxt.get("status") != "OK":
            raise AssertionError(f"{variant_id}: next перед resume: {nxt!r}")
        bad = stand.run_op(
            "resume",
            {"launch": "L9", "action": "recover"},
            actor="orchestrator",
            request_id=f"{variant_id}-resume-bad",
            expected_seq=queue_seq(stand),
        )
        if bad.get("status") == "OK":
            raise AssertionError(
                f"{variant_id}: resume с чужим launch прошёл как OK: {bad!r}"
            )
        if bad.get("status") not in {"INVALID", "DENIED", "BLOCKED"}:
            raise AssertionError(f"{variant_id}: искажённый resume без отказа: {bad!r}")
        good = stand.run_op(
            "resume",
            {"launch": "L1", "action": "recover"},
            actor="orchestrator",
            request_id=f"{variant_id}-resume-good",
            expected_seq=queue_seq(stand),
        )
        if good.get("status") != "OK":
            raise AssertionError(f"{variant_id}: фактический resume не OK: {good!r}")
    finally:
        stand.close()


def run_package_paired_control(variant_id: str) -> None:
    from w16_support import run_field_paired_control

    run_field_paired_control(variant_id)


class W12Stand(W05Stand):
    def copy_product_scripts(self) -> None:
        dst = self.root / ".cursor" / "scripts"
        dst.mkdir(parents=True, exist_ok=True)
        for name in ("workflow.py",):
            src = SCRIPTS_DIR / name
            (dst / name).write_bytes(src.read_bytes())
        pkg_src = SCRIPTS_DIR / "workflow_v2"
        pkg_dst = dst / "workflow_v2"
        pkg_dst.mkdir(parents=True, exist_ok=True)
        for path in pkg_src.glob("*.py"):
            (pkg_dst / path.name).write_bytes(path.read_bytes())


def w12_assert_close_red_on_stub(
    stand: W04Stand,
    resp: dict[str, Any],
    *,
    variant_id: str,
    task: str,
) -> None:
    """Сохранённый отрицательный контроль: close_ready без Git-эффекта не принимается."""
    from w17_support import (
        assert_close_contract_effect,
        close_key_from_response_or_journal,
        git_head,
    )

    guard_transition_cli(resp, variant_id=variant_id, op="close")
    if resp.get("reason") == "unknown_command":
        return
    if resp.get("reason") != "close_ready":
        assert_close_blocked(
            resp,
            variant_id=variant_id,
            stand=stand,
            expect_reason=str(resp.get("reason") or "close_blocked"),
        )
        return
    task_roots = {
        "0001": f"{stand.root}/{STAND_TASK_ROOT}",
        "0002": f"{stand.root}/{STAND_LIGHT_ROOT}",
        "0003": f"{stand.root}/{STAND_EPIC_DIR}/0003-task-_-standard-stand/0000-standard-stand.md",
    }
    task_root = task_roots.get(task, f"{stand.root}/{STAND_TASK_ROOT}")
    head = git_head(stand)
    try:
        assert_close_contract_effect(
            stand,
            resp,
            variant_id=variant_id,
            task_root=task_root,
            base_head=head,
            foreign_snapshot=None,
            close_key=close_key_from_response_or_journal(stand, resp),
        )
        raise AssertionError(f"{variant_id}: close_ready прошёл как целевой контракт")
    except AssertionError as exc:
        if "фиктивный close_ready" not in str(exc):
            raise


def strict_cycle_close_ready(stand: W04Stand, *, variant_id: str) -> dict[str, Any]:
    stand.seed_journal_task_start("0001")
    stand.seed_tests_pass("0001")
    stand.seed_manifest_checked("0001")
    stand.seed_review_pass("0001", phase="TESTS")
    stand.seed_review_pass("0001", phase="IMPLEMENTATION")
    stand.seed_admissions("0001", {"implementationReviewPass": True})
    resp = stand.close_intent(task="0001", request_id=f"{variant_id}-close")
    guard_transition_cli(resp, variant_id=variant_id, op="close")
    return resp


def standard_cycle_blocked_without_final(stand: W04Stand, *, variant_id: str) -> dict[str, Any]:
    stand.materialize_standard_planned()
    stand.seed_admissions(
        "0003",
        {"testsSnapshot": True, "testsSnapshotPath": "media/0000/tests/snap-a.json"},
    )
    stand.seed_local_green("0003", "0200")
    resp = stand.close_intent(task="0003", request_id=f"{variant_id}-close")
    assert_close_blocked(resp, variant_id=variant_id, stand=stand, expect_reason="final_green_missing")
    return resp


def light_cycle_missing_evidence(stand: W04Stand, *, variant_id: str) -> dict[str, Any]:
    stand.materialize_three_mode_tasks()
    stand.write_text(STAND_LIGHT_ROOT, stand.read_text(STAND_LIGHT_ROOT).replace("planned", "in-progress"))
    stand.seed_journal_task_start("0002", request_id=f"{variant_id}-light")
    resp = stand.close_intent(task="0002", request_id=f"{variant_id}-close")
    assert_close_blocked(resp, variant_id=variant_id, stand=stand, expect_reason="missing_evidence")
    return resp


def light_cycle_with_evidence(stand: W04Stand, *, variant_id: str) -> dict[str, Any]:
    stand.materialize_three_mode_tasks()
    stand.write_text(STAND_LIGHT_ROOT, stand.read_text(STAND_LIGHT_ROOT).replace("planned", "in-progress"))
    stand.seed_journal_task_start("0002", request_id=f"{variant_id}-light")
    stand.seed_light_evidence("0002", assigned=True)
    stand.seed_final_green("0002")
    resp = stand.close_intent(task="0002", request_id=f"{variant_id}-close")
    guard_transition_cli(resp, variant_id=variant_id, op="close")
    return resp


def probe_config_no_write(stand: W04Stand, *, variant_id: str) -> dict[str, Any]:
    before = digest_bytes(stand.read_bytes(".cursor/workflow.json"))
    cfg = load_w04_fixture("workflow-base.json")
    cfg["policy"] = dict(cfg.get("policy") or {})
    cfg["policy"]["push"] = True
    bad_rel = ".cursor/workflow-bad-policy.json"
    stand.write_text(bad_rel, json.dumps(cfg, indent=2, sort_keys=True) + "\n")
    proc_mod = stand.root / ".cursor" / "workflow.json"
    mtime_before = proc_mod.stat().st_mtime_ns
    req = {
        "schema": 1,
        "epic": None,
        "actor": "owner",
        "requestId": f"{variant_id}-cfg",
        "expectedSeq": 0,
        "payload": {
            "configPath": bad_rel,
            "capabilities": DEFAULT_CAPABILITIES,
        },
    }
    req_path = stand.root / ".cursor" / "w12-config-req.json"
    req_path.write_text(json.dumps(req), encoding="utf-8")
    proc = run_cli(
        cwd=stand.root,
        op="config",
        request_rel=req_path.relative_to(stand.root).as_posix(),
    )
    resp = json.loads(proc.stdout)
    mtime_after = proc_mod.stat().st_mtime_ns
    after = digest_bytes(stand.read_bytes(".cursor/workflow.json"))
    if before != after or mtime_before != mtime_after:
        raise AssertionError(f"{variant_id}: config изменил рабочий файл")
    return resp


def scenario_stop_resume_fixup(stand: W05Stand, *, variant_id: str) -> dict[str, Any]:
    stand.materialize_task("0022")
    stand.seed_profiles()
    stand.seed_journal_task_start("0022", request_id=f"{variant_id}-start")
    stand.seed_s22_handoff()
    before_names = journal_event_names(stand)
    before_seq = queue_seq(stand)
    first = stand.next(request_id=f"{variant_id}-n1", extra_payload=default_next_payload())
    pkg = first.get("data") or {}
    reg = stand.register(
        task="0022",
        actor="executor",
        payload={"agentId": "A1", "chatId": "C1", "modelId": pkg.get("modelId"), "externalIds": {"A1": "C1"}},
        request_id=f"{variant_id}-reg",
    )
    guard_transition_cli(reg, variant_id=variant_id, op="register")
    wait = stand.next(request_id=f"{variant_id}-wait", extra_payload=default_next_payload())
    if wait.get("status") != "WAIT":
        raise AssertionError(f"{variant_id}: ожидался WAIT после register: {wait!r}")
    stand.seed_admissions(
        "0022",
        {
            "externalCallOutcome": "unknown",
            "staleSummaryAttempt": 2,
        },
    )
    blocked = stand.next(request_id=f"{variant_id}-unk", extra_payload=default_next_payload())
    if blocked.get("status") not in {"BLOCKED", "WAIT"}:
        raise AssertionError(f"{variant_id}: неизвестный исход должен блокировать: {blocked!r}")
    if count_journal_events(stand) < len(before_names):
        raise AssertionError(f"{variant_id}: журнал укоротился")
    if queue_seq(stand) < before_seq:
        raise AssertionError(f"{variant_id}: seq уменьшился")
    return {"register": reg, "wait": wait, "blocked": blocked}


def run_bounded_unittest(
    pattern: str,
    *,
    extra_k: list[str] | None = None,
    timeout: int = 600,
    cwd: Path | None = None,
) -> dict[str, Any]:
    cwd = cwd or REPO_ROOT
    cmd = [
        sys.executable,
        "-B",
        "-m",
        "unittest",
        "discover",
        "-s",
        ".cursor/scripts/tests",
        "-p",
        pattern,
        "-v",
    ]
    if extra_k:
        for k in extra_k:
            cmd.extend(["-k", k])
    env = {**os.environ, "PYTHONPATH": str(cwd / ".cursor/scripts/tests")}
    start = time.monotonic()
    proc = subprocess.run(
        cmd,
        cwd=cwd,
        capture_output=True,
        text=True,
        timeout=timeout,
        env=env,
    )
    return {
        "command": " ".join(cmd),
        "exitCode": proc.returncode,
        "durationSeconds": round(time.monotonic() - start, 2),
        "stdoutTail": proc.stdout[-4000:],
        "stderrTail": proc.stderr[-2000:],
        "stdoutFull": proc.stdout,
        "stderrFull": proc.stderr,
    }


def run_regression_a1_a6(*, timeout_each: int = 600) -> dict[str, Any]:
    results: dict[str, Any] = {}
    results["P01"] = run_bounded_unittest("test_w01.py", timeout=timeout_each)
    results["P13"] = run_bounded_unittest("test_w13.py", timeout=timeout_each)
    results["P14_A2"] = run_bounded_unittest(
        "test_w14.py",
        extra_k=["W14_01"],
        timeout=timeout_each,
    )
    for base, pat in (
        ("BASE_manifest", "test_manifest.py"),
        ("BASE_workflow", "test_workflow.py"),
        ("BASE_queue", "test_queue.py"),
    ):
        results[base] = run_bounded_unittest(pat, timeout=180)
    for key, res in results.items():
        res["outcome"] = "GREEN" if res.get("exitCode") == 0 else "FAIL"
    return results


def materialize_historical_0023(stand: GitRepoStand) -> str:
    rel = ".cursor/tasks/0023-epic-_-historical/media/control/abc.txt"
    stand.write(rel, "abc\n")
    return rel


def build_package_for_repo(root: Path) -> dict[str, Any]:
    port = import_acceptance_port() or _fail_acceptance_port()
    return port.build_package_10_10(root)


def snapshot_live(root: Path) -> dict[str, str]:
    port = import_acceptance_port() or _fail_acceptance_port()
    return port.snapshot_live_queue(root)


def _fail_acceptance_port():
    raise AssertionError("workflow_v2.acceptance отсутствует")