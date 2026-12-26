"""W18-02. Права на запуск, однократность нагрузки и неприкосновенность доказательств."""

from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

from w01_support import WORKFLOW_PY, parse_cli_envelope
from w03_support import EVENTS_REL, STATE_REL, queue_seq
from w15_support import (
    assert_cli,
    materialize_w90_assignment_plans,
    materialize_w90_execution_tree,
)
from w16_support import W16Stand, assert_cli_test


class WorkflowRunControls(unittest.TestCase):
    def _case(self, suffix):
        vid = f"W18-02-run-{suffix}"
        print(f"SUBTEST {vid}", flush=True)
        return self.subTest(vid)

    def _prepare(self, stand):
        task = "0018"
        root = stand.materialize_draft_task("STRICT", task_num=task)
        materialize_w90_execution_tree(stand)
        materialize_w90_assignment_plans(stand, root)
        plan_path = (Path(root).parent / "plan.json").as_posix()
        selection = json.loads(stand.read_text(plan_path))["selections"][0]
        plan = json.loads(stand.read_text(selection["planPath"]))
        # Дублирование вызова должно оставить второй маркер, даже если отчёт перезаписан.
        for case in plan["cases"]:
            body = stand.read_text(case["path"])
            self.assertIn("writeFileSync(", body)
            stand.write_text(case["path"], body.replace("writeFileSync", "appendFileSync"))
        markers = stand.enable_marker_dir(stand.marker_dir_rel("w18-run"))
        approval = stand.senior_approve(root, request_id="w18-run-approve")
        assert_cli(stand, approval, variant_id="w18-run-approve", op="approve")
        self.assertEqual("OK", approval["status"], approval)
        pkg = stand.drive_assignment(root, task, variant_id="w18-run")
        self.assertEqual(task, pkg["task"])
        self.assertEqual("TESTS", pkg["phase"])
        self.assertEqual("0100", pkg["step"][:4])
        self.assertEqual("in-progress", stand.step_status(str(Path(root).parent / "0100-tests.md")))
        self.markers = stand.root / markers
        self.selection_path = selection["planPath"]
        self.plan_path = plan_path
        self.context = {k: pkg[k] for k in ("assignment", "launch", "revision", "phase")}
        self.context.update(selectionId=selection["id"], scope="step")
        self.task = task

    def _request(self, stand, suffix):
        stem = f".cursor/tmp/w18-run-{suffix}"
        return {
            "schema": 1,
            "actor": "executor",
            "epic": "9001",
            "task": self.task,
            "step": "0100",
            "requestId": f"q-{suffix}",
            "expectedSeq": queue_seq(stand),
            "payload": {
                **self.context,
                "eventsPath": f"{stem}.jsonl",
                "resultsPath": f"{stem}.json",
                "runId": f"run-{suffix}",
            },
        }

    def _call(self, stand, request):
        # Не пересобирать expectedSeq из состояния при повторе исходного запроса.
        req = ".cursor/w18-test-request.json"
        stand.write_text(req, json.dumps(request))
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), "test", "--request", req],
            cwd=stand.root, env={**os.environ, **stand.stand_env},
            capture_output=True, text=True, timeout=240,
        )
        reply = parse_cli_envelope(proc.stdout)
        self.assertIsNotNone(reply, proc.stderr[-500:] or proc.stdout[-500:])
        assert_cli_test(stand, reply, variant_id=request["requestId"], exit_code=proc.returncode)
        return reply

    def _snapshot(self, stand, request):
        payload = request["payload"]
        paths = {stand.root / p for p in (
            STATE_REL, self.plan_path, self.selection_path, payload["resultsPath"], payload["eventsPath"],
        )}
        paths.update((stand.root / EVENTS_REL).glob("*.json"))
        paths.update(self.markers.iterdir())
        return {p.relative_to(stand.root): p.read_bytes() if p.exists() else None for p in paths}

    def _expect_no_effect(self, stand, request, status, reason):
        before = self._snapshot(stand, request)
        seq = queue_seq(stand)
        reply = self._call(stand, request)
        self.assertEqual((status, reason), (reply["status"], reply["reason"]))
        self.assertEqual(seq, queue_seq(stand))
        self.assertEqual(before, self._snapshot(stand, request))

    def _success(self, stand, request):
        reply = self._call(stand, request)
        self.assertEqual(("OK", "test_completed"), (reply["status"], reply["reason"]), reply)
        self.assertEqual(request["payload"]["runId"], reply["data"]["runId"])
        markers = {p.name: p.read_bytes() for p in self.markers.iterdir()}
        self.assertEqual({f"W90-01-{v}.marker": b"ran\n" for v in ("base", "push-true")}, markers)
        report = json.loads(stand.read_text(request["payload"]["resultsPath"]))
        self.assertEqual(self.context["assignment"], report["assignment"])
        self.assertEqual(self.context["launch"], report["launch"])
        self.assertEqual(self.context["revision"], report["revision"])
        self.assertEqual(2, len(report["assignedKeys"]))
        self.assertCountEqual(report["assignedKeys"], report["discoveredKeys"])
        self.assertCountEqual(report["assignedKeys"], report["finishedKeys"])
        events = stand.read_events(request["payload"]["eventsPath"])
        self.assertEqual(["PASS", "PASS"], [e["outcome"] for e in events if e["kind"] == "finish"])
        return reply

    def test_W18_02_run_replay(self):
        with W16Stand() as stand:
            self._prepare(stand)
            request = self._request(stand, "once")
            reply = self._success(stand, request)
            with self._case("receipt"):
                events = [json.loads(p.read_bytes()) for p in (stand.root / EVENTS_REL).glob("*.json")]
                tail = sorted((ev for ev in events if ev["seq"] > request["expectedSeq"]), key=lambda ev: ev["seq"])
                self.assertEqual(["test_intent", "test_receipt"], [ev["kind"] for ev in tail])
                self.assertEqual(reply["seq"], tail[-1]["seq"])
                self.assertEqual(reply["seq"], queue_seq(stand))
                for event in tail:
                    self.assertEqual(self.task, event["scope"]["task"])
                    self.assertEqual(request["payload"]["runId"], event["result"]["runId"])
            with self._case("replay"):
                before = self._snapshot(stand, request)
                again = self._call(stand, request)
                self.assertEqual(before, self._snapshot(stand, request))
                self.assertEqual(("OK", "test_completed", "WAIT", reply["seq"]),
                                 (again["status"], again["reason"], again["action"], again["seq"]))
                self.assertIs(True, again["data"]["replay"])
                for key in ("runId", "eventsPath", "resultsPath"):
                    self.assertEqual(reply["data"][key], again["data"][key])
            with self._case("mismatch"):
                changed = {**request, "payload": {**request["payload"], "timeout": 120}}
                self._expect_no_effect(stand, changed, "DENIED", "request_id_mismatch")

    def test_W18_02_run_paths(self):
        for suffix in ("prior-result", "prior-events", "plan", "selection", "same-file", "outside"):
            with self._case(suffix), W16Stand() as stand:
                self._prepare(stand)
                req = self._request(stand, suffix)
                body = req["payload"]
                if suffix in ("prior-result", "prior-events"):
                    path = body["resultsPath" if suffix == "prior-result" else "eventsPath"]
                    stand.write_text(path, '{"runId":"other"}\n')
                elif suffix == "plan":
                    body["resultsPath"] = self.plan_path
                elif suffix == "selection":
                    body["eventsPath"] = self.selection_path
                elif suffix == "same-file":
                    body["resultsPath"] = body["eventsPath"]
                else:
                    body["resultsPath"] = "dev/foreign-results.json"
                self._expect_no_effect(stand, req, "INVALID", "test_output_path")

    def test_W18_02_run_assignment(self):
        for field in ("assignment", "launch", "revision"):
            with self._case(field), W16Stand() as stand:
                self._prepare(stand)
                req = self._request(stand, field)
                body = req["payload"]
                body[field] = {"assignment": "A999", "launch": "L999", "revision": "0" * 64}[field]
                self.assertNotEqual(self.context[field], body[field])
                self._expect_no_effect(stand, req, "DENIED", f"{field}_mismatch")
        with self._case("omit-task"), W16Stand() as stand:
            self._prepare(stand)
            # Форма самостоятельного W06 не даёт обходить уже занятое назначение.
            req = self._request(stand, "without-task")
            del req["task"], req["step"]
            for key in ("assignment", "launch", "revision", "scope", "phase"):
                del req["payload"][key]
            req["payload"]["planPath"] = self.selection_path
            self._expect_no_effect(stand, req, "BLOCKED", "test_selection_scope")
