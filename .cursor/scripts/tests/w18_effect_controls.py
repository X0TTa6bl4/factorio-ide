"""WF-06 → Git → WF-08. Изолированный эпик, только команды публичного CLI."""

from __future__ import annotations

import json
import os
from pathlib import Path
import unittest

from w03_support import queue_seq
from w05_support import default_next_payload
from w15_support import (
    file_sha256,
    full_review_summary,
    materialize_w90_assignment_plans,
    materialize_w90_execution_tree,
    snapshot_paths,
    task_yaml_status,
)
from w16_support import W16Stand
from w17_support import (
    assert_close_contract_effect,
    assert_package_signal,
    close_key_from_response_or_journal,
    close_payload_for_task,
    create_architecture_draft,
    git_head,
    git_run,
    run_architecture_cli,
    run_close,
)
from w18_support import architecture_payload_from_package_signal, assert_cli


class WorkflowEffectControls(unittest.TestCase):
    """Одинаковый маршрут M → A для положительного и отрицательных контролей."""

    def case(self, name):
        self.variant = f"W18-02-effects-{name}"
        print(f"SUBTEST {self.variant}", flush=True)
        return self.subTest(self.variant)

    def _checked(self, op, response, *, status="OK", reason=None):
        assert_cli(self.stand, response, variant_id=self.variant, op=op)
        self.assertEqual(response["status"], status, msg=(op, response))
        if reason is not None:
            self.assertEqual(response["reason"], reason, msg=(op, response))
        return response

    def _op(self, op, payload, request, *, actor="orchestrator", step=None, **expected):
        response = self.stand.run_op(
            op, payload, task=self.task, step=step, actor=actor,
            request_id=request, expected_seq=queue_seq(self.stand),
        )
        return self._checked(op, response, **expected)

    def _next(self, request, *, status="OK", reason=None):
        response = self.stand.next(request_id=request, extra_payload=default_next_payload())
        return self._checked("next", response, status=status, reason=reason)

    def _draft(self, stand, distinct_final):
        self.stand = stand
        stand.materialize_epic_queue_shell()
        self.root, self.task = create_architecture_draft(
            stand, slug="0001-task-_-effects", module="mod-M", request_id="create-m",
        )
        dependent, self.dependent = create_architecture_draft(
            stand, slug="0001-task-_-dependent", module="mod-A", request_id="create-a",
        )
        self.folder = Path(self.root).parent.as_posix()
        self.plan = f"{self.folder}/plan.json"
        self.source = f"{self.folder}/parallel.mjs"
        self.contract = f"{self.folder}/policy.md"
        self.foreign = f"{self.folder}/unreviewed.mjs"
        parent = f"predecessor: ../{Path(self.folder).name}/{Path(self.root).name}"
        body = stand.read_text(dependent)
        self.assertIn("parent:", body)
        stand.write_text(dependent, body.replace("parent:", parent + "\nparent:", 1))
        stand.write_text(self.contract, "# Parallelism\n\nOnly one assignment is allowed.\n")
        materialize_w90_execution_tree(stand)
        materialize_w90_assignment_plans(stand, self.root)
        plan = json.loads(stand.read_text(self.plan))
        plan["contracts"] = ["./policy.md"]
        self.assertIn(f"{self.folder}/", plan["writeScope"])
        # Декларации, пути и оба уровня выборки фиксируются до validate/approve.
        selection = plan["selections"][1]
        run_plan = json.loads(stand.read_text(selection["planPath"]))
        for case in run_plan["cases"]:
            test_path = case["path"]
            source = os.path.relpath(self.source, Path(test_path).parent)
            body = stand.read_text(test_path)
            self.assertIn("  const dir =", body)
            check = (
                '  if (!allows(1) || allows(2)) throw new Error("wrong parallelism");\n'
                '  writeFileSync(".cursor/effects-ran", "checked");\n'
            )
            stand.write_text(
                test_path,
                f'import {{ allows }} from {json.dumps(source)};\n' +
                body.replace("  const dir =", check + "  const dir =", 1),
            )
        if distinct_final:
            final_path = f"{self.folder}/media/0000/tests/fixtures/whole.json"
            first, second = plan["selections"]
            initial = json.loads(stand.read_text(first["planPath"]))
            final = {**run_plan, "selectionId": "SEL-WHOLE", "cases": initial["cases"] + run_plan["cases"]}
            stand.write_text(final_path, json.dumps(final, indent=2) + "\n")
            plan["selections"].append({
                **second, "id": "SEL-WHOLE", "scope": "task", "planPath": final_path,
                "cases": first["cases"] + second["cases"],
            })
        stand.write_text(self.plan, json.dumps(plan, indent=2, sort_keys=True) + "\n")
        for label, path in (("m", self.root), ("a", dependent)):
            self._checked("validate", stand.validate_task(path, request_id=f"validate-{label}"))
            self._checked("approve", stand.senior_approve(path, request_id=f"approve-{label}"))

    def _assign(self, phase, role):
        pkg = self._next(f"next-{phase}")["data"]
        self.assertEqual((pkg["task"], pkg["phase"], pkg["role"]), (self.task, phase, role))
        registered = self.stand.register(
            task=self.task, actor="orchestrator", request_id=f"register-{phase}",
            payload={
                "agentId": f"stand-{role}", "role": role, "modelId": pkg["modelId"],
                "chatId": pkg.get("chatId") or f"stand-chat-{role}",
            },
        )
        self._checked("register", registered)
        return pkg

    def _run_selection(self, phase, scope, selection):
        run_id = f"run-{selection.lower()}"
        events = f".cursor/tmp/{run_id}.jsonl"
        results = f".cursor/tmp/{run_id}.json"
        response = self._op("test", {
            "selectionId": selection, "scope": scope, "phase": phase,
            "eventsPath": events, "resultsPath": results, "runId": run_id,
        }, run_id, actor="executor")
        self.assertEqual(response["data"]["runId"], run_id)
        report = json.loads(self.stand.read_text(results))
        self.assertEqual((report["selectionId"], report["runId"], report["scope"]), (selection, run_id, scope))
        self.assertEqual(len(report["finishedKeys"]), 4 if scope == "task" else 2)
        self.assertEqual(sorted(report["finishedKeys"]), sorted(report["assignedKeys"]))
        self.assertEqual(report["terminal"]["outcome"], "PASS")
        return {
            "resultsPath": results, "eventsPath": events, "runId": run_id,
            "digest": file_sha256(self.stand.root / results), "selectionId": selection,
            "finishedKeys": report["finishedKeys"],
        }

    def _submit(self, proof, request, **expected):
        return self._op("submit", {
            "resultPath": proof["resultsPath"], "digest": proof["digest"], "eventsPath": proof["eventsPath"],
        }, request, **expected)

    def _snapshot(self):
        return (
            git_head(self.stand), git_run(self.stand, "ls-files", "--stage").stdout,
            snapshot_paths(self.stand, self.root),
        )

    def _accepted(self, stand, *, distinct_final=False):
        self._draft(stand, distinct_final)
        proofs = {}
        for phase, filename, selection in (
            ("TESTS", "0100-tests.md", "SEL-W90-01"),
            ("IMPLEMENTATION", "0200-core.md", "SEL-W90-02"),
        ):
            self._assign(phase, "executor")
            step = filename[:4]
            payload = {"step": step, "path": f"{self.folder}/{filename}"}
            self._op("step-start", payload, f"start-{step}", actor="executor", step=step)
            if phase == "IMPLEMENTATION":
                stand.write_text(self.source, "export function allows(n) { return n === 1; }\n")
                stand.write_text(self.foreign, "export const unrelated = true;\n")
            local = self._run_selection(phase, "step", selection)
            self._op("step-complete", {**payload, "evidence": local}, f"complete-{step}", actor="executor", step=step)
            proofs[phase.lower()] = local
            submitted = local
            if phase == "IMPLEMENTATION":
                self.assertEqual(stand.read_text(".cursor/effects-ran"), "checked")
                if distinct_final:
                    # Контроль на том же назначении до настоящей итоговой сдачи.
                    before = self._snapshot()
                    self._submit(local, "local-for-whole", status="BLOCKED", reason="repair_evidence")
                    self.assertEqual(self._snapshot(), before)
                    submitted = proofs["final"] = self._run_selection(phase, "task", "SEL-WHOLE")
                    self.assertNotEqual(local["runId"], submitted["runId"])
                    self.assertNotEqual(local["digest"], submitted["digest"])
            self._submit(submitted, f"submit-{step}")
            pkg = self._assign(f"REVIEW_{phase}", "reviewer")
            summary = full_review_summary(task=self.task, data=pkg, phase=phase, verdict="PASS")
            summary.update(
                executorId="stand-executor", reviewerId="stand-reviewer",
                filesChecked=[self.root, self.plan, self.contract, payload["path"]]
                             + ([self.source] if phase == "IMPLEMENTATION" else []),
                criteria=["AC-01", "AC-02", "AC-03"], cases=["W90-01", "W90-02"],
            )
            path = f"{self.folder}/media/0000/{phase.lower()}/reviews/01.json"
            digest = stand.write_review_summary(path, summary)
            self._op("review", {"reportPath": path, "digest": digest}, f"review-{step}")
        proofs["resultsPaths"] = [proof["resultsPath"] for proof in proofs.values()]
        proofs["revision"] = pkg["revision"]
        return close_payload_for_task(stand, self.task, proofs, launch=pkg["launch"])

    def _close(self, payload):
        base = git_head(self.stand)
        response = run_close(self.stand, payload, task=self.task, request_id="valid-close")
        self._checked("close", response)
        assert_close_contract_effect(
            self.stand, response, variant_id=self.variant, task_root=self.root, base_head=base,
            foreign_snapshot=None, close_key=close_key_from_response_or_journal(self.stand, response),
        )
        self.assertEqual(git_run(self.stand, "rev-list", "--count", f"{base}..HEAD").stdout.strip(), "1")

    def _reject_close(self, payload, reason):
        before = self._snapshot()
        response = run_close(self.stand, payload, task=self.task, request_id="invalid-close")
        self._checked("close", response, status="BLOCKED", reason=reason)
        self.assertEqual(self._snapshot(), before)
        self.assertEqual(task_yaml_status(self.stand, self.root), "in-progress")

    def test_W18_02_effects_distinct_final(self):
        with self.case("separate-final"), W16Stand() as stand:
            payload = self._accepted(stand, distinct_final=True)
            evidence = payload["evidence"]
            wrong = {**evidence, "final": evidence["implementation"]}
            self._reject_close({**payload, "evidence": wrong}, "evidence_invalid")
            self._close(payload)

    def test_W18_02_effects_tree(self):
        with self.case("tree"), W16Stand() as stand:
            payload = self._accepted(stand)
            reviewed = stand.read_text(self.source)
            self._close(payload)
            paths = git_run(stand, "ls-tree", "-r", "--name-only", "HEAD").stdout.splitlines()
            self.assertIn(self.source, paths)
            self.assertEqual(git_run(stand, "show", f"HEAD:{self.source}").stdout, reviewed)
            self.assertNotIn(self.foreign, paths)
            self.assertEqual(stand.read_text(self.foreign), "export const unrelated = true;\n")

        with self.case("changed-after-review"), W16Stand() as stand:
            payload = self._accepted(stand)
            reviewed = stand.read_text(self.source)
            stand.write_text(self.source, reviewed.replace("=== 1", "=== 2"))
            self._reject_close(payload, "revision_mismatch")
            stand.write_text(self.source, reviewed)
            self._close(payload)

    def _package(self, request):
        response = self._next(request, status="WAIT", reason="module_acceptance_pending")
        package = json.loads(self.stand.read_text(response["data"]["packagePath"]))
        assert_package_signal(response, package)
        return response

    def _decision(self, package, verdict, **expected):
        payload = architecture_payload_from_package_signal(
            self.stand, package, verdict=verdict, rel=f".cursor/{verdict}.json",
        )
        response = run_architecture_cli(self.stand, payload, request_id=f"decision-{verdict}")
        self._checked("architecture", response, **expected)

    def test_W18_02_effects_architecture_refusal(self):
        with self.case("unchanged-after-rejection"), W16Stand() as stand:
            self._close(self._accepted(stand))
            package = self._package("package")
            self._decision(package, "CHANGES_REQUIRED")
            before = self._snapshot()
            self._decision(package, "APPROVED", status="DENIED", reason="revision_unchanged")
            self.assertEqual(self._snapshot(), before)
            self._next("still-blocked", status="BLOCKED", reason="architecture_not_approved")

    def test_W18_02_effects_architecture_inputs(self):
        for field in ("implementation", "dependencies", "contract", "unrelated"):
            with self.case(f"version-{field}"), W16Stand() as stand:
                self._close(self._accepted(stand))
                package = self._package("package")
                self._decision(package, "APPROVED")
                if field == "unrelated":
                    stand.write_text("notes.txt", "Outside the accepted module.\n")
                    self.assertEqual(self._next("dependent")["data"]["task"], self.dependent)
                    continue
                if field == "dependencies":
                    plan = json.loads(stand.read_text(self.plan))
                    plan["dependencies"] = [{"from": "0200-core.md", "to": "0100-tests.md"}]
                    stand.write_text(self.plan, json.dumps(plan, indent=2, sort_keys=True) + "\n")
                elif field == "contract":
                    stand.write_text(self.contract, stand.read_text(self.contract) + "Revised policy.\n")
                else:
                    stand.write_text(self.source, stand.read_text(self.source).replace("=== 1", "=== 2"))
                replacement = self._package("new-version")
                self.assertNotEqual(replacement["data"]["revision"], package["data"]["revision"])
                self.assertNotEqual(replacement["data"]["packageDigest"], package["data"]["packageDigest"])
