"""Помощники TESTS WF-17: close через CLI, архитектурный допуск, stats из журнала."""

from __future__ import annotations

import hashlib
import json
import os
import signal
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from w01_support import WORKFLOW_PY, assert_response_envelope, parse_cli_envelope
from w02_support import STAND_EPIC_DIR, parse_yaml_front_matter, yaml_step
from w03_support import product_content_revision_digest, queue_seq
from w04_support import (
    W04Stand,
    assert_close_blocked,
)
from w05_support import default_next_payload
from w11_support import journal_w11_01_a, journal_w11_01_d
from w15_support import (
    REVISION_DEFAULT,
    W15Stand,
    assert_cli,
    assert_review_pass_effect,
    full_review_summary,
    load_epic_state,
    return_payload_for_finding,
    review_finding,
    run_assigned_selection_evidence,
    selection_id_for_tests_step,
    task_num_from_root,
    task_yaml_status,
)
from w16_support import W16Stand

W17_TASK = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0017-task-_-workflow-effects"
)
ARCH_STATE_REL = ".cursor/workflow-v2-architecture/state.json"
ARCH_PACKAGE_DIR = "media/architecture-review"
CLOSE_TRAILER = "Workflow-Close-Key"
INTERRUPT_MARKER = ".cursor/tmp/w17-post-commit.marker"
REFUSAL_STATUSES = frozenset({"BLOCKED", "DENIED", "INVALID", "FAILED"})
NO_DATA = "нет данных"
STATS_PRIORITY = {"idle": 0, "execution": 1, "review": 2, "test_run": 3, "user_wait": 4}
KIND_CATEGORY = {
    "test": "test_run",
    "review": "review",
    "block": "user_wait",
    "next": "execution",
    "register": "execution",
    "submit": "execution",
    "step-start": "execution",
    "step_start": "execution",
    "step-complete": "execution",
    "step_complete": "execution",
    "launch": "execution",
    "return": "execution",
    "approve": "execution",
    "create": "execution",
    "resume": "idle",
    "close": "execution",
}


def git_run(stand: W04Stand, *args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *args],
        cwd=stand.root,
        capture_output=True,
        text=True,
        check=check,
    )


def git_head(stand: W04Stand) -> str:
    return git_run(stand, "rev-parse", "HEAD").stdout.strip()


def git_rev_list_count(stand: W04Stand, base_head: str) -> int:
    out = git_run(stand, "rev-list", "--count", f"{base_head}..HEAD", check=False).stdout.strip()
    try:
        return int(out or "0")
    except ValueError:
        return 0


def git_commit_parents(stand: W04Stand, commit: str = "HEAD") -> list[str]:
    out = git_run(stand, "rev-parse", f"{commit}^@", check=False).stdout.strip()
    return [p for p in out.split() if p] if out else []


def git_ls_tree_paths(stand: W04Stand, commit: str = "HEAD") -> set[str]:
    out = git_run(stand, "ls-tree", "-r", "--name-only", commit, check=False).stdout
    return {line.strip() for line in out.splitlines() if line.strip()}


def git_log_trailer(stand: W04Stand, commit: str = "HEAD") -> str:
    return git_run(stand, "log", "-1", "--format=%B", commit, check=False).stdout


def git_ls_files_staged(stand: W04Stand) -> set[str]:
    out = git_run(stand, "diff", "--cached", "--name-only", check=False).stdout
    return {line.strip() for line in out.splitlines() if line.strip()}


def assert_no_push_attempt(stand: W04Stand, *, variant_id: str) -> None:
    remotes = git_run(stand, "remote", check=False).stdout.strip()
    if remotes:
        for remote in remotes.splitlines():
            out = git_run(stand, "log", f"refs/remotes/{remote.strip()}", "-1", check=False).stdout
            if out.strip():
                raise AssertionError(f"{variant_id}: обнаружены remote refs после close: {remote!r}")


def add_foreign_git_noise(stand: W04Stand, *, variant_id: str) -> dict[str, str]:
    staged_rel = f".cursor/tmp/{variant_id}-foreign-staged.txt"
    dirty_rel = f".cursor/tmp/{variant_id}-foreign-dirty.txt"
    stand.write_text(staged_rel, "foreign-staged\n")
    stand.write_text(dirty_rel, "foreign-dirty\n")
    git_run(stand, "add", staged_rel)
    before_head = git_head(stand)
    staged = git_ls_files_staged(stand)
    dirty_bytes = stand.read_bytes(dirty_rel)
    return {
        "head": before_head,
        "staged_rel": staged_rel,
        "dirty_rel": dirty_rel,
        "staged_snapshot": json.dumps(sorted(staged)),
        "staged_entry": git_run(stand, "ls-files", "--stage", "--", staged_rel).stdout,
        "dirty_digest": hashlib.sha256(dirty_bytes).hexdigest(),
    }


def assert_foreign_preserved(
    stand: W04Stand,
    snapshot: dict[str, str],
    *,
    variant_id: str,
    base_head: str,
    after_close: bool,
) -> None:
    dirty_path = stand.root / snapshot["dirty_rel"]
    if not dirty_path.is_file():
        raise AssertionError(f"{variant_id}: dirty-файл исчез")
    digest = hashlib.sha256(dirty_path.read_bytes()).hexdigest()
    if digest != snapshot["dirty_digest"]:
        raise AssertionError(f"{variant_id}: содержимое dirty-файла изменилось")

    commits = git_rev_list_count(stand, base_head)
    tree = git_ls_tree_paths(stand)
    staged_rel = snapshot["staged_rel"]
    dirty_rel = snapshot["dirty_rel"]
    if git_run(stand, "ls-files", "--stage", "--", staged_rel).stdout != snapshot["staged_entry"]:
        raise AssertionError(f"{variant_id}: чужая запись индекса изменена")
    if stand.read_bytes(staged_rel) != b"foreign-staged\n":
        raise AssertionError(f"{variant_id}: чужой staged-файл изменён")
    if staged_rel in tree or dirty_rel in tree:
        raise AssertionError(f"{variant_id}: посторонний файл попал в дерево коммита: {tree & {staged_rel, dirty_rel}}")

    if after_close:
        if commits != 1:
            raise AssertionError(f"{variant_id}: ожидался один коммит close, факт {commits}")
        parents = git_commit_parents(stand)
        if parents and parents[0] != base_head:
            raise AssertionError(f"{variant_id}: родитель коммита {parents} != {base_head}")
    else:
        if commits != 0:
            raise AssertionError(f"{variant_id}: до close не должно быть коммита")


def close_payload_for_task(
    stand: W04Stand,
    task: str,
    evidence: dict[str, Any],
    *,
    revision: str | None = None,
    launch: str | None = None,
) -> dict[str, Any]:
    state = load_epic_state(stand)
    adm = (state.get("admissions") or {}).get(task) or {}
    pkg = state.get("activePackage") or {}
    rev = (
        revision
        or evidence.get("revision")
        or pkg.get("revision")
        or adm.get("revision")
        or REVISION_DEFAULT
    )
    lc = launch or pkg.get("launch") or state.get("launch") or "L1"
    return {"task": task, "launch": lc, "revision": rev, "evidence": evidence}


def run_close(
    stand: W04Stand,
    payload: dict[str, Any],
    *,
    task: str,
    request_id: str,
    actor: str = "orchestrator",
) -> dict[str, Any]:
    return stand.run_op(
        "close",
        payload,
        actor=actor,
        task=task,
        request_id=request_id,
        expected_seq=queue_seq(stand),
    )


CLOSE_INTENT_KINDS = frozenset({"close", "close_intent", "git_commit_intent"})
CLOSE_RECEIPT_KINDS = frozenset({"close_receipt", "git_commit_receipt"})
CLOSE_RECEIPT_REASONS = frozenset({"closed", "close_receipt", "committed"})


def _journal_event_blobs(event: dict[str, Any]) -> list[dict[str, Any]]:
    blobs = [event]
    result = event.get("result") if isinstance(event.get("result"), dict) else {}
    blobs.append(result)
    nested = result.get("response") if isinstance(result.get("response"), dict) else {}
    blobs.append(nested)
    data = nested.get("data") if isinstance(nested.get("data"), dict) else {}
    blobs.append(data)
    return [blob for blob in blobs if isinstance(blob, dict)]


def journal_has_close_intent(stand: W04Stand) -> bool:
    for event in load_journal_events_from_stand(stand):
        kind = str(event.get("kind") or "")
        if kind in CLOSE_INTENT_KINDS:
            return True
        for blob in _journal_event_blobs(event):
            if str(blob.get("kind") or "") in CLOSE_INTENT_KINDS:
                return True
            if blob.get("closeKey") or blob.get("close_key"):
                if kind == "close" or str(blob.get("reason") or "") in {"close_intent", "intent"}:
                    return True
    return False


