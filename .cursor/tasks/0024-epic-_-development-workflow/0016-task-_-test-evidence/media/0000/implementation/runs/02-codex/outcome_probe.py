"""I16-B2. Run the real CLI, then vary one terminal fact per refusal."""
import hashlib
import json
import unittest

import assignment_probe as base


class OutcomeProbe(unittest.TestCase):
    def test_reject_incomplete_outcomes(self):
        fixture = base.AssignmentProbe("test_I16_B3")
        self.addCleanup(fixture.doCleanups)
        fixture.setUp()
        proof = fixture.probe("b2-original", "SEL-W16-01", phase="TESTS")
        s = fixture.stand
        task = fixture.task
        results = s.root / proof["resultsPath"]
        events = s.root / proof["eventsPath"]
        orig_report, orig_events = results.read_bytes(), events.read_bytes()
        before = base.snapshot_paths(s, fixture.root)
        seq = base.queue_seq(s)

        def attempt(op, name):
            digest = hashlib.sha256(results.read_bytes()).hexdigest()
            if op == "step-complete":
                payload = {"step": "0100", "evidence": dict(proof, digest=digest)}
                opts = {"actor": "executor", "step": "0100"}
            else:
                payload = {"resultPath": proof["resultsPath"], "eventsPath": proof["eventsPath"], "digest": digest}
                opts = {"actor": "orchestrator"}
            response = s.run_op(op, payload, task=task, expected_seq=base.queue_seq(s),
                                request_id=f"b2-{name}-{op}", **opts)
            print(name, op, response["status"], response["reason"],
                  response.get("data", {}).get("issues"), s.last_proc.returncode,
                  "seq", base.queue_seq(s), flush=True)
            if name == "restored":
                self.assertEqual(response["status"], "OK", response)
                self.assertEqual(s.last_proc.returncode, 0)
            else:
                self.assertEqual(response["status"], "BLOCKED", response)
                self.assertEqual(s.last_proc.returncode, 4)
                self.assertIn("terminal_not_pass" if name == "no-terminal" else "outcome", str(response["data"]))
                self.assertEqual(seq, base.queue_seq(s))
                self.assertEqual(before, base.snapshot_paths(s, fixture.root))

        for name in ("no-result", "no-terminal", "no-finish-outcome", "CANCELLED", "MISSING", "restored"):
            report = json.loads(orig_report)
            records = [json.loads(line) for line in orig_events.splitlines()]
            first = next(event for event in records if event["kind"] == "finish")
            if name == "no-result":
                report["outcomes"].pop(next(iter(report["outcomes"])))
            elif name == "no-terminal":
                del report["terminal"]["outcome"]
            elif name == "no-finish-outcome":
                del first["outcome"]
            elif name != "restored":
                first["outcome"] = name
            results.write_bytes(orig_report if report == json.loads(orig_report) else json.dumps(report).encode())
            if name in ("CANCELLED", "MISSING", "no-finish-outcome"):
                events.write_text("".join(json.dumps(e) + "\n" for e in records))
            else:
                events.write_bytes(orig_events)
            attempt("step-complete", name)
            attempt("submit", name)
        self.assertEqual(base.queue_seq(s), seq + 2)


if __name__ == "__main__":
    unittest.main(verbosity=2)
