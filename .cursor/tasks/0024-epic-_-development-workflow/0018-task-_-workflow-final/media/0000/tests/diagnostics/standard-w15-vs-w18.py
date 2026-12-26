#!/usr/bin/env python3
"""Сравнение STANDARD: W15 0100-submit vs W18 0100+0200. Не продукт."""
from __future__ import annotations

import json
import sys
from pathlib import Path

TESTS = Path(__file__).resolve().parents[8] / ".cursor" / "scripts" / "tests"
sys.path.insert(0, str(TESTS))

from w03_support import queue_seq  # noqa: E402
from w05_support import default_next_payload  # noqa: E402
from w15_support import (  # noqa: E402
    agreed_results_report,
    light_manual_evidence,
    load_epic_state,
    run_assigned_selection_evidence,
    selection_id_for_tests_step,
)
from w16_support import W16Stand  # noqa: E402
from w17_support import register_role  # noqa: E402


def _brief(resp: dict) -> dict:
    data = resp.get("data") or {}
    return {
        "status": resp.get("status"),
        "action": resp.get("action"),
        "reason": resp.get("reason"),
        "phase": data.get("phase"),
        "step": data.get("step"),
        "role": data.get("role"),
        "replay": data.get("replay"),
        "task": data.get("task"),
    }


def _prep(stand: W16Stand, workflow: str, task_num: str, variant: str):
    path = stand.materialize_draft_task(workflow, task_num=task_num)
    val = stand.validate_task(path, request_id=f"{variant}-validate")
    appr = stand.senior_approve(path, request_id=f"{variant}-approve")
    nxt = stand.next(request_id=f"{variant}-next", extra_payload=default_next_payload())
    pkg = nxt.get("data") or {}
    register_role(stand, task_num, pkg, request_id=f"{variant}-register")
    return path, pkg, {"validate": _brief(val), "approve": _brief(appr), "next": _brief(nxt)}


def route_w15_0100(workflow: str) -> dict:
    stand = W16Stand()
    try:
        variant = f"diag-w15-{workflow.lower()}"
        path, pkg, prep = _prep(stand, workflow, "0081", variant)
        step_path = path.replace(path.split("/")[-1], "0100-tests.md")
        start = stand.run_op(
            "step-start",
            {"step": "0100", "path": step_path},
            actor="executor",
            task="0081",
            step="0100",
            request_id=f"{variant}-start",
            expected_seq=queue_seq(stand),
        )
        if workflow == "LIGHT":
            rel = f".cursor/{variant}-light.json"
            evidence = light_manual_evidence(variant_id=variant, rel=rel)
            if pkg.get("revision"):
                evidence["revision"] = pkg.get("revision")
            digest = stand.write_submit_result(rel, evidence)
        else:
            rel, digest, evidence = run_assigned_selection_evidence(
                stand,
                task_root=path,
                task_num="0081",
                selection_id=selection_id_for_tests_step(stand, path),
                phase="TESTS",
                variant_id=variant,
            )
        complete = stand.run_op(
            "step-complete",
            {"step": "0100", "path": step_path, "evidence": evidence},
            actor="executor",
            task="0081",
            step="0100",
            request_id=f"{variant}-complete",
            expected_seq=queue_seq(stand),
        )
        payload = {"resultPath": rel, "digest": digest}
        if isinstance(evidence, dict) and evidence.get("eventsPath"):
            payload["eventsPath"] = evidence["eventsPath"]
        sub = stand.run_op(
            "submit",
            payload,
            actor="orchestrator",
            request_id=f"{variant}-submit",
            expected_seq=queue_seq(stand),
        )
        nxt = stand.next(request_id=f"{variant}-after", extra_payload=default_next_payload())
        adm = ((load_epic_state(stand).get("admissions") or {}).get("0081") or {})
        return {
            "route": "w15-0100-submit",
            "workflow": workflow,
            "prep": prep,
            "start": _brief(start),
            "complete": _brief(complete),
            "submit": _brief(sub),
            "nextAfterSubmit": nxt,
            "admissions": adm,
            "pkgRevision": pkg.get("revision"),
        }
    finally:
        stand.close()