def journal_has_close_receipt(stand: W04Stand) -> bool:
    for event in load_journal_events_from_stand(stand):
        kind = str(event.get("kind") or "")
        if kind in CLOSE_RECEIPT_KINDS:
            return True
        for blob in _journal_event_blobs(event):
            reason = str(blob.get("reason") or "")
            status_yaml = str(blob.get("status") or "")
            if str(blob.get("kind") or "") in CLOSE_RECEIPT_KINDS:
                return True
            if kind == "close" and reason in CLOSE_RECEIPT_REASONS:
                return True
            if kind == "close" and status_yaml == "OK" and reason not in {"close_ready", ""}:
                if blob.get("closeKey") or blob.get("commit") or blob.get("receipt"):
                    return True
    return False


def close_key_from_response_or_journal(stand: W04Stand, response: dict[str, Any]) -> str | None:
    data = response.get("data") or {}
    for key in ("closeKey", "close_key", "workflowCloseKey"):
        if data.get(key):
            return str(data[key])
    events_dir = stand.root / STAND_EPIC_DIR / "media" / "queue" / "events"
    if events_dir.is_dir():
        for path in sorted(events_dir.glob("*.json"), reverse=True):
            try:
                body = json.loads(path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError):
                continue
            blobs = [body]
            result = body.get("result") if isinstance(body.get("result"), dict) else {}
            blobs.append(result)
            nested = result.get("response") if isinstance(result.get("response"), dict) else {}
            blobs.append(nested)
            blobs.append(nested.get("data") if isinstance(nested.get("data"), dict) else {})
            for blob in blobs:
                if not isinstance(blob, dict):
                    continue
                for key in ("closeKey", "close_key", "workflowCloseKey"):
                    if blob.get(key):
                        return str(blob[key])
    body = git_log_trailer(stand)
    for line in body.splitlines():
        if line.startswith(f"{CLOSE_TRAILER}:"):
            return line.split(":", 1)[1].strip()
    return None


def assert_close_contract_effect(
    stand: W04Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    task_root: str,
    base_head: str,
    foreign_snapshot: dict[str, str] | None = None,
    close_key: str | None = None,
) -> None:
    """Целевой контракт 0009: один коммит, done, журнал, без фиктивного close_ready."""
    assert_response_envelope(response)
    commits = git_rev_list_count(stand, base_head)
    status_yaml = task_yaml_status(stand, task_root)
    fake_ready_only = (
        response.get("status") == "OK"
        and response.get("reason") == "close_ready"
        and commits == 0
        and status_yaml != "done"
    )
    if fake_ready_only:
        raise AssertionError(
            f"{variant_id}: фиктивный close_ready без Git-коммита и status done: {response!r}"
        )
    if commits != 1:
        raise AssertionError(f"{variant_id}: ожидался ровно один коммит, факт {commits}")
    if status_yaml != "done":
        raise AssertionError(f"{variant_id}: ожидался status done, факт {status_yaml!r}")
    committed = git_run(stand, "show", f"HEAD:{task_root}").stdout
    if parse_yaml_front_matter(committed).get("status") != "done":
        raise AssertionError(f"{variant_id}: в коммите нет итогового статуса")
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: эффект при неуспешном ответе {response!r}")

    parents = git_commit_parents(stand)
    if parents and parents[0] != base_head:
        raise AssertionError(f"{variant_id}: неверный родитель коммита close")

    resolved_key = close_key or close_key_from_response_or_journal(stand, response)
    if not resolved_key:
        raise AssertionError(f"{variant_id}: ключ закрытия не найден в ответе, журнале или трейлере")
    body = git_log_trailer(stand)
    if f"{CLOSE_TRAILER}: {resolved_key}" not in body:
        raise AssertionError(f"{variant_id}: в коммите нет трейлера {CLOSE_TRAILER}: {resolved_key!r}")

    if not journal_has_close_intent(stand):
        raise AssertionError(f"{variant_id}: журнал не содержит намерение close (kind/result JSON)")
    if not journal_has_close_receipt(stand):
        raise AssertionError(f"{variant_id}: журнал не содержит квитанцию close (kind/result JSON)")

    if foreign_snapshot is not None:
        assert_foreign_preserved(
            stand, foreign_snapshot, variant_id=variant_id, base_head=base_head, after_close=True
        )
    assert_no_push_attempt(stand, variant_id=variant_id)


def assert_close_refusal_preserves_head(
    stand: W04Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    task_root: str,
    head_before: str,
    expect_reason: str | None = None,
) -> None:
    if response.get("status") == "OK" and response.get("reason") == "close_ready":
        raise AssertionError(
            f"{variant_id}: отказ до эффекта ожидался, получен close_ready без блокировки: {response!r}"
        )
    if git_rev_list_count(stand, head_before) != 0:
        raise AssertionError(f"{variant_id}: отказ close не должен создавать коммит")
    if task_yaml_status(stand, task_root) == "done":
        raise AssertionError(f"{variant_id}: отказ close не должен публиковать done")
    if response.get("status") not in REFUSAL_STATUSES:
        raise AssertionError(f"{variant_id}: ожидался отказ {REFUSAL_STATUSES}, получено {response!r}")
    reason = str(response.get("reason") or "")
    if expect_reason and reason != expect_reason:
        raise AssertionError(f"{variant_id}: reason {reason!r} != {expect_reason!r}")
    if not reason:
        raise AssertionError(f"{variant_id}: нет стабильной причины отказа close")


def register_role(stand: W15Stand, task: str, data: dict, *, request_id: str) -> None:
    role = data.get("role") or "executor"
    default_chat = "G-rev" if role == "reviewer" else "C-ex"
    reg = stand.register(
        task=task,
        actor="orchestrator",
        payload={
            "agentId": f"{role}-{request_id}",
            "chatId": data.get("chatId") or default_chat,
            "modelId": data.get("modelId") or ("grok" if role == "reviewer" else "composer-2.5"),
            "role": role,
        },
        request_id=request_id,
    )
    assert_cli(stand, reg, variant_id=request_id, op="register")


def review_pass_from_package(
    stand: W15Stand,
    path: str,
    task: str,
    data: dict,
    *,
    variant_id: str,
    phase: str | None = None,
) -> dict:
    register_role(stand, task, {**data, "role": "reviewer"}, request_id=f"{variant_id}-rreg")
    summary = full_review_summary(task=task, data=data, verdict="PASS", phase=phase or data.get("phase"))
    rel = f".cursor/{variant_id}-pass.json"
    digest = stand.write_review_summary(rel, summary)
    resp = stand.run_op(
        "review",
        {"reportPath": rel, "digest": digest},
        actor="orchestrator",
        request_id=f"{variant_id}-pass",
        expected_seq=queue_seq(stand),
    )
    assert_review_pass_effect(stand, resp, variant_id=variant_id, task_root=path)
    return resp


def review_changes_from_package(
    stand: W15Stand,
    task: str,
    data: dict,
    *,
    variant_id: str,
    finding_id: str,
    phase: str,
) -> dict:
    register_role(stand, task, {**data, "role": "reviewer"}, request_id=f"{variant_id}-rreg")
    summary = full_review_summary(
        task=task,
        data=data,
        verdict="CHANGES_REQUIRED",
        findings=[
            review_finding(
                finding_id=finding_id,
                origin="INITIAL",
                severity="BLOCKER",
                requirement="accepted-test-defect",
                location=f"{variant_id}:0100-tests.md",
            )
        ],
        phase=phase,
    )
    rel = f".cursor/{variant_id}-cr.json"
    digest = stand.write_review_summary(rel, summary)
    resp = stand.run_op(
        "review",
        {"reportPath": rel, "digest": digest},
        actor="orchestrator",
        request_id=f"{variant_id}-cr",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, resp, variant_id=f"{variant_id}-cr", op="review")
    if resp.get("status") != "OK":
        raise AssertionError(f"{variant_id}: CHANGES_REQUIRED не зарегистрирован: {resp!r}")
    open_ids = {
        str(item.get("id"))
        for item in (load_epic_state(stand).get("openFindings") or [])
        if isinstance(item, dict)
    }
    if finding_id not in open_ids:
        raise AssertionError(f"{variant_id}: finding {finding_id!r} не OPEN после review: {open_ids!r}")
    return resp


def _draft_approve_start_tests(stand: W16Stand, variant_id: str) -> tuple[str, str]:
    slug = f"0001-task-_-w17-{variant_id.replace('-', '_')}"[:72]
    path, task = stand.create_draft_task("STRICT", slug=slug, request_id=f"{variant_id}-create")
    appr = stand.senior_approve(path, request_id=f"{variant_id}-appr")
    assert_cli(stand, appr, variant_id=f"{variant_id}-appr", op="approve")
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
    return path, task


