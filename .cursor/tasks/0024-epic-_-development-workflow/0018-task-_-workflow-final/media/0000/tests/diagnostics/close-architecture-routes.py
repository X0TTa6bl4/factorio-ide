#!/usr/bin/env python3
"""Диагностика STANDARD 0200 phase=TESTS, LIGHT/STRICT close → architecture → COMPLETED."""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[8]
sys.path.insert(0, str(REPO / ".cursor" / "scripts" / "tests"))

from w03_support import queue_seq  # noqa: E402
from w05_support import default_next_payload  # noqa: E402
from w15_support import (  # noqa: E402
    light_manual_evidence,
    load_epic_state,
    run_assigned_selection_evidence,
    selection_id_for_tests_step,
)
from w16_support import W16Stand  # noqa: E402
from w17_support import (  # noqa: E402
    architecture_payload_for_module_m,
    assert_close_contract_effect,
    close_key_from_response_or_journal,
    close_payload_for_task,
    drive_strict_two_pass_real_impl,
    git_head,
    load_architecture_package,
    register_role,
    review_pass_from_package,
    run_architecture_cli,
    run_close,
)


def brief(resp: dict) -> dict:
    data = resp.get("data") or {}
    return {
        "status": resp.get("status"),
        "action": resp.get("action"),
        "reason": resp.get("reason"),
        "phase": data.get("phase"),
        "step": data.get("step"),
        "role": data.get("role"),
        "packagePath": data.get("packagePath"),
        "revision": data.get("revision"),
        "task": data.get("task"),
    }


def standard_0200_tests_phase() -> dict:
    stand = W16Stand()
    try:
        path = stand.materialize_draft_task("STANDARD", task_num="0083")
        stand.validate_task(path, request_id="std-v")
        stand.senior_approve(path, request_id="std-a")
        nxt = stand.next(request_id="std-n", extra_payload=default_next_payload())
        pkg = nxt.get("data") or {}
        register_role(stand, "0083", pkg, request_id="std-reg")
        out_steps = []
        last = {}
        for step, sel in (("0100", selection_id_for_tests_step(stand, path)), ("0200", "SEL-W90-02")):
            step_file = "0100-tests.md" if step == "0100" else "0200-core.md"
            step_path = path.replace(path.split("/")[-1], step_file)
            start = stand.run_op(
                "step-start",
                {"step": step, "path": step_path},
                actor="executor",
                task="0083",
                step=step,
                request_id=f"std-start-{step}",
                expected_seq=queue_seq(stand),
            )
            active = load_epic_state(stand).get("activePackage") or {}
            try:
                rel, digest, evidence = run_assigned_selection_evidence(
                    stand,
                    task_root=path,
                    task_num="0083",
                    selection_id=sel,
                    phase="TESTS",
                    variant_id=f"std-{step}",
                )
                test_err = None
            except AssertionError as exc:
                rel = digest = ""
                evidence = {}
                test_err = str(exc)
            complete = None
            if not test_err:
                complete = stand.run_op(
                    "step-complete",
                    {"step": step, "path": step_path, "evidence": evidence},
                    actor="executor",
                    task="0083",
                    step=step,
                    request_id=f"std-complete-{step}",
                    expected_seq=queue_seq(stand),
                )
            out_steps.append(
                {
                    "step": step,
                    "start": brief(start),
                    "activePhase": active.get("phase"),
                    "activeStep": active.get("step"),
                    "testError": test_err,
                    "complete": brief(complete) if complete else None,
                    "rel": rel,
                }
            )
            last = {"rel": rel, "digest": digest, "evidence": evidence}
            if test_err or (complete and complete.get("status") != "OK"):
                return {"steps": out_steps, "pkg": brief(nxt)}
        payload = {"resultPath": last["rel"], "digest": last["digest"]}
        if last["evidence"].get("eventsPath"):
            payload["eventsPath"] = last["evidence"]["eventsPath"]
        sub = stand.run_op(
            "submit",
            payload,
            actor="orchestrator",
            request_id="std-submit",
            expected_seq=queue_seq(stand),
        )
        rn = stand.next(request_id="std-review-next", extra_payload=default_next_payload())
        result = {
            "steps": out_steps,
            "submit": brief(sub),
            "reviewNext": rn,
            "admissions": ((load_epic_state(stand).get("admissions") or {}).get("0083") or {}),
        }
        if (rn.get("data") or {}).get("phase") == "REVIEW_COMBINED":
            review_pass_from_package(
                stand, path, "0083", rn.get("data") or {}, variant_id="std-pass", phase="COMBINED"
            )
            evidence_close = {
                "tests": out_steps[0],
                "implementation": last["evidence"],
                "resultsPaths": [out_steps[0]["rel"], last["rel"]],
                "revision": str(pkg.get("revision") or ""),
            }
            head = git_head(stand)
            close = run_close(
                stand,
                close_payload_for_task(
                    stand,
                    "0083",
                    evidence_close,
                    launch=str(pkg.get("launch") or "L1"),
                    revision=str(pkg.get("revision") or ""),
                ),
                task="0083",
                request_id="std-close",
            )
            result["close"] = close
            try:
                assert_close_contract_effect(
                    stand,
                    close,
                    variant_id="std-close",
                    task_root=path,
                    base_head=head,
                    foreign_snapshot=None,
                    close_key=close_key_from_response_or_journal(stand, close),
                )
                result["closeEffect"] = "OK"
            except AssertionError as exc:
                result["closeEffect"] = str(exc)
            after = stand.next(request_id="std-after-close", extra_payload=default_next_payload())
            result["nextAfterClose"] = after
        return result
    finally:
        stand.close()