def route_w18_both_steps(workflow: str, *, real_0200: bool) -> dict:
    stand = W16Stand()
    try:
        variant = f"diag-w18-{workflow.lower()}-{'real' if real_0200 else 'agreed'}"
        path, pkg, prep = _prep(stand, workflow, "0082", variant)
        steps_out = []
        last_rel = ""
        last_digest = ""
        last_ev: dict = {}
        for step, phase, sel in (
            ("0100", "TESTS", selection_id_for_tests_step(stand, path)),
            ("0200", "IMPLEMENTATION", "SEL-W90-02"),
        ):
            step_file = "0100-tests.md" if step == "0100" else "0200-core.md"
            step_path = path.replace(path.split("/")[-1], step_file)
            start = stand.run_op(
                "step-start",
                {"step": step, "path": step_path},
                actor="executor",
                task="0082",
                step=step,
                request_id=f"{variant}-start-{step}",
                expected_seq=queue_seq(stand),
            )
            if workflow == "LIGHT":
                rel = f".cursor/{variant}-light-{step}.json"
                evidence = light_manual_evidence(variant_id=f"{variant}-{step}", rel=rel)
                if pkg.get("revision"):
                    evidence["revision"] = pkg.get("revision")
                digest = stand.write_submit_result(rel, evidence)
            elif step == "0200" and workflow == "STANDARD" and not real_0200:
                rel = f".cursor/{variant}-0200-agreed.json"
                report = agreed_results_report(selection_id=sel, phase=phase, results_rel=rel)
                digest = stand.write_submit_result(rel, report)
                evidence = {
                    "resultsPath": rel,
                    "digest": digest,
                    "selectionId": sel,
                    "runId": report["runId"],
                    "finishedKeys": report.get("finishedKeys") or [],
                }
            else:
                try:
                    rel, digest, evidence = run_assigned_selection_evidence(
                        stand,
                        task_root=path,
                        task_num="0082",
                        selection_id=sel,
                        phase=phase,
                        variant_id=f"{variant}-{step}",
                    )
                except AssertionError as exc:
                    return {
                        "route": "w18-0100-0200-one-submit",
                        "workflow": workflow,
                        "real0200": real_0200,
                        "prep": prep,
                        "steps": steps_out,
                        "failedStep": step,
                        "error": str(exc),
                        "admissions": ((load_epic_state(stand).get("admissions") or {}).get("0082") or {}),
                        "activePackage": load_epic_state(stand).get("activePackage"),
                        "pkgRevision": pkg.get("revision"),
                        "pkgStep": pkg.get("step"),
                        "pkgPhase": pkg.get("phase"),
                    }
            complete = stand.run_op(
                "step-complete",
                {"step": step, "path": step_path, "evidence": evidence},
                actor="executor",
                task="0082",
                step=step,
                request_id=f"{variant}-complete-{step}",
                expected_seq=queue_seq(stand),
            )
            steps_out.append(
                {
                    "step": step,
                    "start": _brief(start),
                    "complete": complete,
                    "evidenceKeys": sorted(evidence) if isinstance(evidence, dict) else None,
                    "rel": rel,
                }
            )
            last_rel, last_digest, last_ev = rel, digest, evidence if isinstance(evidence, dict) else {}
        payload = {"resultPath": last_rel, "digest": last_digest}
        if last_ev.get("eventsPath"):
            payload["eventsPath"] = last_ev["eventsPath"]
        sub = stand.run_op(
            "submit",
            payload,
            actor="orchestrator",
            request_id=f"{variant}-submit",
            expected_seq=queue_seq(stand),
        )
        nxt = stand.next(request_id=f"{variant}-after", extra_payload=default_next_payload())
        adm = ((load_epic_state(stand).get("admissions") or {}).get("0082") or {})
        active = load_epic_state(stand).get("activePackage")
        return {
            "route": "w18-0100-0200-one-submit",
            "workflow": workflow,
            "real0200": real_0200,
            "prep": prep,
            "steps": steps_out,
            "submit": sub,
            "nextAfterSubmit": nxt,
            "admissions": adm,
            "activePackage": active,
            "pkgRevision": pkg.get("revision"),
            "pkgStep": pkg.get("step"),
            "pkgPhase": pkg.get("phase"),
        }
    finally:
        stand.close()


def main() -> int:
    out = {}
    for key, fn in (
        ("w15_standard", lambda: route_w15_0100("STANDARD")),
        ("w15_light", lambda: route_w15_0100("LIGHT")),
        ("w18_standard_agreed", lambda: route_w18_both_steps("STANDARD", real_0200=False)),
        ("w18_standard_real", lambda: route_w18_both_steps("STANDARD", real_0200=True)),
        ("w18_light", lambda: route_w18_both_steps("LIGHT", real_0200=False)),
    ):
        try:
            out[key] = fn()
        except Exception as exc:  # noqa: BLE001 — диагностика маршрута
            out[key] = {"error": f"{type(exc).__name__}: {exc}"}
    dest = Path(__file__).with_name("standard-w15-vs-w18.json")
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")
    print(dest)
    for key, row in out.items():
        if row.get("error") and "nextAfterSubmit" not in row:
            print(key, "ERROR", row.get("error"), "failedStep", row.get("failedStep"))
            if row.get("steps"):
                for st in row["steps"]:
                    c = st["complete"]
                    print(" ", st["step"], "start", st["start"].get("status"), "complete", c.get("status"), c.get("reason"))
            continue
        nxt = row.get("nextAfterSubmit") or {}
        print(
            key,
            "submit",
            (row.get("submit") or {}).get("status"),
            (row.get("submit") or {}).get("reason"),
            "next",
            nxt.get("status"),
            nxt.get("action"),
            (nxt.get("data") or {}).get("phase"),
            (nxt.get("data") or {}).get("step"),
        )
        if row.get("steps"):
            for st in row["steps"]:
                c = st["complete"]
                print(" ", st["step"], "start", st["start"].get("status"), "complete", c.get("status"), c.get("reason"), c.get("data"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