def _tests_phase_chain(
    stand: W16Stand, path: str, task: str, *, variant_id: str
) -> tuple[dict[str, Any], str, str]:
    step_tests = path.replace(path.split("/")[-1], "0100-tests.md")
    sel_tests = selection_id_for_tests_step(stand, path)
    rel_t, digest_t, ev_t = run_assigned_selection_evidence(
        stand,
        task_root=path,
        task_num=task,
        selection_id=sel_tests,
        phase="TESTS",
        variant_id=f"{variant_id}-tests",
    )
    stand.run_op(
        "step-complete",
        {"step": "0100", "path": step_tests, "evidence": ev_t},
        actor="executor",
        task=task,
        step="0100",
        request_id=f"{variant_id}-ct",
        expected_seq=queue_seq(stand),
    )
    stand.run_op(
        "submit",
        {"resultPath": rel_t, "digest": digest_t, "eventsPath": ev_t.get("eventsPath")},
        actor="orchestrator",
        request_id=f"{variant_id}-sub-t",
        expected_seq=queue_seq(stand),
    )
    return ev_t, rel_t, digest_t


def drive_strict_upto_tests_review_pass(
    stand: W16Stand, *, variant_id: str
) -> tuple[str, str, dict[str, Any]]:
    path, task = _draft_approve_start_tests(stand, variant_id)
    ev_t, rel_t, _digest_t = _tests_phase_chain(stand, path, task, variant_id=variant_id)
    rn = stand.next(request_id=f"{variant_id}-rn-t", extra_payload=default_next_payload())
    assert_cli(stand, rn, variant_id=f"{variant_id}-rn-t", op="next")
    review_pass_from_package(
        stand, path, task, rn.get("data") or {}, variant_id=f"{variant_id}-rv-t", phase="TESTS"
    )
    evidence = {"tests": ev_t, "resultsPaths": [rel_t]}
    return path, task, evidence


def _complete_implementation_pass(
    stand: W16Stand, path: str, task: str, evidence: dict[str, Any], *, variant_id: str
) -> tuple[str, str, dict[str, Any]]:
    ev_t = evidence["tests"]
    rel_t = evidence["resultsPaths"][0]
    impl = stand.next(request_id=f"{variant_id}-impl", extra_payload=default_next_payload())
    assert_cli(stand, impl, variant_id=f"{variant_id}-impl", op="next")
    impl_data = impl.get("data") or {}
    register_role(stand, task, impl_data, request_id=f"{variant_id}-impl-reg")
    core = path.replace(path.split("/")[-1], "0200-core.md")
    stand.run_op(
        "step-start",
        {"step": "0200", "path": core},
        actor="executor",
        task=task,
        step="0200",
        request_id=f"{variant_id}-start-i",
        expected_seq=queue_seq(stand),
    )
    rel_i, digest_i, ev_i = run_assigned_selection_evidence(
        stand,
        task_root=path,
        task_num=task,
        selection_id="SEL-W90-02",
        phase="IMPLEMENTATION",
        variant_id=f"{variant_id}-impl",
    )
    stand.run_op(
        "step-complete",
        {"step": "0200", "path": core, "evidence": ev_i},
        actor="executor",
        task=task,
        step="0200",
        request_id=f"{variant_id}-ci",
        expected_seq=queue_seq(stand),
    )
    stand.run_op(
        "submit",
        {"resultPath": rel_i, "digest": digest_i, "eventsPath": ev_i.get("eventsPath")},
        actor="orchestrator",
        request_id=f"{variant_id}-sub-i",
        expected_seq=queue_seq(stand),
    )
    ri = stand.next(request_id=f"{variant_id}-rn-i", extra_payload=default_next_payload())
    assert_cli(stand, ri, variant_id=f"{variant_id}-rn-i", op="next")
    review_pass_from_package(
        stand, path, task, ri.get("data") or {}, variant_id=f"{variant_id}-rv-i", phase="IMPLEMENTATION"
    )
    adm = (load_epic_state(stand).get("admissions") or {}).get(task) or {}
    if not adm.get("testsReviewPass") or not adm.get("implementationReviewPass"):
        raise AssertionError(f"{variant_id}: нет двух PASS в admissions после CLI: {adm!r}")
    evidence_close = {
        "tests": ev_t,
        "implementation": ev_i,
        "resultsPaths": [rel_t, rel_i],
        "revision": str(impl_data.get("revision") or ""),
    }
    return path, task, evidence_close


def drive_strict_two_pass_real_impl(
    stand: W16Stand,
    *,
    variant_id: str,
) -> tuple[str, str, dict[str, Any]]:
    path, task, evidence = drive_strict_upto_tests_review_pass(stand, variant_id=variant_id)
    return _complete_implementation_pass(stand, path, task, evidence, variant_id=variant_id)


def drive_strict_two_pass_on_existing(
    stand: W16Stand, path: str, task: str, *, variant_id: str
) -> tuple[str, str, dict[str, Any]]:
    """Публичная цепочка до двух PASS на уже существующей STRICT-задаче."""
    status = task_yaml_status(stand, path)
    if status in {"planned", "draft"}:
        appr = stand.senior_approve(path, request_id=f"{variant_id}-appr")
        assert_cli(stand, appr, variant_id=f"{variant_id}-appr", op="approve")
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
    rn = stand.next(request_id=f"{variant_id}-rn-t", extra_payload=default_next_payload())
    assert_cli(stand, rn, variant_id=f"{variant_id}-rn-t", op="next")
    review_pass_from_package(
        stand, path, task, rn.get("data") or {}, variant_id=f"{variant_id}-rv-t", phase="TESTS"
    )
    return _complete_implementation_pass(
        stand, path, task, {"tests": ev_t, "resultsPaths": [rel_t]}, variant_id=variant_id
    )


def attach_native_boundary_before_approve(stand: W16Stand, path: str) -> str:
    """Добавить штатный 0300 в draft до approve, без записи после двух PASS."""
    task_dir = str(Path(path).parent)
    boundary = f"{task_dir}/0300-boundary.md"
    parent_name = Path(path).name
    stand.write_text(
        boundary,
        yaml_step()
        .replace("TESTS", "Boundary")
        .replace("0100", "0300")
        .replace("./0000-sample.md", f"./{parent_name}"),
    )
    body = stand.read_text(path)
    if "0300-boundary.md" not in body:
        stand.write_text(path, body.rstrip() + "\n- [ ] [0300. Boundary](./0300-boundary.md)\n")
    plan_path = f"{task_dir}/plan.json"
    if (stand.root / plan_path).is_file():
        plan = json.loads(stand.read_text(plan_path))
        steps = list(plan.get("steps") or [])
        if not any(str(item.get("file")) == "0300-boundary.md" for item in steps if isinstance(item, dict)):
            steps.append(
                {
                    "file": "0300-boundary.md",
                    "after": ["0200-core.md"],
                    "criteria": [],
                    "selections": [],
                }
            )
            plan["steps"] = steps
            stand.write_text(plan_path, json.dumps(plan, ensure_ascii=False, indent=2) + "\n")
    return boundary


def drive_strict_two_pass_with_open_step(
    stand: W16Stand, *, variant_id: str
) -> tuple[str, str, dict[str, Any]]:
    """Два PASS при штатном незавершённом 0300, созданном до approve."""
    slug = f"0001-task-_-w17-{variant_id.replace('-', '_')}"[:72]
    path, task = stand.create_draft_task("STRICT", slug=slug, request_id=f"{variant_id}-create")
    boundary = attach_native_boundary_before_approve(stand, path)
    appr = stand.senior_approve(path, request_id=f"{variant_id}-appr")
    assert_cli(stand, appr, variant_id=f"{variant_id}-appr", op="approve")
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
    rn = stand.next(request_id=f"{variant_id}-rn-t", extra_payload=default_next_payload())
    assert_cli(stand, rn, variant_id=f"{variant_id}-rn-t", op="next")
    review_pass_from_package(
        stand, path, task, rn.get("data") or {}, variant_id=f"{variant_id}-rv-t", phase="TESTS"
    )
    path, task, evidence = _complete_implementation_pass(
        stand, path, task, {"tests": ev_t, "resultsPaths": [rel_t]}, variant_id=variant_id
    )
    step_status = parse_yaml_front_matter(stand.read_text(boundary)).get("status", "")
    if step_status == "done":
        raise AssertionError(f"{variant_id}: штатный 0300 уже done до close")
    return path, task, evidence