def light_close_then_architecture() -> dict:
    stand = W16Stand()
    try:
        path = stand.materialize_draft_task("LIGHT", task_num="0084")
        stand.validate_task(path, request_id="lt-v")
        stand.senior_approve(path, request_id="lt-a")
        nxt = stand.next(request_id="lt-n", extra_payload=default_next_payload())
        pkg = nxt.get("data") or {}
        register_role(stand, "0084", pkg, request_id="lt-reg")
        last_rel = last_digest = ""
        last_ev = {}
        for step in ("0100", "0200"):
            step_file = "0100-tests.md" if step == "0100" else "0200-core.md"
            step_path = path.replace(path.split("/")[-1], step_file)
            stand.run_op(
                "step-start",
                {"step": step, "path": step_path},
                actor="executor",
                task="0084",
                step=step,
                request_id=f"lt-start-{step}",
                expected_seq=queue_seq(stand),
            )
            rel = f".cursor/lt-light-{step}.json"
            evidence = light_manual_evidence(variant_id=f"lt-{step}", rel=rel)
            evidence["revision"] = pkg.get("revision")
            digest = stand.write_submit_result(rel, evidence)
            stand.run_op(
                "step-complete",
                {"step": step, "path": step_path, "evidence": evidence},
                actor="executor",
                task="0084",
                step=step,
                request_id=f"lt-complete-{step}",
                expected_seq=queue_seq(stand),
            )
            last_rel, last_digest, last_ev = rel, digest, evidence
        stand.run_op(
            "submit",
            {"resultPath": last_rel, "digest": last_digest},
            actor="orchestrator",
            request_id="lt-submit",
            expected_seq=queue_seq(stand),
        )
        rn = stand.next(request_id="lt-rn", extra_payload=default_next_payload())
        review_pass_from_package(
            stand, path, "0084", rn.get("data") or {}, variant_id="lt-pass", phase="COMBINED"
        )
        head = git_head(stand)
        close = run_close(
            stand,
            close_payload_for_task(
                stand,
                "0084",
                {"light": last_ev, "revision": str(pkg.get("revision") or "")},
                launch=str(pkg.get("launch") or "L1"),
                revision=str(pkg.get("revision") or ""),
            ),
            task="0084",
            request_id="lt-close",
        )
        effect = "OK"
        try:
            assert_close_contract_effect(
                stand,
                close,
                variant_id="lt-close",
                task_root=path,
                base_head=head,
                foreign_snapshot=None,
                close_key=close_key_from_response_or_journal(stand, close),
            )
        except AssertionError as exc:
            effect = str(exc)
        after = stand.next(request_id="lt-after", extra_payload=default_next_payload())
        pkg_arch = load_architecture_package(stand) or {}
        arch_result = None
        after_arch = None
        if after.get("action") == "ARCHITECTURE_REQUIRED":
            # single LIGHT task is not module M; architecture payload may differ
            data = after.get("data") or {}
            payload = {
                "module": data.get("module"),
                "revision": data.get("revision") or pkg_arch.get("revision"),
                "verdict": "APPROVED",
                "decisionPath": ".cursor/lt-arch.json",
            }
            stand.write_text(
                ".cursor/lt-arch.json",
                json.dumps(
                    {
                        "schema": 1,
                        "verdict": "APPROVED",
                        "module": data.get("module"),
                        "revision": payload["revision"],
                        "packageDigest": data.get("packageDigest") or pkg_arch.get("packageDigest"),
                        "contractDigest": data.get("contractDigest") or pkg_arch.get("contractDigest"),
                        "implementationRevision": data.get("implementationRevision")
                        or pkg_arch.get("implementationRevision"),
                        "contractVersion": data.get("contractVersion") or pkg_arch.get("contractVersion"),
                    },
                    indent=2,
                )
                + "\n",
            )
            arch_result = run_architecture_cli(stand, payload, request_id="lt-arch")
            after_arch = stand.next(request_id="lt-after-arch", extra_payload=default_next_payload())
        return {
            "reviewNext": brief(rn),
            "close": close,
            "closeEffect": effect,
            "nextAfterClose": after,
            "architecture": arch_result,
            "nextAfterArchitecture": after_arch,
            "package": pkg_arch,
        }
    finally:
        stand.close()


