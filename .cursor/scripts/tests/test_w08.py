"""TESTS WF-08: ревью, происхождение замечаний, бюджет."""

from __future__ import annotations

import copy
import hashlib
import json
import unittest

import w01_support  # noqa: F401
import w03_support  # noqa: F401
import w04_support  # noqa: F401
import w05_support  # noqa: F401
import w06_support  # noqa: F401
import w07_support  # noqa: F401

from w01_support import CONTRACT_LIMITS
from w03_support import count_journal_events
from w08_support import (
    W08Stand,
    drop_mandatory_from_files,
    import_review_port,
    is_contract_red_reason,
    load_fixture,
    run_budget_delta_paired_control,
    run_origin_paired_control,
    run_verdict_paired_control,
    strip_related_checks,
)


class WorkflowW08Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W08_01_sensitivity(self) -> None:
        run_verdict_paired_control("W08-01-sensitivity")

    def test_W08_02_sensitivity(self) -> None:
        run_origin_paired_control("W08-02-sensitivity")

    def test_W08_03_sensitivity(self) -> None:
        run_budget_delta_paired_control("W08-03-sensitivity")

    def test_W08_01(self) -> None:
        port = import_review_port()
        pkg_complete = load_fixture("review-package-complete.json")
        pkg_incomplete = load_fixture("review-package-incomplete.json")

        with self.case("W08-01-a"):
            if port is None:
                self.fail("RED: workflow_v2.review отсутствует — ожидаемый дефект до IMPLEMENTATION")
            stand = W08Stand()
            self.addCleanup(stand.close)
            prove = getattr(port, "prove_review_red", None)
            if not callable(prove):
                self.fail("RED: prove_review_red не опубликован")
            outcome = prove(fixture_root=str(stand.root))
            if outcome.get("status") != "RED":
                self.fail(f"ожидался контрактный RED, получено {outcome!r}")

        with self.case("W08-01-b"):
            port = import_review_port() or self.fail("review port required")
            admission = port.admit_review_call(pkg_complete, called=True)
            self.assertTrue(admission["allowed"])
            summary = load_fixture("review-summary-changes.json")
            self.assertEqual(summary["verdict"], "CHANGES_REQUIRED")
            self.assertTrue(port.open_blocking_findings(summary["findings"]))

        with self.case("W08-01-c"):
            port = import_review_port() or self.fail("review port required")
            bundle = load_fixture("review-summary-conflict-blocked.json")
            self.assertEqual(bundle["conflict"]["verdict"], "CONTRACT_CONFLICT")
            self.assertEqual(bundle["blocked"]["verdict"], "BLOCKED")
            v_conflict = port.derive_verdict_from_findings(
                bundle["conflict"]["findings"], contract_conflict=True
            )
            v_blocked = port.derive_verdict_from_findings(
                [], external_blocked=True
            )
            self.assertEqual(v_conflict, "CONTRACT_CONFLICT")
            self.assertEqual(v_blocked, "BLOCKED")

        with self.case("W08-01-x"):
            port = import_review_port() or self.fail("review port required")
            pkg = load_fixture("review-package-complete.json")
            summary = load_fixture("review-summary-x-pass.json")
            pkg_x = copy.deepcopy(pkg)
            pkg_x["mandatoryFiles"] = [
                ".cursor/scripts/workflow_v2/envelope.py",
                ".cursor/scripts/workflow.py",
                ".cursor/workflow.json",
            ]
            pkg_x["criteria"] = list(summary["criteria"])
            pkg_x["cases"] = list(summary["cases"])
            self.assertEqual([], port.reject_incomplete_pass(summary, package=pkg_x))
            incomplete = strip_related_checks(summary)
            issues = port.reject_incomplete_pass(incomplete, package=pkg_x)
            self.assertIn("related_checks_incomplete", issues)
            trimmed = drop_mandatory_from_files(summary, ".cursor/workflow.json")
            issues2 = port.reject_incomplete_pass(trimmed, package=pkg_x)
            self.assertIn("incomplete_coverage", issues2)
            spend_before = port.admit_review_call(pkg_incomplete, called=False)
            self.assertFalse(spend_before["spendReview"])
            spend_after = port.admit_review_call(pkg_complete, called=True)
            self.assertTrue(spend_after["spendReview"])
            state = {"reviewIndex": 0, "reviewsConducted": 0, "attemptsConsumed": 0}
            after = port.apply_budget_event(
                state,
                {"kind": "review_call", "verdict": "PASS"},
            )
            self.assertEqual(after["reviewsConducted"], 1)

    def test_W08_02(self) -> None:
        port = import_review_port()

        with self.case("W08-02-a"):
            port = port or self.fail("review port required")
            seq = load_fixture("review-origin-sequences.json")
            first = seq["first"]
            self.assertEqual(len(first["findings"]), 3)
            blockers = port.open_blocking_findings(first["findings"])
            self.assertEqual(len(blockers), 2)

        with self.case("W08-02-b"):
            port = import_review_port() or self.fail("review port required")
            seq = load_fixture("review-origin-sequences.json")
            merged = port.merge_open_findings(seq["first"]["findings"], seq["repeat"]["findings"])
            ids = {f["id"] for f in merged}
            self.assertIn("F-b", ids)
            b_items = [f for f in merged if f["id"] == "F-b"]
            self.assertEqual(b_items[0].get("state"), "OPEN")

        with self.case("W08-02-c"):
            port = import_review_port() or self.fail("review port required")
            seq = load_fixture("review-origin-sequences.json")
            missed = next(f for f in seq["repeat"]["findings"] if f["id"] == "F-missed")
            self.assertTrue(
                port.confirm_missed(
                    missed,
                    prior_revision="impl-r0",
                    defect_available=True,
                )
            )
            unconfirmed = seq["missed_unconfirmed"]
            self.assertFalse(
                port.confirm_missed(
                    unconfirmed,
                    prior_revision="impl-r0",
                    defect_available=False,
                    id_match_only=True,
                )
            )

        with self.case("W08-02-d"):
            port = import_review_port() or self.fail("review port required")
            stand = W08Stand()
            self.addCleanup(stand.close)
            media = stand.media_stage_root("0000", "implementation")
            media.mkdir(parents=True, exist_ok=True)
            seq = load_fixture("review-origin-sequences.json")
            first_bytes = json.dumps(seq["first"], sort_keys=True).encode("utf-8")
            repeat_bytes = json.dumps(seq["repeat"], sort_keys=True).encode("utf-8")
            summaries = [seq["first"], seq["repeat"]]
            rebuilt = port.rebuild_derivatives(summaries, media_root=media)
            self.assertGreaterEqual(len(rebuilt["cards"]), 3)
            index_path = media / "findings" / "index.json"
            self.assertTrue(index_path.is_file())
            if index_path.exists():
                import shutil
                shutil.rmtree(media / "findings")
            port.rebuild_derivatives(summaries, media_root=media)
            self.assertEqual(first_bytes, json.dumps(seq["first"], sort_keys=True).encode("utf-8"))
            self.assertEqual(repeat_bytes, json.dumps(seq["repeat"], sort_keys=True).encode("utf-8"))

        with self.case("W08-02-e"):
            port = import_review_port() or self.fail("review port required")
            pure = port.budget_deltas({"kind": "review_missed", "executorBlocking": False})
            mixed = port.budget_deltas({"kind": "review_missed", "executorBlocking": True})
            self.assertEqual(pure, (1, 0))
            self.assertEqual(mixed, (1, 1))

        with self.case("W08-02-x"):
            port = import_review_port() or self.fail("review port required")
            seq = load_fixture("review-origin-sequences.json")
            conflict = port.derive_verdict_from_findings(
                [{"severity": "BLOCKER", "state": "OPEN"}],
                contract_conflict=True,
            )
            self.assertEqual(conflict, "CONTRACT_CONFLICT")
            missed = next(f for f in seq["repeat"]["findings"] if f["origin"] == "MISSED")
            self.assertEqual(missed.get("missedProof", {}).get("priorRevision"), "impl-r0")

    def test_W08_03(self) -> None:
        port = import_review_port()
        sequences = load_fixture("budget-sequences.json")
        initial = {
            "reviewIndex": 0,
            "reviewsConducted": 0,
            "attemptsConsumed": 0,
            "earlySwitch": False,
        }

        with self.case("W08-03-a"):
            port = port or self.fail("review port required")
            state = port.apply_budget_sequence(initial, sequences["last_pass"], limits=CONTRACT_LIMITS)
            self.assertFalse(state.get("stopped"))
            last = port.next_assignment_after_budget(state, limits=CONTRACT_LIMITS)
            self.assertIn(last["action"], ("assign", "stop"))

        with self.case("W08-03-b"):
            port = import_review_port() or self.fail("review port required")
            state = port.apply_budget_sequence(
                initial, sequences["eighth_no_pass"], limits=CONTRACT_LIMITS
            )
            self.assertTrue(state.get("stopped"))
            nxt = port.next_assignment_after_budget(state, limits=CONTRACT_LIMITS)
            self.assertEqual(nxt["action"], "stop")

        with self.case("W08-03-c"):
            port = import_review_port() or self.fail("review port required")
            state = port.apply_budget_sequence(initial, sequences["infra_stop"], limits=CONTRACT_LIMITS)
            self.assertTrue(state.get("stopped"))
            self.assertEqual(state.get("stopReason"), "infra_repeat")
            state2 = port.apply_budget_sequence(
                initial, sequences["early_switch"], limits=CONTRACT_LIMITS
            )
            self.assertTrue(state2.get("earlySwitch"))

        with self.case("W08-03-d"):
            port = import_review_port() or self.fail("review port required")
            ok = port.apply_budget_sequence(initial, sequences["mixed_route"], limits=CONTRACT_LIMITS)
            self.assertFalse(ok.get("stopped"))
            bad_seq = list(sequences["mixed_route"])
            bad_seq[-1] = {"kind": "review_call", "verdict": "CHANGES_REQUIRED", "executorFault": True}
            bad = port.apply_budget_sequence(initial, bad_seq, limits=CONTRACT_LIMITS)
            self.assertTrue(bad.get("stopped"))

        with self.case("W08-03-e"):
            port = import_review_port() or self.fail("review port required")
            ok = port.apply_budget_sequence(
                initial, sequences["seven_missed_pass"], limits=CONTRACT_LIMITS
            )
            self.assertFalse(ok.get("stopped"))
            self.assertEqual(ok["reviewsConducted"], 8)
            stop = port.apply_budget_sequence(
                initial, sequences["eighth_missed_stop"], limits=CONTRACT_LIMITS
            )
            self.assertTrue(stop.get("stopped"))

        with self.case("W08-03-x"):
            port = import_review_port() or self.fail("review port required")
            for event in sequences["x_missed_pairs"]:
                dr, da = port.budget_deltas(event)
                if event.get("executorBlocking"):
                    self.assertEqual((dr, da), (1, 1))
                else:
                    self.assertEqual((dr, da), (1, 0))
            repair = port.apply_budget_sequence(initial, sequences["repair_no_spend"], limits=CONTRACT_LIMITS)
            self.assertEqual(repair["reviewsConducted"], 0)
            stand = W08Stand()
            self.addCleanup(stand.close)
            events_before = count_journal_events(stand)
            self.assertEqual(events_before, 0)
            from w01_support import WORKFLOW_PY
            import subprocess
            import sys

            incomplete_rel = ".cursor/review-fixture/package-incomplete.json"
            digest = hashlib.sha256((stand.root / incomplete_rel).read_bytes()).hexdigest()
            req = {
                "schema": 1,
                "epic": "9001",
                "actor": "orchestrator",
                "requestId": "w08-03-x-cli-review",
                "expectedSeq": 0,
                "payload": {"reportPath": incomplete_rel, "digest": digest},
            }
            req_path = stand.root / ".cursor" / "w08-review-req.json"
            req_path.write_text(json.dumps(req), encoding="utf-8")
            proc = subprocess.run(
                [sys.executable, "-B", str(WORKFLOW_PY), "review", "--request", ".cursor/w08-review-req.json"],
                cwd=stand.root,
                capture_output=True,
                text=True,
                timeout=30,
            )
            cli = json.loads(proc.stdout) if proc.stdout.strip() else {"reason": "empty", "status": "ERROR"}
            if cli.get("reason") == "unknown_command":
                raise AssertionError(f"W08-03-x: CLI review недоступен, бюджет порта не подтверждён CLI: {cli!r}")
            self.assertNotEqual(cli.get("status"), "OK", msg=cli)
            self.assertIn(
                cli.get("reason"),
                {"repair_evidence", "REPAIR_EVIDENCE", "incomplete_package", "review_incomplete"},
            )
            state_path = stand.root / ".cursor" / "tasks" / "9001-epic-_-workflow-stand" / "media" / "queue" / "state.json"
            if state_path.is_file():
                state = json.loads(state_path.read_text(encoding="utf-8"))
                conducted = int((state.get("budgets") or {}).get("reviewsConducted") or state.get("reviewsConducted") or 0)
                self.assertEqual(conducted, 0)


if __name__ == "__main__":
    unittest.main()