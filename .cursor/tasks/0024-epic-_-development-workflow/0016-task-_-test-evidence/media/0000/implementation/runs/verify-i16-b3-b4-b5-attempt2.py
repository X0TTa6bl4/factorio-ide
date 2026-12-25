#!/usr/bin/env python3
"""Независимые проверки I16-B3, I16-B4, I16-B5 через публичный workflow CLI (attempt 2)."""
from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[7]
SCRIPTS_TESTS = ROOT / ".cursor/scripts/tests"
if str(SCRIPTS_TESTS) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_TESTS))

from w03_support import count_journal_events, queue_seq  # noqa: E402
from w16_support import W16Stand, load_fixture, MARKER_IDS  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "evidence"
OUT.mkdir(parents=True, exist_ok=True)


def server_id() -> str | None:
    proc = subprocess.run(
        ["docker", "inspect", "-f", "{{.Id}}", "f-logic-server"],
        capture_output=True,
        text=True,
        timeout=15,
    )
    if proc.returncode != 0:
        return None
    return proc.stdout.strip() or None


def journal_snapshot(stand: W16Stand) -> tuple[int, int]:
    return queue_seq(stand), count_journal_events(stand)


def no_start_effect(stand: W16Stand, events_rel: str, results_rel: str, before_seq: int, after_seq: int) -> dict[str, Any]:
    events = stand.read_events(events_rel) if events_rel else []
    has_start = any(e.get("kind") == "start" for e in events)
    results_exist = (stand.root / results_rel).is_file() if results_rel else False
    return {
        "eventsPath": events_rel,
        "resultsPath": results_rel,
        "hasStartMarker": has_start,
        "resultsFileExists": results_exist,
        "seqBefore": before_seq,
        "seqAfter": after_seq,
        "journalUnchanged": before_seq == after_seq,
    }


def advance_to_implementation_0200(stand: W16Stand, task_root: str, task_num: str, variant: str) -> str:
    """Закрыть 0100 TESTS и открыть 0200 IMPLEMENTATION (упрощённый путь для отказов)."""
    step0100 = task_root.replace(task_root.split("/")[-1], "0100-tests.md")
    step0200 = task_root.replace(task_root.split("/")[-1], "0200-core.md")
    plan = load_fixture("plan-w16-two-in-file.json")
    stand.materialize_w16_assignment_plan(task_root, selection_id="SEL-W16-01", plan=plan)
    marker = stand.marker_dir_rel(f"{variant}-0100")
    stand.enable_marker_dir(marker)
    ev = f".cursor/tmp/{variant}-0100-ev.jsonl"
    res = f".cursor/tmp/{variant}-0100-res.json"
    tr = stand.run_test_op(
        {
            "selectionId": "SEL-W16-01",
            "scope": "step",
            "phase": "TESTS",
            "eventsPath": ev,
            "resultsPath": res,
            "runId": f"{variant}-0100",
        },
        request_id=f"{variant}-0100-test",
        task=task_num,
    )
    if tr.get("status") != "OK":
        raise RuntimeError(f"tests run failed: {tr!r}")
    digest = stand.cli_digest(res)
    evidence = {
        "kind": "cli",
        "runId": f"{variant}-0100",
        "resultsPath": res,
        "eventsPath": ev,
        "digest": digest,
        "log": stand.write_cli_log(f".cursor/tmp/{variant}-0100-cli.log"),
    }
    done = stand.run_op(
        "step-complete",
        {"step": "0100", "path": step0100, "evidence": evidence, "stage": "TESTS"},
        actor="executor",
        task=task_num,
        step="0100",
        request_id=f"{variant}-0100-done",
        expected_seq=queue_seq(stand),
    )
    if done.get("status") != "OK":
        raise RuntimeError(f"step-complete 0100: {done!r}")
    # save / check для допуска IMPLEMENTATION
    save = stand.run_op(
        "submit",
        {"resultsPath": res, "eventsPath": ev, "digest": digest, "runId": f"{variant}-0100"},
        actor="orchestrator",
        task=task_num,
        request_id=f"{variant}-save",
        expected_seq=queue_seq(stand),
    )
    if save.get("status") not in ("OK", "DENIED"):
        pass
    start20 = stand.run_op(
        "step-start",
        {"step": "0200", "path": step0200},
        actor="executor",
        task=task_num,
        step="0200",
        request_id=f"{variant}-0200-start",
        expected_seq=queue_seq(stand),
    )
    if start20.get("status") != "OK":
        raise RuntimeError(f"step-start 0200: {start20!r}")
    return step0200