def strict_close_then_architecture() -> dict:
    stand = W16Stand()
    try:
        path, task, evidence = drive_strict_two_pass_real_impl(stand, variant_id="st")
        head = git_head(stand)
        close = run_close(
            stand,
            close_payload_for_task(stand, task, evidence),
            task=task,
            request_id="st-close",
        )
        assert_close_contract_effect(
            stand,
            close,
            variant_id="st-close",
            task_root=path,
            base_head=head,
            foreign_snapshot=None,
            close_key=close_key_from_response_or_journal(stand, close),
        )
        after = stand.next(request_id="st-after", extra_payload=default_next_payload())
        return {"close": brief(close), "nextAfterClose": after, "package": load_architecture_package(stand)}
    finally:
        stand.close()


def main() -> int:
    out = {
        "standard_0200_phase_tests": standard_0200_tests_phase(),
        "light_close_architecture": light_close_then_architecture(),
        "strict_close_architecture": strict_close_then_architecture(),
    }
    dest = Path(__file__).with_name("close-architecture-routes.json")
    dest.write_text(json.dumps(out, ensure_ascii=False, indent=2, default=str) + "\n", encoding="utf-8")
    print(dest)
    std = out["standard_0200_phase_tests"]
    print("STANDARD steps", json.dumps(std.get("steps"), ensure_ascii=False)[:1500])
    print("STANDARD submit", std.get("submit"), "review", brief(std.get("reviewNext") or {}), "closeEffect", std.get("closeEffect"))
    if std.get("nextAfterClose"):
        print("STANDARD nextAfterClose", brief(std["nextAfterClose"]))
    lt = out["light_close_architecture"]
    print("LIGHT closeEffect", lt.get("closeEffect"), "next", brief(lt.get("nextAfterClose") or {}))
    print("LIGHT arch", brief(lt.get("architecture") or {}), "after", brief(lt.get("nextAfterArchitecture") or {}))
    st = out["strict_close_architecture"]
    print("STRICT nextAfterClose", brief(st.get("nextAfterClose") or {}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
