"""Контроли привязки решений к задаче, вызову и исполнителю через публичный CLI."""
from __future__ import annotations

import unittest

from w03_support import queue_seq
from w15_support import (
    REVISION_DEFAULT, W15Stand, assert_cli, decision_rel, full_review_summary,
    task_yaml_status,
)


class WorkflowAuthorityControls(unittest.TestCase):
    def case(self, name):
        print(f"SUBTEST {name}", flush=True)
        return self.subTest(name)

    def stand(self, factory=W15Stand):
        stand = factory()
        self.addCleanup(stand.close)
        return stand

    @staticmethod
    def projections(stand):
        tasks = stand.root / ".cursor/tasks"
        return {p.relative_to(tasks): p.read_bytes() for p in tasks.rglob("*") if p.is_file()}

    def refused(self, stand, op, payload, name, *, status, reason, **kw):
        before = self.projections(stand)
        seq = queue_seq(stand)
        response = stand.run_op(op, payload, request_id=name, expected_seq=seq, **kw)
        assert_cli(stand, response, variant_id=name, op=op)
        self.assertEqual((response["status"], response["reason"]), (status, reason), response)
        self.assertEqual(queue_seq(stand), seq)
        self.assertEqual(self.projections(stand), before)

    def test_W18_02_approval(self):
        stand = self.stand()
        path, task = stand.create_draft_task("STRICT", slug="0001-task-_-alpha", request_id="authority-a")
        other, target = stand.create_draft_task("STRICT", slug="0001-task-_-beta", request_id="authority-b")
        self.assertNotEqual(task, target)
        payload = {"path": path, "revision": REVISION_DEFAULT, "decisionPath": decision_rel()}
        name = "W18-02-approve-other-task"
        with self.case(name):
            self.refused(stand, "approve", payload, name, actor="senior", task=target,
                         status="DENIED", reason="task_mismatch")
        with self.case("W18-02-approve-matched"):
            result = stand.senior_approve(path, request_id="authority-ok")
            assert_cli(stand, result, variant_id="W18-02-approve-matched", op="approve")
            self.assertEqual(result["status"], "OK", result)
            self.assertEqual(task_yaml_status(stand, path), "planned")
            self.assertEqual(task_yaml_status(stand, other), "draft")
        name = "W18-02-approve-not-draft"
        with self.case(name):
            self.refused(stand, "approve", payload, name, actor="senior", task=task,
                         status="DENIED", reason="not_draft")

    def test_W18_02_owner_decision(self):
        for label, value in (("text", "false"), ("integer", 1), ("array", [True])):
            name = f"W18-02-new-launch-{label}"
            with self.case(name):
                stand = self.stand()
                draft, _ = stand.create_draft_task(
                    "STRICT", slug="0001-task-_-owner", request_id=f"{name}-draft")
                approved = stand.senior_approve(draft, request_id=f"{name}-approve")
                self.assertEqual(approved["status"], "OK", approved)
                self.refused(stand, "new-launch", {"previousLaunch": "L1", "ownerDecision": value,
                             "reason": "повтор"}, name, actor="orchestrator",
                             status="INVALID", reason="new_launch_payload")

    def test_W18_02_issued_review(self):
        from w16_support import W16Stand
        from w17_support import register_role
        from w18_support import _standard_task_at_combined_review

        stand = self.stand(W16Stand)
        _, task, _, review, _ = _standard_task_at_combined_review(stand, variant_id="auth-combined")
        self.assertEqual(review["role"], "reviewer")
        valid = full_review_summary(task=task, data=review, verdict="PASS", phase="COMBINED")
        valid.update(executorId="executor-auth-combined-reg", reviewerId="reviewer-auth-review")
        for key, value, reason in (
            ("unregistered", None, "review_not_registered"),
            ("task", "9999", "task_mismatch"),
            ("phase", "TESTS", "phase_mismatch"),
            ("launch", "L9", "launch_mismatch"),
            ("reviewerId", "other-reviewer", "reviewer_mismatch"),
            ("executorId", "other-executor", "executor_mismatch"),
            ("criteria", [], "pass_ineligible"),
            ("cases", [], "pass_ineligible"),
            ("filesChecked", [], "pass_ineligible"),
        ):
            name = f"W18-02-review-{key}"
            with self.case(name):
                data = valid if key == "unregistered" else {**valid, key: value}
                path = f".cursor/{name}.json"
                digest = stand.write_review_summary(path, data)
                self.refused(stand, "review", {"reportPath": path, "digest": digest}, name,
                             actor="orchestrator", status="DENIED", reason=reason)
            if key == "unregistered":
                register_role(stand, task, review, request_id="auth-review")
        with self.case("W18-02-review-valid"):
            path = ".cursor/auth-valid.json"
            digest = stand.write_review_summary(path, valid)
            result = stand.run_op("review", {"reportPath": path, "digest": digest},
                                  actor="orchestrator", request_id="auth-valid", expected_seq=queue_seq(stand))
            assert_cli(stand, result, variant_id="W18-02-review-valid", op="review")
            self.assertEqual(result["status"], "OK", result)
