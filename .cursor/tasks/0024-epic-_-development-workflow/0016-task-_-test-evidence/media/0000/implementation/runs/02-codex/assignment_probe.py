"""I16-B3/B4. Публичный CLI, временные стенды W16, внешний лимит 600 с."""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import unittest
import uuid
from pathlib import Path

CURSOR = next(p for p in Path(__file__).resolve().parents if p.name == ".cursor")
sys.path.insert(0, str(CURSOR / "scripts" / "tests"))

import test_w16
from w01_support import WORKFLOW_PY
from w03_support import STATE_REL, queue_seq
from w06_support import require_free_tests_container_slot
from w15_support import assert_cli, snapshot_paths
from w16_support import W16Stand, assert_test_completed_with_markers, load_fixture, new_process_read_stand


class AssignmentProbe(unittest.TestCase):
    def setUp(self):
        require_free_tests_container_slot(context=self.id())
        stand = self.stand = W16Stand()
        self.addCleanup(stand.close)
        self.server = stand.docker_inspect_server()
        self.addCleanup(self.assert_server_unchanged)
        self.plan = load_fixture("plan-w16-two-in-file.json")
        self.root, self.task, self.assignment, _ = stand.prepare_assigned_w16(variant_id=self._testMethodName)

    def assert_server_unchanged(self):
        after = self.stand.docker_inspect_server()
        print(json.dumps({"serverBefore": self.server, "serverAfter": after}), flush=True)
        self.assertEqual(self.server, after)

    def probe(self, rid, selection, *, phase, step=None, scope="step", expected_seq=None,
              expected=("OK", "test_completed", 0), plan=None):
        stand = self.stand
        marker = stand.enable_marker_dir(stand.marker_dir_rel(rid))
        events, results = f".cursor/tmp/{rid}.jsonl", f".cursor/tmp/{rid}.json"
        before = snapshot_paths(stand, self.root)
        seq = queue_seq(stand)
        request = {
            "schema": 1, "actor": "executor", "epic": "9001", "task": self.task,
            "requestId": rid, "expectedSeq": seq if expected_seq is None else expected_seq,
            "payload": {
                "selectionId": selection, "phase": phase, "scope": scope,
                "eventsPath": events, "resultsPath": results, "runId": rid,
            },
        }
        if step is not None:
            request["step"] = step
        self.assertFalse(any((stand.root / marker).iterdir()))
        self.assertFalse(any((stand.root / rel).exists() for rel in (events, results)))
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), "test", "--request", "-"],
            cwd=stand.root, input=json.dumps(request), text=True,
            env={**os.environ, **stand.stand_env}, capture_output=True, timeout=210,
        )
        stand.last_proc = proc
        response = json.loads(proc.stdout)
        actual = response["status"], response["reason"], proc.returncode
        marks = sorted(p.name for p in (stand.root / marker).iterdir())
        check = new_process_read_stand(stand, [STATE_REL, events, results, ".cursor/workflow-test-lock.json"])
        state = json.loads(check[STATE_REL])
        unchanged = before == snapshot_paths(stand, self.root)
        print(json.dumps({
            "request": request, "status": actual[0], "reason": actual[1], "exit": actual[2],
            "activeStep": state["activePackage"]["step"],
            "seqBefore": seq, "seqAfter": state["seq"], "journalUnchanged": unchanged,
            "markers": marks, "eventsWritten": check[events] is not None,
            "resultsWritten": check[results] is not None,
        }, ensure_ascii=False), flush=True)
        assert_cli(stand, response, variant_id=rid, op="test")
        self.assertEqual(actual, expected, response)
        self.assertEqual(state["activePackage"]["assignment"], self.assignment["assignment"])
        self.assertEqual(state["activePackage"]["phase"], phase)
        if expected[0] != "OK":
            self.assertEqual(marks, [])
            self.assertIsNone(check[events])
            self.assertIsNone(check[results])
            self.assertIsNone(check[".cursor/workflow-test-lock.json"])
            self.assertTrue(unchanged)
            self.assertEqual(seq, state["seq"])
            return response

        selected = self.plan if plan is None else plan
        ids = [case["id"] for case in selected["cases"]]
        self.assertEqual(marks, sorted(f"{key}.marker" for key in ids))
        self.assertTrue(check[events] and check[results])
        report = assert_test_completed_with_markers(
            stand, response, variant_id=rid, marker_rel=marker, case_ids=ids,
            events_rel=events, results_rel=results, plan=selected,
        )
        self.assertEqual(report["selectionId"], selection)
        self.assertEqual(report["runId"], rid)
        return {
            "runId": rid, "selectionId": selection, "resultsPath": results,
            "eventsPath": events, "digest": hashlib.sha256((stand.root / results).read_bytes()).hexdigest(),
            "log": stand.write_cli_log(f".cursor/tmp/{rid}.log"), "revision": report.get("revision"),
            "assignment": self.assignment["assignment"], "launch": self.assignment["launch"],
        }

    def test_I16_B3(self):
        self.assertEqual(queue_seq(self.stand), 4)
        stale = self.probe("b3-stale", "SEL-W16-01", phase="TESTS", expected_seq=0,
                           expected=("DENIED", "seq_mismatch", 3))
        self.assertEqual(stale["seq"], 4)
        self.probe("b3-current", "SEL-W16-01", phase="TESTS")
        foreign = self.stand.ensure_foreign_tests_container(f"b3-foreign-{uuid.uuid4().hex}")
        self.probe("b3-busy", "SEL-W16-01", phase="TESTS",
                   expected=("BLOCKED", "container_owner_mismatch", 4))
        self.assertEqual(self.stand.docker_inspect_tests(), foreign)

    def transition(self, op, filename, evidence=None):
        step = filename[:4]
        path = str(Path(self.root).with_name(filename))
        payload = {"step": step, "path": path}
        if evidence is not None:
            payload["evidence"] = evidence
        rid = f"b4-{op}-{step}"
        response = self.stand.run_op(op, payload, actor="executor", task=self.task, step=step,
                                     request_id=rid, expected_seq=queue_seq(self.stand))
        assert_cli(self.stand, response, variant_id=rid, op=op)
        self.assertEqual(response["status"], "OK", response)
        self.assertEqual(self.stand.step_status(path), "done" if evidence else "in-progress")
        if evidence is None:
            state = json.loads(new_process_read_stand(self.stand, [STATE_REL])[STATE_REL])
            self.assertEqual(state["activePackage"]["step"], step)

    def test_I16_B4(self):
        self.assignment = test_w16.WorkflowW16Tests()._accept_w16_03_tests(
            self.stand, task_root=self.root, task_num=self.task, assign=self.assignment,
            variant_id="b4", plan=self.plan,
        )
        steps = ["0200-core.md", "0300-boundary.md"]
        plans = {}
        for number, letter, filename in (("02", "A", steps[0]), ("03", "B", steps[1])):
            selection = f"SEL-W16-{number}"
            plans[selection] = test_w16._one_case_plan(
                run_id=f"b4-plan-{number}", selection_id=selection,
                path=f"test/fixtures/workflow-plan-stand/w16/only-marker-{letter.lower()}.test.mjs",
                full_name=f"[W16-S1-{letter}] single marker {letter}", case_id=f"W16-S1-{letter}",
            )
            self.stand.materialize_w16_assignment_plan(
                self.root, selection_id=selection, plan=plans[selection],
                plan_name=f"b4-{number}.json", step_file=filename,
            )
        self.transition("step-start", steps[0])
        for rid, step in (("b4-explicit", "0300"), ("b4-implicit", None)):
            self.probe(rid, "SEL-W16-03", phase="IMPLEMENTATION", step=step,
                       expected=("BLOCKED", "test_selection_scope", 4))
        first = self.probe("b4-valid-0200", "SEL-W16-02", phase="IMPLEMENTATION", plan=plans["SEL-W16-02"])
        self.transition("step-complete", steps[0], first)
        self.transition("step-start", steps[1])
        second = self.probe("b4-valid-0300", "SEL-W16-03", phase="IMPLEMENTATION", plan=plans["SEL-W16-03"])
        self.transition("step-complete", steps[1], second)
        self.stand.materialize_w16_assignment_plan(
            self.root, selection_id="SEL-W16-TASK", plan=self.plan, plan_name="b4-task.json", scope="task",
        )
        self.probe("b4-final", "SEL-W16-TASK", phase="IMPLEMENTATION", scope="task")


if __name__ == "__main__":
    unittest.main(verbosity=2)
