"""TESTS WF-10: архитектурный допуск и версия модуля."""

from __future__ import annotations

import copy
import json
import unittest

import w08_support  # noqa: F401
import w09_support  # noqa: F401

from w10_support import (
    ModuleStand,
    classify_red_outcome,
    digest_bytes,
    import_architecture_port,
    is_contract_red_reason,
    run_approval_paired_control,
    run_package_paired_control,
    run_revoke_paired_control,
)


class WorkflowW10Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W10_01_sensitivity(self) -> None:
        run_package_paired_control("W10-01-sensitivity")

    def test_W10_02_sensitivity(self) -> None:
        run_approval_paired_control("W10-02-sensitivity")

    def test_W10_03_sensitivity(self) -> None:
        run_revoke_paired_control("W10-03-sensitivity")

    def test_W10_01(self) -> None:
        port = import_architecture_port()

        with self.case("W10-01-a"):
            if port is None:
                self.fail("RED: workflow_v2.architecture отсутствует — ожидаемый дефект до IMPLEMENTATION")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            prove = getattr(port, "prove_architecture_red", None)
            if not callable(prove):
                self.fail("RED: prove_architecture_red не опубликован")
            outcome = prove(fixture_root=str(stand.root))
            if outcome.get("status") != "RED":
                self.fail(f"ожидался контрактный RED, получено {outcome!r}")
            rt = stand.runtime(
                moduleComplete=False,
                tasks=[
                    {
                        "id": "task-m-1",
                        "module": "module-M",
                        "status": "done",
                        "evidencePath": "media/module-M/0001-task/proof-run.json",
                    },
                    {
                        "id": "task-m-2",
                        "module": "module-M",
                        "status": "in-progress",
                        "evidencePath": "media/module-M/0001-task/proof-policy.json",
                    },
                ],
            )
            port.mark_module_task_done(rt, "task-m-2")
            nxt = port.request_workflow_next(rt, seq=1)
            self.assertEqual(nxt["status"], "ARCHITECTURE_REQUIRED")
            pkg = rt["lastPackage"]
            self.assertEqual(pkg["contractVersion"], "M-v1")
            r1 = port.implementation_revision_digest(
                stand.impl_r1.root, stand.impl_r1.revision_paths()
            )
            self.assertEqual(pkg["implementationRevision"], r1)
            self.assertEqual(len(pkg["tasks"]), 2)
            self.assertTrue((stand.root / pkg["promptPath"]).is_file())
            dep_try = port.request_workflow_next(rt, seq=2, intent="dependent")
            self.assertEqual(dep_try.get("status"), "BLOCKED")
            self.assertIn(
                dep_try.get("reason"),
                ("architecture_not_approved", "module_acceptance_pending"),
            )

        with self.case("W10-01-b"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = stand.runtime(
                tasks=[
                    {
                        "id": "task-m-1",
                        "module": "module-M",
                        "status": "done",
                        "evidencePath": "media/module-M/0001-task/proof-run.json",
                    },
                    {
                        "id": "task-m-2",
                        "module": "module-M",
                        "status": "done",
                        "evidencePath": "media/module-M/0001-task/missing-proof.json",
                        "evidenceMissing": True,
                    },
                ]
            )
            nxt = port.request_workflow_next(rt, seq=1)
            self.assertEqual(nxt["status"], "BLOCKED")
            self.assertIn("evidence_absent", " ".join(nxt["data"].get("gaps", [])))

        with self.case("W10-01-x"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = stand.runtime(
                requirementsMap={
                    "rule-run-proof": {"required": True, "satisfied": True},
                    "rule-policy-proof": {"required": True, "satisfied": False},
                },
                finalRunId="run-final",
                acceptedRunId="run-local-only",
            )
            nxt = port.request_workflow_next(rt, seq=1)
            self.assertEqual(nxt["status"], "BLOCKED")
            gaps = nxt["data"].get("gaps", [])
            self.assertTrue(any("requirement_gap" in g for g in gaps))
            self.assertTrue(any("run_id_substitution" in g for g in gaps))
            rt_ok = stand.runtime()
            port.request_workflow_next(rt_ok, seq=1)
            pkg = rt_ok["lastPackage"]
            self.assertEqual(pkg["acceptedRunId"], pkg["finalRunId"])

    def test_W10_02(self) -> None:
        port = import_architecture_port()

        def prepared(stand: ModuleStand) -> dict:
            rt = stand.runtime()
            port.request_workflow_next(rt, seq=1)
            return rt

        with self.case("W10-02-a"):
            port = port or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = prepared(stand)
            port.register_architecture_decision(
                rt, {"actor": "senior", "verdict": "BLOCKED", "reason": "hold"}
            )
            port.release_slot(rt)
            dep = port.request_workflow_next(rt, seq=2, intent="dependent")
            self.assertEqual(dep["status"], "BLOCKED")

        with self.case("W10-02-b"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = prepared(stand)
            pkg = rt["lastPackage"]
            decision = {
                "actor": "senior",
                "verdict": "APPROVED",
                "packageDigest": pkg["packageDigest"],
                "implementationRevision": pkg["implementationRevision"],
                "contractVersion": pkg["contractVersion"],
            }
            port.register_architecture_decision(rt, decision)
            port.release_slot(rt)
            first = port.request_workflow_next(rt, seq=2)
            self.assertTrue(first["data"].get("assignmentOpened"))
            second = port.request_workflow_next(rt, seq=3)
            self.assertFalse(second["data"].get("assignmentOpened"))
            self.assertTrue(second["data"].get("replay"))
            dup = dict(decision)
            dup["allowRepeat"] = True
            port.register_architecture_decision(rt, dup)

        with self.case("W10-02-c"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = prepared(stand)
            pkg = rt["lastPackage"]
            stale = {
                "actor": "senior",
                "verdict": "APPROVED",
                "implementationRevision": "0" * 64,
                "packageDigest": pkg["packageDigest"],
                "contractVersion": "M-v1",
            }
            reg = port.register_architecture_decision(rt, stale)
            self.assertEqual(reg["status"], "BLOCKED")
            port.release_slot(rt)
            blocked = port.request_workflow_next(rt, seq=2, intent="dependent")
            self.assertEqual(blocked["status"], "BLOCKED")

        with self.case("W10-02-d"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = prepared(stand)
            port.register_architecture_decision(
                rt, {"actor": "senior", "verdict": "CHANGES_REQUIRED", "reason": "fix"}
            )
            port.release_slot(rt)
            self.assertEqual(
                port.request_workflow_next(rt, seq=2, intent="dependent")["status"], "BLOCKED"
            )

        with self.case("W10-02-x"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = prepared(stand)
            pkg = rt["lastPackage"]
            for decision in (
                {
                    "actor": "executor",
                    "verdict": "APPROVED",
                    "packageDigest": pkg["packageDigest"],
                    "implementationRevision": pkg["implementationRevision"],
                },
                {
                    "actor": "senior",
                    "verdict": "APPROVED",
                    "module": "module-N",
                    "packageDigest": pkg["packageDigest"],
                    "implementationRevision": pkg["implementationRevision"],
                    "contractVersion": "M-v1",
                },
                {
                    "actor": "senior",
                    "verdict": "APPROVED",
                    "packageDigest": "f" * 64,
                    "implementationRevision": pkg["implementationRevision"],
                    "contractVersion": "M-v1",
                },
            ):
                reg = port.register_architecture_decision(rt, decision)
                self.assertEqual(reg["status"], "BLOCKED")
            good = {
                "actor": "senior",
                "verdict": "APPROVED",
                "packageDigest": pkg["packageDigest"],
                "implementationRevision": pkg["implementationRevision"],
                "contractVersion": pkg["contractVersion"],
            }
            port.register_architecture_decision(rt, good)
            port.release_slot(rt)
            opened = port.request_workflow_next(rt, seq=2)
            self.assertEqual(opened["data"].get("task"), "task-dependent")
            self.assertTrue(opened["data"].get("assignmentOpened"))
            wait_stand = ModuleStand()
            self.addCleanup(wait_stand.close)
            wait = wait_stand.runtime()
            port.request_workflow_next(wait, seq=1)
            port.release_slot(wait)
            indep = port.request_workflow_next(wait, seq=2)
            self.assertEqual(indep["data"].get("task"), "task-independent")

    def test_W10_03(self) -> None:
        port = import_architecture_port()

        def approved_rt(stand: ModuleStand) -> dict:
            rt = stand.runtime()
            port.request_workflow_next(rt, seq=1)
            pkg = rt["lastPackage"]
            port.register_architecture_decision(
                rt,
                {
                    "actor": "senior",
                    "verdict": "APPROVED",
                    "packageDigest": pkg["packageDigest"],
                    "implementationRevision": pkg["implementationRevision"],
                    "contractVersion": pkg["contractVersion"],
                },
            )
            return rt

        with self.case("W10-03-a"):
            port = port or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = approved_rt(stand)
            port.apply_version_change(
                rt,
                {
                    "kind": "contract",
                    "contractVersion": "M-v2",
                    "content": json.dumps({"schema": 1, "version": "M-v2"}, sort_keys=True) + "\n",
                },
            )
            port.release_slot(rt)
            self.assertIsNone(port._effective_approval(rt))
            self.assertEqual(port.request_workflow_next(rt, seq=2)["status"], "ARCHITECTURE_REQUIRED")

        with self.case("W10-03-b"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = approved_rt(stand)
            port.apply_version_change(
                rt,
                {"kind": "implementation", "files": {"src/m/impl.js": "export const v = 99;\n"}},
            )
            r2 = port.implementation_revision_digest(
                stand.impl_r1.root, stand.impl_r1.revision_paths()
            )
            self.assertEqual(rt["implementationRevision"], r2)
            port.release_slot(rt)
            self.assertEqual(port.request_workflow_next(rt, seq=2)["status"], "ARCHITECTURE_REQUIRED")

        with self.case("W10-03-c"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = approved_rt(stand)
            port.apply_version_change(rt, {"kind": "metadata", "note": "recorded", "finalRunId": "run-accepted"})
            self.assertIsNotNone(port._effective_approval(rt))
            port.release_slot(rt)
            opened = port.request_workflow_next(rt, seq=2)
            self.assertEqual(opened["status"], "OK")
            self.assertEqual(opened["data"].get("task"), "task-dependent")

        with self.case("W10-03-x"):
            port = import_architecture_port() or self.fail("architecture port required")
            stand = ModuleStand()
            self.addCleanup(stand.close)
            rt = approved_rt(stand)
            port.apply_version_change(rt, {"kind": "accounting", "seq": 42})
            self.assertIsNotNone(port._effective_approval(rt))
            copy_rt = port.clone_runtime(rt)
            port.apply_version_change(
                copy_rt,
                {
                    "kind": "contract",
                    "contractVersion": "M-v2",
                    "content": '{"schema":1,"version":"M-v2","exports":["run"]}\n',
                },
            )
            self.assertIsNone(port._effective_approval(copy_rt))
            impl_copy = port.clone_runtime(rt)
            port.apply_version_change(
                impl_copy,
                {"kind": "implementation", "files": {"src/m/impl.js": "export const v = 3;\n"}},
            )
            self.assertIsNone(port._effective_approval(impl_copy))
            guard = port.manual_architecture_guard_issues(
                stand.root,
                {
                    "packagePath": rt["lastPackage"]["packagePath"],
                    "packageDigest": rt["lastPackage"]["packageDigest"],
                    "decisionPath": "decision.json",
                },
                package_tampered=True,
            )
            self.assertIn("package_manual_change", guard)


if __name__ == "__main__":
    unittest.main()