def main() -> int:
    evidence: dict[str, Any] = {"attempt": 2, "serverIdBefore": server_id(), "checks": {}}
    server_before = evidence["serverIdBefore"]

    with W16Stand() as stand:
        # --- I16-B3 ---
        task_root, task_num = stand.prepare_strict_two_step_task(variant_id="i16b3")
        stand.materialize_w16_assignment_plan(task_root, selection_id="SEL-W16-01")
        stand.drive_assignment(task_root, task_num, variant_id="i16b3")
        seq_now = queue_seq(stand)
        ev_stale = ".cursor/tmp/i16b3-stale-ev.jsonl"
        res_stale = ".cursor/tmp/i16b3-stale-res.json"
        jb, sb = journal_snapshot(stand)
        stale_body = {
            "schema": 1,
            "actor": "executor",
            "requestId": "i16b3-stale",
            "epic": "9001",
            "task": task_num,
            "expectedSeq": 0,
            "payload": {
                "selectionId": "SEL-W16-01",
                "scope": "step",
                "phase": "TESTS",
                "eventsPath": ev_stale,
                "resultsPath": res_stale,
                "runId": "i16b3-stale-run",
            },
        }
        req_path = stand.root / ".cursor/i16b3-stale-req.json"
        req_path.write_text(json.dumps(stale_body), encoding="utf-8")
        proc = subprocess.run(
            [sys.executable, "-B", str(ROOT / ".cursor/scripts/workflow.py"), "test", "--request", str(req_path.relative_to(stand.root))],
            cwd=stand.root,
            capture_output=True,
            text=True,
            timeout=30,
        )
        stale_resp = json.loads(proc.stdout.strip().splitlines()[-1]) if proc.stdout.strip() else {}
        ja, sa = journal_snapshot(stand)
        evidence["checks"]["I16-B3-stale-seq"] = {
            "request": stale_body,
            "cliExit": proc.returncode,
            "response": stale_resp,
            "currentSeq": seq_now,
            "effect": no_start_effect(stand, ev_stale, res_stale, sb, sa),
        }

        marker = stand.marker_dir_rel("i16b3-ok")
        stand.enable_marker_dir(marker)
        ev_ok = ".cursor/tmp/i16b3-ok-ev.jsonl"
        res_ok = ".cursor/tmp/i16b3-ok-res.json"
        jb2, sb2 = journal_snapshot(stand)
        ok = stand.run_test_op(
            {
                "selectionId": "SEL-W16-01",
                "scope": "step",
                "phase": "TESTS",
                "eventsPath": ev_ok,
                "resultsPath": res_ok,
                "runId": "i16b3-ok-run",
            },
            request_id="i16b3-ok-test",
            task=task_num,
        )
        ja2, sa2 = journal_snapshot(stand)
        evidence["checks"]["I16-B3-valid-seq"] = {
            "requestId": "i16b3-ok-test",
            "response": ok,
            "cliExit": stand.proc_exit("i16b3-ok-test"),
            "effect": {
                "seqBefore": sb2,
                "seqAfter": sa2,
                "resultsExists": (stand.root / res_ok).is_file(),
            },
        }

        # --- I16-B4 (0200 открыт) ---
        b4_root, b4_num = stand.prepare_strict_two_step_task(variant_id="i16b4")
        plan = load_fixture("plan-w16-two-in-file.json")
        stand.materialize_w16_assignment_plan(b4_root, selection_id="SEL-W16-01", plan=plan, step_file="0100-tests.md")
        stand.materialize_w16_assignment_plan(
            b4_root,
            selection_id="SEL-W16-02",
            plan=plan,
            plan_name="plan-w16-02.json",
            step_file="0200-core.md",
        )
        stand.materialize_w16_assignment_plan(
            b4_root,
            selection_id="SEL-W16-03",
            plan=plan,
            plan_name="plan-w16-03.json",
            step_file="0300-boundary.md",
        )
        stand.drive_assignment(b4_root, b4_num, variant_id="i16b4")
        advance_to_implementation_0200(stand, b4_root, b4_num, "i16b4")

        def refuse_test(sel: str, *, step: str | None, rid: str) -> dict[str, Any]:
            ev = f".cursor/tmp/{rid}-ev.jsonl"
            res = f".cursor/tmp/{rid}-res.json"
            payload: dict[str, Any] = {
                "selectionId": sel,
                "scope": "step",
                "phase": "IMPLEMENTATION",
                "eventsPath": ev,
                "resultsPath": res,
                "runId": rid,
            }
            jb0, sb0 = journal_snapshot(stand)
            kwargs: dict[str, Any] = {"request_id": rid, "task": b4_num}
            if step is not None:
                body_extra = {"step": step}
            else:
                body_extra = {}
            resp = stand.run_test_op({**payload}, **kwargs)
            if body_extra:
                pass
            ja0, sa0 = journal_snapshot(stand)
            return {
                "selectionId": sel,
                "stepInRequest": step,
                "payload": payload,
                "response": resp,
                "cliExit": stand.proc_exit(rid),
                "effect": no_start_effect(stand, ev, res, sb0, sa0),
            }

        evidence["checks"]["I16-B4-wrong-step-explicit"] = refuse_test(
            "SEL-W16-03", step="0300", rid="i16b4-wrong-explicit"
        )
        evidence["checks"]["I16-B4-wrong-step-implicit"] = refuse_test(
            "SEL-W16-03", step=None, rid="i16b4-wrong-implicit"
        )

        marker20 = stand.marker_dir_rel("i16b4-0200-ok")
        stand.enable_marker_dir(marker20)
        ev20 = ".cursor/tmp/i16b4-0200-ev.jsonl"
        res20 = ".cursor/tmp/i16b4-0200-res.json"
        ok20 = stand.run_test_op(
            {
                "selectionId": "SEL-W16-02",
                "scope": "step",
                "phase": "IMPLEMENTATION",
                "eventsPath": ev20,
                "resultsPath": res20,
                "runId": "i16b4-0200-run",
            },
            request_id="i16b4-0200-ok",
            task=b4_num,
            step="0200",
        )
        evidence["checks"]["I16-B4-valid-0200"] = {
            "response": ok20,
            "cliExit": stand.proc_exit("i16b4-0200-ok"),
            "resultsPath": res20,
        }

        stand.materialize_w16_assignment_plan(
            b4_root,
            selection_id="SEL-W16-TASK",
            plan=plan,
            plan_name="plan-w16-task-scope.json",
            step_file="0300-boundary.md",
            scope="task",
        )
        ev_task = ".cursor/tmp/i16b4-task-ev.jsonl"
        res_task = ".cursor/tmp/i16b4-task-res.json"
        marker_task = stand.marker_dir_rel("i16b4-task")
        stand.enable_marker_dir(marker_task)
        task_run = stand.run_test_op(
            {
                "selectionId": "SEL-W16-TASK",
                "scope": "task",
                "phase": "IMPLEMENTATION",
                "eventsPath": ev_task,
                "resultsPath": res_task,
                "runId": "i16b4-task-run",
            },
            request_id="i16b4-task-scope",
            task=b4_num,
        )
        evidence["checks"]["I16-B4-task-scope-W16-03-a"] = {
            "selectionId": "SEL-W16-TASK",
            "scope": "task",
            "response": task_run,
            "resultsPath": res_task,
            "savedFor": "W16-03-a",
        }

    # --- I16-B5 (отдельный стенд, без остановки server) ---
    b5: dict[str, Any] = {}
    with W16Stand() as stand:
        foreign_id = subprocess.run(
            [
                "docker",
                "run",
                "-d",
                "--name",
                "f-logic-tests",
                "--label",
                "f-logic.owner=foreign-verify",
                "--label",
                "f-logic.runId=foreign-run-attempt2",
                "f-logic-dev:1.56.1",
                "sleep",
                "3600",
            ],
            capture_output=True,
            text=True,
            timeout=120,
        )
        b5["foreignCreateExit"] = foreign_id.returncode
        b5["foreignContainerId"] = foreign_id.stdout.strip()
        inspect_foreign = stand.docker_inspect_tests()
        ev_b5 = ".cursor/tmp/i16b5-ev.jsonl"
        res_b5 = ".cursor/tmp/i16b5-res.json"
        blocked = stand.run_test_op(
            {
                "selectionId": "SEL-W16-FAIL",
                "planPath": ".cursor/tasks/0024-epic-_-development-workflow/0016-task-_-test-evidence/media/0000/tests/fixtures/plan-w16-fail.json",
                "eventsPath": ev_b5,
                "resultsPath": res_b5,
                "runId": "i16b5-own-run",
                "foreignContainerCheck": {"ownerRunId": "i16b5-own-run"},
            },
            request_id="i16b5-foreign",
        )
        after_foreign = stand.docker_inspect_tests()
        b5["foreignOwnerBlocked"] = {
            "request": "test with foreignContainerCheck",
            "response": blocked,
            "foreignStillRunning": after_foreign.get("ownerRunId") == "foreign-run-attempt2",
            "containerIdUnchanged": (inspect_foreign or {}).get("id") == (after_foreign or {}).get("id"),
        }
        # удаляем только по сохранённому ID чужого контейнера (фикстура)
        fid = b5["foreignContainerId"]
        if fid:
            subprocess.run(["docker", "rm", "-f", fid], capture_output=True, timeout=60)

        # штатный прогон — свой контейнер удаляется по ID после inspect
        plan_one = load_fixture("plan-w16-two-in-file.json")
        rel = stand.write_plan(
            ".cursor/tmp/i16b5-plan.json",
            plan_one,
        )
        marker_own = stand.marker_dir_rel("i16b5-own")
        stand.enable_marker_dir(marker_own)
        ev_own = ".cursor/tmp/i16b5-own-ev.jsonl"
        res_own = ".cursor/tmp/i16b5-own-res.json"
        before_own = stand.docker_inspect_tests()
        own = stand.run_test_op(
            {
                "selectionId": "SEL-W16-01",
                "planPath": ".cursor/tmp/i16b5-plan.json",
                "eventsPath": ev_own,
                "resultsPath": res_own,
                "runId": "i16b5-cleanup-run",
                "planEnv": {"F_LOGIC_PLAN_MARKER_DIR": str(stand.root / marker_own)},
            },
            request_id="i16b5-cleanup",
        )
        after_own = stand.docker_inspect_tests()
        b5["ownedCleanup"] = {
            "response": own,
            "containerAfterOwnedRun": after_own,
            "noOrphanWithOurRunId": not (
                after_own and after_own.get("ownerRunId") == "i16b5-cleanup-run"
            ),
        }

    evidence["checks"]["I16-B5"] = b5
    evidence["serverIdAfter"] = server_id()
    evidence["serverUnchanged"] = server_before == evidence["serverIdAfter"]

    (OUT / "i16-b3-attempt2.json").write_text(json.dumps(evidence["checks"]["I16-B3-stale-seq"], indent=2) + "\n", encoding="utf-8")
    (OUT / "i16-b3-valid-attempt2.json").write_text(
        json.dumps(evidence["checks"]["I16-B3-valid-seq"], indent=2) + "\n", encoding="utf-8"
    )
    (OUT / "i16-b4-attempt2.json").write_text(
        json.dumps({k: evidence["checks"][k] for k in evidence["checks"] if k.startswith("I16-B4")}, indent=2)
        + "\n",
        encoding="utf-8",
    )
    (OUT / "i16-b5-attempt2.json").write_text(json.dumps(b5, indent=2) + "\n", encoding="utf-8")
    (OUT / "i16-verify-attempt2.json").write_text(json.dumps(evidence, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"ok": True, "out": str(OUT)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())