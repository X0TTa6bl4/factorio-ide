"""TESTS WF-09: локальный автокоммит, изоляция, resume."""

from __future__ import annotations

import json
import unittest

import w03_support  # noqa: F401
import w08_support  # noqa: F401

from w09_support import (
    GitRepoStand,
    build_close_spec,
    classify_red_outcome,
    digest_bytes,
    import_close_port,
    is_contract_red_reason,
    materialize_close_fixture,
    run_foreign_paired_control,
    run_isolation_paired_control,
    run_resume_paired_control,
)


class WorkflowW09Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W09_01_sensitivity(self) -> None:
        run_isolation_paired_control("W09-01-sensitivity")

    def test_W09_02_sensitivity(self) -> None:
        run_foreign_paired_control("W09-02-sensitivity")

    def test_W09_03_sensitivity(self) -> None:
        run_resume_paired_control("W09-03-sensitivity")

    def test_W09_01(self) -> None:
        port = import_close_port()

        with self.case("W09-01-a"):
            if port is None:
                self.fail("RED: workflow_v2.close_git отсутствует — ожидаемый дефект до IMPLEMENTATION")
            prove = getattr(port, "prove_close_red", None)
            if not callable(prove):
                self.fail("RED: prove_close_red не опубликован")
            probe = GitRepoStand("prove-red")
            self.addCleanup(probe.close)
            materialize_close_fixture(probe)
            outcome = prove(fixture_root=str(probe.root))
            if outcome.get("status") != "RED":
                self.fail(f"ожидался контрактный RED, получено {outcome!r}")

        with self.case("W09-01-b"):
            port = import_close_port() or self.fail("close port required")
            repo_a = GitRepoStand("repo-A")
            repo_b = GitRepoStand("repo-B")
            self.addCleanup(repo_a.close)
            self.addCleanup(repo_b.close)
            da = repo_a.write("task-a.md", "accepted A\n")
            repo_a.write("proof-a.txt", "proof\n")
            db = repo_b.write("task-b.md", "accepted B\n")
            repo_b.write("task-neighbor-unaccepted.md", "noise\n")

            spec_a = build_close_spec(
                repo_a,
                task_id="task-0009-a",
                close_key="close-a-01",
                commit_paths=["task-a.md", "proof-a.txt"],
            )
            spec_b = build_close_spec(
                repo_b,
                task_id="task-0009-b",
                close_key="close-b-01",
                commit_paths=["task-b.md"],
            )
            ra = port.run_acceptance_close(repo_a.root, spec_a)
            rb = port.run_acceptance_close(repo_b.root, spec_b)
            self.assertEqual(ra.get("status"), "OK")
            self.assertEqual(rb.get("status"), "OK")
            self.assertEqual(repo_a.commit_count_since_base(), 1)
            self.assertEqual(repo_b.commit_count_since_base(), 1)
            tree_a = set(repo_a.ls_tree())
            tree_b = set(repo_b.ls_tree())
            self.assertIn("task-a.md", tree_a)
            self.assertNotIn("task-b.md", tree_a)
            self.assertIn("task-b.md", tree_b)
            self.assertNotIn("task-a.md", tree_b)
            wrong = port.run_acceptance_close(
                repo_b.root,
                spec_a,
                repo_root_expected=str(repo_a.root),
            )
            self.assertEqual(wrong.get("status"), "BLOCKED")
            self.assertEqual(wrong.get("reason"), "wrong_repo")

        with self.case("W09-01-c"):
            port = import_close_port() or self.fail("close port required")
            stand = GitRepoStand("repo-A-polluted")
            self.addCleanup(stand.close)
            stand.write("task-a.md", "accepted only\n")
            stand.write("other-task.md", "must not commit\n")
            spec = build_close_spec(
                stand,
                task_id="task-0009-a",
                close_key="close-a-polluted",
                commit_paths=["task-a.md"],
            )
            result = port.run_acceptance_close(stand.root, spec)
            self.assertEqual(result["status"], "OK")
            tree = stand.ls_tree()
            self.assertIn("task-a.md", tree)
            self.assertNotIn("other-task.md", tree)
            self.assertTrue((stand.root / "other-task.md").is_file())

        with self.case("W09-01-d"):
            port = import_close_port() or self.fail("close port required")
            stand = GitRepoStand("repo-A-bundle")
            self.addCleanup(stand.close)
            stand.write("task-a.md", "body\n")
            stand.write(
                "media/0000/implementation/summary.json",
                json.dumps({"verdict": "PASS", "checks": ["P(09)"]}, sort_keys=True) + "\n",
            )
            stand.write(
                "media/0000/implementation/run-result.json",
                '{"outcome":"GREEN"}\n',
            )
            big_log = "media/0000/implementation/runs/big.log"
            stand.write(big_log, "x" * 50000)
            spec = build_close_spec(
                stand,
                task_id="task-0009-a",
                close_key="close-a-bundle",
                commit_paths=[
                    "task-a.md",
                    "media/0000/implementation/summary.json",
                    "media/0000/implementation/run-result.json",
                ],
                diskOnly=[big_log],
            )
            result = port.run_acceptance_close(stand.root, spec)
            self.assertEqual(result["status"], "OK")
            tree = stand.ls_tree()
            self.assertIn("media/0000/implementation/summary.json", tree)
            self.assertNotIn(big_log, tree)
            self.assertTrue((stand.root / big_log).is_file())
            summary = json.loads(
                (stand.root / "media/0000/implementation/summary.json").read_text(encoding="utf-8")
            )
            self.assertEqual(summary["verdict"], "PASS")

        with self.case("W09-01-x"):
            port = import_close_port() or self.fail("close port required")
            stand = GitRepoStand("repo-A-stale")
            self.addCleanup(stand.close)
            stand.write("task-a.md", "v1\n")
            d1 = digest_bytes(b"old-run")
            d3 = digest_bytes(b"new-run")
            spec = build_close_spec(
                stand,
                task_id="task-0009-a",
                close_key="close-a-stale",
                commit_paths=["task-a.md"],
                runResults=[
                    {"index": 1, "digest": d1, "stale": True},
                    {"index": 3, "digest": d3, "stale": False},
                ],
                expectedLatestRunIndex=1,
            )
            blocked = port.run_acceptance_close(stand.root, spec)
            self.assertEqual(blocked.get("status"), "BLOCKED")
            self.assertIn("stale_run_result", blocked.get("issues", []))
            spec_ok = dict(spec)
            spec_ok["expectedLatestRunIndex"] = 3
            result = port.run_acceptance_close(stand.root, spec_ok)
            self.assertEqual(result["status"], "OK")
            obs = port.ls_tree_paths(stand.root, result["commit"])
            self.assertIn("task-a.md", obs)

    def test_W09_02(self) -> None:
        port = import_close_port()

        with self.case("W09-02-a"):
            port = port or self.fail("close port required")
            stand = GitRepoStand("repo-C")
            self.addCleanup(stand.close)
            stand.write("task-C.md", "task c accepted\n")
            stand.write("task-neighbor.md", "neighbor change\n")
            stand.write("local-note.txt", "local user note\n")
            neighbor_before = digest_bytes((stand.root / "task-neighbor.md").read_bytes())
            stand._git("add", "task-neighbor.md")
            spec = build_close_spec(
                stand,
                task_id="task-C",
                close_key="close-c-01",
                commit_paths=["task-C.md"],
            )
            result = port.run_acceptance_close(stand.root, spec)
            self.assertEqual(result["status"], "OK")
            tree = set(stand.ls_tree())
            self.assertIn("task-C.md", tree)
            self.assertNotIn("task-neighbor.md", tree)
            self.assertNotIn("local-note.txt", tree)
            after = digest_bytes((stand.root / "task-neighbor.md").read_bytes())
            self.assertEqual(neighbor_before, after)

        with self.case("W09-02-b"):
            port = import_close_port() or self.fail("close port required")
            stand = GitRepoStand("repo-C-mixed")
            self.addCleanup(stand.close)
            stand.write("task-C.md", "mixed conflict\n")
            spec = build_close_spec(
                stand,
                task_id="task-C",
                close_key="close-c-mixed",
                commit_paths=["task-C.md"],
                mixedAssignedConflict=True,
            )
            result = port.run_acceptance_close(stand.root, spec)
            self.assertEqual(result["status"], "BLOCKED")
            self.assertEqual(result["reason"], "mixed_assigned_conflict")
            self.assertEqual(stand.commit_count_since_base(), 0)

        with self.case("W09-02-x"):
            port = import_close_port() or self.fail("close port required")
            stand = GitRepoStand("repo-C-guard")
            self.addCleanup(stand.close)
            digest = stand.write("task-C.md", "guarded\n")
            spec = build_close_spec(
                stand,
                task_id="task-C",
                close_key="close-c-guard",
                commit_paths=["task-C.md"],
                paths=[{"rel": "task-C.md", "digest": digest}],
            )
            stand.write("task-C.md", "tampered\n")
            issues = port.manual_close_guard_issues(
                stand.root, spec, file_tampered=True
            )
            self.assertTrue(any("file_manual_change" in i for i in issues))
            blocked = port.run_acceptance_close(stand.root, spec)
            self.assertEqual(blocked["status"], "BLOCKED")

    def test_W09_03(self) -> None:
        port = import_close_port()

        with self.case("W09-03-a"):
            port = port or self.fail("close port required")
            stand = GitRepoStand("repo-D")
            self.addCleanup(stand.close)
            stand.write("task-D.md", "resume a\n")
            spec = build_close_spec(
                stand,
                task_id="task-D",
                close_key="close-d-a",
                commit_paths=["task-D.md"],
            )
            partial = port.run_acceptance_close(
                stand.root, spec, checkpoint="after_commit"
            )
            self.assertEqual(partial.get("status"), "WAIT")
            self.assertEqual(stand.commit_count_since_base(), 1)
            resumed = port.resume_acceptance_close(stand.root, "close-d-a")
            self.assertEqual(resumed.get("status"), "OK")
            again = port.resume_acceptance_close(stand.root, "close-d-a")
            self.assertEqual(again.get("status"), "OK")
            self.assertEqual(stand.commit_count_since_base(), 1)

        with self.case("W09-03-b"):
            port = import_close_port() or self.fail("close port required")
            stand = GitRepoStand("repo-D-state")
            self.addCleanup(stand.close)
            stand.write("task-D.md", "resume b\n")
            spec = build_close_spec(
                stand,
                task_id="task-D",
                close_key="close-d-b",
                commit_paths=["task-D.md"],
            )
            partial = port.run_acceptance_close(
                stand.root, spec, checkpoint="during_state"
            )
            self.assertEqual(partial.get("status"), "WAIT")
            r1 = port.resume_acceptance_close(stand.root, "close-d-b")
            r2 = port.resume_acceptance_close(stand.root, "close-d-b")
            self.assertEqual(r1.get("status"), "OK")
            self.assertEqual(r2.get("status"), "OK")
            self.assertEqual(stand.commit_count_since_base(), 1)

        with self.case("W09-03-x"):
            port = import_close_port() or self.fail("close port required")
            stand = GitRepoStand("repo-D-intent")
            self.addCleanup(stand.close)
            stand.write("task-D.md", "intent path\n")
            spec = build_close_spec(
                stand,
                task_id="task-D",
                close_key="close-d-x",
                commit_paths=["task-D.md"],
            )
            hit = port.run_acceptance_close(
                stand.root, spec, checkpoint="after_intent"
            )
            self.assertEqual(hit.get("status"), "WAIT")
            self.assertEqual(stand.commit_count_since_base(), 0)
            done = port.resume_acceptance_close(stand.root, "close-d-x")
            done2 = port.resume_acceptance_close(stand.root, "close-d-x")
            self.assertEqual(done.get("status"), "OK")
            self.assertEqual(done2.get("status"), "OK")
            self.assertEqual(stand.commit_count_since_base(), 1)
            parent = spec["baseHead"]
            commit = done["commit"]
            self.assertTrue(
                port.commit_has_trailer(stand.root, commit, "close-d-x")
            )
            self.assertEqual(
                port.find_existing_close_commit(stand.root, "wrong-key", parent=parent),
                None,
            )

if __name__ == "__main__":
    unittest.main()