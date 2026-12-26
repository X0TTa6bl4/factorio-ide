#!/usr/bin/env python3
"""Диагностика attempt 4: STANDARD/LIGHT 0100+0200 и next после close."""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[8]
sys.path.insert(0, str(ROOT / ".cursor/scripts/tests"))

from w03_support import queue_seq
from w05_support import default_next_payload
from w15_support import (
    light_manual_evidence,
    load_epic_state,
    run_assigned_selection_evidence,
    selection_id_for_tests_step,
)
from w16_support import W16Stand
from w17_support import (
    add_foreign_git_noise,
    assert_close_contract_effect,
    close_key_from_response_or_journal,
    close_payload_for_task,
    git_head,
    load_architecture_package,
    register_role,
    review_pass_from_package,
    run_architecture_cli,
    run_close,
)


def _step(stand, path, task, workflow, pkg, step, variant):
    step_file = "0100-tests.md" if step == "0100" else "0200-core.md"
    step_path = path.replace(path.split("/")[-1], step_file)
    start = stand.run_op(
        "step-start",
        {"step": step, "path": step_path},
        actor="executor",
        task=task,
        step=step,
        request_id=f"{variant}-start-{step}",
        expected_seq=queue_seq(stand),
    )
    phase = str((load_epic_state(stand).get("activePackage") or pkg).get("phase") or "TESTS")
    if workflow == "LIGHT":
        rel = f".cursor/{variant}-light-{step}.json"
        evidence = light_manual_evidence(variant_id=f"{variant}-{step}", rel=rel)
        evidence["revision"] = str(pkg.get("revision") or evidence["revision"])
        digest = stand.write_submit_result(rel, evidence)
    else:
        sel = selection_id_for_tests_step(stand, path) if step == "0100" else "SEL-W90-02"
        rel, digest, evidence = run_assigned_selection_evidence(
            stand,
            task_root=path,
            task_num=task,
            selection_id=sel,
            phase=phase,
            variant_id=f"{variant}-{step}",
        )
    complete = stand.run_op(
        "step-complete",
        {"step": step, "path": step_path, "evidence": evidence},
        actor="executor",
        task=task,
        step=step,
        request_id=f"{variant}-complete-{step}",
        expected_seq=queue_seq(stand),
    )
    return {
        "start": start.get("status"),
        "complete": {"status": complete.get("status"), "reason": complete.get("reason"), "data": complete.get("data")},
        "phase": phase,
        "rel": rel,
        "digest": digest,
        "evidence": evidence,
    }


def drive(workflow: str, task_num: str) -> dict:
    stand = W16Stand()
    out: dict = {"workflow": workflow}
    try:
        path = stand.materialize_draft_task(workflow, task_num=task_num)
        stand.validate_task(path, request_id=f"d-{workflow}-val")
        stand.senior_approve(path, request_id=f"d-{workflow}-appr")
        nxt = stand.next(request_id=f"d-{workflow}-next", extra_payload=default_next_payload())
        pkg = nxt.get("data") or {}
        register_role(stand, task_num, pkg, request_id=f"d-{workflow}-reg")
        steps = []
        last = None
        for step in ("0100", "0200"):
            last = _step(stand, path, task_num, workflow, pkg, step, f"d-{workflow}")
            steps.append({k: last[k] for k in ("start", "complete", "phase", "rel")})
        out["steps"] = steps
        submit_payload = {"resultPath": last["rel"], "digest": last["digest"]}
        if last["evidence"].get("eventsPath"):
            submit_payload["eventsPath"] = last["evidence"]["eventsPath"]
        sub = stand.run_op(
            "submit",
            submit_payload,
            actor="orchestrator",
            request_id=f"d-{workflow}-submit",
            expected_seq=queue_seq(stand),
        )
        out["submit"] = {"status": sub.get("status"), "reason": sub.get("reason"), "data": sub.get("data")}
        rn = stand.next(request_id=f"d-{workflow}-rn", extra_payload=default_next_payload())
        out["reviewNext"] = {
            "status": rn.get("status"),
            "action": rn.get("action"),
            "phase": (rn.get("data") or {}).get("phase"),
            "reason": rn.get("reason"),
        }
        if (rn.get("data") or {}).get("phase") == "REVIEW_COMBINED":
            review_pass_from_package(
                stand, path, task_num, rn.get("data") or {}, variant_id=f"d-{workflow}-pass", phase="COMBINED"
            )
            evidence = last["evidence"]
            snap = add_foreign_git_noise(stand, variant_id=f"d-{workflow}")
            head = snap["head"]
            close = run_close(
                stand,
                close_payload_for_task(
                    stand,
                    task_num,
                    evidence,
                    launch=str(pkg.get("launch") or "L1"),
                    revision=str(pkg.get("revision") or ""),
                ),
                task=task_num,
                request_id=f"d-{workflow}-close",
            )
            out["close"] = {"status": close.get("status"), "reason": close.get("reason"), "data": close.get("data")}
            try:
                assert_close_contract_effect(
                    stand,
                    close,
                    variant_id=f"d-{workflow}",
                    task_root=path,
                    base_head=head,
                    foreign_snapshot=None,
                    close_key=close_key_from_response_or_journal(stand, close),
                )
                out["closeEffect"] = "OK"
            except AssertionError as exc:
                out["closeEffect"] = str(exc)
            after = stand.next(request_id=f"d-{workflow}-after", extra_payload=default_next_payload())
            out["nextAfterClose"] = {
                "status": after.get("status"),
                "action": after.get("action"),
                "reason": after.get("reason"),
                "data": after.get("data"),
            }
            pkg_arch = load_architecture_package(stand)
            out["package"] = {
                "module": (pkg_arch or {}).get("module"),
                "revision": (after.get("data") or {}).get("revision"),
                "packagePath": (after.get("data") or {}).get("packagePath"),
            }
        out["admissions"] = (load_epic_state(stand).get("admissions") or {}).get(task_num)
        return out
    finally:
        stand.close()


def main() -> None:
    result = {
        "standard": drive("STANDARD", "0085"),
        "light": drive("LIGHT", "0086"),
    }
    dest = Path(__file__).with_suffix(".json")
    dest.write_text(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
