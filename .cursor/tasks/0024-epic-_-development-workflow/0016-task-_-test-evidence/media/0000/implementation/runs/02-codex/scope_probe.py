"""Verify that submitting a local PASS cannot replace the assigned final run."""
import unittest
import assignment_probe as base


class ScopeProbe(unittest.TestCase):
    def test_distinct_final(self):
        fixture = base.AssignmentProbe("test_I16_B4")
        self.addCleanup(fixture.doCleanups)
        fixture.setUp()
        results = {}
        actual_probe = fixture.probe

        def capture(rid, selection, **opts):
            results[rid] = actual_probe(rid, selection, **opts)
            return results[rid]

        fixture.probe = capture
        fixture.test_I16_B4()
        stand = fixture.stand
        initial = base.queue_seq(stand)
        for rid in ("b4-valid-0200", "b4-valid-0300", "b4-final"):
            proof = results[rid]
            payload = {"resultPath": proof["resultsPath"], "eventsPath": proof["eventsPath"], "digest": proof["digest"]}
            response = stand.run_op("submit", payload, task=fixture.task, actor="orchestrator",
                                    expected_seq=initial, request_id="submit-" + rid)
            accepted = rid == "b4-final"
            print(rid, response["status"], response["reason"], stand.last_proc.returncode, base.queue_seq(stand))
            self.assertEqual(response["status"], "OK" if accepted else "BLOCKED")
            self.assertEqual(stand.last_proc.returncode, 0 if accepted else 4)
            self.assertEqual(base.queue_seq(stand), initial + int(accepted))


if __name__ == "__main__":
    unittest.main(verbosity=2)