def drive_strict_two_pass_then_revoke_tests_review(
    stand: W16Stand, *, variant_id: str
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    path, task, evidence = drive_strict_upto_tests_review_pass(stand, variant_id=variant_id)
    impl = stand.next(request_id=f"{variant_id}-impl", extra_payload=default_next_payload())
    assert_cli(stand, impl, variant_id=f"{variant_id}-impl", op="next")
    impl_data = impl.get("data") or {}
    register_role(stand, task, impl_data, request_id=f"{variant_id}-impl-reg")
    core = path.replace(path.split("/")[-1], "0200-core.md")
    stand.run_op(
        "step-start",
        {"step": "0200", "path": core},
        actor="executor",
        task=task,
        step="0200",
        request_id=f"{variant_id}-start-i",
        expected_seq=queue_seq(stand),
    )
    rel_i, digest_i, ev_i = run_assigned_selection_evidence(
        stand,
        task_root=path,
        task_num=task,
        selection_id="SEL-W90-02",
        phase="IMPLEMENTATION",
        variant_id=f"{variant_id}-impl",
    )
    stand.run_op(
        "step-complete",
        {"step": "0200", "path": core, "evidence": ev_i},
        actor="executor",
        task=task,
        step="0200",
        request_id=f"{variant_id}-ci",
        expected_seq=queue_seq(stand),
    )
    stand.run_op(
        "submit",
        {"resultPath": rel_i, "digest": digest_i, "eventsPath": ev_i.get("eventsPath")},
        actor="orchestrator",
        request_id=f"{variant_id}-sub-i",
        expected_seq=queue_seq(stand),
    )
    ri = stand.next(request_id=f"{variant_id}-rn-i", extra_payload=default_next_payload())
    assert_cli(stand, ri, variant_id=f"{variant_id}-rn-i", op="next")
    ri_data = ri.get("data") or {}
    finding_id = f"F-{variant_id}-revoke-tests"
    review_changes_from_package(
        stand,
        task,
        ri_data,
        variant_id=f"{variant_id}-cr",
        finding_id=finding_id,
        phase="IMPLEMENTATION",
    )
    assignment = str(ri_data.get("assignment") or "")
    revision = str(ri_data.get("revision") or evidence.get("revision") or "")
    binding = load_epic_state(stand).get("configBinding")
    if isinstance(binding, dict) and binding.get("digest"):
        revision = str(binding.get("digest"))
    ret = stand.run_op(
        "return",
        return_payload_for_finding(
            finding_id=finding_id,
            assignment=assignment,
            revision=revision,
            affected=[task],
        ),
        request_id=f"{variant_id}-return-tests",
        expected_seq=queue_seq(stand),
    )
    assert_cli(stand, ret, variant_id=f"{variant_id}-return-tests", op="return")
    if ret.get("status") != "OK" or ret.get("reason") != "returned":
        raise AssertionError(f"{variant_id}: return не принят: {ret!r}")
    adm_after = (load_epic_state(stand).get("admissions") or {}).get(task) or {}
    if adm_after.get("testsReviewPass"):
        raise AssertionError(f"{variant_id}: return не снял testsReviewPass: {adm_after!r}")
    evidence_close = {
        "tests": evidence["tests"],
        "implementation": ev_i,
        "resultsPaths": [evidence["resultsPaths"][0], rel_i],
        "revision": str(impl_data.get("revision") or ""),
    }
    return path, task, evidence_close, ret


def install_stand_post_commit_interrupt(stand: W04Stand) -> Path:
    git_dir = stand.root / ".git"
    if not git_dir.is_dir():
        raise AssertionError("временный Git стенда отсутствует")
    hooks = git_dir / "hooks"
    hooks.mkdir(parents=True, exist_ok=True)
    # Git commit-tree + update-ref не вызывает post-commit. Остановить CLI
    # после публикации ссылки, пока Git ещё не вернул управление родителю.
    hook = hooks / "reference-transaction"
    hook.write_text(
        "#!/bin/sh\n"
        '[ "$1" = committed ] || exit 0\n'
        "ROOT=$(git rev-parse --show-toplevel)\n"
        "mkdir -p \"$ROOT/.cursor/tmp\"\n"
        "git rev-parse HEAD > \"$ROOT/.cursor/tmp/w17-post-commit.marker\"\n"
        "sleep 0.3\n",
        encoding="utf-8",
    )
    hook.chmod(0o755)
    return hook


def interrupt_close_after_commit(
    stand: W16Stand,
    payload: dict[str, Any],
    *,
    task: str,
    request_id: str,
    base_head: str,
    task_root: str,
    timeout_s: float = 20.0,
) -> dict[str, Any]:
    """Обрыв CLI close после коммита до квитанции во временном Git стенда."""
    install_stand_post_commit_interrupt(stand)
    request: dict[str, Any] = {
        "schema": 1,
        "epic": "9001",
        "actor": "orchestrator",
        "requestId": request_id,
        "expectedSeq": queue_seq(stand),
        "payload": payload,
        "task": task,
    }
    req_rel = ".cursor/w17-interrupt-close.json"
    stand.write_text(req_rel, json.dumps(request, ensure_ascii=False))
    proc = subprocess.Popen(
        [sys.executable, "-B", str(WORKFLOW_PY), "close", "--request", req_rel],
        cwd=stand.root,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    marker = stand.root / INTERRUPT_MARKER
    killed = False
    deadline = time.time() + timeout_s
    try:
        while time.time() < deadline:
            if marker.is_file() and git_rev_list_count(stand, base_head) == 1:
                if proc.poll() is None:
                    try:
                        os.kill(proc.pid, signal.SIGKILL)
                    except OSError:
                        proc.kill()
                    killed = True
                break
            if proc.poll() is not None:
                break
            time.sleep(0.001)
        stdout, stderr = proc.communicate(timeout=5)
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.communicate(timeout=5)
    parsed = parse_cli_envelope(stdout or "")
    receipt_at_kill = journal_has_close_receipt(stand)
    done_at_kill = task_yaml_status(stand, task_root) == "done"
    return {
        "killed": killed,
        "returncode": proc.returncode,
        "stdout": stdout,
        "stderr": stderr,
        "response": parsed,
        "commits": git_rev_list_count(stand, base_head),
        "marker": marker.is_file(),
        "receipt": receipt_at_kill,
        "done": done_at_kill,
    }


def assert_interrupt_before_receipt(
    stand: W16Stand,
    crash: dict[str, Any],
    *,
    variant_id: str,
    task_root: str,
    base_head: str,
) -> None:
    commits = git_rev_list_count(stand, base_head)
    if commits == 0:
        resp = crash.get("response") or {}
        if resp.get("reason") == "close_ready" or (
            crash.get("returncode") == 0 and not crash.get("killed")
        ):
            raise AssertionError(
                f"{variant_id}: RED — close завершился без коммита, обрыв после Git не достигнут: {crash!r}"
            )
        raise AssertionError(f"{variant_id}: RED — close не создал коммит до квитанции: {crash!r}")
    if commits != 1:
        raise AssertionError(f"{variant_id}: после обрыва ожидался один коммит, факт {commits}")
    if not crash.get("killed"):
        raise AssertionError(f"{variant_id}: CLI не был оборван после коммита: {crash!r}")
    if crash.get("receipt") or journal_has_close_receipt(stand):
        raise AssertionError(f"{variant_id}: квитанция опубликована до resume: {crash!r}")
    if crash.get("done") or task_yaml_status(stand, task_root) == "done":
        raise AssertionError(f"{variant_id}: done опубликован до resume")


def assert_architecture_op_contract(response: dict[str, Any], *, variant_id: str) -> None:
    if response.get("reason") == "unknown_command":
        raise AssertionError(
            f"{variant_id}: RED — architecture отсутствует в CLI: {response!r}"
        )
    assert_response_envelope(response)


def assert_package_signal(response: dict[str, Any], package: dict[str, Any] | None) -> None:
    """10.3 задаёт WAIT с exit 0. ARCHITECTURE_REQUIRED — действие 10.4."""
    assert_response_envelope(response)
    if (response["status"], response["action"], response["reason"]) != (
        "WAIT", "ARCHITECTURE_REQUIRED", "module_acceptance_pending"
    ):
        raise AssertionError(f"нет запроса архитектурной приёмки: {response!r}")
    if not package or not package.get("packageDigest") or package["packageDigest"] != response["data"].get("packageDigest"):
        raise AssertionError("нет пакета с объявленной версией")
    if response["data"].get("assignment") or response["data"].get("task"):
        raise AssertionError("запрос приёмки не должен выдавать назначение")


def assert_next_never_opens_dependent_before_gate(
    response: dict[str, Any],
    *,
    variant_id: str,
    dependent_task: str,
) -> None:
    if response.get("status") not in ("WAIT", "BLOCKED", "OK"):
        raise AssertionError(f"{variant_id}: не получен результат next: {response!r}")
    data = response.get("data") or {}
    task_got = str(data.get("task") or "")
    if task_got == dependent_task and response.get("status") == "OK":
        raise AssertionError(
            f"{variant_id}: RED — зависимая задача {dependent_task} выдана до архитектурного допуска: {response!r}"
        )


def assert_architecture_gate_after_module_m(
    stand: W04Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    dependent_task: str,
    independent_task: str,
) -> None:
    """После последней задачи M требовать пакет и закрытую A; B допустима."""
    assert_response_envelope(response)
    assert_next_never_opens_dependent_before_gate(
        response, variant_id=variant_id, dependent_task=dependent_task
    )
    assert_package_signal(response, load_architecture_package(stand))


def module_m_task_root(ids: dict[str, str]) -> str:
    root = ids.get("mRoot")
    if root:
        return root
    raise AssertionError(f"нет корня модуля M в ids: {ids!r}")


def _sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def architecture_implementation_revision(stand: W04Stand, rel_paths: list[str]) -> str:
    """Тот же вид digest, что implementation_revision_digest: пары путь:sha256."""
    pairs: list[str] = []
    for rel in sorted(rel_paths):
        path = stand.root / rel
        if not path.is_file():
            raise AssertionError(f"нет файла реализации {rel}")
        pairs.append(f"{rel}:{_sha256_file(path)}")
    return hashlib.sha256("\n".join(pairs).encode("utf-8")).hexdigest()


def load_architecture_package(stand: W04Stand) -> dict[str, Any] | None:
    roots = [
        stand.root / STAND_EPIC_DIR / ARCH_PACKAGE_DIR,
        stand.root / ARCH_PACKAGE_DIR,
    ]
    packages: list[Path] = []
    for root in roots:
        if root.is_dir():
            packages.extend(sorted(root.glob("*/package.json")))
    if not packages:
        return None
    try:
        body = json.loads(packages[-1].read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    return body if isinstance(body, dict) else None


def module_m_revision_parts(stand: W04Stand, m_root: str) -> dict[str, str]:
    """Версия, которую проверяет architecture: контракт, вход, реализация, пакет."""
    task_dir = str(Path(m_root).parent)
    contract_rel = m_root
    input_rel = f"{task_dir}/0100-tests.md"
    impl_rel = f"{task_dir}/0200-core.md"
    for label, rel in (("contract", contract_rel), ("input", input_rel), ("implementation", impl_rel)):
        if not (stand.root / rel).is_file():
            raise AssertionError(f"нет файла {label} модуля M: {rel}")
    contract_digest = _sha256_file(stand.root / contract_rel)
    input_digest = _sha256_file(stand.root / input_rel)
    impl_rev = architecture_implementation_revision(stand, [impl_rel])
    out = {
        "contract": contract_rel,
        "input": input_rel,
        "implementation": impl_rel,
        "contractDigest": contract_digest,
        "inputDigest": input_digest,
        "implementationRevision": impl_rev,
        "independentImplementationRevision": impl_rev,
        "revision": f"M-v1+{impl_rev[:12]}",
        "packageDigest": "",
        "packageRevision": "",
        "contractVersion": "M-v1",
    }
    pkg = load_architecture_package(stand)
    if pkg:
        pkg_contract = pkg.get("contractDigest")
        pkg_impl = pkg.get("implementationRevision")
        pkg_digest = pkg.get("packageDigest")
        pkg_version = pkg.get("contractVersion")
        if isinstance(pkg_contract, str) and pkg_contract != contract_digest:
            raise AssertionError(
                f"digest контракта пакета {pkg_contract!r} != файл M {contract_digest!r}"
            )
        if isinstance(pkg_digest, str) and pkg_digest:
            out["packageDigest"] = pkg_digest
        if isinstance(pkg_version, str) and pkg_version:
            out["contractVersion"] = pkg_version
        if isinstance(pkg_impl, str) and pkg_impl:
            out["implementationRevision"] = pkg_impl
            out["packageRevision"] = f"{out['contractVersion']}+{pkg_impl[:12]}"
            out["revision"] = out["packageRevision"]
        elif isinstance(pkg_digest, str) and pkg_digest:
            out["revision"] = pkg_digest
    return out


def module_m_revision_digest(stand: W04Stand, m_root: str) -> str:
    """Revision для CLI architecture: пакет, иначе контракт/вход/реализация."""
    return module_m_revision_parts(stand, m_root)["revision"]


def close_module_m_after_two_pass(
    stand: W16Stand,
    task_root: str,
    task_num: str,
    evidence: dict[str, Any],
    *,
    variant_id: str,
) -> dict[str, Any]:
    """Публичный close M после двух PASS. Ошибка close не глотается."""
    head = git_head(stand)
    close = run_close(
        stand,
        close_payload_for_task(stand, task_num, evidence),
        task=task_num,
        request_id=f"{variant_id}-m-close",
    )
    assert_close_contract_effect(
        stand,
        close,
        variant_id=f"{variant_id}-module-m",
        task_root=task_root,
        base_head=head,
        foreign_snapshot=None,
        close_key=close_key_from_response_or_journal(stand, close),
    )
    if task_yaml_status(stand, task_root) != "done":
        raise AssertionError(f"{variant_id}: close M не опубликовал done")
    if git_rev_list_count(stand, head) != 1:
        raise AssertionError(f"{variant_id}: close M не создал ровно один коммит")
    return {
        "path": task_root,
        "task": task_num,
        "evidence": evidence,
        "close": close,
        "done": True,
        "head": head,
    }


def drive_strict_close_existing_task(
    stand: W16Stand,
    task_root: str,
    task_num: str,
    *,
    variant_id: str,
) -> dict[str, Any]:
    """Закрыть M публичным CLI. Ошибка close не глотается."""
    path, task, evidence = drive_strict_two_pass_on_existing(
        stand, task_root, task_num, variant_id=variant_id
    )
    return close_module_m_after_two_pass(
        stand, path, task, evidence, variant_id=variant_id
    )


def create_architecture_draft(
    stand: W16Stand, *, slug: str, module: str, request_id: str
) -> tuple[str, str]:
    resp = stand.run_op(
        "create",
        {
            "author": "author",
            "kind": "task",
            "slug": slug,
            "parent": f"{STAND_EPIC_DIR}/0000-stand.md",
            "template": "task",
            "fields": {"workflow": "STRICT", "module": module},
        },
        actor="author",
        epic=None,
        request_id=request_id,
        expected_seq=0,
    )
    assert_cli(stand, resp, variant_id=request_id, op="create")
    if resp.get("status") != "OK":
        raise AssertionError(f"{request_id}: create не создал draft: {resp!r}")
    paths = (resp.get("data") or {}).get("paths") or []
    roots = [p for p in paths if "/0000-" in str(p)]
    if not roots:
        raise AssertionError(f"{request_id}: create без корня задачи: {resp!r}")
    path = str(roots[0])
    return path, task_num_from_root(path)


def materialize_architecture_task_files(stand: W16Stand) -> dict[str, str]:
    """M/A/B через публичный create; predecessor A пишется в draft до approve."""
    stand.materialize_epic_queue_shell()
    m_root, m_num = create_architecture_draft(
        stand, slug="0001-task-_-module-m-close", module="mod-M", request_id="w17-arch-create-m"
    )
    a_root, a_num = create_architecture_draft(
        stand, slug="0001-task-_-depends-m", module="mod-A", request_id="w17-arch-create-a"
    )
    b_root, b_num = create_architecture_draft(
        stand, slug="0001-task-_-independent", module="other-N", request_id="w17-arch-create-b"
    )
    a_body = stand.read_text(a_root)
    pred = f"predecessor: ../{Path(m_root).parent.name}/{Path(m_root).name}"
    if "predecessor:" not in a_body:
        if "parent:" in a_body:
            a_body = a_body.replace("parent:", f"{pred}\nparent:", 1)
        else:
            a_body = a_body.replace("---\n\n", f"{pred}\n---\n\n", 1)
        stand.write_text(a_root, a_body)
    a_module = parse_yaml_front_matter(stand.read_text(a_root)).get("module")
    b_module = parse_yaml_front_matter(stand.read_text(b_root)).get("module")
    m_module = parse_yaml_front_matter(stand.read_text(m_root)).get("module")
    if m_module != "mod-M":
        raise AssertionError(f"M должна принадлежать mod-M, факт {m_module!r}")
    if a_module == "mod-M":
        raise AssertionError("A создана внутри модуля M; зависимость от M требует отдельный модуль")
    if b_module in {"mod-M", a_module}:
        raise AssertionError(f"B должна быть независимой, факт module={b_module!r}")
    for root, req in ((m_root, "w17-arch-appr-m"), (a_root, "w17-arch-appr-a"), (b_root, "w17-arch-appr-b")):
        appr = stand.senior_approve(root, request_id=req)
        assert_cli(stand, appr, variant_id=req, op="approve")
        if appr.get("status") != "OK":
            raise AssertionError(f"{req}: approve не принят: {appr!r}")
    return {
        "m": m_num,
        "dependent": a_num,
        "independent": b_num,
        "mRoot": m_root,
        "aRoot": a_root,
        "bRoot": b_root,
    }


def write_fake_architecture_runtime(stand: W04Stand, *, approved: bool = True) -> None:
    payload = {
        "schema": 1,
        "module": "mod-M",
        "decisions": [
            {
                "verdict": "APPROVED" if approved else "BLOCKED",
                "implementationRevision": "f" * 64,
                "packageDigest": "a" * 64,
            }
        ],
    }
    stand.write_text(ARCH_STATE_REL, json.dumps(payload, indent=2, sort_keys=True) + "\n")


def write_architecture_decision(
    stand: W04Stand,
    *,
    rel: str,
    module: str,
    revision: str,
    verdict: str,
    parts: dict[str, str] | None = None,
) -> str:
    body: dict[str, Any] = {
        "schema": 1,
        "verdict": verdict,
        "module": module,
        "revision": revision,
    }
    if parts:
        for key in (
            "contractDigest",
            "implementationRevision",
            "packageDigest",
            "contractVersion",
            "inputDigest",
        ):
            if parts.get(key):
                body[key] = parts[key]
    stand.write_text(rel, json.dumps(body, indent=2, sort_keys=True) + "\n")
    return rel


def run_architecture_cli(
    stand: W04Stand,
    payload: dict[str, Any],
    *,
    request_id: str,
    actor: str = "senior",
    epic: str = "9001",
) -> dict[str, Any]:
    return stand.run_op(
        "architecture",
        payload,
        actor=actor,
        epic=epic,
        request_id=request_id,
        expected_seq=queue_seq(stand),
    )


def journal_architecture_decision(stand: W04Stand) -> dict[str, Any] | None:
    for event in reversed(load_journal_events_from_stand(stand)):
        kind = str(event.get("kind") or "")
        if kind in {"architecture", "architecture_decision"}:
            result = event.get("result") if isinstance(event.get("result"), dict) else {}
            return result or event
        blob = json.dumps(event, ensure_ascii=False)
        if "APPROVED" in blob and "architecture" in blob:
            return event
    return None


def restart_architecture_stand(stand: W16Stand, *, request_id: str) -> dict[str, Any]:
    """Рестарт стенда: новый CLI resume из того же Git-корня, затем чтение журнала."""
    resume = stand.resume_queue(request_id=request_id)
    decision = journal_architecture_decision_after_restart(stand)
    return {"resume": resume, "decision": decision}


def journal_architecture_decision_after_restart(stand: W04Stand) -> dict[str, Any] | None:
    """Новое чтение журнала отдельным процессом после рестарта стенда."""
    events_dir = stand.root / STAND_EPIC_DIR / "media" / "queue" / "events"
    proc = subprocess.run(
        [
            sys.executable,
            "-B",
            "-c",
            (
                "import json,sys\n"
                "from pathlib import Path\n"
                "root=Path(sys.argv[1])\n"
                "found=None\n"
                "if root.is_dir():\n"
                "    for path in sorted(root.glob('*.json')):\n"
                "        try:\n"
                "            body=json.loads(path.read_text(encoding='utf-8'))\n"
                "        except Exception:\n"
                "            continue\n"
                "        kind=str(body.get('kind') or '')\n"
                "        blob=json.dumps(body, ensure_ascii=False)\n"
                "        if kind in {'architecture','architecture_decision'} or "
                "('APPROVED' in blob and 'architecture' in blob):\n"
                "            result=body.get('result') if isinstance(body.get('result'), dict) else {}\n"
                "            found=result or body\n"
                "print(json.dumps(found, ensure_ascii=False, sort_keys=True))\n"
            ),
            str(events_dir),
        ],
        check=False,
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0:
        raise AssertionError(f"рестарт чтения журнала не удался: {proc.stderr}")
    raw = (proc.stdout or "").strip()
    if not raw or raw == "null":
        return None
    parsed = json.loads(raw)
    return parsed if isinstance(parsed, dict) else None


def run_stats_contract_cli(
    stand: W04Stand,
    payload: dict[str, Any],
    *,
    request_id: str,
    actor: str = "orchestrator",
) -> dict[str, Any]:
    return stand.run_op(
        "stats",
        payload,
        actor=actor,
        request_id=request_id,
        expected_seq=None,
    )


def journal_bytes_snapshot(stand: W04Stand) -> bytes:
    events_dir = stand.root / STAND_EPIC_DIR / "media" / "queue" / "events"
    chunks: list[bytes] = []
    if events_dir.is_dir():
        for path in sorted(events_dir.glob("*.json")):
            chunks.append(path.read_bytes())
    state = stand.root / STAND_EPIC_DIR / "media" / "queue" / "state.json"
    if state.is_file():
        chunks.append(state.read_bytes())
    return b"\n".join(chunks)


def worktree_bytes_snapshot(stand: W04Stand, rels: list[str]) -> dict[str, str]:
    out: dict[str, str] = {}
    for rel in rels:
        path = stand.root / rel
        if path.is_file():
            out[rel] = hashlib.sha256(path.read_bytes()).hexdigest()
    return out


def journal_max_seq(stand: W04Stand) -> int:
    events = load_journal_events_from_stand(stand)
    if not events:
        return 0
    return int(events[-1].get("seq") or 0)


def last_journal_request_id(stand: W04Stand) -> str:
    events = load_journal_events_from_stand(stand)
    for event in reversed(events):
        rid = event.get("requestId")
        if isinstance(rid, str) and rid:
            return rid
    raise AssertionError("в журнале стенда нет requestId")


def last_journal_event_of_kind(stand: W04Stand, kind: str) -> dict[str, Any]:
    for event in reversed(load_journal_events_from_stand(stand)):
        if str(event.get("kind") or "") == kind and isinstance(event.get("requestId"), str):
            return event
    raise AssertionError(f"в журнале стенда нет события kind={kind}")


def journal_event_canonical_digest(body: dict[str, Any]) -> str:
    payload = {k: v for k, v in body.items() if k != "digest"}
    text = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def load_journal_events_from_stand(stand: W04Stand) -> list[dict[str, Any]]:
    events_dir = stand.root / STAND_EPIC_DIR / "media" / "queue" / "events"
    out: list[dict[str, Any]] = []
    if not events_dir.is_dir():
        return out
    for path in sorted(events_dir.glob("*.json")):
        try:
            body = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if isinstance(body.get("events"), list):
            out.extend(body["events"])
        elif body.get("kind"):
            out.append(body)
    out.sort(key=lambda ev: int(ev.get("seq") or 0))
    return out


def assert_journal_chain_valid(stand: W04Stand, *, variant_id: str) -> None:
    events = load_journal_events_from_stand(stand)
    prev_seq: int | None = None
    for ev in events:
        seq = ev.get("seq")
        if type(seq) is not int or seq < 1:
            raise AssertionError(f"{variant_id}: journal_chain seq {seq!r}")
        if prev_seq is not None and seq != prev_seq + 1:
            raise AssertionError(f"{variant_id}: journal_chain {prev_seq} -> {seq}")
        prev = ev.get("prevSeq")
        if seq == 1:
            if prev not in (None, 0):
                raise AssertionError(f"{variant_id}: journal_chain prevSeq первого события {prev!r}")
        elif prev != seq - 1:
            raise AssertionError(f"{variant_id}: journal_chain prevSeq {prev!r} != {seq - 1}")
        digest = ev.get("digest")
        if digest is not None and digest != journal_event_canonical_digest(ev):
            raise AssertionError(f"{variant_id}: journal_digest seq {seq}")
        prev_seq = seq


def _parse_ts(value: str) -> datetime:
    if value.endswith("Z"):
        value = value[:-1] + "+00:00"
    return datetime.fromisoformat(value).astimezone(timezone.utc)


def _ms_between(start: datetime, end: datetime) -> int:
    return max(0, int((end - start).total_seconds() * 1000))


def _registered_event_key(ev: dict[str, Any]) -> str | None:
    for key in ("eventId", "requestId"):
        value = ev.get(key)
        if isinstance(value, str) and value:
            return f"{key}:{value}"
    seq = ev.get("seq")
    kind = ev.get("kind")
    if isinstance(seq, int) and kind:
        return f"seq:{seq}:{kind}"
    return None


def independent_stats_from_journal_events(
    events: list[dict[str, Any]],
    *,
    scope: dict[str, Any],
    seq: int | None,
) -> dict[str, Any]:
    """Независимый эталон по уникальным зарегистрированным событиям и явным интервалам."""
    filtered: list[dict[str, Any]] = []
    for ev in events:
        if not isinstance(ev, dict):
            continue
        ev_seq = ev.get("seq")
        if seq is not None and isinstance(ev_seq, int) and ev_seq > seq:
            continue
        filtered.append(ev)

    seen_ids: set[str] = set()
    unique: list[dict[str, Any]] = []
    repeats = 0
    for ev in filtered:
        rid = _registered_event_key(ev)
        if rid:
            if rid in seen_ids:
                repeats += 1
                continue
            seen_ids.add(rid)
        unique.append(ev)

    unknown: list[dict[str, Any]] = []
    intervals: list[tuple[datetime, datetime, str, bool]] = []
    test_run_repeats = 0
    for ev in unique:
        if ev.get("kind") != "interval":
            continue
        cat = str(ev.get("category") or "")
        start_raw = ev.get("start")
        if cat not in STATS_PRIORITY or not isinstance(start_raw, str):
            continue
        start = _parse_ts(start_raw)
        end_raw = ev.get("end")
        repeat = bool(ev.get("repeat"))
        if end_raw is None:
            unknown.append(
                {
                    "eventId": ev.get("eventId") or ev.get("requestId"),
                    "category": cat,
                    "start": start_raw,
                    "durationMs": None,
                    "unknown": True,
                }
            )
            continue
        if not isinstance(end_raw, str):
            continue
        end = _parse_ts(end_raw)
        if end <= start:
            continue
        if repeat:
            if cat == "test_run":
                test_run_repeats += 1
            continue
        intervals.append((start, end, cat, False))

    totals = {cat: 0 for cat in STATS_PRIORITY}
    if intervals:
        points = sorted({p for start, end, _c, _r in intervals for p in (start, end)})
        for i in range(len(points) - 1):
            seg_start, seg_end = points[i], points[i + 1]
            if seg_end <= seg_start:
                continue
            winner = None
            win_pri = -1
            for start, end, cat, _rep in intervals:
                if start <= seg_start and end >= seg_end:
                    pri = STATS_PRIORITY.get(cat, -1)
                    if pri > win_pri:
                        win_pri = pri
                        winner = cat
            if winner:
                totals[winner] += _ms_between(seg_start, seg_end)

    tokens_in = None
    tokens_out = None
    words = None
    saw_tokens_in = False
    saw_tokens_out = False
    for ev in unique:
        if "tokensIn" in ev:
            saw_tokens_in = True
            tokens_in = ev.get("tokensIn") if tokens_in is None else tokens_in
        if "tokensOut" in ev:
            saw_tokens_out = True
            tokens_out = ev.get("tokensOut") if tokens_out is None else tokens_out
        if ev.get("assignmentWords") is not None:
            words = int(ev["assignmentWords"]) if words is None else words + int(ev["assignmentWords"])
    if not saw_tokens_in:
        tokens_in = None
    if not saw_tokens_out:
        tokens_out = None

    duration_ms = {cat: totals.get(cat, 0) for cat in sorted(STATS_PRIORITY)}
    return {
        "schema": 1,
        "scope": dict(scope),
        "seq": seq,
        "eventCount": len(unique),
        "repeatRequestIds": repeats,
        "durationsMs": duration_ms,
        "totalMs": sum(duration_ms.values()),
        "unknownIntervals": unknown,
        "metrics": {"assignmentWords": words, "tokensIn": tokens_in, "tokensOut": tokens_out},
        "testRunRepeats": test_run_repeats,
    }


OVERLAP_INTERVALS = [
    {
        "eventId": "w17-ov-ex",
        "kind": "interval",
        "category": "execution",
        "start": "2026-12-24T09:00:00Z",
        "end": "2026-12-24T09:10:00Z",
        "launch": "L1",
        "task": "0001",
        "workflow": "STRICT",
    },
    {
        "eventId": "w17-ov-tr",
        "kind": "interval",
        "category": "test_run",
        "start": "2026-12-24T09:05:00Z",
        "end": "2026-12-24T09:08:00Z",
        "launch": "L1",
        "task": "0001",
        "workflow": "STRICT",
    },
    {
        "eventId": "w17-ov-tr-repeat",
        "kind": "interval",
        "category": "test_run",
        "start": "2026-12-24T09:05:00Z",
        "end": "2026-12-24T09:08:00Z",
        "repeat": True,
        "launch": "L1",
        "task": "0001",
        "workflow": "STRICT",
    },
    {
        "eventId": "w17-ov-wait",
        "kind": "interval",
        "category": "user_wait",
        "start": "2026-12-24T09:08:00Z",
        "end": "2026-12-24T09:12:00Z",
        "launch": "L1",
        "task": "0001",
        "workflow": "STRICT",
    },
    {
        "eventId": "w17-ov-unknown",
        "kind": "interval",
        "category": "review",
        "start": "2026-12-24T09:12:00Z",
        "end": None,
        "launch": "L1",
        "task": "0001",
        "workflow": "STRICT",
    },
    {
        "eventId": "w17-ov-metric",
        "kind": "metric",
        "tokensIn": None,
        "tokensOut": None,
        "launch": "L1",
        "task": "0001",
        "workflow": "STRICT",
    },
]


def append_overlap_intervals_to_stand_journal(stand: W04Stand) -> int:
    """Интервалы 10.4 как обычные события журнала с цепочкой seq/prevSeq/digest."""
    events_dir = stand.root / STAND_EPIC_DIR / "media" / "queue" / "events"
    events_dir.mkdir(parents=True, exist_ok=True)
    existing = load_journal_events_from_stand(stand)
    last_seq = int(existing[-1]["seq"]) if existing else 0
    seq = last_seq
    for event in OVERLAP_INTERVALS:
        seq += 1
        request_id = str(event["eventId"])
        body = {
            "schema": 1,
            "seq": seq,
            "prevSeq": seq - 1 if seq > 1 else None,
            "requestId": request_id,
            "eventId": event["eventId"],
            "actor": "orchestrator",
            "timestamp": str(event.get("start") or "2026-12-24T09:00:00Z"),
            "kind": event["kind"],
            "scope": {"task": event.get("task"), "launch": event.get("launch")},
            "result": {"status": "accepted"},
        }
        for key in ("category", "start", "end", "repeat", "launch", "task", "workflow", "tokensIn", "tokensOut"):
            if key in event:
                body[key] = event[key]
        body["digest"] = journal_event_canonical_digest(body)
        rel = events_dir / f"{seq:04d}-{request_id}.json"
        rel.write_text(json.dumps(body, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")
    assert_journal_chain_valid(stand, variant_id="overlap-journal")
    return seq


def stats_reference_from_stand_journal(
    stand: W04Stand,
    *,
    scope: dict[str, Any],
    seq: int | None,
    variant_id: str,
) -> dict[str, Any]:
    events = load_journal_events_from_stand(stand)
    if not events:
        raise AssertionError(f"{variant_id}: журнал стенда пуст — нет эталона для stats")
    return independent_stats_from_journal_events(events, scope=scope, seq=seq)


def assert_stats_matches_independent(
    summary: dict[str, Any],
    markdown: str | None,
    expected: dict[str, Any],
    *,
    variant_id: str,
    require_overlap: bool,
) -> None:
    if summary.get("eventCount") != expected.get("eventCount"):
        raise AssertionError(
            f"{variant_id}: eventCount {summary.get('eventCount')!r} != эталон {expected.get('eventCount')!r}"
        )
    got_d = summary.get("durationsMs") or {}
    exp_d = expected.get("durationsMs") or {}
    for field in ("totalMs", "testRunRepeats", "unknownIntervals"):
        if field not in summary or summary[field] != expected[field]:
            raise AssertionError(f"{variant_id}: {field} не совпадает с независимым расчётом")
    for cat in STATS_PRIORITY:
        if got_d.get(cat) != exp_d[cat]:
            raise AssertionError(
                f"{variant_id}: длительность {cat} {got_d.get(cat)!r} != эталон {exp_d.get(cat)!r}"
            )
    metrics = summary.get("metrics") or {}
    exp_m = expected.get("metrics") or {}
    for key in ("tokensIn", "tokensOut"):
        if metrics.get(key) != exp_m.get(key):
            raise AssertionError(f"{variant_id}: {key} {metrics.get(key)!r} != {exp_m.get(key)!r}")
        if metrics.get(key) is None and markdown is not None and NO_DATA not in markdown:
            raise AssertionError(f"{variant_id}: Markdown без «{NO_DATA}» при null {key}")
    if expected.get("unknownIntervals") and not (summary.get("unknownIntervals") or []):
        if markdown is not None and NO_DATA not in markdown and "неизвестн" not in markdown:
            raise AssertionError(f"{variant_id}: неизвестные границы не отражены")
    if require_overlap:
        exp_tr = int((expected.get("durationsMs") or {}).get("test_run") or 0)
        exp_ex = int((expected.get("durationsMs") or {}).get("execution") or 0)
        exp_wait = int((expected.get("durationsMs") or {}).get("user_wait") or 0)
        if exp_tr <= 0 or exp_wait <= 0:
            raise AssertionError(f"{variant_id}: эталон не содержит наблюдаемые перекрытия 10.4")
        if int(got_d.get("test_run") or 0) != exp_tr or int(got_d.get("execution") or 0) != exp_ex:
            raise AssertionError(
                f"{variant_id}: приоритет перекрытия test_run/execution "
                f"{got_d.get('test_run')!r}/{got_d.get('execution')!r} != эталон {exp_tr}/{exp_ex}"
            )
        if int(got_d.get("user_wait") or 0) != exp_wait:
            raise AssertionError(
                f"{variant_id}: приоритет user_wait {got_d.get('user_wait')!r} != эталон {exp_wait}"
            )
    if summary.get("seq") != expected.get("seq"):
        raise AssertionError(f"{variant_id}: seq сводки {summary.get('seq')!r} != {expected.get('seq')!r}")


def assert_stats_journal_read_required(resp: dict[str, Any], *, variant_id: str) -> None:
    if resp.get("reason") == "events_path":
        raise AssertionError(
            f"{variant_id}: RED — stats ещё требует eventsPath, журнал эпика не читается: {resp!r}"
        )


def assert_stats_rejects_untrusted_source(
    resp: dict[str, Any],
    *,
    variant_id: str,
    journal_bytes_before: bytes,
    journal_bytes_after: bytes,
    worktree_before: dict[str, str] | None = None,
    worktree_after: dict[str, str] | None = None,
) -> None:
    if resp.get("status") == "OK":
        raise AssertionError(
            f"{variant_id}: фиктивный/внешний stats OK без доверенного журнала: {resp!r}"
        )
    if journal_bytes_before != journal_bytes_after:
        raise AssertionError(f"{variant_id}: stats изменил журнал эпика")
    if worktree_before is not None and worktree_after is not None and worktree_before != worktree_after:
        raise AssertionError(f"{variant_id}: stats изменил рабочие файлы")


def run_close_fake_ok_on_stand(variant_id: str) -> None:
    stand = W16Stand()
    try:
        path, task, _evidence = drive_strict_two_pass_real_impl(stand, variant_id=f"{variant_id}-prep")
        base = git_head(stand)
        fake = {
            "schema": 1,
            "seq": 1,
            "status": "OK",
            "action": "NONE",
            "reason": "close_ready",
            "data": {"replay": False},
            "next": [],
        }
        try:
            assert_close_contract_effect(
                stand, fake, variant_id=variant_id, task_root=path, base_head=base
            )
        except AssertionError:
            return
        raise AssertionError(f"{variant_id}: наблюдатель принял close_ready без эффекта")
    finally:
        stand.close()


def assert_runtime_does_not_open_dependent(
    stand: W16Stand,
    response: dict[str, Any],
    *,
    variant_id: str,
    dependent_task: str,
    independent_task: str,
) -> None:
    if not (stand.root / ARCH_STATE_REL).is_file():
        raise AssertionError(f"{variant_id}: runtime-файл не записан для контроля")
    if journal_architecture_decision(stand) is not None:
        raise AssertionError(f"{variant_id}: контроль runtime не должен опираться на журнальное решение")
    assert_architecture_gate_after_module_m(
        stand,
        response,
        variant_id=variant_id,
        dependent_task=dependent_task,
        independent_task=independent_task,
    )


def run_architecture_runtime_fake_ok_control(variant_id: str) -> None:
    """Успех контроля — отказ того же наблюдателя, что и W17-02-a/x, после закрытого M."""
    stand = W16Stand()
    try:
        ids, closed = prepare_architecture_module_stand(stand, variant_id=f"{variant_id}-prep-m")
        if not closed.get("done"):
            raise AssertionError(
                f"{variant_id}: контроль ложного OK не вызывает next, пока M не закрыт"
            )
        write_fake_architecture_runtime(stand, approved=True)
        resp = stand.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
        assert_runtime_does_not_open_dependent(
            stand,
            resp,
            variant_id=variant_id,
            dependent_task=ids["dependent"],
            independent_task=ids["independent"],
        )
    finally:
        stand.close()


def run_stats_fake_ok_on_stand(variant_id: str) -> None:
    stand = W04Stand()
    try:
        forged = stand.root / ".cursor/tmp/forged-stats.json"
        forged.parent.mkdir(parents=True, exist_ok=True)
        forged.write_text(json.dumps({"events": journal_w11_01_d()}) + "\n", encoding="utf-8")
        rel = forged.relative_to(stand.root).as_posix()
        j_before = journal_bytes_snapshot(stand)
        resp = run_stats_contract_cli(
            stand,
            {"scope": {"level": "epic"}, "format": "json", "eventsPath": rel},
            request_id=f"{variant_id}-req",
        )
        j_after = journal_bytes_snapshot(stand)
        if resp.get("status") == "OK":
            raise AssertionError(
                f"{variant_id}: продукт принимает внешний eventsPath — контроль должен падать (RED)"
            )
        assert_stats_rejects_untrusted_source(
            resp,
            variant_id=variant_id,
            journal_bytes_before=j_before,
            journal_bytes_after=j_after,
        )
    finally:
        stand.close()


def run_close_envelope_paired_control(variant_id: str) -> None:
    blocked = {
        "schema": 1,
        "seq": 1,
        "status": "BLOCKED",
        "action": "NONE",
        "reason": "missing_evidence",
        "data": {},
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
        raise AssertionError(f"{variant_id}: OK close_ready прошёл assert_close_blocked")
    finally:
        stand.close()


def inject_ambiguous_git_history(stand: W04Stand, *, variant_id: str) -> str:
    """Посторонний коммит вне close — для проверки остановки без переписывания."""
    rel = f".cursor/tmp/{variant_id}-orphan.txt"
    stand.write_text(rel, "orphan\n")
    git_run(stand, "add", rel)
    git_run(stand, "commit", "-m", f"{variant_id} orphan (not close)")
    return git_head(stand)


def assert_next_blocked_until_resume(
    stand: W16Stand,
    *,
    variant_id: str,
    request_id: str,
) -> None:
    nxt = stand.next(request_id=request_id, extra_payload=default_next_payload())
    if nxt.get("status") != "BLOCKED" or nxt.get("reason") != "close_pending":
        raise AssertionError(
            f"{variant_id}: next выдал назначение до resume после обрыва close: {nxt!r}"
        )


def prepare_architecture_module_two_pass(
    stand: W16Stand, *, variant_id: str
) -> tuple[dict[str, str], dict[str, Any]]:
    ids = materialize_architecture_task_files(stand)
    _path, _task, evidence = drive_strict_two_pass_on_existing(
        stand, module_m_task_root(ids), ids["m"], variant_id=variant_id
    )
    return ids, evidence


def require_closed_module_m(
    stand: W16Stand,
    ids: dict[str, str],
    evidence: dict[str, Any],
    *,
    variant_id: str,
) -> dict[str, Any]:
    """Архитектурный next допустим только после done и одного коммита M."""
    m_root = module_m_task_root(ids)
    closed = close_module_m_after_two_pass(
        stand, m_root, ids["m"], evidence, variant_id=variant_id
    )
    if not closed.get("done") or task_yaml_status(stand, m_root) != "done":
        raise AssertionError(
            f"{variant_id}: CLI close не опубликовал done M; архитектурный next не вызывается"
        )
    return closed


def prepare_architecture_module_stand(
    stand: W16Stand, *, variant_id: str
) -> tuple[dict[str, str], dict[str, Any]]:
    ids = materialize_architecture_task_files(stand)
    closed = drive_strict_close_existing_task(
        stand, module_m_task_root(ids), ids["m"], variant_id=variant_id
    )
    if not closed.get("done"):
        raise AssertionError(
            f"{variant_id}: CLI close не опубликовал done M; архитектурный next не вызывается"
        )
    return ids, closed


def require_package_after_closed_m(
    stand: W16Stand,
    *,
    variant_id: str,
    request_id: str,
    dependent_task: str | None = None,
) -> dict[str, Any]:
    """После закрытого M next формирует пакет; допуск architecture только после этого."""
    nxt = stand.next(request_id=request_id, extra_payload=default_next_payload())
    if dependent_task:
        assert_next_never_opens_dependent_before_gate(
            nxt, variant_id=variant_id, dependent_task=dependent_task
        )
    assert_cli(stand, nxt, variant_id=variant_id, op="next")
    assert_package_signal(nxt, load_architecture_package(stand))
    return nxt


def prepare_closed_module_and_package(
    stand: W16Stand, *, variant_id: str
) -> tuple[dict[str, str], dict[str, Any], dict[str, Any]]:
    """Два PASS, close M, затем next для пакета. Architecture вызывается только после этого."""
    ids, evidence = prepare_architecture_module_two_pass(stand, variant_id=variant_id)
    closed = require_closed_module_m(stand, ids, evidence, variant_id=f"{variant_id}-close")
    packaged = require_package_after_closed_m(
        stand,
        variant_id=f"{variant_id}-package",
        request_id=f"{variant_id}-pkg-next",
        dependent_task=ids["dependent"],
    )
    return ids, closed, packaged


def architecture_payload_for_module_m(
    stand: W16Stand,
    ids: dict[str, str],
    *,
    verdict: str,
    rel: str,
    revision: str | None = None,
) -> tuple[dict[str, str], str, dict[str, Any]]:
    parts = module_m_revision_parts(stand, module_m_task_root(ids))
    digest = revision if revision is not None else parts["revision"]
    decision = write_architecture_decision(
        stand,
        rel=rel,
        module="mod-M",
        revision=digest,
        verdict=verdict,
        parts=parts,
    )
    payload = {
        "module": "mod-M",
        "revision": digest,
        "verdict": verdict,
        "decisionPath": decision,
    }
    return parts, decision, payload


def replay_last_request(stand: W16Stand, *, request_id: str, op: str, payload: dict[str, Any]) -> dict[str, Any]:
    return stand.run_op(
        op,
        payload,
        actor="orchestrator",
        request_id=request_id,
        expected_seq=queue_seq(stand),
    )
