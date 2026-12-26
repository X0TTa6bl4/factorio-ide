"""Помощники TESTS WF-18: сквозная приёмка, FINAL-пакет, регрессия ALL."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Callable

from w01_support import REPO_ROOT, WORKFLOW_PY, assert_response_envelope
from w03_support import queue_seq
from w04_support import (
    STAND_EPIC_DIR,
    STAND_LIGHT_ROOT,
    W04Stand,
    assert_close_blocked,
    guard_transition_cli,
)
from w05_support import default_next_payload
from w12_support import (
    import_acceptance_port,
    light_cycle_missing_evidence,
    materialize_historical_0023,
    run_bounded_unittest,
    run_e2e_paired_control,
    run_package_paired_control,
    run_resume_paired_control,
    scenario_stop_resume_fixup,
    snapshot_live,
    standard_cycle_blocked_without_final,
    strict_cycle_close_ready,
)
from w15_support import (
    agreed_results_report,
    assert_cli as _assert_cli_base,
    budget_view,
    known_workflow_ops,
    light_manual_evidence,
    load_epic_state,
    return_payload_for_finding,
    run_assigned_selection_evidence,
    selection_id_for_tests_step,
    task_yaml_status,
)
from w17_support import (
    add_foreign_git_noise,
    architecture_payload_for_module_m,
    assert_close_contract_effect,
    assert_close_refusal_preserves_head,
    assert_next_never_opens_dependent_before_gate,
    assert_package_signal,
    close_key_from_response_or_journal,
    close_payload_for_task,
    drive_strict_two_pass_real_impl,
    git_head,
    git_rev_list_count,
    git_run,
    journal_architecture_decision,
    load_architecture_package,
    prepare_architecture_module_stand,
    prepare_closed_module_and_package,
    register_role,
    require_package_after_closed_m,
    restart_architecture_stand,
    drive_strict_two_pass_on_existing,
    review_pass_from_package,
    run_architecture_cli,
    run_close,
    run_close_fake_ok_on_stand,
    run_stats_contract_cli,
)
from w09_support import GitRepoStand, digest_bytes

W18_TASK_DIR = (
    REPO_ROOT
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0018-task-_-workflow-final"
)

W18_FIXTURES = W18_TASK_DIR / "media" / "0000" / "tests" / "fixtures"

# Назначение TESTS: запуск 2, попытка 1 (review 7).
W18_TESTS_ASSIGNMENT_ATTEMPT = 1

HISTORICAL_CLOSES = (
    (
        ".cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/0000-cli-lifecycle.md",
        "3544e92da914ac32f46a2da3179f359e38557437",
    ),
    (
        ".cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/0000-test-evidence.md",
        "684428e82b47d00e1e57b4593ea6565d12ab040d",
    ),
    (
        ".cursor/tasks/0024-epic-_-development-workflow/0017-task-_-workflow-effects/0000-workflow-effects.md",
        "25588985116f8ea869704bc8ac5457e4afbb0a9f",
    ),
)

OPS_SEEN_VIA_CLI: set[str] = set()

CONTRACT_10_3_OPS = frozenset(
    {
        "config",
        "create",
        "validate",
        "approve",
        "next",
        "register",
        "step-start",
        "step-complete",
        "test",
        "submit",
        "review",
        "return",
        "block",
        "resume",
        "new-launch",
        "close",
        "architecture",
        "stats",
    }
)

ALL_PROFILES: tuple[tuple[str, int], ...] = (
    ("test_w01.py", 180),
    ("test_w02.py", 180),
    ("test_w03.py", 180),
    ("test_w04.py", 180),
    ("test_w05.py", 180),
    ("test_w06.py", 600),
    ("test_w07.py", 600),
    ("test_w08.py", 180),
    ("test_w09.py", 180),
    ("test_w10.py", 180),
    ("test_w11.py", 180),
    ("test_w12.py", 600),
    ("test_w13.py", 180),
    ("test_w14.py", 180),
    ("test_w15.py", 600),
    ("test_w16.py", 600),
    ("test_w17.py", 600),
    ("test_w18.py", 3600),
)

BASE_PROFILES: tuple[tuple[str, int], ...] = (
    ("test_manifest.py", 180),
    ("test_queue.py", 180),
    ("test_workflow.py", 180),
)

REASSERT_PROFILES: tuple[tuple[str, int], ...] = (
    ("test_w04.py", 180),
    ("test_w06.py", 600),
    ("test_w07.py", 600),
    ("test_w15.py", 600),
    ("test_w16.py", 600),
    ("test_w12.py", 600),
)


def assert_cli(stand, response, *, variant_id: str, op: str):
    if isinstance(response, dict) and response.get("status") == "OK":
        record_cli_op(op)
    return _assert_cli_base(stand, response, variant_id=variant_id, op=op)


def record_cli_op(op: str) -> None:
    if op:
        OPS_SEEN_VIA_CLI.add(op)


def install_cli_op_recorder(stand: Any) -> None:
    """Учитывать только OK публичного CLI workflow.py, не порты."""
    if getattr(stand, "_w18_ops_wrapped", False):
        return
    orig = stand.run_op

    def tracked(op: str, payload: dict, **kwargs: Any) -> dict[str, Any]:
        resp = orig(op, payload, **kwargs)
        if isinstance(resp, dict) and resp.get("status") == "OK":
            record_cli_op(op)
        return resp

    stand.run_op = tracked  # type: ignore[method-assign]
    stand._w18_ops_wrapped = True


def record_cli_op_for_missing_ops(*, variant_id: str) -> None:
    """Не добирать операции отказами на пустом стенде: только сквозной CLI-эффект."""
    missing = sorted(CONTRACT_10_3_OPS - OPS_SEEN_VIA_CLI)
    if missing:
        raise AssertionError(f"{variant_id}: операции без эффекта CLI: {missing!r}")


def verify_ops_seen_aggregate(*, variant_id: str) -> None:
    missing = sorted(CONTRACT_10_3_OPS - OPS_SEEN_VIA_CLI)
    if missing:
        raise AssertionError(f"{variant_id}: не вызваны через workflow.py: {missing!r}")


def verify_contract_ops_table(*, variant_id: str) -> dict[str, Any]:
    known = known_workflow_ops()
    missing = sorted(CONTRACT_10_3_OPS - known)
    extra = sorted(known - CONTRACT_10_3_OPS)
    if missing:
        raise AssertionError(f"{variant_id}: в workflow.py нет операций {missing!r}")
    return {"known": sorted(known), "missing": missing, "extra": extra}


def verify_all_discovery_patterns(*, variant_id: str) -> dict[str, Any]:
    """Состав ALL/BASE по фактическому discover, не по наличию имён файлов."""
    tests_dir = REPO_ROOT / ".cursor/scripts/tests"
    missing: list[str] = []
    discovered: dict[str, int] = {}

    def _count(pattern: str) -> int:
        proc = subprocess.run(
            [
                sys.executable,
                "-B",
                "-c",
                (
                    "import sys, unittest; "
                    "suite = unittest.TestLoader().discover(sys.argv[1], pattern=sys.argv[2]); "
                    "print(suite.countTestCases())"
                ),
                ".cursor/scripts/tests",
                pattern,
            ],
            cwd=str(REPO_ROOT),
            capture_output=True,
            text=True,
            timeout=120,
            env={**os.environ, "PYTHONPATH": str(tests_dir)},
        )
        if proc.returncode != 0:
            raise AssertionError(
                f"{variant_id}: discover {pattern} не выполнен: {proc.stderr or proc.stdout}"
            )
        try:
            return int((proc.stdout or "").strip().splitlines()[-1])
        except (TypeError, ValueError, IndexError) as exc:
            raise AssertionError(
                f"{variant_id}: discover {pattern} без числа кейсов: {proc.stdout!r}"
            ) from exc

    for pattern, _lim in ALL_PROFILES:
        if not (tests_dir / pattern).is_file():
            missing.append(pattern)
            continue
        n = _count(pattern)
        discovered[pattern] = n
        if n < 1:
            missing.append(f"{pattern}:discover=0")
    for pattern, _lim in BASE_PROFILES:
        if not (tests_dir / pattern).is_file():
            missing.append(f"BASE:{pattern}")
            continue
        n = _count(pattern)
        discovered[f"BASE:{pattern}"] = n
        if n < 1:
            missing.append(f"BASE:{pattern}:discover=0")
    all_count = _count("test_w*.py")
    if all_count < 18:
        missing.append(f"ALL:discover={all_count}")
    if missing:
        raise AssertionError(f"{variant_id}: состав ALL/BASE не подтверждён discover: {missing}")
    return {
        "all": [p for p, _ in ALL_PROFILES],
        "base": [p for p, _ in BASE_PROFILES],
        "count_all": len(ALL_PROFILES),
        "count_base": len(BASE_PROFILES),
        "discovered": discovered,
        "all_cases": all_count,
    }


def run_historical_check_commit() -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for task, commit in HISTORICAL_CLOSES:
        proc = subprocess.run(
            [
                "python3",
                "-B",
                str(REPO_ROOT / ".cursor/scripts/test_manifest.py"),
                "check-commit",
                "--task",
                task,
                "--commit",
                commit,
            ],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=120,
        )
        blob = proc.stdout.strip() or proc.stderr.strip()
        try:
            parsed = json.loads(blob.splitlines()[-1])
        except (json.JSONDecodeError, IndexError):
            parsed = {"status": "parse_error", "raw": blob, "exitCode": proc.returncode}
        parsed.setdefault("exitCode", proc.returncode)
        out.append(parsed)
        if parsed.get("status") != "historical_ok":
            raise AssertionError(f"historical check failed for {task}: {parsed!r}")
    return out


def run_reassert_bundles(*, timeout_each: int | None = None) -> dict[str, Any]:
    results: dict[str, Any] = {}
    for pattern, default_lim in REASSERT_PROFILES:
        lim = timeout_each if timeout_each is not None else default_lim
        key = pattern.replace("test_w", "P").replace(".py", "")
        if pattern == "test_w12.py":
            key = "P(12)"
        results[key] = run_bounded_unittest(pattern, timeout=lim)
        results[key]["outcome"] = "GREEN" if results[key].get("exitCode") == 0 else "FAIL"
    return results


def verify_docker_cleanup_source(*, variant_id: str) -> None:
    test_run = (REPO_ROOT / ".cursor/scripts/workflow_v2/test_run.py").read_text(encoding="utf-8")
    w06 = (REPO_ROOT / ".cursor/scripts/tests/w06_support.py").read_text(encoding="utf-8")
    if '"-f", cid' not in test_run and "'-f', cid" not in test_run:
        raise AssertionError(f"{variant_id}: test_run не вызывает docker rm -f по cid")
    if "by_name.get(\"id\") != container_id" not in w06:
        raise AssertionError(f"{variant_id}: w06 не останавливается при занятом имени")


def assert_close_red_or_contract(
    stand: W04Stand,
    resp: dict[str, Any],
    *,
    variant_id: str,
    task_root: str,
    base_head: str,
) -> str:
    """На TESTS без продукта: close_ready — контрактный RED; иначе проверка эффекта."""
    guard_transition_cli(resp, variant_id=variant_id, op="close")
    if resp.get("status") == "OK" and resp.get("reason") == "close_ready":
        try:
            assert_close_contract_effect(
                stand,
                resp,
                variant_id=variant_id,
                task_root=task_root,
                base_head=base_head,
                foreign_snapshot=None,
                close_key=close_key_from_response_or_journal(stand, resp),
            )
            return "GREEN"
        except AssertionError as exc:
            return f"RED:{exc}"
    assert_close_contract_effect(
        stand,
        resp,
        variant_id=variant_id,
        task_root=task_root,
        base_head=base_head,
        foreign_snapshot=None,
        close_key=close_key_from_response_or_journal(stand, resp),
    )
    return "GREEN"


def drive_strict_close_via_cli(
    stand: Any,
    *,
    variant_id: str,
) -> tuple[str, str, dict[str, Any]]:
    """STRICT: validate → два PASS → close с обязательным эффектом (0017)."""
    from w16_support import W16Stand

    if not isinstance(stand, W16Stand):
        raise TypeError(f"{variant_id}: нужен W16Stand")
    install_cli_op_recorder(stand)
    cfg = stand.config_read(request_id=f"{variant_id}-config")
    assert_cli(stand, cfg, variant_id=f"{variant_id}-config", op="config")
    slug = f"0001-task-_-w18-{variant_id.replace('-', '_')}"[:72]
    path, task = stand.create_draft_task("STRICT", slug=slug, request_id=f"{variant_id}-create")
    record_cli_op("create")
    val = stand.validate_task(path, request_id=f"{variant_id}-validate")
    assert_cli(stand, val, variant_id=f"{variant_id}-validate", op="validate")
    path, task, evidence = drive_strict_two_pass_on_existing(stand, path, task, variant_id=variant_id)
    snapshot = add_foreign_git_noise(stand, variant_id=variant_id)
    base_head = snapshot["head"]
    resp = run_close(
        stand,
        close_payload_for_task(stand, task, evidence),
        task=task,
        request_id=f"{variant_id}-close",
    )
    assert_cli(stand, resp, variant_id=f"{variant_id}-close", op="close")
    assert_close_contract_effect(
        stand,
        resp,
        variant_id=variant_id,
        task_root=path,
        base_head=base_head,
        foreign_snapshot=None,
        close_key=close_key_from_response_or_journal(stand, resp),
    )
    complete_module_acceptance_after_close(stand, variant_id=f"{variant_id}-arch")
    return path, task, evidence


DEFECTS_DIR = W18_TASK_DIR / "media" / "0000/tests/defects"


def _write_product_defect(
    *,
    variant_id: str,
    workflow: str,
    response: dict[str, Any],
    stand: Any,
    task_root: str,
    task: str,
    head: str,
) -> Path:
    DEFECTS_DIR.mkdir(parents=True, exist_ok=True)
    state = load_epic_state(stand)
    doc = {
        "schema": 1,
        "variantId": variant_id,
        "workflow": workflow,
        "task": task,
        "taskRoot": task_root,
        "gitHeadBeforeClose": head,
        "queueSeq": state.get("seq"),
        "closeResponse": response,
        "workflowPy": str(WORKFLOW_PY),
    }
    out = DEFECTS_DIR / f"{variant_id.replace('/', '_')}.json"
    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    return out


def architecture_payload_from_package_signal(
    stand: Any,
    nxt: dict[str, Any],
    *,
    verdict: str,
    rel: str,
) -> dict[str, Any]:
    data = nxt.get("data") or {}
    pkg = load_architecture_package(stand) or {}
    revision = str(data.get("revision") or "")
    module = str(data.get("module") or pkg.get("module") or "")
    if not revision or not module:
        raise AssertionError(f"нет module/revision пакета: next={nxt!r} pkg={pkg!r}")
    decision = {
        "schema": 1,
        "verdict": verdict,
        "module": module,
        "revision": revision,
        "packageDigest": data.get("packageDigest") or pkg.get("packageDigest"),
        "contractDigest": data.get("contractDigest") or pkg.get("contractDigest"),
        "inputDigest": data.get("inputDigest") or pkg.get("inputDigest"),
        "implementationRevision": data.get("implementationRevision") or pkg.get("implementationRevision"),
        "contractVersion": data.get("contractVersion") or pkg.get("contractVersion"),
    }
    stand.write_text(rel, json.dumps(decision, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
    return {
        "module": module,
        "revision": revision,
        "verdict": verdict,
        "decisionPath": rel,
    }


def complete_module_acceptance_after_close(stand: Any, *, variant_id: str) -> dict[str, Any]:
    """После close: Git уже проверен; next → ARCHITECTURE_REQUIRED; architecture; COMPLETED."""
    nxt = stand.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
    assert_cli(stand, nxt, variant_id=f"{variant_id}-next", op="next")
    assert_package_signal(nxt, load_architecture_package(stand))
    data = nxt.get("data") or {}
    if not data.get("packagePath") or not data.get("revision"):
        raise AssertionError(f"{variant_id}: нет packagePath/revision: {nxt!r}")
    payload = architecture_payload_from_package_signal(
        stand, nxt, verdict="APPROVED", rel=f".cursor/{variant_id}-arch.json"
    )
    arch = run_architecture_cli(stand, payload, request_id=f"{variant_id}-architecture")
    assert_cli(stand, arch, variant_id=f"{variant_id}-architecture", op="architecture")
    if arch.get("status") != "OK":
        raise AssertionError(f"{variant_id}: architecture отказал: {arch!r}")
    done = stand.next(request_id=f"{variant_id}-completed", extra_payload=default_next_payload())
    action = str(done.get("action") or "")
    reason = str(done.get("reason") or "")
    if done.get("status") == "OK" and (action == "COMPLETED" or reason == "completed"):
        record_cli_op("next")
        return {"packageNext": nxt, "architecture": arch, "completed": done}
    if done.get("status") == "OK" and (done.get("data") or {}).get("task"):
        raise AssertionError(
            f"{variant_id}: после допуска осталась работа {done!r}; COMPLETED ещё рано"
        )
    raise AssertionError(
        f"{variant_id}: после architecture ожидался COMPLETED, факт {done!r}"
    )


def _executor_combined_submit(
    stand: Any,
    path: str,
    task: str,
    workflow: str,
    pkg: dict[str, Any],
    *,
    variant_id: str,
    steps: tuple[str, ...] = ("0100", "0200"),
) -> tuple[dict[str, Any], dict[str, Any], str, str, dict[str, Any]]:
    step_tests = path.replace(path.split("/")[-1], "0100-tests.md")
    core = path.replace(path.split("/")[-1], "0200-core.md")
    rev_pkg = str(pkg.get("revision") or "")
    ev_tests: dict[str, Any] = {}
    rel_tests = ""
    ev_impl: dict[str, Any] = {}
    last_rel = ""
    last_digest = ""
    digest_tests = ""

    step_specs = {
        "0100": (step_tests, selection_id_for_tests_step(stand, path)),
        "0200": (core, "SEL-W90-02"),
    }
    for step in steps:
        step_path, sel = step_specs[step]
        active = load_epic_state(stand).get("activePackage") or pkg
        phase = str(active.get("phase") or pkg.get("phase") or "TESTS")
        start = stand.run_op(
            "step-start",
            {"step": step, "path": step_path},
            actor="executor",
            task=task,
            step=step,
            request_id=f"{variant_id}-start-{step}",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, start, variant_id=f"{variant_id}-start-{step}", op="step-start")
        if workflow == "LIGHT":
            rel = f".cursor/{variant_id}-light-{step}.json"
            evidence = light_manual_evidence(variant_id=f"{variant_id}-{step}", rel=rel)
            if rev_pkg:
                evidence["revision"] = rev_pkg
            digest = stand.write_submit_result(rel, evidence)
        else:
            rel, digest, evidence = run_assigned_selection_evidence(
                stand,
                task_root=path,
                task_num=task,
                selection_id=sel,
                phase=phase,
                variant_id=f"{variant_id}-{step}",
            )
        complete = stand.run_op(
            "step-complete",
            {"step": step, "path": step_path, "evidence": evidence},
            actor="executor",
            task=task,
            step=step,
            request_id=f"{variant_id}-complete-{step}",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, complete, variant_id=f"{variant_id}-complete-{step}", op="step-complete")
        if step == "0200":
            last_rel, last_digest, ev_impl = rel, digest, evidence
        else:
            ev_tests, rel_tests, digest_tests = evidence, rel, digest

    if not last_rel:
        last_rel, last_digest, ev_impl = rel_tests, digest_tests, ev_tests

    submit_payload: dict[str, Any] = {"resultPath": last_rel, "digest": last_digest}
    if ev_impl.get("eventsPath"):
        submit_payload["eventsPath"] = ev_impl["eventsPath"]
    sub = stand.run_op(
        "submit",
        submit_payload,
        actor="orchestrator",
        request_id=f"{variant_id}-submit",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, sub, variant_id=f"{variant_id}-submit", op="submit")
    return ev_tests, ev_impl, rel_tests, last_rel, pkg


def _finalize_standard_light_close(
    stand: Any,
    path: str,
    task: str,
    workflow: str,
    pkg: dict[str, Any],
    ev_t: dict[str, Any],
    ev_i: dict[str, Any],
    rel_t: str,
    rel_i: str,
    *,
    variant_id: str,
    finish_module: bool = True,
) -> tuple[str, str, dict[str, Any]]:
    evidence_close = dict(ev_i or ev_t)
    snapshot = add_foreign_git_noise(stand, variant_id=variant_id)
    head = snapshot["head"]
    resp = run_close(
        stand,
        close_payload_for_task(
            stand,
            task,
            evidence_close,
            launch=str(pkg.get("launch") or "L1"),
            revision=str(pkg.get("revision") or evidence_close.get("revision") or ""),
        ),
        task=task,
        request_id=f"{variant_id}-close",
    )
    assert_cli(stand, resp, variant_id=f"{variant_id}-close", op="close")
    if resp.get("status") != "OK" or git_rev_list_count(stand, head) == 0:
        repro = _write_product_defect(
            variant_id=variant_id,
            workflow=workflow,
            response=resp,
            stand=stand,
            task_root=path,
            task=task,
            head=head,
        )
        raise AssertionError(
            f"{variant_id}: close {workflow} отказал ({resp.get('reason')!r}); "
            f"воспроизведение {repro.relative_to(REPO_ROOT)}"
        )
    assert_close_contract_effect(
        stand,
        resp,
        variant_id=variant_id,
        task_root=path,
        base_head=head,
        foreign_snapshot=None,
        close_key=close_key_from_response_or_journal(stand, resp),
    )
    if finish_module:
        complete_module_acceptance_after_close(stand, variant_id=f"{variant_id}-arch")
    return path, task, evidence_close


def drive_standard_or_light_close_via_cli(
    stand: Any,
    workflow: str,
    *,
    variant_id: str,
    task_num: str = "0098",
) -> tuple[str, str, dict[str, Any]]:
    from w16_support import W16Stand

    if workflow not in {"STANDARD", "LIGHT"}:
        raise ValueError(workflow)
    if not isinstance(stand, W16Stand):
        raise TypeError(f"{variant_id}: нужен W16Stand")
    install_cli_op_recorder(stand)
    path = stand.materialize_draft_task(workflow, task_num=task_num)
    val = stand.validate_task(path, request_id=f"{variant_id}-validate")
    assert_cli(stand, val, variant_id=f"{variant_id}-validate", op="validate")
    appr = stand.senior_approve(path, request_id=f"{variant_id}-approve")
    assert_cli(stand, appr, variant_id=f"{variant_id}-approve", op="approve")
    task = task_num
    nxt = stand.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
    assert_cli(stand, nxt, variant_id=f"{variant_id}-next", op="next")
    pkg = nxt.get("data") or {}
    register_role(stand, task, pkg, request_id=f"{variant_id}-register")
    steps = ("0100", "0200")
    ev_t, ev_i, rel_t, rel_i, pkg = _executor_combined_submit(
        stand, path, task, workflow, pkg, variant_id=variant_id, steps=steps
    )
    rn = stand.next(request_id=f"{variant_id}-review-next", extra_payload=default_next_payload())
    assert_cli(stand, rn, variant_id=f"{variant_id}-review-next", op="next")
    rdata = rn.get("data") or {}
    if rdata.get("phase") != "REVIEW_COMBINED":
        raise AssertionError(f"{variant_id}: ожидался REVIEW_COMBINED, факт {rdata!r}")
    review_pass_from_package(
        stand, path, task, rdata, variant_id=f"{variant_id}-review-pass", phase="COMBINED"
    )
    return _finalize_standard_light_close(
        stand,
        path,
        task,
        workflow,
        pkg,
        ev_t,
        ev_i,
        rel_t,
        rel_i,
        variant_id=variant_id,
    )


def run_fake_close_observer_control(variant_id: str) -> None:
    run_close_fake_ok_on_stand(variant_id)


@dataclass(frozen=True)
class FinalBundleSlice:
    """Копия комплекта FINAL для наблюдателя W18-03-a."""

    verify_log: str
    w14_03_result: str
    variant_id: str
    revision: str
    summary_path: str
    selection_profile: str
    method_count: int
    variant_outcomes: tuple[tuple[str, str], ...]
    close_receipt_path: str
    foreign_attempt_green: str


FINAL_BUNDLE_COPY = W18_FIXTURES / "final-bundle-copy"


def _read_bundle_index(root: Path) -> dict[str, Any]:
    path = root / "bundle-index.json"
    if not path.is_file():
        raise AssertionError("нет индекса комплекта")
    return json.loads(path.read_text(encoding="utf-8"))


def assert_final_bundle_copy_accepts(root: Path, *, variant_id: str) -> None:
    """Читать файлы копии комплекта, не JSON путей."""
    verify = root / "logs" / "verify.log"
    if not verify.is_file() or not verify.read_text(encoding="utf-8").strip():
        raise AssertionError(f"{variant_id}: пробел лог verify")
    verify_text = verify.read_text(encoding="utf-8")
    if "verify" not in verify_text.lower() or "FAIL:" in verify_text:
        raise AssertionError(f"{variant_id}: пробел лог verify")
    w14 = root / "runs" / "0300" / "1-final" / "w14-03-result.md"
    if not w14.is_file() or "W14-03" not in w14.read_text(encoding="utf-8"):
        raise AssertionError(f"{variant_id}: пробел результат W14-03")
    index = _read_bundle_index(root)
    revision = str(index.get("revision") or "")
    if not revision:
        raise AssertionError(f"{variant_id}: пробел revision")
    summary = root / "summary-launch-1.json"
    if not summary.is_file():
        raise AssertionError(f"{variant_id}: пробел сводка назначения")
    summary_doc = json.loads(summary.read_text(encoding="utf-8"))
    if str(index.get("assignment") or "") != "launch-1":
        raise AssertionError(f"{variant_id}: сводка другого назначения")
    profile = str(index.get("selectionProfile") or "")
    if profile != "ALL+verify":
        raise AssertionError(f"{variant_id}: FINAL заменён на {profile}")
    outcomes = index.get("variantOutcomes") or []
    if int(index.get("methodCount") or 0) != len(outcomes):
        raise AssertionError(f"{variant_id}: потерян вариант при том же числе методов")
    receipt = root / "runs" / "0100" / "2-attempt" / "close-receipt.json"
    if not receipt.is_file():
        raise AssertionError(f"{variant_id}: пробел квитанция close")
    receipt_doc = json.loads(receipt.read_text(encoding="utf-8"))
    if not receipt_doc.get("closeKey"):
        raise AssertionError(f"{variant_id}: пробел квитанция close")
    current_green = root / "runs" / "0100" / "2-attempt" / "green.json"
    if not current_green.is_file():
        raise AssertionError(f"{variant_id}: пробел green текущей попытки")
    green_doc = json.loads(current_green.read_text(encoding="utf-8"))
    if str(green_doc.get("status") or "") != "GREEN":
        raise AssertionError(f"{variant_id}: пробел green текущей попытки")
    if int(green_doc.get("attempt") or 0) != int(summary_doc.get("attempt") or 0):
        raise AssertionError(f"{variant_id}: green другой попытки смешан с текущей сводкой")
    if summary_doc.get("exitCode") not in (0, 1, None) and "command" not in summary_doc:
        raise AssertionError(f"{variant_id}: сводка не читается")


def copy_final_bundle(dst: Path) -> Path:
    import shutil

    if dst.exists():
        shutil.rmtree(dst)
    shutil.copytree(FINAL_BUNDLE_COPY, dst)
    return dst


def assert_final_bundle_accepts(bundle: FinalBundleSlice, *, variant_id: str) -> None:
    assert_final_bundle_copy_accepts(FINAL_BUNDLE_COPY, variant_id=variant_id)


def assert_final_bundle_rejects(
    bundle: FinalBundleSlice,
    *,
    variant_id: str,
    mutator: Callable[[FinalBundleSlice], FinalBundleSlice],
    expect_substring: str,
) -> None:
    assert_final_bundle_copy_accepts(FINAL_BUNDLE_COPY, variant_id=f"{variant_id}-base")
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        root = copy_final_bundle(Path(tmp) / "bundle")
        _apply_bundle_mutation(root, variant_id)
        with _expect_assertion(expect_substring):
            assert_final_bundle_copy_accepts(root, variant_id=variant_id)


def _apply_bundle_mutation(root: Path, variant_id: str) -> None:
    if "missing-verify-log" in variant_id:
        (root / "logs" / "verify.log").unlink()
        return
    if "missing-w14" in variant_id:
        (root / "runs" / "0300" / "1-final" / "w14-03-result.md").unlink()
        return
    if "lost-variant" in variant_id:
        index = _read_bundle_index(root)
        index["variantOutcomes"] = index["variantOutcomes"][1:]
        (root / "bundle-index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
        return
    if "bad-revision" in variant_id:
        index = _read_bundle_index(root)
        index["revision"] = ""
        (root / "bundle-index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
        return
    if "wrong-summary" in variant_id:
        index = _read_bundle_index(root)
        index["assignment"] = "launch-9"
        (root / "bundle-index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
        return
    if "p12-only" in variant_id:
        index = _read_bundle_index(root)
        index["selectionProfile"] = "P(12)"
        (root / "bundle-index.json").write_text(json.dumps(index, indent=2) + "\n", encoding="utf-8")
        return
    if "bad-receipt" in variant_id:
        (root / "runs" / "0100" / "2-attempt" / "close-receipt.json").write_text("{}\n", encoding="utf-8")
        return
    if "foreign-green" in variant_id:
        current = root / "runs" / "0100" / "2-attempt" / "green.json"
        current.write_text(
            json.dumps({"schema": 1, "status": "GREEN", "attempt": 9, "note": "чужая попытка"}, indent=2)
            + "\n",
            encoding="utf-8",
        )
        return
    raise AssertionError(f"неизвестная мутация {variant_id}")


class _expect_assertion:
    def __init__(self, needle: str) -> None:
        self.needle = needle.lower()

    def __enter__(self) -> None:
        return None

    def __exit__(self, exc_type, exc, _tb) -> bool:
        if exc_type is not AssertionError:
            raise AssertionError(f"ожидался AssertionError с {self.needle!r}, получено {exc_type!r}")
        if self.needle not in str(exc).lower():
            raise AssertionError(f"неверная причина отказа: {exc!r}")
        return True  # suppress expected failure


def sample_final_bundle() -> FinalBundleSlice:
    fixture = W18_FIXTURES / "final-bundle-complete.json"
    if fixture.is_file():
        doc = json.loads(fixture.read_text(encoding="utf-8"))
        return FinalBundleSlice(
            verify_log=doc["verifyLog"],
            w14_03_result=doc["w14_03"],
            variant_id=doc["variantId"],
            revision=doc["revision"],
            summary_path=doc["summaryPath"],
            selection_profile=doc["selectionProfile"],
            method_count=int(doc["methodCount"]),
            variant_outcomes=tuple(tuple(x) for x in doc["variantOutcomes"]),
            close_receipt_path=str(doc.get("closeReceiptPath") or ""),
            foreign_attempt_green=str(doc.get("foreignAttemptGreen") or ""),
        )
    return FinalBundleSlice(
        verify_log="media/0000/implementation/logs/verify.log",
        w14_03_result="media/0000/implementation/runs/0300/1-final/w14-03-green.json",
        variant_id="W18-03-a",
        revision="rev-complete",
        summary_path="media/0000/implementation/summary-launch-1.json",
        selection_profile="ALL+verify",
        method_count=3,
        variant_outcomes=(
            ("W18-01-a", "RED"),
            ("W18-02-a", "RED"),
            ("W18-03-a", "PASS"),
        ),
        close_receipt_path="media/0000/implementation/runs/0100/2-attempt/close-receipt.json",
        foreign_attempt_green="media/0000/implementation/runs/0100/1-attempt/green-other.json",
    )


def ensure_final_bundle_fixture() -> Path:
    path = W18_FIXTURES / "final-bundle-complete.json"
    if not path.is_file():
        raise AssertionError(
            "final-bundle-complete.json должен существовать до прогона (не создавать из теста)"
        )
    return path


REFERENCE_COMMIT = "2dea0f6f6d4d8c6fd94730284617962e03fa848e"


def _git_ref_digest(root: Path, ref: str) -> str:
    proc = subprocess.run(
        ["git", "rev-parse", ref],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise AssertionError(f"git rev-parse {ref}: {proc.stderr}")
    return digest_bytes(proc.stdout.strip().encode())


def _git_index_digest(root: Path) -> str:
    proc = subprocess.run(
        ["git", "ls-files", "-s"],
        cwd=root,
        capture_output=True,
        text=True,
        check=False,
    )
    if proc.returncode != 0:
        raise AssertionError(f"git ls-files: {proc.stderr}")
    return digest_bytes(proc.stdout.encode())


def snapshot_live_extended(root: Path = REPO_ROOT) -> dict[str, str]:
    """Наблюдатель TESTS: очередь + media 0012 + HEAD/индекс/эталон. Продукт не меняем."""
    snap = dict(snapshot_live(root))
    snap.update(snapshot_live_0012_media(root))
    snap["git:HEAD"] = _git_ref_digest(root, "HEAD")
    snap["git:index"] = _git_index_digest(root)
    snap[f"git:ref:{REFERENCE_COMMIT}"] = _git_ref_digest(root, REFERENCE_COMMIT)
    return snap


def reproduce_product_snapshot_skips_0012_media(*, variant_id: str) -> dict[str, Any]:
    """Снимок приёмки обязан видеть запись media 0012; пропуск продукта — RED."""
    import tempfile

    port = import_acceptance_port() or _fail_port()
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        probe = (
            root
            / ".cursor/tasks/0024-epic-_-development-workflow/0012-task-_-acceptance"
            / "media/0012/implementation/architecture-review/w18-probe/package.json"
        )
        probe.parent.mkdir(parents=True, exist_ok=True)
        probe.write_text('{"probe":true}\n', encoding="utf-8")
        (root / ".cursor/tasks/0024-epic-_-development-workflow/0000-development-workflow.md").write_text(
            "epic\n", encoding="utf-8"
        )
        product = port.snapshot_live_queue(root)
        observer = snapshot_live_0012_media(root)
        rel = probe.relative_to(root).as_posix()
        skipped = rel not in product
        seen = rel in observer
        if not seen:
            raise AssertionError(f"{variant_id}: наблюдатель TESTS не увидел пробную запись 0012")
        if skipped:
            raise AssertionError(
                f"{variant_id}: снимок приёмки не видит запись media 0012 {rel}; "
                f"наблюдатель видит={seen}"
            )
        return {"productSkipped": skipped, "observerSaw": seen, "rel": rel}


def assert_acceptance_snapshot_sees_0012_media(*, variant_id: str, root: Path = REPO_ROOT) -> None:
    """Живой leftover и любая запись media 0012 должны входить в снимок приёмки."""
    port = import_acceptance_port() or _fail_port()
    product = port.snapshot_live_queue(root)
    observer = snapshot_live_0012_media(root)
    missing = sorted(rel for rel in observer if rel not in product)
    if missing:
        raise AssertionError(
            f"{variant_id}: снимок приёмки пропускает media 0012: {missing[:8]}"
        )


def snapshot_live_0012_media(root: Path = REPO_ROOT) -> dict[str, str]:
    """Байты media задачи 0012 в живом 0024 (без пропуска acceptance._LIVE_SKIP)."""
    base = root / ".cursor/tasks/0024-epic-_-development-workflow/0012-task-_-acceptance/media"
    out: dict[str, str] = {}
    if not base.is_dir():
        return out
    for path in sorted(base.rglob("*")):
        if path.is_file():
            rel = path.relative_to(root).as_posix()
            out[rel] = digest_bytes(path.read_bytes())
    return out


def assert_no_new_0012_media(*, before: dict[str, str], after: dict[str, str], variant_id: str) -> None:
    extra = sorted(set(after) - set(before))
    if extra:
        raise AssertionError(
            f"{variant_id}: новые файлы в живом 0012/media: {extra[:8]}"
        )
    for rel, dig in before.items():
        if rel in after and after[rel] != dig:
            raise AssertionError(f"{variant_id}: изменены байты живого 0012 {rel}")


def run_live_queue_observer_cycle(*, variant_id: str) -> None:
    """Снимок живой очереди вокруг полного CLI-цикла на изолированном W16Stand."""
    from w16_support import W16Stand

    port = import_acceptance_port() or _fail_port()
    probe_epic_0023_absent(variant_id=variant_id)
    media_before = snapshot_live_0012_media(REPO_ROOT)
    before = snapshot_live_extended(REPO_ROOT)
    stand = W16Stand()
    try:
        drive_strict_close_via_cli(stand, variant_id=f"{variant_id}-iso-cycle")
    finally:
        stand.close()
    after = snapshot_live_extended(REPO_ROOT)
    media_after = snapshot_live_0012_media(REPO_ROOT)
    port.assert_snapshots_equal(before, after, variant_id=f"{variant_id}-live-cycle")
    assert_no_new_0012_media(before=media_before, after=media_after, variant_id=f"{variant_id}-0012-media")
    live_queue_tamper_copy_control(variant_id=f"{variant_id}-tamper")
    reproduce_product_snapshot_skips_0012_media(variant_id=f"{variant_id}-product-skip")
    assert_acceptance_snapshot_sees_0012_media(variant_id=f"{variant_id}-live-0012")


def live_queue_tamper_copy_control(*, variant_id: str) -> None:
    port = import_acceptance_port() or _fail_port()
    base = snapshot_live_extended(REPO_ROOT)
    if not base:
        raise AssertionError(f"{variant_id}: пустой снимок очереди")
    keys = sorted(k for k in base if not k.startswith("git:"))
    changed = dict(base)
    changed[keys[0]] = "0" * 64
    with _expect_assertion("изменились байты"):
        port.assert_snapshots_equal(base, changed, variant_id=f"{variant_id}-change")
    added = dict(base)
    added[
        ".cursor/tasks/0024-epic-_-development-workflow/0012-task-_-acceptance/media/0012/implementation/architecture-review/w18-tamper/package.json"
    ] = digest_bytes(b"x")
    with _expect_assertion("missing="):
        port.assert_snapshots_equal(base, added, variant_id=f"{variant_id}-add")
    removed = {k: v for k, v in base.items() if k != keys[0]}
    with _expect_assertion("missing="):
        port.assert_snapshots_equal(base, removed, variant_id=f"{variant_id}-del")


def run_w18_02_b_free_reserve(stand: Any, *, variant_id: str) -> tuple[set[str], dict[str, Any]]:
    """Свободный резерв: пакет → architecture → resume → A один раз (W17-02-b, W12-03-a)."""
    install_cli_op_recorder(stand)
    run_w18_new_launch_cli_pair(variant_id=f"{variant_id}-new-launch")
    ids, closed, packaged = prepare_closed_module_and_package(stand, variant_id=variant_id)
    if not closed.get("done"):
        raise AssertionError(f"{variant_id}: модуль M не закрыт: {closed!r}")
    pkg = load_architecture_package(stand)
    assert_package_signal(packaged, pkg)
    payload = architecture_payload_from_package_signal(
        stand, packaged, verdict="APPROVED", rel=f".cursor/{variant_id}-arch.json"
    )
    arch = run_architecture_cli(stand, payload, request_id=f"{variant_id}-architecture")
    assert_cli(stand, arch, variant_id=f"{variant_id}-architecture", op="architecture")
    if arch.get("status") != "OK":
        raise AssertionError(f"{variant_id}: architecture CLI: {arch!r}")
    restarted = restart_architecture_stand(stand, request_id=f"{variant_id}-restart")
    if restarted.get("resume", {}).get("status") != "OK":
        raise AssertionError(f"{variant_id}: resume после architecture: {restarted!r}")
    opened = stand.next(request_id=f"{variant_id}-open-dep", extra_payload=default_next_payload())
    assert_cli(stand, opened, variant_id=f"{variant_id}-open-dep", op="next")
    data = opened.get("data") or {}
    dep = str(ids.get("dependent") or "")
    if opened.get("status") != "OK" or str(data.get("task") or "") != dep:
        repro = _write_product_defect(
            variant_id=f"{variant_id}-dependent-not-opened",
            workflow="STRICT",
            response={"opened": opened, "expectedTask": dep, "restart": restarted},
            stand=stand,
            task_root=ids.get("aRoot") or "",
            task=dep,
            head=git_head(stand),
        )
        raise AssertionError(
            f"{variant_id}: после допуска A не выдана: {opened!r}; воспроизведение {repro.relative_to(REPO_ROOT)}"
        )
    repeated = stand.next(request_id=f"{variant_id}-open-repeat", extra_payload=default_next_payload())
    if repeated.get("status") != "WAIT":
        raise AssertionError(f"{variant_id}: повторный next должен быть WAIT: {repeated!r}")
    stats = run_stats_contract_cli(
        stand,
        {"scope": {"level": "epic", "epic": "9001"}, "format": "json"},
        request_id=f"{variant_id}-stats",
    )
    assert_cli(stand, stats, variant_id=f"{variant_id}-stats", op="stats")
    if stats.get("status") != "OK":
        raise AssertionError(f"{variant_id}: stats из журнала: {stats!r}")
    return set(OPS_SEEN_VIA_CLI), packaged


def run_w18_02_b_busy_reserve(stand: Any, *, variant_id: str) -> None:
    """Занятый резерв: второй next выдаёт B; после APPROVED+resume A не открывается (10.3, I18-B1)."""
    install_cli_op_recorder(stand)
    ids, _closed = prepare_architecture_module_stand(stand, variant_id=variant_id)
    packaged = require_package_after_closed_m(
        stand,
        variant_id=f"{variant_id}-pkg",
        request_id=f"{variant_id}-pkg-next",
        dependent_task=ids["dependent"],
    )
    assert_next_never_opens_dependent_before_gate(
        packaged, variant_id=f"{variant_id}-pkg", dependent_task=ids["dependent"]
    )
    second = stand.next(request_id=f"{variant_id}-issue-b", extra_payload=default_next_payload())
    assert_cli(stand, second, variant_id=f"{variant_id}-issue-b", op="next")
    b_task = str(ids.get("independent") or "")
    b_data = second.get("data") or {}
    if second.get("status") != "OK" or str(b_data.get("task") or "") != b_task:
        raise AssertionError(
            f"{variant_id}: второй next на занятом резерве должен выдать B {b_task}: {second!r}"
        )
    assignment_b = str(b_data.get("assignment") or "")
    if not assignment_b:
        raise AssertionError(f"{variant_id}: нет assignment B: {second!r}")
    register_role(stand, b_task, b_data, request_id=f"{variant_id}-reg-b")
    third = stand.next(request_id=f"{variant_id}-third-wait", extra_payload=default_next_payload())
    if third.get("status") not in {"WAIT", "BLOCKED"}:
        raise AssertionError(f"{variant_id}: третий next при занятом B: {third!r}")
    payload = architecture_payload_from_package_signal(
        stand, packaged, verdict="APPROVED", rel=f".cursor/{variant_id}-busy-arch.json"
    )
    arch = run_architecture_cli(stand, payload, request_id=f"{variant_id}-busy-arch")
    assert_cli(stand, arch, variant_id=f"{variant_id}-busy-arch", op="architecture")
    if arch.get("status") != "OK":
        raise AssertionError(f"{variant_id}: architecture: {arch!r}")
    restarted = restart_architecture_stand(stand, request_id=f"{variant_id}-busy-restart")
    after = stand.next(request_id=f"{variant_id}-after-admit", extra_payload=default_next_payload())
    assert_cli(stand, after, variant_id=f"{variant_id}-after-admit", op="next")
    dep = str(ids.get("dependent") or "")
    a_data = after.get("data") or {}
    if after.get("status") == "OK" and str(a_data.get("task") or "") == dep:
        repro = _write_product_defect(
            variant_id=f"{variant_id}-busy-bypass",
            workflow="STRICT",
            response={
                "afterAdmit": after,
                "assignmentB": assignment_b,
                "restart": restarted,
                "defect": "I18-B1: dependent A opened while B active",
            },
            stand=stand,
            task_root=ids.get("bRoot") or "",
            task=b_task,
            head=git_head(stand),
        )
        raise AssertionError(
            f"{variant_id}: RED продукта — A открыта при активной B "
            f"({repro.relative_to(REPO_ROOT)})"
        )
    if after.get("status") != "WAIT":
        raise AssertionError(f"{variant_id}: ожидался WAIT при активной B: {after!r}")
    active = load_epic_state(stand).get("activePackage") or {}
    if str(active.get("task") or "") != b_task:
        raise AssertionError(f"{variant_id}: потеряна активная B: {active!r}")
    if assignment_b and str(active.get("assignment") or "") != assignment_b:
        raise AssertionError(
            f"{variant_id}: assignment B изменился: было {assignment_b!r}, факт {active.get('assignment')!r}"
        )


def run_w18_02_b_foreign_approved_gate(stand: Any, *, variant_id: str) -> None:
    """Чужой APPROVED в журнале не снимает допуск; ошибочная выдача A — RED (I18-B1)."""
    install_cli_op_recorder(stand)
    ids, _closed, packaged = prepare_closed_module_and_package(stand, variant_id=variant_id)
    foreign_rel = f".cursor/{variant_id}-foreign-arch.json"
    foreign_payload = {
        "module": "foreign-unrelated",
        "revision": "deadbeef" * 8,
        "verdict": "APPROVED",
        "decisionPath": foreign_rel,
    }
    stand.write_text(
        foreign_rel,
        json.dumps(
            {**foreign_payload, "schema": 1, "packageDigest": "0" * 64},
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
    )
    foreign = run_architecture_cli(stand, foreign_payload, request_id=f"{variant_id}-foreign-arch")
    assert_cli(stand, foreign, variant_id=f"{variant_id}-foreign-arch", op="architecture")
    payload = architecture_payload_from_package_signal(
        stand, packaged, verdict="APPROVED", rel=f".cursor/{variant_id}-real-arch.json"
    )
    arch = run_architecture_cli(stand, payload, request_id=f"{variant_id}-real-arch")
    assert_cli(stand, arch, variant_id=f"{variant_id}-real-arch", op="architecture")
    restarted = restart_architecture_stand(stand, request_id=f"{variant_id}-foreign-restart")
    opened = stand.next(request_id=f"{variant_id}-foreign-next", extra_payload=default_next_payload())
    dep = str(ids.get("dependent") or "")
    data = opened.get("data") or {}
    if opened.get("status") == "OK" and str(data.get("task") or "") == dep:
        phase = str(data.get("phase") or "")
        if phase == "TESTS" and str(data.get("task") or "") == dep:
            repro = _write_product_defect(
                variant_id=f"{variant_id}-foreign-approved-bypass",
                workflow="STRICT",
                response={
                    "opened": opened,
                    "foreignArch": foreign,
                    "realArch": arch,
                    "restart": restarted,
                    "defect": "I18-B1: foreign APPROVED cleared tests_not_ready",
                },
                stand=stand,
                task_root=ids.get("aRoot") or "",
                task=dep,
                head=git_head(stand),
            )
            raise AssertionError(
                f"{variant_id}: RED — чужой APPROVED открыл A без допуска "
                f"({repro.relative_to(REPO_ROOT)})"
            )
    if opened.get("status") not in {"WAIT", "OK", "BLOCKED"}:
        raise AssertionError(f"{variant_id}: неожиданный next: {opened!r}")


def run_w18_02_b_architecture_gate(
    stand: Any, *, variant_id: str
) -> tuple[set[str], dict[str, Any]]:
    """W12-03: свободный стенд для stats и совместимости вызова."""
    return run_w18_02_b_free_reserve(stand, variant_id=variant_id)


def _standard_task_at_combined_review(
    stand: Any, *, variant_id: str, task_num: str = "0094"
) -> tuple[str, str, dict[str, Any], dict[str, Any], dict[str, Any]]:
    """STANDARD: submit 0100+0200, назначение ревью COMBINED без вердикта."""
    path = stand.materialize_draft_task("STANDARD", task_num=task_num)
    task = task_num
    val = stand.validate_task(path, request_id=f"{variant_id}-val")
    assert_cli(stand, val, variant_id=f"{variant_id}-val", op="validate")
    appr = stand.senior_approve(path, request_id=f"{variant_id}-appr")
    assert_cli(stand, appr, variant_id=f"{variant_id}-appr", op="approve")
    nxt = stand.next(request_id=f"{variant_id}-n0", extra_payload=default_next_payload())
    assert_cli(stand, nxt, variant_id=f"{variant_id}-n0", op="next")
    pkg = nxt.get("data") or {}
    register_role(stand, task, pkg, request_id=f"{variant_id}-reg")
    ev_t, ev_i, rel_t, rel_i, pkg = _executor_combined_submit(
        stand, path, task, "STANDARD", pkg, variant_id=f"{variant_id}-steps", steps=("0100", "0200")
    )
    rn = stand.next(request_id=f"{variant_id}-rn", extra_payload=default_next_payload())
    assert_cli(stand, rn, variant_id=f"{variant_id}-rn", op="next")
    if rn.get("status") != "OK" or (rn.get("data") or {}).get("phase") != "REVIEW_COMBINED":
        raise AssertionError(f"{variant_id}: ожидался REVIEW_COMBINED: {rn!r}")
    return path, task, pkg, rn.get("data") or {}, {"tests": ev_t, "impl": ev_i, "rel_t": rel_t, "rel_i": rel_i}


def run_w18_02_a_review_unresolved(*, variant_id: str) -> None:
    """OPEN-блокер без подтверждения: close запрещён (§7.6)."""
    from w15_support import full_review_summary, review_finding
    from w16_support import W16Stand

    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        path, task, _pkg, rdata, ev = _standard_task_at_combined_review(stand, variant_id=variant_id)
        finding_id = f"F-{variant_id}-open"
        register_role(stand, task, {**rdata, "role": "reviewer"}, request_id=f"{variant_id}-rreg")
        cr_summary = full_review_summary(
            task=task,
            data=rdata,
            verdict="CHANGES_REQUIRED",
            findings=[
                review_finding(
                    finding_id=finding_id,
                    origin="INITIAL",
                    severity="BLOCKER",
                    requirement="w18-review-open",
                    location=f"{variant_id}:0200",
                )
            ],
            phase="COMBINED",
        )
        cr_rel = f".cursor/{variant_id}-cr.json"
        cr_digest = stand.write_review_summary(cr_rel, cr_summary)
        cr = stand.run_op(
            "review",
            {"reportPath": cr_rel, "digest": cr_digest},
            actor="orchestrator",
            request_id=f"{variant_id}-cr",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, cr, variant_id=f"{variant_id}-cr", op="review")
        head = git_head(stand)
        close_try = run_close(
            stand,
            close_payload_for_task(stand, task, dict(ev["impl"]), launch=str(rdata.get("launch") or "L1")),
            task=task,
            request_id=f"{variant_id}-close-unresolved",
        )
        assert_close_refusal_preserves_head(
            stand,
            close_try,
            variant_id=f"{variant_id}-close-unresolved",
            task_root=path,
            head_before=head,
            expect_reason="review_not_complete",
        )
    finally:
        stand.close()


def run_w18_02_a_review_mask_empty_pass(*, variant_id: str) -> None:
    """PASS с пустым findings при живом OPEN — close всё ещё запрещён."""
    from w15_support import full_review_summary, review_finding
    from w16_support import W16Stand

    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        path, task, _pkg, rdata, ev = _standard_task_at_combined_review(stand, variant_id=variant_id)
        finding_id = f"F-{variant_id}-mask"
        register_role(stand, task, {**rdata, "role": "reviewer"}, request_id=f"{variant_id}-rreg-cr")
        cr_summary = full_review_summary(
            task=task,
            data=rdata,
            verdict="CHANGES_REQUIRED",
            findings=[
                review_finding(
                    finding_id=finding_id,
                    origin="INITIAL",
                    severity="BLOCKER",
                    requirement="w18-mask",
                    location=f"{variant_id}:mask",
                )
            ],
            phase="COMBINED",
            review_index=1,
        )
        cr_rel = f".cursor/{variant_id}-mask-cr.json"
        cr_digest = stand.write_review_summary(cr_rel, cr_summary)
        cr = stand.run_op(
            "review",
            {"reportPath": cr_rel, "digest": cr_digest},
            actor="orchestrator",
            request_id=f"{variant_id}-mask-cr",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, cr, variant_id=f"{variant_id}-mask-cr", op="review")
        register_role(stand, task, {**rdata, "role": "reviewer"}, request_id=f"{variant_id}-rreg-pass")
        pass_summary = full_review_summary(
            task=task,
            data=rdata,
            verdict="PASS",
            findings=[],
            phase="COMBINED",
            review_index=2,
        )
        pass_rel = f".cursor/{variant_id}-mask-pass.json"
        pass_digest = stand.write_review_summary(pass_rel, pass_summary)
        pr = stand.run_op(
            "review",
            {"reportPath": pass_rel, "digest": pass_digest},
            actor="orchestrator",
            request_id=f"{variant_id}-mask-pass",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, pr, variant_id=f"{variant_id}-mask-pass", op="review")
        head = git_head(stand)
        close_try = run_close(
            stand,
            close_payload_for_task(stand, task, dict(ev["impl"]), launch=str(rdata.get("launch") or "L1")),
            task=task,
            request_id=f"{variant_id}-mask-close",
        )
        reason = str(close_try.get("reason") or "")
        if close_try.get("status") == "OK":
            raise AssertionError(f"{variant_id}: пустой PASS не должен разрешать close при OPEN: {close_try!r}")
        if reason != "review_not_complete":
            raise AssertionError(f"{variant_id}: ожидался review_not_complete, факт {close_try!r}")
        if git_rev_list_count(stand, head) != 0:
            raise AssertionError(f"{variant_id}: отказ создал коммит")
        if task_yaml_status(stand, path) == "done":
            raise AssertionError(f"{variant_id}: отказ опубликовал done")
    finally:
        stand.close()


def run_w18_02_a_review_confirm_close(*, variant_id: str) -> None:
    """Явное CLOSED по ID в PASS — close допустим; при I18-B2 остаётся RED."""
    from w15_support import full_review_summary, review_finding
    from w16_support import W16Stand

    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        path, task, _pkg, rdata, ev = _standard_task_at_combined_review(stand, variant_id=variant_id, task_num="0095")
        finding_id = f"F-{variant_id}-confirm"
        register_role(stand, task, {**rdata, "role": "reviewer"}, request_id=f"{variant_id}-rreg1")
        cr_summary = full_review_summary(
            task=task,
            data=rdata,
            verdict="CHANGES_REQUIRED",
            findings=[
                review_finding(
                    finding_id=finding_id,
                    origin="INITIAL",
                    severity="BLOCKER",
                    requirement="w18-confirm",
                    location=f"{variant_id}:confirm",
                )
            ],
            phase="COMBINED",
            review_index=1,
        )
        cr_rel = f".cursor/{variant_id}-confirm-cr.json"
        cr_digest = stand.write_review_summary(cr_rel, cr_summary)
        stand.run_op(
            "review",
            {"reportPath": cr_rel, "digest": cr_digest},
            actor="orchestrator",
            request_id=f"{variant_id}-confirm-cr",
            expected_seq=queue_seq(stand),
        )
        register_role(stand, task, {**rdata, "role": "reviewer"}, request_id=f"{variant_id}-rreg2")
        pass_summary = full_review_summary(
            task=task,
            data=rdata,
            verdict="PASS",
            findings=[
                review_finding(
                    finding_id=finding_id,
                    origin="INITIAL",
                    severity="BLOCKER",
                    requirement="w18-confirm",
                    location=f"{variant_id}:confirm",
                    state="CLOSED",
                )
            ],
            phase="COMBINED",
            review_index=2,
        )
        pass_rel = f".cursor/{variant_id}-confirm-pass.json"
        pass_digest = stand.write_review_summary(pass_rel, pass_summary)
        pr = stand.run_op(
            "review",
            {"reportPath": pass_rel, "digest": pass_digest},
            actor="orchestrator",
            request_id=f"{variant_id}-confirm-pass",
            expected_seq=queue_seq(stand),
        )
        assert_cli(stand, pr, variant_id=f"{variant_id}-confirm-pass", op="review")
        head = git_head(stand)
        close_resp = run_close(
            stand,
            close_payload_for_task(stand, task, dict(ev["impl"]), launch=str(rdata.get("launch") or "L1")),
            task=task,
            request_id=f"{variant_id}-confirm-close",
        )
        if close_resp.get("status") != "OK":
            repro = _write_product_defect(
                variant_id=f"{variant_id}-fix-close",
                workflow="STANDARD",
                response=close_resp,
                stand=stand,
                task_root=path,
                task=task,
                head=head,
            )
            raise AssertionError(
                f"{variant_id}: RED I18-B2 — close после подтверждённого PASS отклонён "
                f"({repro.relative_to(REPO_ROOT)})"
            )
        assert_close_contract_effect(
            stand,
            close_resp,
            variant_id=variant_id,
            task_root=path,
            base_head=head,
            foreign_snapshot=None,
            close_key=close_key_from_response_or_journal(stand, close_resp),
        )
    finally:
        stand.close()


def run_w18_02_a_review_history_budget(*, variant_id: str) -> None:
    """История ревью и бюджет не обнуляются после CR (§7.6)."""
    from w03_support import count_journal_events, journal_event_names
    from w16_support import W16Stand
    from w17_support import review_changes_from_package

    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        budget_before = budget_view(stand)
        names_before = journal_event_names(stand)
        _path, task, _pkg, rdata, _ev = _standard_task_at_combined_review(stand, variant_id=variant_id, task_num="0098")
        review_changes_from_package(
            stand,
            task,
            rdata,
            variant_id=f"{variant_id}-cr",
            finding_id=f"F-{variant_id}-hist",
            phase="COMBINED",
        )
        if count_journal_events(stand) <= len(names_before):
            raise AssertionError(f"{variant_id}: CR не добавил событие в журнал")
        budget_after = budget_view(stand)
        if budget_after["reviewsConducted"] <= budget_before["reviewsConducted"]:
            raise AssertionError(
                f"{variant_id}: бюджет ревью не увеличился после CR: {budget_before} → {budget_after}"
            )
        accepted = stand.read_text(_path.replace(_path.split("/")[-1], "0100-tests.md"))
        if not accepted.strip():
            raise AssertionError(f"{variant_id}: потерян принятый 0100")
    finally:
        stand.close()


def register_external_a1_c1(stand: Any, task: str, pkg: dict[str, Any], *, request_id: str) -> dict[str, Any]:
    """Регистрация внешнего исполнителя A1 в чате C1, как требует W12-02."""
    reg = stand.register(
        task=task,
        actor="orchestrator",
        payload={
            "agentId": "A1",
            "chatId": "C1",
            "modelId": pkg.get("modelId") or "composer-2.5",
            "role": pkg.get("role") or "executor",
        },
        request_id=request_id,
    )
    assert_cli(stand, reg, variant_id=request_id, op="register")
    if reg.get("status") != "OK":
        raise AssertionError(f"{request_id}: register A1/C1: {reg!r}")
    return reg


def _complete_standard_step_only(
    stand: Any,
    path: str,
    task: str,
    pkg: dict[str, Any],
    *,
    variant_id: str,
    step: str,
) -> tuple[dict[str, Any], str, str]:
    step_file = "0100-tests.md" if step == "0100" else "0200-core.md"
    step_path = path.replace(path.split("/")[-1], step_file)
    start = stand.run_op(
        "step-start",
        {"step": step, "path": step_path},
        actor="executor",
        task=task,
        step=step,
        request_id=f"{variant_id}-start-{step}",
        expected_seq=queue_seq(stand),
    )
    _w18_cli_ok(stand, start, variant_id=f"{variant_id}-start-{step}", op="step-start")
    sel = selection_id_for_tests_step(stand, path) if step == "0100" else "SEL-W90-02"
    phase = str((load_epic_state(stand).get("activePackage") or pkg).get("phase") or "TESTS")
    rel, digest, evidence = run_assigned_selection_evidence(
        stand,
        task_root=path,
        task_num=task,
        selection_id=sel,
        phase=phase,
        variant_id=f"{variant_id}-{step}",
    )
    complete = stand.run_op(
        "step-complete",
        {"step": step, "path": step_path, "evidence": evidence},
        actor="executor",
        task=task,
        step=step,
        request_id=f"{variant_id}-complete-{step}",
        expected_seq=queue_seq(stand),
    )
    _w18_cli_ok(stand, complete, variant_id=f"{variant_id}-complete-{step}", op="step-complete")
    return evidence, rel, digest


def scenario_w12_02_cli_for_w18(
    stand: Any, *, variant_id: str, stop: str = "before-submit"
) -> dict[str, Any]:
    """W12-02: один принятый шаг, register A1/C1, обрыв до submit, block/resume."""
    from w03_support import count_journal_events, journal_event_names
    from w16_support import W16Stand
    from w17_support import review_changes_from_package

    if not isinstance(stand, W16Stand):
        raise TypeError(f"{variant_id}: нужен W16Stand")
    install_cli_op_recorder(stand)
    path = stand.materialize_draft_task("STANDARD", task_num="0022")
    neighbor = stand.materialize_draft_task("LIGHT", task_num="0024")
    val = stand.validate_task(path, request_id=f"{variant_id}-val-main")
    assert_cli(stand, val, variant_id=f"{variant_id}-val-main", op="validate")
    appr = stand.senior_approve(path, request_id=f"{variant_id}-appr-main")
    assert_cli(stand, appr, variant_id=f"{variant_id}-appr-main", op="approve")
    budget_before = budget_view(stand)
    before_names = journal_event_names(stand)
    first = stand.next(request_id=f"{variant_id}-n1", extra_payload=default_next_payload())
    assert_cli(stand, first, variant_id=f"{variant_id}-n1", op="next")
    pkg = first.get("data") or {}
    task = str(pkg.get("task") or "0022")
    if task != "0022":
        raise AssertionError(f"{variant_id}: первой должна выдаться T-stop 0022: {pkg!r}")
    assignment_before = str(pkg.get("assignment") or "")
    revision_before = str(pkg.get("revision") or "")
    register_external_a1_c1(stand, task, pkg, request_id=f"{variant_id}-reg")
    val_n = stand.validate_task(neighbor, request_id=f"{variant_id}-val-nbr")
    assert_cli(stand, val_n, variant_id=f"{variant_id}-val-nbr", op="validate")
    appr_n = stand.senior_approve(neighbor, request_id=f"{variant_id}-appr-nbr")
    assert_cli(stand, appr_n, variant_id=f"{variant_id}-appr-nbr", op="approve")
    wait = stand.next(request_id=f"{variant_id}-wait", extra_payload=default_next_payload())
    if wait.get("status") != "WAIT":
        raise AssertionError(f"{variant_id}: ожидался WAIT после register: {wait!r}")
    if str((wait.get("data") or {}).get("task") or task) == "0024":
        raise AssertionError(f"{variant_id}: соседняя задача выдана при активном T-stop: {wait!r}")
    ev_t, rel_t, _digest_t = _complete_standard_step_only(
        stand, path, task, pkg, variant_id=f"{variant_id}-acc", step="0100"
    )
    accepted_0100 = stand.read_text(path.replace(path.split("/")[-1], "0100-tests.md"))
    next_call = stand.next(request_id=f"{variant_id}-n-next", extra_payload=default_next_payload())
    next_pkg = next_call.get("data") or {}
    if next_call.get("status") == "OK" and str(next_pkg.get("assignment") or "") not in {
        "",
        assignment_before,
    }:
        register_external_a1_c1(stand, task, next_pkg, request_id=f"{variant_id}-reg-next")
        pkg = {**pkg, **next_pkg}
    snap_before_stop = {
        "assignment": str((load_epic_state(stand).get("activePackage") or pkg).get("assignment") or assignment_before),
        "revision": str((load_epic_state(stand).get("revision") or revision_before)),
        "launch": str(pkg.get("launch") or "L1"),
        "budget": budget_view(stand),
    }
    block = stand.run_op(
        "block",
        {
            "reason": "external_call_unknown",
            "affected": [task],
            "evidence": {"code": "A1-unknown", "chatId": "C1"},
        },
        actor="orchestrator",
        request_id=f"{variant_id}-block",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, block, variant_id=f"{variant_id}-block", op="block")
    blocked = stand.next(request_id=f"{variant_id}-unk", extra_payload=default_next_payload())
    if blocked.get("status") not in {"BLOCKED", "WAIT"}:
        raise AssertionError(f"{variant_id}: block должен остановить выдачу: {blocked!r}")
    resume = stand.run_op(
        "resume",
        {
            "launch": str(pkg.get("launch") or "L1"),
            "action": "recover",
            "externalIds": {"A1": "C1"},
        },
        actor="orchestrator",
        request_id=f"{variant_id}-resume",
        expected_seq=queue_seq(stand),
    )
    blocked_after = load_epic_state(stand).get("blocked")
    if resume.get("status") != "OK" or blocked_after:
        repro = _write_product_defect(
            variant_id=f"{variant_id}-resume-block",
            workflow="STANDARD",
            response={
                "resume": resume,
                "blockedAfter": blocked_after,
                "stop": stop,
                "assignmentBefore": assignment_before,
                "registered": {"agentId": "A1", "chatId": "C1"},
                "acceptedStep": "0100",
                "submitted": False,
                "contract": "10.3 resume: launch, externalIds и подтверждение вызова",
            },
            stand=stand,
            task_root=path,
            task=task,
            head=git_head(stand),
        )
        raise AssertionError(
            f"{variant_id}: resume после block не восстановил работу "
            f"(status={resume.get('status')!r} reason={resume.get('reason')!r} "
            f"blocked={blocked_after!r}); воспроизведение {repro.relative_to(REPO_ROOT)}"
        )
    assert_cli(stand, resume, variant_id=f"{variant_id}-resume", op="resume")
    restored = load_epic_state(stand).get("activePackage") or {}
    if assignment_before and str(restored.get("assignment") or assignment_before) != assignment_before:
        if str(restored.get("task") or task) != task:
            raise AssertionError(f"{variant_id}: resume сменил задачу: {restored!r}")
    again = stand.next(request_id=f"{variant_id}-n2", extra_payload=default_next_payload())
    replay = stand.next(request_id=f"{variant_id}-n2-replay", extra_payload=default_next_payload())
    if again.get("status") == "OK" and replay.get("status") == "OK":
        a1 = (again.get("data") or {}).get("assignment")
        a2 = (replay.get("data") or {}).get("assignment")
        if a1 and a2 and a1 != a2:
            raise AssertionError(f"{variant_id}: повтор создал вторую выдачу: {again!r} vs {replay!r}")
    if stop == "replay-only":
        return {
            "wait": wait,
            "blocked": blocked,
            "resume": resume,
            "again": again,
            "replay": replay,
            "budget_before": budget_before,
            "budget_after": budget_view(stand),
            "snap_before_stop": snap_before_stop,
            "neighbor": neighbor,
        }
    ev_i, rel_i, digest_i = _complete_standard_step_only(
        stand, path, task, pkg, variant_id=f"{variant_id}-rest", step="0200"
    )
    submit_payload: dict[str, Any] = {"resultPath": rel_i, "digest": digest_i}
    if ev_i.get("eventsPath"):
        submit_payload["eventsPath"] = ev_i["eventsPath"]
    sub = stand.run_op(
        "submit",
        submit_payload,
        actor="orchestrator",
        request_id=f"{variant_id}-submit",
        expected_seq=queue_seq(stand),
    )
    _w18_cli_ok(stand, sub, variant_id=f"{variant_id}-submit", op="submit")
    rn = stand.next(request_id=f"{variant_id}-review-next", extra_payload=default_next_payload())
    if rn.get("status") != "OK" or (rn.get("data") or {}).get("phase") != "REVIEW_COMBINED":
        raise AssertionError(f"{variant_id}: после resume и submit ожидался REVIEW_COMBINED: {rn!r}")
    rdata = rn.get("data") or {}
    if stop == "stale-summary":
        stale = stand.run_op(
            "review",
            {"reportPath": ".cursor/missing-stale-summary.json", "digest": "0" * 64},
            actor="orchestrator",
            request_id=f"{variant_id}-stale",
            expected_seq=queue_seq(stand),
        )
        if stale.get("status") == "OK":
            raise AssertionError(f"{variant_id}: устаревшая сводка принята: {stale!r}")
        head = git_head(stand)
        close_try = run_close(
            stand,
            close_payload_for_task(stand, task, dict(ev_i), launch=str(pkg.get("launch") or "L1"), revision=str(pkg.get("revision") or "")),
            task=task,
            request_id=f"{variant_id}-close-stale",
        )
        if close_try.get("status") == "OK":
            raise AssertionError(f"{variant_id}: close до восстановления доказательств: {close_try!r}")
        if git_rev_list_count(stand, head) != 0:
            raise AssertionError(f"{variant_id}: close после stale создал коммит")
        return {
            "wait": wait,
            "blocked": blocked,
            "resume": resume,
            "again": again,
            "replay": replay,
            "stale": stale,
            "close": close_try,
            "budget_before": budget_before,
            "budget_after": budget_view(stand),
            "neighbor": neighbor,
        }
    finding_id = f"F-{variant_id}-fix"
    review_changes_from_package(
        stand, task, rdata, variant_id=f"{variant_id}-cr", finding_id=finding_id, phase="COMBINED"
    )
    budget_after_review = budget_view(stand)
    ret = stand.run_op(
        "return",
        return_payload_for_finding(
            finding_id=finding_id,
            assignment=str(rdata.get("assignment") or pkg.get("assignment") or ""),
            revision=str(rdata.get("revision") or pkg.get("revision") or ""),
            affected=["0100"],
        ),
        actor="orchestrator",
        request_id=f"{variant_id}-return",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, ret, variant_id=f"{variant_id}-return", op="return")
    if ret.get("status") != "OK":
        raise AssertionError(f"{variant_id}: return CLI: {ret!r}")
    created = stand.run_op(
        "create",
        {
            "author": "author",
            "kind": "fix-up",
            "slug": "0025-fixup",
            "parent": path,
            "template": "fix-up",
            "fields": {},
        },
        actor="author",
        epic=None,
        request_id=f"{variant_id}-fixup-create",
        expected_seq=0,
    )
    assert_cli(stand, created, variant_id=f"{variant_id}-fixup-create", op="create")
    if created.get("status") != "OK":
        raise AssertionError(f"{variant_id}: create fix-up: {created!r}")
    paths = (created.get("data") or {}).get("paths") or []
    fix_roots = [p for p in paths if str(p).endswith(".md") and "0000" in str(p)]
    if not fix_roots:
        fix_roots = [p for p in paths if str(p).endswith(".md")]
    if not fix_roots:
        raise AssertionError(f"{variant_id}: fix-up без корня: {created!r}")
    fix_path = str(fix_roots[0])
    from w15_support import task_num_from_root

    fix_task = task_num_from_root(fix_path)
    val_f = stand.validate_task(fix_path, request_id=f"{variant_id}-fix-val")
    assert_cli(stand, val_f, variant_id=f"{variant_id}-fix-val", op="validate")
    appr_f = stand.senior_approve(fix_path, request_id=f"{variant_id}-fix-appr")
    assert_cli(stand, appr_f, variant_id=f"{variant_id}-fix-appr", op="approve")
    nxt_f = stand.next(request_id=f"{variant_id}-fix-next", extra_payload=default_next_payload())
    assert_cli(stand, nxt_f, variant_id=f"{variant_id}-fix-next", op="next")
    fdata = nxt_f.get("data") or {}
    if str(fdata.get("task") or "") == "0024":
        raise AssertionError(
            f"{variant_id}: соседняя задача не должна вытеснять выданный fix-up: {fdata!r}"
        )
    if str(fdata.get("task") or "") != fix_task:
        raise AssertionError(f"{variant_id}: next не выдал fix-up {fix_task}: {nxt_f!r}")
    register_role(stand, fix_task, fdata, request_id=f"{variant_id}-fix-reg")
    workflow_f = "STANDARD"
    ev_ft, ev_fi, rel_ft, rel_fi, fpkg = _executor_combined_submit(
        stand,
        fix_path,
        fix_task,
        workflow_f,
        fdata,
        variant_id=f"{variant_id}-fix-steps",
        steps=("0100", "0200"),
    )
    rn_f = stand.next(request_id=f"{variant_id}-fix-rn", extra_payload=default_next_payload())
    assert_cli(stand, rn_f, variant_id=f"{variant_id}-fix-rn", op="next")
    review_pass_from_package(
        stand,
        fix_path,
        fix_task,
        rn_f.get("data") or {},
        variant_id=f"{variant_id}-fix-pass",
        phase="COMBINED",
    )
    _finalize_standard_light_close(
        stand,
        fix_path,
        fix_task,
        workflow_f,
        fpkg,
        ev_ft,
        ev_fi,
        rel_ft,
        rel_fi,
        variant_id=f"{variant_id}-fix-close",
        finish_module=False,
    )
    if task_yaml_status(stand, fix_path) != "done":
        raise AssertionError(f"{variant_id}: fix-up не закрыт")
    if stand.read_text(path.replace(path.split("/")[-1], "0100-tests.md")) != accepted_0100:
        raise AssertionError(f"{variant_id}: принятый 0100 переписан")
    if count_journal_events(stand) < len(before_names):
        raise AssertionError(f"{variant_id}: журнал укоротился")
    budget_after = budget_view(stand)
    if budget_after["reviewsConducted"] < budget_before["reviewsConducted"]:
        raise AssertionError(f"{variant_id}: бюджет ревью уменьшился")
    neighbor_next = stand.next(request_id=f"{variant_id}-nbr-next", extra_payload=default_next_payload())
    if neighbor_next.get("status") == "OK" and str((neighbor_next.get("data") or {}).get("task") or "") not in {
        "0024",
        str(fix_task),
        task,
    }:
        raise AssertionError(f"{variant_id}: неожиданная выдача после fix-up: {neighbor_next!r}")
    if task_yaml_status(stand, neighbor) == "done":
        raise AssertionError(f"{variant_id}: соседняя задача закрыта без своего цикла")
    return {
        "wait": wait,
        "blocked": blocked,
        "resume": resume,
        "again": again,
        "return": ret,
        "fixup": created,
        "replay": replay,
        "budget_before": budget_before,
        "budget_after": budget_after,
        "budget_after_review": budget_after_review,
        "evidence": ev_i or ev_t,
        "resultsPath": rel_i or rel_t,
        "neighbor": neighbor,
        "neighbor_next": neighbor_next,
        "fixPath": fix_path,
        "fixTask": fix_task,
        "snap_before_stop": snap_before_stop,
    }


def run_docker_w16_02_safety(*, variant_id: str) -> dict[str, Any]:
    proc = subprocess.run(
        ["docker", "ps", "--no-trunc"],
        capture_output=True,
        text=True,
        check=False,
    )
    lines = [ln for ln in proc.stdout.splitlines() if ln.strip()]
    if len(lines) > 1:
        raise AssertionError(f"{variant_id}: docker ps не пуст перед W16-02: {proc.stdout!r}")
    return run_bounded_unittest(
        "test_w16.py",
        extra_k=["test_W16_02"],
        timeout=600,
    )


def run_reassert_and_base_profiles() -> dict[str, Any]:
    results: dict[str, Any] = {}
    for pattern, lim in BASE_PROFILES:
        key = pattern.replace("test_", "BASE_").replace(".py", "")
        results[key] = run_bounded_unittest(pattern, timeout=lim)
        results[key]["outcome"] = "GREEN" if results[key].get("exitCode") == 0 else "FAIL"
    results.update(run_reassert_bundles())
    return results


PREVIEW_INCLUDE_ROOTS: tuple[str, ...] = (
    ".cursor/scripts/tests/test_w18.py",
    ".cursor/scripts/tests/w18_support.py",
    ".cursor/scripts/tests/w18_authority_controls.py",
    ".cursor/scripts/tests/w18_effect_controls.py",
    ".cursor/scripts/tests/w18_lifecycle_controls.py",
    ".cursor/scripts/tests/w18_run_controls.py",
    ".cursor/scripts/tests/test_w12.py",
    ".cursor/scripts/tests/w12_support.py",
    ".cursor/scripts/tests/test_w04.py",
    ".cursor/scripts/tests/w04_support.py",
    ".cursor/scripts/tests/test_w05.py",
    ".cursor/scripts/tests/w05_support.py",
    ".cursor/scripts/tests/test_w06.py",
    ".cursor/scripts/tests/w06_support.py",
    ".cursor/scripts/tests/test_w07.py",
    ".cursor/scripts/tests/w07_support.py",
    ".cursor/scripts/tests/test_w15.py",
    ".cursor/scripts/tests/w15_support.py",
    ".cursor/scripts/tests/test_w16.py",
    ".cursor/scripts/tests/w16_support.py",
    ".cursor/scripts/tests/test_w13.py",
    ".cursor/scripts/tests/w13_support.py",
    ".cursor/scripts/tests/test_w14.py",
    ".cursor/scripts/tests/w14_support.py",
    ".cursor/scripts/tests/test_w01.py",
    ".cursor/scripts/tests/test_w02.py",
    ".cursor/scripts/tests/test_w03.py",
    ".cursor/scripts/tests/test_w08.py",
    ".cursor/scripts/tests/test_w09.py",
    ".cursor/scripts/tests/test_w10.py",
    ".cursor/scripts/tests/test_w11.py",
    ".cursor/scripts/tests/w01_support.py",
    ".cursor/scripts/tests/w02_support.py",
    ".cursor/scripts/tests/w03_support.py",
    ".cursor/scripts/tests/w08_support.py",
    ".cursor/scripts/tests/w09_support.py",
    ".cursor/scripts/tests/w10_support.py",
    ".cursor/scripts/tests/w11_support.py",
    ".cursor/scripts/tests/test_w17.py",
    ".cursor/scripts/tests/w17_support.py",
    ".cursor/tasks/0024-epic-_-development-workflow/0013-task-_-configuration-fix/media/0000/tests/fixtures",
    ".cursor/tasks/0024-epic-_-development-workflow/0014-task-_-configuration-audit/media/0000/tests/fixtures",
    ".cursor/scripts/test_manifest.py",
    ".cursor/scripts/tests/test_manifest.py",
    ".cursor/scripts/tests/test_queue.py",
    ".cursor/scripts/tests/test_workflow.py",
    ".cursor/tasks/0024-epic-_-development-workflow/0018-task-_-workflow-final/0100-tests.md",
    ".cursor/tasks/0024-epic-_-development-workflow/0018-task-_-workflow-final/tests",
    ".cursor/tasks/0024-epic-_-development-workflow/0018-task-_-workflow-final/media/0000/tests/fixtures",
    ".cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/media/0000/tests/fixtures/budget-sequences.json",
    ".cursor/tasks/0024-epic-_-development-workflow/0015-task-_-cli-lifecycle/tests/W15-03.md",
    ".cursor/tasks/0024-epic-_-development-workflow/0012-task-_-acceptance/tests/W12-01.md",
    ".cursor/tasks/0024-epic-_-development-workflow/0012-task-_-acceptance/tests/W12-02.md",
    ".cursor/tasks/0024-epic-_-development-workflow/0012-task-_-acceptance/tests/W12-03.md",
    ".cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/tests/W16-02.md",
)


def probe_epic_0023_absent(*, variant_id: str) -> None:
    port = import_acceptance_port() or _fail_port()
    if port.epic_0023_present(REPO_ROOT):
        raise AssertionError(f"{variant_id}: 0023 присутствует в рабочем дереве")


def _fail_port():
    raise AssertionError("workflow_v2.acceptance отсутствует")


def _collect_preview_paths() -> list[str]:
    found: set[str] = set()
    for item in PREVIEW_INCLUDE_ROOTS:
        path = REPO_ROOT / item
        if path.is_file():
            found.add(item)
        elif path.is_dir():
            for f in sorted(path.rglob("*")):
                if f.is_file():
                    found.add(f.relative_to(REPO_ROOT).as_posix())
    return sorted(found)


def compute_preview_inputs(task_step: str) -> dict[str, Any]:
    """Локальный перечень файлов теста. Не манифест управляющего и не SHA preview."""
    inputs = _collect_preview_paths()
    return {
        "schema": 1,
        "task": task_step,
        "review": None,
        "count": len(inputs),
        "inputs": inputs,
        "note": "не манифест; состав preview задаёт управляющий через test_manifest.py --task корня 0000",
    }


def write_run_artifacts(
    run_dir: Path,
    *,
    command: str,
    result: dict[str, Any],
    limit_s: int,
) -> None:
    run_dir.mkdir(parents=True, exist_ok=True)
    stdout = result.get("stdoutFull") or result.get("stdoutTail") or ""
    stderr = result.get("stderrFull") or result.get("stderrTail") or ""
    log_body = stdout + "\n--- stderr ---\n" + stderr
    (run_dir / "unittest-w18.log").write_text(log_body, encoding="utf-8")
    summary = {
        "schema": 1,
        "command": command,
        "limitSeconds": limit_s,
        "durationSeconds": result.get("durationSeconds"),
        "exitCode": result.get("exitCode"),
        "stage": "TESTS",
        "profile": "P(18)",
        "assignmentAttempt": W18_TESTS_ASSIGNMENT_ATTEMPT,
    }
    (run_dir / "run-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def strict_negative_then_retry_close(
    stand: Any, *, variant_id: str
) -> tuple[str, str, dict[str, Any]]:
    from w16_support import W16Stand
    from w17_support import _complete_implementation_pass, _tests_phase_chain

    if not isinstance(stand, W16Stand):
        raise TypeError(variant_id)
    install_cli_op_recorder(stand)
    path = stand.materialize_draft_task("STRICT", task_num="0099")
    task = "0099"
    val = stand.validate_task(path, request_id=f"{variant_id}-validate")
    assert_cli(stand, val, variant_id=f"{variant_id}-validate", op="validate")
    appr = stand.senior_approve(path, request_id=f"{variant_id}-approve")
    assert_cli(stand, appr, variant_id=f"{variant_id}-approve", op="approve")
    nxt = stand.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
    assert_cli(stand, nxt, variant_id=f"{variant_id}-next", op="next")
    register_role(stand, task, nxt.get("data") or {}, request_id=f"{variant_id}-reg")
    step_path = path.replace(path.split("/")[-1], "0100-tests.md")
    start = stand.run_op(
        "step-start",
        {"step": "0100", "path": step_path},
        actor="executor",
        task=task,
        step="0100",
        request_id=f"{variant_id}-start",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, start, variant_id=f"{variant_id}-start", op="step-start")
    ev_t, rel_t, _ = _tests_phase_chain(stand, path, task, variant_id=variant_id)
    head = git_head(stand)
    resp = run_close(
        stand,
        close_payload_for_task(
            stand,
            task,
            {"tests": ev_t, "resultsPaths": [rel_t]},
        ),
        task=task,
        request_id=f"{variant_id}-close-early",
    )
    assert_close_refusal_preserves_head(
        stand,
        resp,
        variant_id=f"{variant_id}-close-early",
        task_root=path,
        head_before=head,
        expect_reason="review_not_complete",
    )
    if task_yaml_status(stand, path) == "done":
        raise AssertionError(f"{variant_id}: отказ STRICT без допуска TESTS опубликовал done")
    rn = stand.next(request_id=f"{variant_id}-rn-t", extra_payload=default_next_payload())
    assert_cli(stand, rn, variant_id=f"{variant_id}-rn-t", op="next")
    if (rn.get("data") or {}).get("role") != "reviewer":
        raise AssertionError(f"{variant_id}: после submit TESTS ожидался reviewer: {rn!r}")
    review_pass_from_package(
        stand, path, task, rn.get("data") or {}, variant_id=f"{variant_id}-rv-t", phase="TESTS"
    )
    path, task, evidence = _complete_implementation_pass(
        stand, path, task, {"tests": ev_t, "resultsPaths": [rel_t]}, variant_id=f"{variant_id}-retry"
    )
    snapshot = add_foreign_git_noise(stand, variant_id=variant_id)
    head2 = snapshot["head"]
    resp2 = run_close(
        stand,
        close_payload_for_task(stand, task, evidence),
        task=task,
        request_id=f"{variant_id}-close",
    )
    assert_cli(stand, resp2, variant_id=f"{variant_id}-close", op="close")
    assert_close_contract_effect(
        stand,
        resp2,
        variant_id=f"{variant_id}-retry",
        task_root=path,
        base_head=head2,
        foreign_snapshot=None,
        close_key=close_key_from_response_or_journal(stand, resp2),
    )
    complete_module_acceptance_after_close(stand, variant_id=f"{variant_id}-arch")
    return path, task, evidence


def standard_negative_then_retry_close(
    stand: Any, *, variant_id: str
) -> tuple[str, str, dict[str, Any]]:
    install_cli_op_recorder(stand)
    path = stand.materialize_draft_task("STANDARD", task_num="0097")
    val = stand.validate_task(path, request_id=f"{variant_id}-validate")
    assert_cli(stand, val, variant_id=f"{variant_id}-validate", op="validate")
    appr = stand.senior_approve(path, request_id=f"{variant_id}-approve")
    assert_cli(stand, appr, variant_id=f"{variant_id}-approve", op="approve")
    task = "0097"
    nxt = stand.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
    assert_cli(stand, nxt, variant_id=f"{variant_id}-next", op="next")
    pkg = nxt.get("data") or {}
    register_role(stand, task, pkg, request_id=f"{variant_id}-register")
    ev_t, ev_i, rel_t, rel_i, pkg = _executor_combined_submit(
        stand, path, task, "STANDARD", pkg, variant_id=f"{variant_id}-prep", steps=("0100", "0200")
    )
    head = git_head(stand)
    early = run_close(
        stand,
        close_payload_for_task(
            stand,
            task,
            dict(ev_i),
            launch=str(pkg.get("launch") or "L1"),
            revision=str(pkg.get("revision") or ""),
        ),
        task=task,
        request_id=f"{variant_id}-close-early",
    )
    assert_close_refusal_preserves_head(
        stand,
        early,
        variant_id=f"{variant_id}-close-early",
        task_root=path,
        head_before=head,
        expect_reason="review_not_complete",
    )
    if task_yaml_status(stand, path) == "done":
        raise AssertionError(f"{variant_id}: отказ STANDARD опубликовал done")
    rn = stand.next(request_id=f"{variant_id}-review-next", extra_payload=default_next_payload())
    assert_cli(stand, rn, variant_id=f"{variant_id}-review-next", op="next")
    if (rn.get("data") or {}).get("phase") != "REVIEW_COMBINED":
        raise AssertionError(f"{variant_id}: после submit ожидался REVIEW_COMBINED: {rn!r}")
    review_pass_from_package(
        stand, path, task, rn.get("data") or {}, variant_id=f"{variant_id}-review-pass", phase="COMBINED"
    )
    return _finalize_standard_light_close(
        stand,
        path,
        task,
        "STANDARD",
        pkg,
        ev_t,
        ev_i,
        rel_t,
        rel_i,
        variant_id=f"{variant_id}-retry",
    )


def light_negative_then_retry_close(
    stand: Any, *, variant_id: str
) -> tuple[str, str, dict[str, Any]]:
    install_cli_op_recorder(stand)
    path = stand.materialize_draft_task("LIGHT", task_num="0096")
    val = stand.validate_task(path, request_id=f"{variant_id}-validate")
    assert_cli(stand, val, variant_id=f"{variant_id}-validate", op="validate")
    appr = stand.senior_approve(path, request_id=f"{variant_id}-approve")
    assert_cli(stand, appr, variant_id=f"{variant_id}-approve", op="approve")
    task = "0096"
    nxt = stand.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
    assert_cli(stand, nxt, variant_id=f"{variant_id}-next", op="next")
    pkg = nxt.get("data") or {}
    register_role(stand, task, pkg, request_id=f"{variant_id}-register")
    step_path = path.replace(path.split("/")[-1], "0100-tests.md")
    start = stand.run_op(
        "step-start",
        {"step": "0100", "path": step_path},
        actor="executor",
        task=task,
        step="0100",
        request_id=f"{variant_id}-start-miss",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, start, variant_id=f"{variant_id}-start-miss", op="step-start")
    head = git_head(stand)
    missing = stand.run_op(
        "step-complete",
        {"step": "0100", "path": step_path, "evidence": {}},
        actor="executor",
        task=task,
        step="0100",
        request_id=f"{variant_id}-complete-miss",
        expected_seq=queue_seq(stand),
    )
    if missing.get("status") == "OK":
        raise AssertionError(f"{variant_id}: LIGHT без доказательства не должен завершать шаг: {missing!r}")
    if str(missing.get("reason") or "") != "missing_evidence":
        raise AssertionError(
            f"{variant_id}: LIGHT без доказательства: reason {missing.get('reason')!r} != 'missing_evidence': {missing!r}"
        )
    if git_rev_list_count(stand, head) != 0:
        raise AssertionError(f"{variant_id}: отказ LIGHT создал коммит")
    if task_yaml_status(stand, path) == "done":
        raise AssertionError(f"{variant_id}: отказ LIGHT опубликовал done")
    rel_t = f".cursor/{variant_id}-prep-light-0100.json"
    ev_t = light_manual_evidence(variant_id=f"{variant_id}-prep-0100", rel=rel_t)
    ev_t["revision"] = str(pkg.get("revision") or ev_t["revision"])
    stand.write_submit_result(rel_t, ev_t)
    complete_ok = stand.run_op(
        "step-complete",
        {"step": "0100", "path": step_path, "evidence": ev_t},
        actor="executor",
        task=task,
        step="0100",
        request_id=f"{variant_id}-complete-0100",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, complete_ok, variant_id=f"{variant_id}-complete-0100", op="step-complete")
    ev_t, ev_i, rel_t2, rel_i, pkg = _executor_combined_submit(
        stand, path, task, "LIGHT", pkg, variant_id=f"{variant_id}-prep", steps=("0200",)
    )
    rel_t = rel_t2 or rel_t
    rn = stand.next(request_id=f"{variant_id}-review-next", extra_payload=default_next_payload())
    assert_cli(stand, rn, variant_id=f"{variant_id}-review-next", op="next")
    review_pass_from_package(
        stand, path, task, rn.get("data") or {}, variant_id=f"{variant_id}-review-pass", phase="COMBINED"
    )
    return _finalize_standard_light_close(
        stand,
        path,
        task,
        "LIGHT",
        pkg,
        ev_t,
        ev_i,
        rel_t,
        rel_i,
        variant_id=f"{variant_id}-retry",
    )


def assert_gate_blocked_cli(
    resp: dict[str, Any], *, variant_id: str, expect_reason: str
) -> None:
    reason = str(resp.get("reason") or "")
    if resp.get("status") not in {"BLOCKED", "WAIT"}:
        raise AssertionError(f"{variant_id}: ожидался BLOCKED/WAIT, факт {resp!r}")
    if expect_reason and reason != expect_reason:
        raise AssertionError(f"{variant_id}: reason {reason!r} != {expect_reason!r}")


def assert_fake_ok_rejects_journal(
    *,
    variant_id: str,
    journal_before: bytes,
    journal_after: bytes,
    git_before: str,
    git_after: str,
    ok_response: dict[str, Any],
) -> None:
    assert_response_envelope(ok_response)
    if ok_response.get("status") != "OK":
        return
    if journal_before == journal_after and git_before == git_after:
        raise AssertionError(
            f"{variant_id}: фиктивный OK без изменения журнала и Git должен быть отвергнут"
        )


def _w18_cli_ok(stand: Any, resp: dict[str, Any], *, variant_id: str, op: str) -> dict[str, Any]:
    assert_cli(stand, resp, variant_id=variant_id, op=op)
    if resp.get("status") != "OK":
        raise AssertionError(f"{variant_id}: {op} не OK: {resp!r}")
    return resp


def _drive_strict_step_submit(
    stand: Any,
    path: str,
    task: str,
    *,
    variant_id: str,
    step: str,
    selection_id: str,
    phase: str,
) -> dict[str, Any]:
    step_file = "0100-tests.md" if step == "0100" else "0200-core.md"
    step_path = path.replace(path.split("/")[-1], step_file)
    start = stand.run_op(
        "step-start",
        {"step": step, "path": step_path},
        actor="executor",
        task=task,
        step=step,
        request_id=f"{variant_id}-start",
        expected_seq=queue_seq(stand),
    )
    _w18_cli_ok(stand, start, variant_id=f"{variant_id}-start", op="step-start")
    rel, digest, evidence = run_assigned_selection_evidence(
        stand,
        task_root=path,
        task_num=task,
        selection_id=selection_id,
        phase=phase,
        variant_id=variant_id,
    )
    complete = stand.run_op(
        "step-complete",
        {"step": step, "path": step_path, "evidence": evidence},
        actor="executor",
        task=task,
        step=step,
        request_id=f"{variant_id}-complete",
        expected_seq=queue_seq(stand),
    )
    _w18_cli_ok(stand, complete, variant_id=f"{variant_id}-complete", op="step-complete")
    sub = stand.run_op(
        "submit",
        {"resultPath": rel, "digest": digest, "eventsPath": evidence.get("eventsPath")},
        actor="orchestrator",
        request_id=f"{variant_id}-submit",
        expected_seq=queue_seq(stand),
    )
    _w18_cli_ok(stand, sub, variant_id=f"{variant_id}-submit", op="submit")
    return evidence


def _review_verdict(
    stand: Any,
    path: str,
    task: str,
    data: dict[str, Any],
    *,
    variant_id: str,
    verdict: str,
    phase: str,
    finding_id: str | None = None,
    review_index: int = 1,
) -> dict[str, Any]:
    from w15_support import full_review_summary, review_finding

    register_role(stand, task, {**data, "role": "reviewer"}, request_id=f"{variant_id}-rreg")
    findings = []
    if verdict != "PASS":
        findings = [
            review_finding(
                finding_id=finding_id or f"F-{variant_id}",
                origin="INITIAL",
                severity="BLOCKER",
                requirement="w18-return",
                location=f"{variant_id}:review",
            )
        ]
    summary = full_review_summary(
        task=task, data=data, verdict=verdict, findings=findings, review_index=review_index, phase=phase
    )
    rel = f".cursor/{variant_id}-review.json"
    digest = stand.write_review_summary(rel, summary)
    resp = stand.run_op(
        "review",
        {"reportPath": rel, "digest": digest},
        actor="orchestrator",
        request_id=f"{variant_id}-review",
        expected_seq=queue_seq(stand),
    )
    _w18_cli_ok(stand, resp, variant_id=f"{variant_id}-review", op="review")
    return resp


def _w18_strict_budget_pass(stand: Any, *, variant_id: str, sequences: dict[str, Any]) -> tuple[str, str, dict[str, Any]]:
    path = stand.materialize_draft_task("STRICT", task_num="0071")
    task = "0071"
    _w18_cli_ok(stand, stand.validate_task(path, request_id=f"{variant_id}-val"), variant_id=f"{variant_id}-val", op="validate")
    _w18_cli_ok(stand, stand.senior_approve(path, request_id=f"{variant_id}-appr"), variant_id=f"{variant_id}-appr", op="approve")
    nxt = stand.next(request_id=f"{variant_id}-n0", extra_payload=default_next_payload())
    _w18_cli_ok(stand, nxt, variant_id=f"{variant_id}-n0", op="next")
    register_role(stand, task, nxt.get("data") or {}, request_id=f"{variant_id}-reg0")
    _drive_strict_step_submit(
        stand, path, task, variant_id=f"{variant_id}-t0", step="0100", selection_id="SEL-W90-01", phase="TESTS"
    )
    last: dict[str, Any] = {}
    l1_reviewer_chat = None
    for idx, event in enumerate(sequences["last_pass"]):
        rn = stand.next(request_id=f"{variant_id}-rn{idx}", extra_payload=default_next_payload())
        _w18_cli_ok(stand, rn, variant_id=f"{variant_id}-rn{idx}", op="next")
        data = rn.get("data") or {}
        if idx == 0:
            l1_reviewer_chat = data.get("chatId")
        verdict = event.get("verdict") or "CHANGES_REQUIRED"
        last = _review_verdict(
            stand,
            path,
            task,
            data,
            variant_id=f"{variant_id}-rv{idx}",
            verdict=verdict,
            phase="TESTS",
            finding_id=f"F-{variant_id}-{idx}",
            review_index=idx + 1,
        )
        if verdict == "CHANGES_REQUIRED" and idx < len(sequences["last_pass"]) - 1:
            fix = stand.next(request_id=f"{variant_id}-fix{idx}", extra_payload=default_next_payload())
            _w18_cli_ok(stand, fix, variant_id=f"{variant_id}-fix{idx}", op="next")
            register_role(stand, task, fix.get("data") or {}, request_id=f"{variant_id}-fixreg{idx}")
            _drive_strict_step_submit(
                stand,
                path,
                task,
                variant_id=f"{variant_id}-fix{idx}",
                step="0100",
                selection_id="SEL-W90-01",
                phase="TESTS",
            )
    return path, task, {"last": last, "l1_reviewer_chat": l1_reviewer_chat}


def _w18_03_d_through_impl_changes(stand: Any, *, variant_id: str, sequences: dict[str, Any]) -> dict[str, Any]:
    path, task, meta = _w18_strict_budget_pass(stand, variant_id=variant_id, sequences=sequences)
    impl = stand.next(request_id=f"{variant_id}-impl", extra_payload=default_next_payload())
    _w18_cli_ok(stand, impl, variant_id=f"{variant_id}-impl", op="next")
    impl_data = impl.get("data") or {}
    if impl_data.get("phase") != "IMPLEMENTATION":
        raise AssertionError(f"{variant_id}: ожидался IMPLEMENTATION: {impl!r}")
    register_role(stand, task, impl_data, request_id=f"{variant_id}-impl-reg")
    _drive_strict_step_submit(
        stand,
        path,
        task,
        variant_id=f"{variant_id}-impl",
        step="0200",
        selection_id="SEL-W90-02",
        phase="IMPLEMENTATION",
    )
    ri = stand.next(request_id=f"{variant_id}-ri", extra_payload=default_next_payload())
    _w18_cli_ok(stand, ri, variant_id=f"{variant_id}-ri", op="next")
    ri_data = ri.get("data") or {}
    finding_id = f"F-{variant_id}-impl"
    _review_verdict(
        stand,
        path,
        task,
        ri_data,
        variant_id=f"{variant_id}-cr",
        verdict="CHANGES_REQUIRED",
        phase="IMPLEMENTATION",
        finding_id=finding_id,
        review_index=7,
    )
    return {
        "path": path,
        "task": task,
        "finding_id": finding_id,
        "assignment_id": str(ri_data.get("assignment") or ""),
        "revision": str(ri_data.get("revision") or ""),
        "ri_data": ri_data,
        "impl_data": impl_data,
        "budget_after_impl_cr": budget_view(stand),
        "l1_reviewer_chat": meta.get("l1_reviewer_chat"),
        "first_attempt": int(impl_data.get("attempt") or 1),
    }


def run_w18_02_d_return_new_launch_close(*, variant_id: str) -> dict[str, Any]:
    """W15-03-d на стенде W18: рестарт между return и new-launch, затем close."""
    from w08_support import load_fixture as load_w08_fixture
    from w16_support import W16Stand
    from w17_support import _complete_implementation_pass, _tests_phase_chain

    sequences = load_w08_fixture("budget-sequences.json")
    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        ctx = _w18_03_d_through_impl_changes(stand, variant_id=variant_id, sequences=sequences)
        path, task = ctx["path"], ctx["task"]
        before_budget = ctx["budget_after_impl_cr"]
        ret = stand.run_op(
            "return",
            return_payload_for_finding(
                finding_id=ctx["finding_id"],
                assignment=ctx["assignment_id"],
                revision=ctx["revision"],
            ),
            actor="orchestrator",
            request_id=f"{variant_id}-return",
            expected_seq=queue_seq(stand),
        )
        _w18_cli_ok(stand, ret, variant_id=f"{variant_id}-return", op="return")
        after_budget = budget_view(stand)
        if after_budget["reviewsConducted"] != before_budget["reviewsConducted"]:
            raise AssertionError(f"{variant_id}: return обнулил счётчик ревью")
        assignment_after_return = load_epic_state(stand).get("assignment")
        restarted = stand.resume_queue(request_id=f"{variant_id}-restart")
        _w18_cli_ok(stand, restarted, variant_id=f"{variant_id}-restart", op="resume")
        assignment_after_resume = load_epic_state(stand).get("assignment")
        launch = str(load_epic_state(stand).get("launch") or "L1")
        nl = stand.run_op(
            "new-launch",
            {"previousLaunch": launch, "reason": "owner-return-tests", "ownerDecision": True},
            actor="orchestrator",
            request_id=f"{variant_id}-new-launch",
            expected_seq=queue_seq(stand),
        )
        if nl.get("status") != "OK":
            repro = _write_product_defect(
                variant_id=f"{variant_id}-resume-restores-assignment",
                workflow="STRICT",
                response={
                    "returnAssignment": assignment_after_return,
                    "resume": restarted,
                    "resumeAssignment": assignment_after_resume,
                    "activePackage": load_epic_state(stand).get("activePackage"),
                    "newLaunch": nl,
                },
                stand=stand,
                task_root=path,
                task=task,
                head=git_head(stand),
            )
            raise AssertionError(
                f"{variant_id}: после return рестарт resume восстановил назначение "
                f"{assignment_after_resume!r}, new-launch отказал ({nl.get('reason')!r}); "
                f"воспроизведение {repro.relative_to(REPO_ROOT)}"
            )
        if (nl.get("data") or {}).get("launch") != "L2":
            raise AssertionError(f"{variant_id}: ожидался L2: {nl!r}")
        tests_only = stand.next(request_id=f"{variant_id}-l2-tests", extra_payload=default_next_payload())
        _w18_cli_ok(stand, tests_only, variant_id=f"{variant_id}-l2-tests", op="next")
        tdata = tests_only.get("data") or {}
        if tdata.get("phase") != "TESTS" or int(tdata.get("attempt") or 0) != 1:
            raise AssertionError(f"{variant_id}: L2 должен открыть TESTS attempt 1: {tests_only!r}")
        register_role(stand, task, tdata, request_id=f"{variant_id}-l2-reg")
        step_path = path.replace(path.split("/")[-1], "0100-tests.md")
        stand.write_text(step_path, stand.read_text(step_path) + "\n# launch-2 revision\n")
        start = stand.run_op(
            "step-start",
            {"step": "0100", "path": step_path},
            actor="executor",
            task=task,
            step="0100",
            request_id=f"{variant_id}-l2-start",
            expected_seq=queue_seq(stand),
        )
        _w18_cli_ok(stand, start, variant_id=f"{variant_id}-l2-start", op="step-start")
        ev_t, rel_t, _ = _tests_phase_chain(stand, path, task, variant_id=f"{variant_id}-l2")
        rn = stand.next(request_id=f"{variant_id}-l2-rn", extra_payload=default_next_payload())
        _w18_cli_ok(stand, rn, variant_id=f"{variant_id}-l2-rn", op="next")
        review_pass_from_package(
            stand, path, task, rn.get("data") or {}, variant_id=f"{variant_id}-l2-pass", phase="TESTS"
        )
        _p, _t, evidence = _complete_implementation_pass(
            stand, path, task, {"tests": ev_t, "resultsPaths": [rel_t]}, variant_id=f"{variant_id}-l2-impl"
        )
        head = git_head(stand)
        close = run_close(
            stand,
            close_payload_for_task(stand, task, evidence),
            task=task,
            request_id=f"{variant_id}-close",
        )
        _w18_cli_ok(stand, close, variant_id=f"{variant_id}-close", op="close")
        assert_close_contract_effect(
            stand,
            close,
            variant_id=variant_id,
            task_root=path,
            base_head=head,
            foreign_snapshot=None,
            close_key=close_key_from_response_or_journal(stand, close),
        )
        if git_rev_list_count(stand, head) != 1:
            raise AssertionError(f"{variant_id}: ожидался один коммит close")
        if task_yaml_status(stand, path) != "done":
            raise AssertionError(f"{variant_id}: close не опубликовал done")
        return {"close": close, "newLaunch": nl, "restart": restarted, "evidence": evidence}
    finally:
        stand.close()


def _w18_e_assert_no_launch_or_commit(stand: Any, *, variant_id: str, head: str, launch_before: str) -> None:
    if git_rev_list_count(stand, head) != 0:
        raise AssertionError(f"{variant_id}: отрицательный e создал коммит")
    if str(load_epic_state(stand).get("launch") or "L1") != str(launch_before or "L1"):
        raise AssertionError(f"{variant_id}: бюджет запуска изменился без разрешения")


def run_w18_02_e_full_set(*, variant_id: str) -> None:
    """Полный набор копий d: один фактор, нет выдачи L2 и нет коммита."""
    from w08_support import load_fixture as load_w08_fixture
    from w16_support import W16Stand

    sequences = load_w08_fixture("budget-sequences.json")

    def _stand_d(suffix: str) -> tuple[Any, dict[str, Any], str]:
        stand = W16Stand()
        install_cli_op_recorder(stand)
        ctx = _w18_03_d_through_impl_changes(stand, variant_id=f"{variant_id}-{suffix}", sequences=sequences)
        return stand, ctx, git_head(stand)

    stand, ctx, head = _stand_d("no-owner")
    try:
        launch = str(load_epic_state(stand).get("launch") or "L1")
        ret = stand.run_op(
            "return",
            return_payload_for_finding(
                finding_id=ctx["finding_id"],
                assignment=ctx["assignment_id"],
                revision=ctx["revision"],
            ),
            actor="orchestrator",
            request_id=f"{variant_id}-no-owner-return",
            expected_seq=queue_seq(stand),
        )
        _w18_cli_ok(stand, ret, variant_id=f"{variant_id}-no-owner-return", op="return")
        nl = stand.run_op(
            "new-launch",
            {"previousLaunch": launch, "reason": "owner-stop", "ownerDecision": False},
            actor="orchestrator",
            request_id=f"{variant_id}-no-owner",
            expected_seq=queue_seq(stand),
        )
        if nl.get("status") == "OK":
            raise AssertionError(f"{variant_id}-no-owner: new-launch без ownerDecision прошёл: {nl!r}")
        _w18_e_assert_no_launch_or_commit(stand, variant_id=f"{variant_id}-no-owner", head=head, launch_before=launch)
    finally:
        stand.close()

    stand, ctx, head = _stand_d("wrong-launch")
    try:
        launch = str(load_epic_state(stand).get("launch") or "L1")
        ret = stand.run_op(
            "return",
            return_payload_for_finding(
                finding_id=ctx["finding_id"],
                assignment=ctx["assignment_id"],
                revision=ctx["revision"],
            ),
            actor="orchestrator",
            request_id=f"{variant_id}-wrong-return",
            expected_seq=queue_seq(stand),
        )
        _w18_cli_ok(stand, ret, variant_id=f"{variant_id}-wrong-return", op="return")
        nl = stand.run_op(
            "new-launch",
            {"previousLaunch": "L9", "reason": "owner-stop", "ownerDecision": True},
            actor="orchestrator",
            request_id=f"{variant_id}-wrong-launch",
            expected_seq=queue_seq(stand),
        )
        if nl.get("status") == "OK":
            raise AssertionError(f"{variant_id}-wrong-launch: неверный previousLaunch прошёл: {nl!r}")
        _w18_e_assert_no_launch_or_commit(stand, variant_id=f"{variant_id}-wrong-launch", head=head, launch_before=launch)
    finally:
        stand.close()

    for suffix, mutate in (
        ("bad-finding", {"findingId": "F-foreign"}),
        ("bad-revision", {"revision": "wrong-revision"}),
    ):
        stand, ctx, head = _stand_d(suffix)
        try:
            launch = str(load_epic_state(stand).get("launch") or "L1")
            body = return_payload_for_finding(
                finding_id=ctx["finding_id"],
                assignment=ctx["assignment_id"],
                revision=ctx["revision"],
            )
            body["evidence"] = {**body["evidence"], **mutate}
            ret = stand.run_op(
                "return",
                body,
                actor="orchestrator",
                request_id=f"{variant_id}-{suffix}",
                expected_seq=queue_seq(stand),
            )
            if ret.get("status") == "OK":
                raise AssertionError(f"{variant_id}-{suffix}: мутация return прошла: {ret!r}")
            _w18_e_assert_no_launch_or_commit(stand, variant_id=f"{variant_id}-{suffix}", head=head, launch_before=launch)
        finally:
            stand.close()

    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        path, task, _meta = _w18_strict_budget_pass(
            stand, variant_id=f"{variant_id}-active", sequences=sequences
        )
        impl = stand.next(request_id=f"{variant_id}-act-impl", extra_payload=default_next_payload())
        _w18_cli_ok(stand, impl, variant_id=f"{variant_id}-act-impl", op="next")
        impl_pkg = impl.get("data") or {}
        register_role(stand, task, impl_pkg, request_id=f"{variant_id}-act-reg")
        head = git_head(stand)
        launch = str(load_epic_state(stand).get("launch") or "L1")
        ret = stand.run_op(
            "return",
            return_payload_for_finding(
                finding_id=f"F-{variant_id}-active",
                assignment=str(impl_pkg.get("assignment") or ""),
                revision=str(impl_pkg.get("revision") or ""),
            ),
            actor="orchestrator",
            request_id=f"{variant_id}-active",
            expected_seq=queue_seq(stand),
        )
        if ret.get("status") == "OK":
            raise AssertionError(f"{variant_id}-active: return при активном назначении прошёл: {ret!r}")
        _w18_e_assert_no_launch_or_commit(stand, variant_id=f"{variant_id}-active", head=head, launch_before=launch)
    finally:
        stand.close()

    run_w18_02_e_mid_tests_return(variant_id=f"{variant_id}-mid")


def run_w18_02_e_mid_tests_return(*, variant_id: str) -> None:
    """W15-03-e: возврат при оставшихся попытках TESTS без обнуления бюджета."""
    from w16_support import W16Stand

    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        path = stand.materialize_draft_task("STRICT", task_num="0072")
        task = "0072"
        _w18_cli_ok(stand, stand.validate_task(path, request_id=f"{variant_id}-mid-val"), variant_id=f"{variant_id}-mid-val", op="validate")
        _w18_cli_ok(stand, stand.senior_approve(path, request_id=f"{variant_id}-mid-appr"), variant_id=f"{variant_id}-mid-appr", op="approve")
        nxt = stand.next(request_id=f"{variant_id}-mid-n0", extra_payload=default_next_payload())
        _w18_cli_ok(stand, nxt, variant_id=f"{variant_id}-mid-n0", op="next")
        register_role(stand, task, nxt.get("data") or {}, request_id=f"{variant_id}-mid-reg0")
        _drive_strict_step_submit(
            stand, path, task, variant_id=f"{variant_id}-mid-t0", step="0100", selection_id="SEL-W90-01", phase="TESTS"
        )
        rn = stand.next(request_id=f"{variant_id}-mid-rn", extra_payload=default_next_payload())
        _w18_cli_ok(stand, rn, variant_id=f"{variant_id}-mid-rn", op="next")
        data = rn.get("data") or {}
        finding_id = f"F-{variant_id}-mid"
        _review_verdict(
            stand,
            path,
            task,
            data,
            variant_id=f"{variant_id}-mid-cr",
            verdict="CHANGES_REQUIRED",
            phase="TESTS",
            finding_id=finding_id,
        )
        budget_mid = budget_view(stand)
        ret = stand.run_op(
            "return",
            return_payload_for_finding(
                finding_id=finding_id,
                assignment=str(data.get("assignment") or ""),
                revision=str(data.get("revision") or ""),
            ),
            actor="orchestrator",
            request_id=f"{variant_id}-mid-return",
            expected_seq=queue_seq(stand),
        )
        _w18_cli_ok(stand, ret, variant_id=f"{variant_id}-mid-return", op="return")
        after = budget_view(stand)
        if after["reviewsConducted"] != budget_mid["reviewsConducted"]:
            raise AssertionError(f"{variant_id}-mid: return обнулил reviewsConducted")
        if after["attemptsConsumed"] != budget_mid["attemptsConsumed"]:
            raise AssertionError(f"{variant_id}-mid: return обнулил attemptsConsumed")
        if after["launch"] != budget_mid["launch"]:
            raise AssertionError(f"{variant_id}-mid: return сменил launch")
        impl = stand.next(request_id=f"{variant_id}-mid-impl", extra_payload=default_next_payload())
        if (impl.get("data") or {}).get("phase") == "IMPLEMENTATION":
            raise AssertionError(f"{variant_id}-mid: после return открыт IMPLEMENTATION: {impl!r}")
        cont = stand.next(request_id=f"{variant_id}-mid-continue", extra_payload=default_next_payload())
        if (cont.get("data") or {}).get("phase") == "IMPLEMENTATION":
            raise AssertionError(f"{variant_id}-mid: продолжение ушло в IMPLEMENTATION: {cont!r}")
        if budget_view(stand)["launch"] != budget_mid["launch"]:
            raise AssertionError(f"{variant_id}-mid: launch изменился после продолжения")
    finally:
        stand.close()


def run_w18_new_launch_cli_pair(*, variant_id: str) -> dict[str, Any]:
    """Отказ new-launch без решения и успешный new-launch после return, без resume."""
    from w08_support import load_fixture as load_w08_fixture
    from w16_support import W16Stand

    sequences = load_w08_fixture("budget-sequences.json")
    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        ctx = _w18_03_d_through_impl_changes(stand, variant_id=variant_id, sequences=sequences)
        ret = stand.run_op(
            "return",
            return_payload_for_finding(
                finding_id=ctx["finding_id"],
                assignment=ctx["assignment_id"],
                revision=ctx["revision"],
            ),
            actor="orchestrator",
            request_id=f"{variant_id}-return",
            expected_seq=queue_seq(stand),
        )
        _w18_cli_ok(stand, ret, variant_id=f"{variant_id}-return", op="return")
        launch = str(load_epic_state(stand).get("launch") or "L1")
        denied = stand.run_op(
            "new-launch",
            {"previousLaunch": launch, "reason": "owner-stop", "ownerDecision": False},
            actor="orchestrator",
            request_id=f"{variant_id}-deny",
            expected_seq=queue_seq(stand),
        )
        if denied.get("status") == "OK":
            raise AssertionError(f"{variant_id}: new-launch без ownerDecision прошёл: {denied!r}")
        nl = stand.run_op(
            "new-launch",
            {"previousLaunch": launch, "reason": "owner-return-tests", "ownerDecision": True},
            actor="orchestrator",
            request_id=f"{variant_id}-ok",
            expected_seq=queue_seq(stand),
        )
        _w18_cli_ok(stand, nl, variant_id=f"{variant_id}-ok", op="new-launch")
        if (nl.get("data") or {}).get("launch") != "L2":
            raise AssertionError(f"{variant_id}: ожидался L2: {nl!r}")
        return {"denied": denied, "newLaunch": nl, "return": ret}
    finally:
        stand.close()


def run_w12_03_architecture_cli(*, variant_id: str, stale: bool = False) -> dict[str, Any]:
    """W12-03-a/b через CLI architecture, без портов."""
    from w16_support import W16Stand
    from w17_support import restart_architecture_stand

    stand = W16Stand()
    try:
        install_cli_op_recorder(stand)
        ids, closed, packaged = prepare_closed_module_and_package(stand, variant_id=variant_id)
        assert_package_signal(packaged, load_architecture_package(stand))
        payload = architecture_payload_from_package_signal(
            stand, packaged, verdict="APPROVED", rel=f".cursor/{variant_id}-arch.json"
        )
        if stale:
            payload["revision"] = "stale-revision"
            decision = {
                "schema": 1,
                "verdict": "APPROVED",
                "module": payload["module"],
                "revision": "stale-revision",
            }
            stand.write_text(payload["decisionPath"], json.dumps(decision, indent=2) + "\n")
        arch = run_architecture_cli(stand, payload, request_id=f"{variant_id}-architecture")
        if stale:
            if arch.get("status") == "OK":
                raise AssertionError(f"{variant_id}: устаревший допуск принят: {arch!r}")
            nxt = stand.next(request_id=f"{variant_id}-after-stale", extra_payload=default_next_payload())
            if str((nxt.get("data") or {}).get("task") or "") == ids.get("dependent") and nxt.get("status") == "OK":
                raise AssertionError(f"{variant_id}: устаревший допуск открыл зависимость: {nxt!r}")
            return {"stale": arch, "next": nxt, "ids": ids}
        assert_cli(stand, arch, variant_id=f"{variant_id}-architecture", op="architecture")
        if arch.get("status") != "OK":
            raise AssertionError(f"{variant_id}: architecture CLI: {arch!r}")
        restarted = restart_architecture_stand(stand, request_id=f"{variant_id}-restart")
        opened = stand.next(request_id=f"{variant_id}-open", extra_payload=default_next_payload())
        assert_cli(stand, opened, variant_id=f"{variant_id}-open", op="next")
        if str((opened.get("data") or {}).get("task") or "") != ids.get("dependent"):
            raise AssertionError(f"{variant_id}: зависимость не открыта: {opened!r}")
        again = stand.next(request_id=f"{variant_id}-again", extra_payload=default_next_payload())
        if again.get("status") == "OK" and str((again.get("data") or {}).get("assignment") or "") not in {
            "",
            str((opened.get("data") or {}).get("assignment") or ""),
        }:
            if (again.get("data") or {}).get("task") == ids.get("dependent") and (
                again.get("data") or {}
            ).get("assignment") != (opened.get("data") or {}).get("assignment"):
                raise AssertionError(f"{variant_id}: зависимость выдана повторно: {again!r}")
        return {"ids": ids, "closed": closed, "opened": opened, "restart": restarted}
    finally:
        stand.close()
