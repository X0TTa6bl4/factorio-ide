"""TESTS WF-15: жизненный цикл назначений через CLI (этап RED, launch 2)."""

from __future__ import annotations

import json
import unittest

import w01_support  # noqa: F401
import w02_support  # noqa: F401
import w03_support  # noqa: F401
import w04_support  # noqa: F401
import w05_support  # noqa: F401
import w08_support  # noqa: F401
import w13_support  # noqa: F401

from w03_support import queue_seq
from w05_support import default_next_payload
from w08_support import import_review_port, load_fixture as load_w08_fixture
from w13_support import capabilities_without_model
from w15_support import (
    W15Stand,
    run_assigned_selection_evidence,
    selection_id_for_tests_step,
    assert_approve_observed_effect,
    assert_cli,
    assert_no_review_pass,
    assert_ok_without_approve_effect,
    assert_register_reserve_occupied,
    assert_review_pass_effect,
    budget_view,
    count_epic_events,
    decision_rel,
    events_rel,
    full_review_summary,
    journal_event_kinds,
    light_manual_evidence,
    load_epic_state,
    recorded_transfer_state,
    REVISION_DEFAULT,
    review_finding,
    run_approve_effect_paired_control,
    run_lifecycle_ops_paired_control,
    run_register_reserve_paired_control,
    run_slug_naming_paired_control,
    return_payload_for_finding,
    snapshot_paths,
    assert_task_path_matches_slug,
    task_slugs_for_workflow,
    task_yaml_status,
)
from w01_support import CONTRACT_LIMITS


class WorkflowW15Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def _cli(self, stand: W15Stand, resp: dict, *, variant_id: str, op: str) -> dict:
        return assert_cli(stand, resp, variant_id=variant_id, op=op)

    def _draft_ready(
        self,
        stand: W15Stand,
        workflow: str,
        *,
        variant_id: str,
        slug: str | None = None,
        epic_dir: str | None = None,
    ) -> tuple[str, str]:
        cfg = stand.config_read(request_id=f"{variant_id}-cfg")
        self._cli(stand, cfg, variant_id=f"{variant_id}-cfg", op="config")
        self.assertEqual(cfg.get("status"), "OK", msg=cfg)
        slug = slug or f"0001-task-_-lifecycle-{workflow.lower()}"
        kwargs = {"epic_dir": epic_dir} if epic_dir else {}
        path, task = stand.create_draft_task(
            workflow, slug=slug, request_id=f"{variant_id}-create", **kwargs
        )
        val = stand.validate_task(path, request_id=f"{variant_id}-val")
        self._cli(stand, val, variant_id=f"{variant_id}-val", op="validate")
        self.assertEqual(val.get("status"), "OK", msg=val)
        self.assertEqual(task_yaml_status(stand, path), "draft")
        return path, task

    def _approve_planned(self, stand: W15Stand, path: str, *, variant_id: str, epic: str = "9001") -> dict:
        appr = stand.senior_approve(path, request_id=f"{variant_id}-appr", epic=epic)
        self._cli(stand, appr, variant_id=variant_id, op="approve")
        assert_approve_observed_effect(stand, path, appr, variant_id=variant_id, epic_id=epic)
        return appr

    def test_W15_01_sensitivity(self) -> None:
        run_approve_effect_paired_control("W15-01-sensitivity-approve")
        run_register_reserve_paired_control("W15-01-sensitivity-reserve")
        run_lifecycle_ops_paired_control("W15-01-sensitivity-ops")

    def test_W15_02_sensitivity(self) -> None:
        run_lifecycle_ops_paired_control("W15-02-sensitivity-ops")
        run_slug_naming_paired_control("W15-02-d-sensitivity-slug")
        fake_ok = {"status": "OK", "reason": "reviewed", "data": {"verdict": "PASS"}}
        stand = W15Stand()
        self.addCleanup(stand.close)
        path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-02-sensitivity")
        try:
            assert_review_pass_effect(stand, fake_ok, variant_id="W15-02-sensitivity-fake", task_root=path)
        except AssertionError:
            return
        raise AssertionError("W15-02-sensitivity: фиктивный OK review без PASS не отвергнут")

    def test_W15_03_sensitivity(self) -> None:
        run_register_reserve_paired_control("W15-03-sensitivity-reserve")
        run_approve_effect_paired_control("W15-03-sensitivity-approve")

    def test_W15_fake_ok_without_effect(self) -> None:
        with self.case("W15-x-fake-approve-ok"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-x-fake-approve-ok")
            fake = {
                "schema": 1,
                "seq": 1,
                "status": "OK",
                "reason": "accepted",
                "action": "NONE",
                "data": {"digest": "f" * 64},
                "next": [],
            }
            assert_ok_without_approve_effect(fake, stand, path, variant_id="W15-x-fake-approve-ok")
            self.assertEqual(task_yaml_status(stand, path), "draft")

        with self.case("W15-x-fake-register-ok"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            reserved = load_epic_state(stand).get("activePackage") or load_epic_state(stand).get("assignment")
            self.assertFalse(reserved)
            try:
                assert_register_reserve_occupied(
                    stand, variant_id="W15-x-fake-register-ok", assignment_before="A1"
                )
            except AssertionError:
                pass
            else:
                raise AssertionError("W15-x-fake-register-ok: пустой резерв принят как занятый")

        with self.case("W15-x-fake-review-ok"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-x-fake-review-ok")
            fake = {
                "schema": 1,
                "seq": 1,
                "status": "OK",
                "action": "NONE",
                "reason": "reviewed",
                "data": {"verdict": "PASS"},
                "next": [],
            }
            try:
                assert_review_pass_effect(stand, fake, variant_id="W15-x-fake-review-ok", task_root=path)
            except AssertionError:
                assert_no_review_pass(stand, path, variant_id="W15-x-fake-review-ok")
            else:
                raise AssertionError("W15-x-fake-review-ok: OK review без записи PASS не отвергнут")

    def test_W15_01(self) -> None:
        for wf in ("STRICT", "STANDARD", "LIGHT"):
            variant_id = f"W15-01-a-9001-{wf.lower()}"
            with self.case(variant_id):
                stand = W15Stand()
                self.addCleanup(stand.close)
                path, _task = self._draft_ready(stand, wf, variant_id=variant_id)
                before_next = stand.next(request_id=f"{variant_id}-pre", extra_payload=default_next_payload())
                self._cli(stand, before_next, variant_id=f"{variant_id}-pre", op="next")
                self.assertNotEqual(before_next.get("status"), "OK", msg=before_next)
                self.assertFalse(load_epic_state(stand).get("assignment"))
                self._approve_planned(stand, path, variant_id=variant_id)
                again = stand.config_read(request_id=f"{variant_id}-reread")
                self._cli(stand, again, variant_id=f"{variant_id}-reread", op="config")
                self.assertEqual(task_yaml_status(stand, path), "planned")

        with self.case("W15-01-a-9002-strict"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            epic_dir = stand.materialize_second_epic()
            path, _ = self._draft_ready(
                stand,
                "STRICT",
                variant_id="W15-01-a-9002-strict",
                slug="0001-task-_-lifecycle-strict",
                epic_dir=epic_dir,
            )
            self._approve_planned(stand, path, variant_id="W15-01-a-9002-strict", epic="9002")

        with self.case("W15-01-a-deny-role"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-01-a-deny-role")
            events_before = count_epic_events(stand)
            resp = stand.senior_approve(path, request_id="W15-01-a-deny-role-appr", actor="author")
            self._cli(stand, resp, variant_id="W15-01-a-deny-role", op="approve")
            self.assertEqual(resp.get("status"), "DENIED", msg=resp)
            self.assertEqual(resp.get("reason"), "approve_denied", msg=resp)
            self.assertEqual(task_yaml_status(stand, path), "draft")
            self.assertEqual(count_epic_events(stand), events_before)

        with self.case("W15-01-a-deny-revision"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-01-a-deny-revision")
            events_before = count_epic_events(stand)
            resp = stand.senior_approve(
                path, request_id="W15-01-a-deny-revision-appr", revision="wrong-revision"
            )
            self._cli(stand, resp, variant_id="W15-01-a-deny-revision", op="approve")
            self.assertNotEqual(resp.get("status"), "OK", msg=resp)
            self.assertEqual(task_yaml_status(stand, path), "draft")
            self.assertEqual(count_epic_events(stand), events_before)

        with self.case("W15-01-a-deny-etalon"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-01-a-deny-etalon")
            stand.remove_etalon(path)
            events_before = count_epic_events(stand)
            resp = stand.senior_approve(
                path,
                request_id="W15-01-a-deny-etalon-appr",
                decision_path=decision_rel("9001"),
            )
            self._cli(stand, resp, variant_id="W15-01-a-deny-etalon", op="approve")
            self.assertNotEqual(resp.get("status"), "OK", msg=resp)
            self.assertEqual(task_yaml_status(stand, path), "draft")
            self.assertEqual(count_epic_events(stand), events_before)

        with self.case("W15-01-b"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            stand.materialize_epic_queue_shell()
            p2, t2 = self._draft_ready(
                stand, "STRICT", variant_id="W15-01-b-0002", slug="0002-task-_-lifecycle-strict"
            )
            p1, t1 = self._draft_ready(
                stand, "STRICT", variant_id="W15-01-b-0001", slug="0001-task-_-lifecycle-strict-b"
            )
            epic = stand.read_text(".cursor/tasks/9001-epic-_-workflow-stand/0000-stand.md")
            lines = [ln for ln in epic.splitlines() if "-task-" in ln]
            others = [ln for ln in epic.splitlines() if ln not in lines]
            stand.write_text(
                ".cursor/tasks/9001-epic-_-workflow-stand/0000-stand.md",
                "\n".join(others).rstrip() + "\n" + "\n".join(reversed(lines)) + "\n",
            )
            self._approve_planned(stand, p2, variant_id="W15-01-b-0002")
            self._approve_planned(stand, p1, variant_id="W15-01-b-0001")
            first = stand.next(request_id="W15-01-b-first", extra_payload=default_next_payload())
            self._cli(stand, first, variant_id="W15-01-b", op="next")
            self.assertEqual(first.get("status"), "OK", msg=first)
            data = first.get("data") or {}
            self.assertEqual(data.get("task"), t2)
            for key in ("launch", "assignment", "role", "revision"):
                self.assertTrue(data.get(key), msg=f"нет {key} в {data!r}")

        with self.case("W15-01-b-wait"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-01-b-wait")
            self._approve_planned(stand, path, variant_id="W15-01-b-wait")
            first = stand.next(request_id="W15-01-b-wait-n1", extra_payload=default_next_payload())
            self._cli(stand, first, variant_id="W15-01-b-wait-n1", op="next")
            self.assertEqual(first.get("status"), "OK", msg=first)
            events_before = count_epic_events(stand)
            second = stand.next(request_id="W15-01-b-wait-n2", extra_payload=default_next_payload())
            self._cli(stand, second, variant_id="W15-01-b-wait", op="next")
            self.assertEqual(second.get("status"), "WAIT", msg=second)
            self.assertEqual((second.get("data") or {}).get("assignment"), (first.get("data") or {}).get("assignment"))
            self.assertEqual(count_epic_events(stand), events_before)

        with self.case("W15-01-b-model-unavailable"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-01-b-model-unavailable")
            self._approve_planned(stand, path, variant_id="W15-01-b-model-unavailable")
            events_before = count_epic_events(stand)
            resp = stand.next(
                request_id="W15-01-b-model",
                extra_payload={**default_next_payload(), "capabilities": capabilities_without_model("composer-2.5")},
            )
            self._cli(stand, resp, variant_id="W15-01-b-model-unavailable", op="next")
            self.assertEqual(resp.get("status"), "BLOCKED", msg=resp)
            self.assertEqual(count_epic_events(stand), events_before)
            self.assertFalse(load_epic_state(stand).get("assignment"))

        with self.case("W15-01-b-seq-stale"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-01-b-seq-stale")
            self._approve_planned(stand, path, variant_id="W15-01-b-seq-stale")
            events_before = count_epic_events(stand)
            resp = stand.next(
                request_id="W15-01-b-seq",
                extra_payload=default_next_payload(),
                expected_seq=queue_seq(stand) + 99,
            )
            self._cli(stand, resp, variant_id="W15-01-b-seq-stale", op="next")
            self.assertEqual(resp.get("status"), "DENIED", msg=resp)
            self.assertEqual(count_epic_events(stand), events_before)
            self.assertFalse(load_epic_state(stand).get("assignment"))

        with self.case("W15-01-c"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(stand, "STRICT", variant_id="W15-01-c")
            self._approve_planned(stand, path, variant_id="W15-01-c")
            nxt = stand.next(request_id="W15-01-c-next", extra_payload=default_next_payload())
            self._cli(stand, nxt, variant_id="W15-01-c", op="next")
            pkg = nxt.get("data") or {}
            assignment_id = str(pkg.get("assignment"))
            events_before = count_epic_events(stand)
            reg = stand.register(
                task=task,
                actor="orchestrator",
                payload={
                    "agentId": "orch-real",
                    "chatId": pkg.get("chatId") or "C-orch",
                    "modelId": pkg.get("modelId"),
                    "role": pkg.get("role"),
                },
                request_id="W15-01-c-reg",
            )
            self._cli(stand, reg, variant_id="W15-01-c", op="register")
            self.assertEqual(reg.get("status"), "OK", msg=reg)
            self.assertEqual(count_epic_events(stand), events_before + 1)
            self.assertIn("register", journal_event_kinds(stand))
            assert_register_reserve_occupied(stand, variant_id="W15-01-c", assignment_before=assignment_id)

        mutation_fields = ("assignment", "role", "modelId", "agentId", "reviewPass", "verdict")
        for field in mutation_fields:
            variant_id = f"W15-01-c-mut-{field}"
            with self.case(variant_id):
                stand = W15Stand()
                self.addCleanup(stand.close)
                path, task = self._draft_ready(
                    stand, "STRICT", variant_id=variant_id, slug="0002-task-_-lifecycle-strict"
                )
                self._approve_planned(stand, path, variant_id=variant_id)
                nxt = stand.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
                self._cli(stand, nxt, variant_id=variant_id, op="next")
                pkg = nxt.get("data") or {}
                wrongs = {
                    "assignment": "A-wrong",
                    "role": "reviewer",
                    "modelId": "not-the-assigned-model",
                    "agentId": "foreign-agent",
                    "reviewPass": True,
                    "verdict": "PASS",
                }
                events_before = count_epic_events(stand)
                resp = stand.register(
                    task=task, actor="orchestrator", payload={field: wrongs[field]}, request_id=variant_id
                )
                self._cli(stand, resp, variant_id=variant_id, op="register")
                if field in ("reviewPass", "verdict") and resp.get("status") == "OK":
                    raise AssertionError(f"{variant_id}: ложный PASS: {resp!r}")
                self.assertIn(resp.get("status"), {"DENIED", "BLOCKED", "FAILED", "INVALID"}, msg=resp)
                self.assertEqual(count_epic_events(stand), events_before)
                reserved = load_epic_state(stand).get("activePackage") or load_epic_state(stand).get("assignment")
                self.assertTrue(reserved, msg=f"{variant_id}: отказ снял резерв")

        with self.case("W15-01-c-replay-id"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(
                stand, "STRICT", variant_id="W15-01-c-replay-id", slug="0003-task-_-lifecycle-strict"
            )
            self._approve_planned(stand, path, variant_id="W15-01-c-replay-id")
            nxt = stand.next(request_id="W15-01-c-replay-next", extra_payload=default_next_payload())
            pkg = nxt.get("data") or {}
            payload = {
                "agentId": "a1",
                "chatId": pkg.get("chatId"),
                "modelId": pkg.get("modelId"),
                "role": pkg.get("role"),
            }
            first = stand.register(task=task, actor="orchestrator", payload=payload, request_id="W15-01-c-replay")
            self._cli(stand, first, variant_id="W15-01-c-replay-id", op="register")
            self.assertEqual(first.get("status"), "OK", msg=first)
            events_before = count_epic_events(stand)
            snaps = snapshot_paths(stand, path)
            second = stand.register(task=task, actor="orchestrator", payload=payload, request_id="W15-01-c-replay")
            self._cli(stand, second, variant_id="W15-01-c-replay-id", op="register")
            self.assertEqual(second.get("status"), "OK", msg=second)
            self.assertTrue((second.get("data") or {}).get("replay") is True, msg=second)
            self.assertEqual(count_epic_events(stand), events_before)
            self.assertEqual(snapshot_paths(stand, path), snaps)

        with self.case("W15-01-c-mismatch-id"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(
                stand, "STRICT", variant_id="W15-01-c-mismatch-id", slug="0004-task-_-lifecycle-strict"
            )
            self._approve_planned(stand, path, variant_id="W15-01-c-mismatch-id")
            nxt = stand.next(request_id="W15-01-c-mismatch-next", extra_payload=default_next_payload())
            pkg = nxt.get("data") or {}
            first = stand.register(
                task=task,
                actor="orchestrator",
                payload={
                    "agentId": "a1",
                    "chatId": pkg.get("chatId"),
                    "modelId": pkg.get("modelId"),
                    "role": pkg.get("role"),
                },
                request_id="W15-01-c-same",
            )
            self.assertEqual(first.get("status"), "OK", msg=first)
            events_before = count_epic_events(stand)
            conflict = stand.register(
                task=task,
                actor="orchestrator",
                payload={"agentId": "other", "chatId": "C2", "modelId": pkg.get("modelId"), "role": pkg.get("role")},
                request_id="W15-01-c-same",
            )
            self._cli(stand, conflict, variant_id="W15-01-c-mismatch-id", op="register")
            self.assertEqual(conflict.get("status"), "DENIED", msg=conflict)
            self.assertEqual(count_epic_events(stand), events_before)

        with self.case("W15-01-c-foreign-agent"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(
                stand, "STRICT", variant_id="W15-01-c-foreign-agent", slug="0005-task-_-lifecycle-strict"
            )
            self._approve_planned(stand, path, variant_id="W15-01-c-foreign-agent")
            nxt = stand.next(request_id="W15-01-c-foreign-next", extra_payload=default_next_payload())
            pkg = nxt.get("data") or {}
            first = stand.register(
                task=task,
                actor="orchestrator",
                payload={
                    "agentId": "owner-agent",
                    "chatId": pkg.get("chatId"),
                    "modelId": pkg.get("modelId"),
                    "role": pkg.get("role"),
                },
                request_id="W15-01-c-foreign-1",
            )
            self.assertEqual(first.get("status"), "OK", msg=first)
            again = stand.register(
                task=task,
                actor="orchestrator",
                payload={
                    "agentId": "foreign-agent",
                    "chatId": pkg.get("chatId"),
                    "modelId": pkg.get("modelId"),
                    "role": pkg.get("role"),
                },
                request_id="W15-01-c-foreign-2",
            )
            self._cli(stand, again, variant_id="W15-01-c-foreign-agent", op="register")
            self.assertNotEqual(again.get("status"), "OK", msg=again)
            reserved = load_epic_state(stand).get("activePackage") or load_epic_state(stand).get("assignment")
            self.assertTrue(reserved)

    def _drive_to_review(
        self,
        stand: W15Stand,
        workflow: str,
        *,
        variant_id: str,
        slug: str | None = None,
    ) -> tuple[str, str, dict]:
        path, task = self._draft_ready(stand, workflow, variant_id=variant_id, slug=slug)
        self._approve_planned(stand, path, variant_id=variant_id)
        nxt = stand.next(request_id=f"{variant_id}-next", extra_payload=default_next_payload())
        self._cli(stand, nxt, variant_id=variant_id, op="next")
        pkg = nxt.get("data") or {}
        stand.register(
            task=task,
            actor="orchestrator",
            payload={
                "agentId": "ex1",
                "chatId": pkg.get("chatId") or "C-ex",
                "modelId": pkg.get("modelId"),
                "role": pkg.get("role"),
            },
            request_id=f"{variant_id}-reg",
        )
        step_path = path.replace(path.split("/")[-1], "0100-tests.md")
        start = stand.run_op(
            "step-start",
            {"step": "0100", "path": step_path},
            actor="executor",
            task=task,
            step="0100",
            request_id=f"{variant_id}-start",
            expected_seq=queue_seq(stand),
        )
        self._cli(stand, start, variant_id=f"{variant_id}-start", op="step-start")
        if workflow == "LIGHT":
            rel = f".cursor/{variant_id}-light-evidence.json"
            evidence = light_manual_evidence(variant_id=variant_id, rel=rel)
            digest = stand.write_submit_result(rel, evidence)
        else:
            rel, digest, evidence = run_assigned_selection_evidence(
                stand,
                task_root=path,
                task_num=task,
                selection_id=selection_id_for_tests_step(stand, path),
                phase="TESTS",
                variant_id=variant_id,
            )
        complete = stand.run_op(
            "step-complete",
            {"step": "0100", "path": step_path, "evidence": evidence},
            actor="executor",
            task=task,
            step="0100",
            request_id=f"{variant_id}-complete",
            expected_seq=queue_seq(stand),
        )
        self._cli(stand, complete, variant_id=f"{variant_id}-complete", op="step-complete")
        submit_payload: dict = {"resultPath": rel, "digest": digest}
        if isinstance(evidence, dict) and evidence.get("eventsPath"):
            submit_payload["eventsPath"] = evidence["eventsPath"]
        sub = stand.run_op(
            "submit",
            submit_payload,
            actor="orchestrator",
            request_id=f"{variant_id}-submit",
            expected_seq=queue_seq(stand),
        )
        self._cli(stand, sub, variant_id=f"{variant_id}-submit", op="submit")
        return path, task, sub

    def _register_actual_role(self, stand: W15Stand, task: str, data: dict, *, request_id: str) -> dict:
        role = data.get("role")
        if not role:
            raise AssertionError(f"{request_id}: пакет без роли: {data!r}")
        default_chat = "G-rev" if role == "reviewer" else "C-ex"
        reg = stand.register(
            task=task,
            actor="orchestrator",
            payload={
                "agentId": f"{role}-{request_id}",
                "chatId": data.get("chatId") or default_chat,
                "modelId": data.get("modelId") or ("grok" if role == "reviewer" else "composer-2.5"),
                "role": role,
            },
            request_id=request_id,
        )
        self._cli(stand, reg, variant_id=request_id, op="register")
        return reg

    def _register_reviewer(self, stand: W15Stand, task: str, data: dict, *, request_id: str) -> dict:
        if data.get("role") and data.get("role") != "reviewer":
            raise AssertionError(f"{request_id}: register ревьюера при роли {data.get('role')!r}")
        payload = dict(data)
        payload["role"] = "reviewer"
        return self._register_actual_role(stand, task, payload, request_id=request_id)

    def _complete_and_submit(
        self,
        stand: W15Stand,
        path: str,
        task: str,
        *,
        variant_id: str,
        workflow: str,
        step: str,
        selection_id: str,
        phase: str,
    ) -> dict:
        step_file = "0100-tests.md" if step == "0100" else "0200-core.md"
        step_path = path.replace(path.split("/")[-1], step_file)
        start = stand.run_op(
            "step-start",
            {"step": step, "path": step_path},
            actor="executor",
            task=task,
            step=step,
            request_id=f"{variant_id}-start",
            expected_seq=queue_seq(stand),
        )
        self._cli(stand, start, variant_id=f"{variant_id}-start", op="step-start")
        if workflow == "LIGHT":
            rel = f".cursor/{variant_id}-light-evidence.json"
            evidence = light_manual_evidence(variant_id=variant_id, rel=rel)
            digest = stand.write_submit_result(rel, evidence)
        else:
            rel, digest, evidence = run_assigned_selection_evidence(
                stand,
                task_root=path,
                task_num=task,
                selection_id=selection_id,
                phase=phase,
                variant_id=variant_id,
            )
        complete = stand.run_op(
            "step-complete",
            {"step": step, "path": step_path, "evidence": evidence},
            actor="executor",
            task=task,
            step=step,
            request_id=f"{variant_id}-complete",
            expected_seq=queue_seq(stand),
        )
        self._cli(stand, complete, variant_id=f"{variant_id}-complete", op="step-complete")
        submit_payload: dict = {"resultPath": rel, "digest": digest}
        if isinstance(evidence, dict) and evidence.get("eventsPath"):
            submit_payload["eventsPath"] = evidence["eventsPath"]
        sub = stand.run_op(
            "submit",
            submit_payload,
            actor="orchestrator",
            request_id=f"{variant_id}-submit",
            expected_seq=queue_seq(stand),
        )
        self._cli(stand, sub, variant_id=f"{variant_id}-submit", op="submit")
        return sub

    def _confirm_review_pass(self, stand: W15Stand, path: str, task: str, *, variant_id: str) -> dict:
        review_next = stand.next(request_id=f"{variant_id}-rn", extra_payload=default_next_payload())
        self._cli(stand, review_next, variant_id=f"{variant_id}-rn", op="next")
        data = review_next.get("data") or {}
        return self._review_pass_from_data(stand, path, task, data, variant_id=variant_id)

    def _review_pass_from_data(
        self,
        stand: W15Stand,
        path: str,
        task: str,
        data: dict,
        *,
        variant_id: str,
        phase: str | None = None,
    ) -> dict:
        self._register_reviewer(stand, task, data, request_id=f"{variant_id}-rreg")
        summary = full_review_summary(
            task=task, data=data, verdict="PASS", phase=phase or data.get("phase")
        )
        rel = f".cursor/{variant_id}-pass.json"
        digest = stand.write_review_summary(rel, summary)
        resp = stand.run_op(
            "review",
            {"reportPath": rel, "digest": digest},
            actor="orchestrator",
            request_id=f"{variant_id}-pass",
            expected_seq=queue_seq(stand),
        )
        assert_review_pass_effect(stand, resp, variant_id=variant_id, task_root=path)
        return resp

    def _strict_tests_budget_pass(
        self,
        stand: W15Stand,
        *,
        variant_id: str,
        sequences: dict,
    ) -> tuple[str, str]:
        path, task, sub = self._drive_to_review(stand, "STRICT", variant_id=f"{variant_id}-prep")
        self.assertEqual(sub.get("status"), "OK", msg=sub)
        review_next = stand.next(
            request_id=f"{variant_id}-rn0", extra_payload=default_next_payload()
        )
        self._cli(stand, review_next, variant_id=f"{variant_id}-rn0", op="next")
        data = review_next.get("data") or {}
        last_resp: dict = {}
        for idx, event in enumerate(sequences["last_pass"]):
            if idx:
                review_next = stand.next(
                    request_id=f"{variant_id}-rn{idx}", extra_payload=default_next_payload()
                )
                self._cli(stand, review_next, variant_id=f"{variant_id}-rn{idx}", op="next")
                data = review_next.get("data") or {}
            self.assertEqual(data.get("role"), "reviewer", msg=review_next)
            self._register_actual_role(stand, task, data, request_id=f"{variant_id}-rreg{idx}")
            verdict = event.get("verdict") or "CHANGES_REQUIRED"
            findings: list[dict] = []
            if verdict == "CHANGES_REQUIRED":
                findings = [
                    review_finding(
                        finding_id=f"F-{variant_id}-{idx}",
                        origin="INITIAL",
                        severity="BLOCKER",
                        requirement="tests-budget",
                        location=f"{variant_id}:review:{idx}",
                    )
                ]
            summary = full_review_summary(
                task=task,
                data=data,
                verdict=verdict,
                findings=findings,
                review_index=idx + 1,
            )
            rel = f".cursor/{variant_id}-rv{idx}.json"
            digest = stand.write_review_summary(rel, summary)
            last_resp = stand.run_op(
                "review",
                {"reportPath": rel, "digest": digest},
                request_id=f"{variant_id}-rv{idx}",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, last_resp, variant_id=f"{variant_id}-rv{idx}", op="review")
            if verdict == "CHANGES_REQUIRED" and idx < len(sequences["last_pass"]) - 1:
                fix = stand.next(
                    request_id=f"{variant_id}-fix{idx}", extra_payload=default_next_payload()
                )
                self._cli(stand, fix, variant_id=f"{variant_id}-fix{idx}", op="next")
                fix_data = fix.get("data") or {}
                self._register_actual_role(
                    stand, task, fix_data, request_id=f"{variant_id}-fixreg{idx}"
                )
                self._complete_and_submit(
                    stand,
                    path,
                    task,
                    variant_id=f"{variant_id}-fix{idx}",
                    workflow="STRICT",
                    step="0100",
                    selection_id="SEL-W90-01",
                    phase="TESTS",
                )
        assert_review_pass_effect(stand, last_resp, variant_id=variant_id, task_root=path)
        return path, task

    def _w15_03_d_through_impl_changes(
        self,
        stand: W15Stand,
        sequences: dict,
        *,
        variant_id: str,
    ) -> dict:
        path, task = self._strict_tests_budget_pass(
            stand, variant_id=variant_id, sequences=sequences
        )
        tests_reviews = budget_view(stand)["reviewsConducted"]
        impl = stand.next(request_id=f"{variant_id}-impl", extra_payload=default_next_payload())
        self._cli(stand, impl, variant_id=f"{variant_id}-impl", op="next")
        impl_data = impl.get("data") or {}
        self.assertEqual(impl_data.get("phase"), "IMPLEMENTATION", msg=impl)
        first_attempt = int(impl_data.get("attempt") or 1)
        l1_executor_chat = impl_data.get("chatId")
        self._register_actual_role(stand, task, impl_data, request_id=f"{variant_id}-impl-reg")
        self._complete_and_submit(
            stand,
            path,
            task,
            variant_id=f"{variant_id}-impl",
            workflow="STRICT",
            step="0200",
            selection_id="SEL-W90-02",
            phase="IMPLEMENTATION",
        )
        review_impl = stand.next(request_id=f"{variant_id}-ri", extra_payload=default_next_payload())
        self._cli(stand, review_impl, variant_id=f"{variant_id}-ri", op="next")
        ri_data = review_impl.get("data") or {}
        self._register_reviewer(stand, task, ri_data, request_id=f"{variant_id}-ri-reg")
        finding_id = f"F-{variant_id}-test-defect"
        cr_summary = full_review_summary(
            task=task,
            data=ri_data,
            verdict="CHANGES_REQUIRED",
            findings=[
                review_finding(
                    finding_id=finding_id,
                    origin="INITIAL",
                    severity="BLOCKER",
                    requirement="accepted-test-defect",
                    location=f"{variant_id}:0100-tests.md",
                )
            ],
            phase="IMPLEMENTATION",
        )
        cr_rel = f".cursor/{variant_id}-cr.json"
        cr_digest = stand.write_review_summary(cr_rel, cr_summary)
        cr_resp = stand.run_op(
            "review",
            {"reportPath": cr_rel, "digest": cr_digest},
            request_id=f"{variant_id}-cr",
            expected_seq=queue_seq(stand),
        )
        self._cli(stand, cr_resp, variant_id=f"{variant_id}-cr", op="review")
        budget_after_impl_cr = budget_view(stand)
        self.assertGreater(budget_after_impl_cr["reviewsConducted"], tests_reviews)
        tests_finding_id = f"F-{variant_id}-0"
        return {
            "path": path,
            "task": task,
            "finding_id": finding_id,
            "tests_finding_id": tests_finding_id,
            "assignment_id": str(ri_data.get("assignment") or ""),
            "revision": str(ri_data.get("revision") or REVISION_DEFAULT),
            "ri_data": ri_data,
            "l1_reviewer_chat": ri_data.get("chatId"),
            "l1_executor_chat": l1_executor_chat,
            "first_attempt": first_attempt,
            "budget_after_impl_cr": budget_after_impl_cr,
            "tests_reviews": tests_reviews,
        }

    def test_W15_02(self) -> None:
        with self.case("W15-02-a-review-cli"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-a-review-cli")
            review_next = stand.next(request_id="W15-02-a-review-next", extra_payload=default_next_payload())
            self._cli(stand, review_next, variant_id="W15-02-a-review-cli", op="next")
            data = review_next.get("data") or {}
            self.assertEqual(data.get("role"), "reviewer", msg=review_next)
            stand.register(
                task=task,
                actor="orchestrator",
                payload={
                    "agentId": "rev1",
                    "chatId": data.get("chatId") or "G-rev",
                    "modelId": data.get("modelId"),
                    "role": "reviewer",
                },
                request_id="W15-02-a-review-reg",
            )
            summary = full_review_summary(task=task, data=data, verdict="PASS")
            rel = ".cursor/w15-review-ok.json"
            digest = stand.write_review_summary(rel, summary)
            resp = stand.run_op(
                "review",
                {"reportPath": rel, "digest": digest},
                actor="orchestrator",
                request_id="W15-02-a-review-cli",
                expected_seq=queue_seq(stand),
            )
            assert_review_pass_effect(stand, resp, variant_id="W15-02-a-review-cli", task_root=path)

        for workflow, phase in (("STRICT", "REVIEW_TESTS"), ("STANDARD", "REVIEW_COMBINED"), ("LIGHT", "REVIEW_COMBINED")):
            variant_id = f"W15-02-a-{workflow.lower()}-review"
            with self.case(variant_id):
                stand = W15Stand()
                self.addCleanup(stand.close)
                path, task, sub = self._drive_to_review(stand, workflow, variant_id=variant_id)
                self.assertEqual(sub.get("status"), "OK", msg=sub)
                review_next = stand.next(request_id=f"{variant_id}-next2", extra_payload=default_next_payload())
                self._cli(stand, review_next, variant_id=variant_id, op="next")
                data = review_next.get("data") or {}
                self.assertEqual(data.get("phase"), phase, msg=review_next)
                self.assertEqual(data.get("role"), "reviewer", msg=review_next)

        with self.case("W15-02-a-review-implementation"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, sub = self._drive_to_review(stand, "STRICT", variant_id="W15-02-a-review-implementation")
            self.assertEqual(sub.get("status"), "OK", msg=sub)
            review_next = stand.next(request_id="W15-02-a-ri-rev", extra_payload=default_next_payload())
            data = review_next.get("data") or {}
            self.assertEqual(data.get("phase"), "REVIEW_TESTS", msg=review_next)
            stand.register(
                task=task,
                actor="orchestrator",
                payload={"agentId": "rev-t", "chatId": "G-t", "modelId": data.get("modelId"), "role": "reviewer"},
                request_id="W15-02-a-ri-reg",
            )
            summary = full_review_summary(task=task, data=data, verdict="PASS", phase="TESTS")
            rel = ".cursor/w15-ri-pass.json"
            digest = stand.write_review_summary(rel, summary)
            passed = stand.run_op(
                "review",
                {"reportPath": rel, "digest": digest},
                request_id="W15-02-a-ri-pass",
                expected_seq=queue_seq(stand),
            )
            assert_review_pass_effect(stand, passed, variant_id="W15-02-a-review-implementation", task_root=path)
            impl = stand.next(request_id="W15-02-a-ri-impl", extra_payload=default_next_payload())
            self.assertEqual((impl.get("data") or {}).get("phase"), "IMPLEMENTATION", msg=impl)
            impl_pkg = impl.get("data") or {}
            stand.register(
                task=task,
                actor="orchestrator",
                payload={
                    "agentId": "ex-impl",
                    "chatId": impl_pkg.get("chatId") or "C-impl",
                    "modelId": impl_pkg.get("modelId"),
                    "role": "executor",
                },
                request_id="W15-02-a-ri-impl-reg",
            )
            core = path.replace(path.split("/")[-1], "0200-core.md")
            stand.run_op(
                "step-start",
                {"step": "0200", "path": core},
                actor="executor",
                task=task,
                step="0200",
                request_id="W15-02-a-ri-start",
                expected_seq=queue_seq(stand),
            )
            rel, digest, evidence = run_assigned_selection_evidence(
                stand,
                task_root=path,
                task_num=task,
                selection_id="SEL-W90-02",
                phase="IMPLEMENTATION",
                variant_id="W15-02-a-ri",
            )
            stand.run_op(
                "step-complete",
                {"step": "0200", "path": core, "evidence": evidence},
                actor="executor",
                task=task,
                step="0200",
                request_id="W15-02-a-ri-complete",
                expected_seq=queue_seq(stand),
            )
            sub = stand.run_op(
                "submit",
                {"resultPath": rel, "digest": digest},
                request_id="W15-02-a-ri-submit",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, sub, variant_id="W15-02-a-ri-submit", op="submit")
            review_impl = stand.next(request_id="W15-02-a-ri-review", extra_payload=default_next_payload())
            self._cli(stand, review_impl, variant_id="W15-02-a-review-implementation", op="next")
            self.assertEqual((review_impl.get("data") or {}).get("phase"), "REVIEW_IMPLEMENTATION", msg=review_impl)
            self.assertEqual((review_impl.get("data") or {}).get("role"), "reviewer", msg=review_impl)

        with self.case("W15-02-a-close-before-pass"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(stand, "STRICT", variant_id="W15-02-a-close-before-pass")
            close = stand.run_op(
                "close",
                {"task": task, "launch": "L1", "revision": "x", "evidence": {"digest": "b" * 64}},
                actor="orchestrator",
                task=task,
                request_id="W15-02-a-close",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, close, variant_id="W15-02-a-close-before-pass", op="close")
            self.assertNotEqual(close.get("status"), "OK", msg=close)
            self.assertNotEqual(task_yaml_status(stand, path), "done")

        deny_review = (
            ("W15-02-a-deny-self-id", {"executorId": "same", "reviewerId": "same"}),
            ("W15-02-a-deny-revision", {"revision": "foreign-rev"}),
            ("W15-02-a-deny-summary", {"mutate": True}),
        )
        for variant_id, extra in deny_review:
            with self.case(variant_id):
                stand = W15Stand()
                self.addCleanup(stand.close)
                path, task, _ = self._drive_to_review(stand, "STRICT", variant_id=variant_id)
                review_next = stand.next(request_id=f"{variant_id}-rn", extra_payload=default_next_payload())
                self._cli(stand, review_next, variant_id=f"{variant_id}-rn", op="next")
                self._register_reviewer(stand, task, review_next.get("data") or {}, request_id=f"{variant_id}-rreg")
                summary = full_review_summary(task=task, data=review_next.get("data") or {}, verdict="PASS")
                summary.update({k: v for k, v in extra.items() if k != "mutate"})
                if extra.get("mutate"):
                    summary["revision"] = "mutated-bytes"
                rel = f".cursor/{variant_id}.json"
                digest = stand.write_review_summary(rel, summary)
                events_before = count_epic_events(stand)
                resp = stand.run_op(
                    "review",
                    {"reportPath": rel, "digest": digest},
                    request_id=variant_id,
                    expected_seq=queue_seq(stand),
                )
                self._cli(stand, resp, variant_id=variant_id, op="review")
                self.assertNotEqual(resp.get("status"), "OK", msg=resp)
                self.assertEqual(count_epic_events(stand), events_before)
                assert_no_review_pass(stand, path, variant_id=variant_id)

        sequences = load_w08_fixture("budget-sequences.json")
        port = import_review_port()

        def run_review_series(stand, path, task, variant_id, events, *, miss=False):
            last = None
            for idx, event in enumerate(events):
                nxt = stand.next(request_id=f"{variant_id}-n{idx}", extra_payload=default_next_payload())
                data = nxt.get("data") or {}
                self.assertEqual(data.get("role"), "reviewer", msg=nxt)
                self._register_actual_role(stand, task, data, request_id=f"{variant_id}-reg{idx}")
                verdict = event.get("verdict") or "CHANGES_REQUIRED"
                findings: list[dict] = []
                missed_event = miss or event.get("kind") == "review_missed"
                if missed_event:
                    findings = [
                        review_finding(
                            finding_id=f"F-missed-{idx}",
                            origin="MISSED",
                            severity="MAJOR",
                            requirement="review-budget",
                            location=f"review-series:{variant_id}:{idx}",
                            missed_proof={
                                "priorRevision": data.get("revision") or "stand-admission-v1",
                                "defectAvailable": True,
                            },
                        )
                    ]
                    verdict = "CHANGES_REQUIRED"
                if event.get("sameCause"):
                    findings = [
                        review_finding(
                            finding_id="F-same",
                            origin="INITIAL",
                            severity="BLOCKER",
                            requirement=str(event.get("sameCause")),
                            location=f"review-series:{variant_id}:same-cause",
                        )
                    ]
                    verdict = "CHANGES_REQUIRED"
                if verdict == "CHANGES_REQUIRED" and not findings:
                    findings = [
                        review_finding(
                            finding_id=f"F-{variant_id}-{idx}",
                            origin="INITIAL",
                            severity="BLOCKER",
                            requirement="series",
                            location=f"review-series:{variant_id}:{idx}",
                        )
                    ]
                summary = full_review_summary(
                    task=task,
                    data=data,
                    verdict=verdict,
                    findings=findings,
                    review_index=idx + 1,
                )
                rel = f".cursor/{variant_id}-{idx}.json"
                digest = stand.write_review_summary(rel, summary)
                last = stand.run_op(
                    "review",
                    {"reportPath": rel, "digest": digest},
                    request_id=f"{variant_id}-{idx}",
                    expected_seq=queue_seq(stand),
                )
                self._cli(stand, last, variant_id=f"{variant_id}-{idx}", op="review")
                if verdict == "CHANGES_REQUIRED" and idx < len(events) - 1 and not missed_event:
                    fix = stand.next(request_id=f"{variant_id}-fix{idx}", extra_payload=default_next_payload())
                    self._cli(stand, fix, variant_id=f"{variant_id}-fix{idx}", op="next")
                    fix_data = fix.get("data") or {}
                    self.assertNotEqual(fix_data.get("role"), "reviewer", msg=fix)
                    self.assertIn(fix_data.get("role"), {"executor", "fallbackExecutor"}, msg=fix)
                    self._register_actual_role(stand, task, fix_data, request_id=f"{variant_id}-fixreg{idx}")
                    self._complete_and_submit(
                        stand,
                        path,
                        task,
                        variant_id=f"{variant_id}-fix{idx}",
                        workflow="STRICT",
                        step="0100",
                        selection_id="SEL-W90-01",
                        phase="TESTS",
                    )
            return last

        with self.case("W15-02-b-cli-review-budget"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-b-cli-review-budget")
            before = budget_view(stand)
            run_review_series(stand, path, task, "W15-02-b-cli-review-budget", sequences["last_pass"])
            after = budget_view(stand)
            self.assertGreater(after["reviewsConducted"], before["reviewsConducted"])
            self.assertGreater(after["attemptsConsumed"], before["attemptsConsumed"])

        with self.case("W15-02-b-3plus3"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-b-3plus3")
            six = [{"kind": "review_call", "verdict": "CHANGES_REQUIRED"}] * 6
            run_review_series(stand, path, task, "W15-02-b-3plus3", six)
            after = budget_view(stand)
            self.assertTrue(after["stopped"], msg=after)
            self.assertGreaterEqual(after["attemptsConsumed"], 6)
            ninth = stand.next(request_id="W15-02-b-3plus3-stop", extra_payload=default_next_payload())
            self.assertNotEqual(ninth.get("status"), "OK", msg=ninth)

        with self.case("W15-02-b-2plus3"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-b-2plus3")
            run_review_series(stand, path, task, "W15-02-b-2plus3", sequences["early_switch"][:2])
            after = budget_view(stand)
            self.assertTrue(
                after.get("earlySwitch") or load_epic_state(stand).get("earlySwitch"),
                msg=after,
            )

        with self.case("W15-02-b-eight-missed"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-b-eight-missed")
            before_missed = budget_view(stand)
            run_review_series(stand, path, task, "W15-02-b-eight-missed", sequences["eighth_missed_stop"], miss=True)
            after = budget_view(stand)
            self.assertEqual(after["reviewsConducted"], 8)
            self.assertEqual(after["attemptsConsumed"], before_missed["attemptsConsumed"])
            self.assertTrue(after["stopped"], msg=after)
            ninth = stand.next(request_id="W15-02-b-eight-ninth", extra_payload=default_next_payload())
            self.assertNotEqual(ninth.get("status"), "OK", msg=ninth)

        with self.case("W15-02-b-infra-repeat"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-b-infra-repeat")
            before = budget_view(stand)
            for idx in range(2):
                blocked = stand.run_op(
                    "block",
                    {
                        "reason": "infra",
                        "affected": [task],
                        "evidence": {"component": "docker", "code": "daemon_down", "attempt": idx},
                    },
                    request_id=f"W15-02-b-infra-{idx}",
                    expected_seq=queue_seq(stand),
                )
                self._cli(stand, blocked, variant_id=f"W15-02-b-infra-{idx}", op="block")
            after = budget_view(stand)
            self.assertEqual(after["reviewsConducted"], before["reviewsConducted"])
            self.assertTrue(after["stopped"] or (load_epic_state(stand).get("blocked") or {}).get("reason"))
            nxt = stand.next(request_id="W15-02-b-infra-next", extra_payload=default_next_payload())
            self.assertNotEqual(nxt.get("status"), "OK", msg=nxt)

        with self.case("W15-02-b-repair-no-spend"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(stand, "STRICT", variant_id="W15-02-b-repair-no-spend")
            self._approve_planned(stand, path, variant_id="W15-02-b-repair-no-spend")
            nxt = stand.next(request_id="W15-02-b-repair-next", extra_payload=default_next_payload())
            self._cli(stand, nxt, variant_id="W15-02-b-repair-no-spend", op="next")
            pkg = nxt.get("data") or {}
            self._register_actual_role(stand, task, pkg, request_id="W15-02-b-repair-reg")
            before = budget_view(stand)
            step_path = path.replace(path.split("/")[-1], "0100-tests.md")
            stand.run_op(
                "step-start",
                {"step": "0100", "path": step_path},
                actor="executor",
                task=task,
                step="0100",
                request_id="W15-02-b-repair-start",
                expected_seq=queue_seq(stand),
            )
            rel = ".cursor/w15-repair-incomplete.json"
            digest = stand.write_submit_result(rel, {"schema": 1, "status": "RED"})
            stand.run_op(
                "step-complete",
                {"step": "0100", "path": step_path, "evidence": {"resultsPath": rel, "digest": digest}},
                actor="executor",
                task=task,
                step="0100",
                request_id="W15-02-b-repair-complete",
                expected_seq=queue_seq(stand),
            )
            resp = stand.run_op(
                "submit",
                {"resultPath": rel, "digest": digest},
                request_id="W15-02-b-repair-no-spend",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, resp, variant_id="W15-02-b-repair-no-spend", op="submit")
            self.assertNotEqual(resp.get("status"), "OK", msg=resp)
            self.assertIn(
                resp.get("reason"),
                {"repair_evidence", "REPAIR_EVIDENCE", "incomplete_package", "review_incomplete"},
            )
            self.assertEqual(budget_view(stand)["reviewsConducted"], before["reviewsConducted"])
            review_next = stand.next(request_id="W15-02-b-repair-after", extra_payload=default_next_payload())
            self.assertNotEqual((review_next.get("data") or {}).get("role"), "reviewer", msg=review_next)

        with self.case("W15-02-b-one-id-no-early"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-b-one-id-no-early")
            events = [
                {"kind": "review_call", "verdict": "CHANGES_REQUIRED", "sameCause": "cause-A"},
                {"kind": "review_call", "verdict": "CHANGES_REQUIRED", "sameCause": "cause-B"},
            ]
            run_review_series(stand, path, task, "W15-02-b-one-id-no-early", events)
            state = load_epic_state(stand)
            self.assertFalse(state.get("earlySwitch") or (state.get("budgets") or {}).get("earlySwitch"))
            self.assertFalse(budget_view(stand)["stopped"])

        with self.case("W15-02-b-strict-independent"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-b-strict-independent")
            self._confirm_review_pass(stand, path, task, variant_id="W15-02-b-strict-independent")
            tests_budget = budget_view(stand)["reviewsConducted"]
            impl = stand.next(request_id="W15-02-b-ind-impl", extra_payload=default_next_payload())
            self.assertEqual((impl.get("data") or {}).get("phase"), "IMPLEMENTATION", msg=impl)
            after_impl = budget_view(stand)
            self.assertEqual(after_impl["reviewsConducted"], tests_budget)
            buckets = load_epic_state(stand).get("budgets") or {}
            if "TESTS" in buckets or "IMPLEMENTATION" in buckets:
                self.assertNotEqual(buckets.get("TESTS"), buckets.get("IMPLEMENTATION"))

        with self.case("W15-02-c-return"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-c-return")
            self._confirm_review_pass(stand, path, task, variant_id="W15-02-c-return")
            before_budget = budget_view(stand)
            events_before = snapshot_paths(stand, path)
            self.assertTrue(
                ((load_epic_state(stand).get("admissions") or {}).get(task) or {}).get("testsReviewPass")
            )
            stand.write_text(
                path.replace(path.split("/")[-1], "0100-tests.md"),
                stand.read_text(path.replace(path.split("/")[-1], "0100-tests.md")) + "\n# changed input\n",
            )
            resp = stand.run_op(
                "return",
                {"reason": "tests_input_changed", "affected": ["0100"], "evidence": {"path": path}},
                request_id="W15-02-c-return",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, resp, variant_id="W15-02-c-return", op="return")
            self.assertEqual(resp.get("status"), "OK", msg=resp)
            again = stand.config_read(request_id="W15-02-c-return-reread")
            self._cli(stand, again, variant_id="W15-02-c-return-reread", op="config")
            after = load_epic_state(stand)
            adm = (after.get("admissions") or {}).get(task) or {}
            self.assertFalse(adm.get("testsReviewPass"))
            self.assertFalse(adm.get("testsPass"))
            self.assertEqual(budget_view(stand)["reviewsConducted"], before_budget["reviewsConducted"])
            self.assertGreaterEqual(count_epic_events(stand), len([k for k in events_before if "/events/" in k]))
            nxt = stand.next(request_id="W15-02-c-return-next", extra_payload=default_next_payload())
            self.assertNotEqual((nxt.get("data") or {}).get("phase"), "IMPLEMENTATION", msg=nxt)

        with self.case("W15-02-c-block"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-02-c-block")
            resp = stand.run_op(
                "block",
                {"reason": "owner-stop", "affected": [task], "evidence": {"code": "manual"}},
                request_id="W15-02-c-block",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, resp, variant_id="W15-02-c-block", op="block")
            self.assertEqual(resp.get("status"), "OK", msg=resp)
            reread = stand.next(request_id="W15-02-c-block-reread", extra_payload=default_next_payload())
            self._cli(stand, reread, variant_id="W15-02-c-block-reread", op="next")
            self.assertNotEqual(reread.get("status"), "OK", msg=reread)
            blocked = load_epic_state(stand).get("blocked") or {}
            self.assertEqual(blocked.get("reason"), "owner-stop", msg=blocked)

        with self.case("W15-02-c-unauthorized"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(stand, "STRICT", variant_id="W15-02-c-unauthorized")
            events_before = count_epic_events(stand)
            snap = snapshot_paths(stand, path)
            resp = stand.run_op(
                "block",
                {"reason": "x", "affected": [task], "evidence": {"code": "manual"}},
                actor="executor",
                request_id="W15-02-c-unauthorized",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, resp, variant_id="W15-02-c-unauthorized", op="block")
            self.assertNotEqual(resp.get("status"), "OK", msg=resp)
            self.assertEqual(count_epic_events(stand), events_before)
            self.assertEqual(snapshot_paths(stand, path), snap)

        slug_phases: dict[str, tuple[str | None, str | None]] = {}
        for workflow in ("STANDARD", "LIGHT"):
            slugs = task_slugs_for_workflow(workflow)
            for slug_kind, slug in slugs.items():
                variant_id = f"W15-02-d-{workflow.lower()}-{slug_kind}"
                with self.case(variant_id):
                    stand = W15Stand()
                    self.addCleanup(stand.close)
                    path, task, sub = self._drive_to_review(
                        stand, workflow, variant_id=variant_id, slug=slug
                    )
                    assert_task_path_matches_slug(path, slug)
                    self.assertEqual(sub.get("status"), "OK", msg=sub)
                    review_next = stand.next(
                        request_id=f"{variant_id}-next2", extra_payload=default_next_payload()
                    )
                    self._cli(stand, review_next, variant_id=variant_id, op="next")
                    data = review_next.get("data") or {}
                    slug_phases[f"{workflow}-{slug_kind}"] = (
                        data.get("phase"),
                        data.get("role"),
                        review_next.get("status"),
                    )
                    self.assertEqual(data.get("phase"), "REVIEW_COMBINED", msg=review_next)
                    self.assertEqual(data.get("role"), "reviewer", msg=review_next)
            with self.case(f"W15-02-d-{workflow.lower()}-slug-observed"):
                life_key = f"{workflow}-lifecycle"
                if life_key not in slug_phases:
                    self.fail(
                        f"slug-observed: нет данных lifecycle ({life_key}); "
                        f"имеются ключи {sorted(slug_phases)!r}"
                    )
                life = slug_phases[life_key][:2]
                self.assertEqual(life, ("REVIEW_COMBINED", "reviewer"))
                for kind in ("plain", "custom"):
                    got = slug_phases[f"{workflow}-{kind}"][:2]
                    self.assertEqual(
                        got,
                        life,
                        msg=f"{workflow}/{kind}: после submit фаза/роль должны совпадать с lifecycle "
                        f"(lifecycle={life!r}, {kind}={got!r}, "
                        f"status={slug_phases[f'{workflow}-{kind}'][2]!r})",
                    )

        for slug_kind in ("lifecycle", "plain"):
            variant_id = f"W15-02-d-strict-{slug_kind}"
            with self.case(variant_id):
                stand = W15Stand()
                self.addCleanup(stand.close)
                slug = task_slugs_for_workflow("STRICT")[slug_kind]
                path, task, sub = self._drive_to_review(
                    stand, "STRICT", variant_id=variant_id, slug=slug
                )
                assert_task_path_matches_slug(path, slug)
                self.assertEqual(sub.get("status"), "OK", msg=sub)
                review_next = stand.next(
                    request_id=f"{variant_id}-next2", extra_payload=default_next_payload()
                )
                self._cli(stand, review_next, variant_id=variant_id, op="next")
                data = review_next.get("data") or {}
                self.assertEqual(data.get("phase"), "REVIEW_TESTS", msg=review_next)
                self.assertEqual(data.get("role"), "reviewer", msg=review_next)
                self._review_pass_from_data(
                    stand, path, task, data, variant_id=f"{variant_id}-tpass", phase="TESTS"
                )
                impl = stand.next(request_id=f"{variant_id}-impl", extra_payload=default_next_payload())
                self._cli(stand, impl, variant_id=f"{variant_id}-impl", op="next")
                self.assertEqual((impl.get("data") or {}).get("phase"), "IMPLEMENTATION", msg=impl)
                impl_data = impl.get("data") or {}
                self._register_actual_role(stand, task, impl_data, request_id=f"{variant_id}-ireg")
                self._complete_and_submit(
                    stand,
                    path,
                    task,
                    variant_id=f"{variant_id}-impl",
                    workflow="STRICT",
                    step="0200",
                    selection_id="SEL-W90-02",
                    phase="IMPLEMENTATION",
                )
                review_impl = stand.next(
                    request_id=f"{variant_id}-ri", extra_payload=default_next_payload()
                )
                self._cli(stand, review_impl, variant_id=f"{variant_id}-ri", op="next")
                self.assertEqual(
                    (review_impl.get("data") or {}).get("phase"),
                    "REVIEW_IMPLEMENTATION",
                    msg=review_impl,
                )
                self.assertEqual((review_impl.get("data") or {}).get("role"), "reviewer", msg=review_impl)

        with self.case("W15-02-d-lifecycle-no-evidence"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            slug = task_slugs_for_workflow("STANDARD")["lifecycle"]
            path, task = self._draft_ready(
                stand, "STANDARD", variant_id="W15-02-d-lifecycle-no-evidence", slug=slug
            )
            assert_task_path_matches_slug(path, slug)
            self._approve_planned(stand, path, variant_id="W15-02-d-lifecycle-no-evidence")
            nxt = stand.next(
                request_id="W15-02-d-noev-next", extra_payload=default_next_payload()
            )
            self._cli(stand, nxt, variant_id="W15-02-d-noev-next", op="next")
            pkg = nxt.get("data") or {}
            self._register_actual_role(stand, task, pkg, request_id="W15-02-d-noev-reg")
            step_path = path.replace(path.split("/")[-1], "0100-tests.md")
            start = stand.run_op(
                "step-start",
                {"step": "0100", "path": step_path},
                actor="executor",
                task=task,
                step="0100",
                request_id="W15-02-d-noev-start",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, start, variant_id="W15-02-d-noev-start", op="step-start")
            premature = stand.next(
                request_id="W15-02-d-noev-next2", extra_payload=default_next_payload()
            )
            self._cli(stand, premature, variant_id="W15-02-d-lifecycle-no-evidence-wait", op="next")
            self.assertEqual(premature.get("status"), "WAIT", msg=premature)
            self.assertEqual(
                (premature.get("data") or {}).get("assignment"),
                pkg.get("assignment"),
                msg=premature,
            )
            rel = ".cursor/W15-02-d-noev-incomplete.json"
            digest = stand.write_submit_result(rel, {"schema": 1, "status": "RED"})
            stand.run_op(
                "step-complete",
                {
                    "step": "0100",
                    "path": step_path,
                    "evidence": {"resultsPath": rel, "digest": digest},
                },
                actor="executor",
                task=task,
                step="0100",
                request_id="W15-02-d-noev-complete",
                expected_seq=queue_seq(stand),
            )
            bad_sub = stand.run_op(
                "submit",
                {"resultPath": rel, "digest": digest},
                actor="orchestrator",
                request_id="W15-02-d-noev-submit",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, bad_sub, variant_id="W15-02-d-noev-submit", op="submit")
            self.assertNotEqual(bad_sub.get("status"), "OK", msg=bad_sub)
            self.assertIn(
                bad_sub.get("reason"),
                {"repair_evidence", "REPAIR_EVIDENCE", "incomplete_package", "review_incomplete"},
                msg=bad_sub,
            )
            state = load_epic_state(stand)
            reserved = state.get("activePackage") or state.get("assignment")
            after_submit = stand.next(
                request_id="W15-02-d-noev-next3", extra_payload=default_next_payload()
            )
            self._cli(stand, after_submit, variant_id="W15-02-d-lifecycle-no-evidence", op="next")
            self.assertTrue(
                reserved or after_submit.get("status") == "WAIT",
                msg=(
                    "после отклонённой сдачи резерв сохраняется либо next даёт WAIT: "
                    f"{state!r} {after_submit!r}"
                ),
            )
            adata = after_submit.get("data") or {}
            self.assertNotEqual(
                (adata.get("phase"), adata.get("role")),
                ("REVIEW_COMBINED", "reviewer"),
                msg=f"без обязательного evidence reviewer недопустим: {after_submit!r}",
            )
            self.assertNotEqual(adata.get("role"), "reviewer", msg=after_submit)

    def test_W15_03(self) -> None:
        with self.case("W15-03-a-crash-before-projection"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(stand, "STRICT", variant_id="W15-03-a-crash-before-projection")
            self._approve_planned(stand, path, variant_id="W15-03-a-crash-before-projection")
            events_before = snapshot_paths(stand, path)
            crash = stand.interrupt_cli(
                "next",
                default_next_payload(),
                request_id="W15-03-a-crash",
                watch_yaml=path,
            )
            self.assertTrue(crash.get("eventPublished"), msg=crash)
            self.assertTrue(crash.get("projectionUnchanged"), msg=crash)
            self.assertTrue(crash.get("killed") or crash.get("returncode") not in (0,), msg=crash)
            old_events = {k: v for k, v in events_before.items() if "/events/" in k}
            now = snapshot_paths(stand, path)
            for rel, blob in old_events.items():
                self.assertEqual(now.get(rel), blob)
            resumed = stand.resume_queue(request_id="W15-03-a-resume")
            self._cli(stand, resumed, variant_id="W15-03-a-crash-before-projection", op="resume")
            self.assertEqual(resumed.get("status"), "OK", msg=resumed)
            seq_after = queue_seq(stand)
            assignment = load_epic_state(stand).get("assignment")
            self.assertTrue(assignment)
            again = stand.resume_queue(request_id="W15-03-a-resume2")
            self._cli(stand, again, variant_id="W15-03-a-resume2", op="resume")
            self.assertEqual(queue_seq(stand), seq_after)
            dup = stand.next(request_id="W15-03-a-dup", extra_payload=default_next_payload())
            self.assertEqual(dup.get("status"), "WAIT", msg=dup)
            self.assertEqual((dup.get("data") or {}).get("assignment"), assignment)

        with self.case("W15-03-a-crash-after-register"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(stand, "STRICT", variant_id="W15-03-a-crash-after-register")
            self._approve_planned(stand, path, variant_id="W15-03-a-crash-after-register")
            nxt = stand.next(request_id="W15-03-a-reg-next", extra_payload=default_next_payload())
            pkg = nxt.get("data") or {}
            crash = stand.interrupt_cli(
                "register",
                {
                    "agentId": "ex-reg",
                    "chatId": pkg.get("chatId") or "C1",
                    "modelId": pkg.get("modelId"),
                    "role": pkg.get("role"),
                    "assignment": pkg.get("assignment"),
                    "launch": pkg.get("launch"),
                },
                request_id="W15-03-a-reg",
                task=task,
                watch_state=True,
            )
            self.assertTrue(crash.get("eventPublished"), msg=crash)
            self.assertTrue(crash.get("killed") or (crash.get("returncode") not in (0,) and crash.get("eventPublished")), msg=crash)
            self.assertIn("register", journal_event_kinds(stand))
            resumed = stand.resume_queue(request_id="W15-03-a-reg-resume")
            self._cli(stand, resumed, variant_id="W15-03-a-crash-after-register", op="resume")
            wait = stand.next(request_id="W15-03-a-reg-wait", extra_payload=default_next_payload())
            self.assertEqual(wait.get("status"), "WAIT", msg=wait)
            self.assertEqual((wait.get("data") or {}).get("assignment"), pkg.get("assignment"))

        with self.case("W15-03-b-confirm"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-03-b-confirm")
            review_next = stand.next(request_id="W15-03-b-rn", extra_payload=default_next_payload())
            data = review_next.get("data") or {}
            stand.register(
                task=task,
                actor="orchestrator",
                payload={"agentId": "rev-c", "chatId": "G-c", "modelId": data.get("modelId") or "grok", "role": "reviewer"},
                request_id="W15-03-b-reg",
            )
            summary = full_review_summary(task=task, data=data, verdict="PASS")
            rel = ".cursor/w15-summary-ok.json"
            digest = stand.write_review_summary(rel, summary)
            resp = stand.run_op(
                "review",
                {"reportPath": rel, "digest": digest},
                request_id="W15-03-b-confirm",
                expected_seq=queue_seq(stand),
            )
            assert_review_pass_effect(stand, resp, variant_id="W15-03-b-confirm", task_root=path)
            again = stand.run_op(
                "review",
                {"reportPath": rel, "digest": digest},
                request_id="W15-03-b-confirm",
                expected_seq=queue_seq(stand),
            )
            self.assertTrue((again.get("data") or {}).get("replay") is True, msg=again)

        summary_negatives = (
            ("W15-03-b-empty", "", None),
            ("W15-03-b-foreign-id", json.dumps({"schema": 1, "assignment": "A-foreign"}), None),
            ("W15-03-b-bad-digest", None, "0" * 64),
            ("W15-03-b-unconfirmed", None, None),
        )
        for variant_id, body, digest_override in summary_negatives:
            with self.case(variant_id):
                stand = W15Stand()
                self.addCleanup(stand.close)
                path, task, _ = self._drive_to_review(stand, "STRICT", variant_id=variant_id)
                rel = f".cursor/{variant_id}.json"
                if body is None:
                    digest = stand.write_review_summary(
                        rel, full_review_summary(task=task, data={}, verdict="PASS")
                    )
                else:
                    stand.write_text(rel, body)
                    digest = __import__("hashlib").sha256(body.encode("utf-8")).hexdigest()
                if digest_override:
                    digest = digest_override
                if variant_id != "W15-03-b-unconfirmed":
                    review_next = stand.next(request_id=f"{variant_id}-rn", extra_payload=default_next_payload())
                    data = review_next.get("data") or {}
                    stand.register(
                        task=task,
                        actor="orchestrator",
                        payload={
                            "agentId": "rev-n",
                            "chatId": "G-n",
                            "modelId": data.get("modelId") or "grok",
                            "role": "reviewer",
                        },
                        request_id=f"{variant_id}-reg",
                    )
                events_before = count_epic_events(stand)
                resp = stand.run_op(
                    "review",
                    {"reportPath": rel, "digest": digest},
                    request_id=variant_id,
                    expected_seq=queue_seq(stand),
                )
                self._cli(stand, resp, variant_id=variant_id, op="review")
                self.assertNotEqual(resp.get("status"), "OK", msg=resp)
                self.assertEqual(count_epic_events(stand), events_before)
                assert_no_review_pass(stand, path, variant_id=variant_id)

        with self.case("W15-03-c-no-owner"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(stand, "STRICT", variant_id="W15-03-c-no-owner")
            self._approve_planned(stand, path, variant_id="W15-03-c-no-owner")
            nxt = stand.next(request_id="W15-03-c-no-owner-next", extra_payload=default_next_payload())
            launch = (nxt.get("data") or {}).get("launch") or load_epic_state(stand).get("launch") or "L1"
            before = budget_view(stand)
            blocked = stand.run_op(
                "new-launch",
                {"previousLaunch": launch, "reason": "stop-without-owner"},
                request_id="W15-03-c-no-owner",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, blocked, variant_id="W15-03-c-no-owner", op="new-launch")
            self.assertNotEqual(blocked.get("status"), "OK", msg=blocked)
            self.assertEqual(budget_view(stand)["launch"], before["launch"])
            self.assertEqual(budget_view(stand)["seq"], before["seq"])

        with self.case("W15-03-c-wrong-previous"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, _ = self._draft_ready(stand, "STRICT", variant_id="W15-03-c-wrong-previous")
            self._approve_planned(stand, path, variant_id="W15-03-c-wrong-previous")
            stand.next(request_id="W15-03-c-wrong-next", extra_payload=default_next_payload())
            denied = stand.run_op(
                "new-launch",
                {"previousLaunch": "L9", "reason": "owner-stop", "ownerDecision": True},
                request_id="W15-03-c-wrong-previous",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, denied, variant_id="W15-03-c-wrong-previous", op="new-launch")
            self.assertNotEqual(denied.get("status"), "OK", msg=denied)

        with self.case("W15-03-c-before-complete"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._draft_ready(stand, "STRICT", variant_id="W15-03-c-before-complete")
            self._approve_planned(stand, path, variant_id="W15-03-c-before-complete")
            nxt = stand.next(request_id="W15-03-c-before-next", extra_payload=default_next_payload())
            launch = (nxt.get("data") or {}).get("launch") or "L1"
            blocked = stand.run_op(
                "new-launch",
                {"previousLaunch": launch, "reason": "owner-stop", "ownerDecision": True},
                request_id="W15-03-c-before-complete",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, blocked, variant_id="W15-03-c-before-complete", op="new-launch")
            self.assertNotEqual(blocked.get("status"), "OK", msg=blocked)

        with self.case("W15-03-c-new-launch"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, _ = self._drive_to_review(stand, "STRICT", variant_id="W15-03-c-new-launch")
            review_next = stand.next(request_id="W15-03-c-nl-rn", extra_payload=default_next_payload())
            data = review_next.get("data") or {}
            self._register_reviewer(stand, task, data, request_id="W15-03-c-nl-rreg")
            finding = review_finding(
                finding_id="F-W15-NL-1",
                origin="INITIAL",
                severity="BLOCKER",
                requirement="new-launch-transfer",
                location="w15-03-c-new-launch:finding",
            )
            summary = full_review_summary(
                task=task,
                data=data,
                verdict="CHANGES_REQUIRED",
                findings=[finding],
            )
            rel = ".cursor/w15-nl-cr.json"
            digest = stand.write_review_summary(rel, summary)
            reviewed = stand.run_op(
                "review",
                {"reportPath": rel, "digest": digest},
                request_id="W15-03-c-nl-cr",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, reviewed, variant_id="W15-03-c-nl-cr", op="review")
            recorded = recorded_transfer_state(load_epic_state(stand))
            self.assertTrue(recorded, msg=load_epic_state(stand))
            self.assertIn("F-W15-NL-1", json.dumps(recorded))
            stand.run_op(
                "block",
                {"reason": "owner-stop", "affected": [task], "evidence": {"code": "manual"}},
                request_id="W15-03-c-nl-block",
                expected_seq=queue_seq(stand),
            )
            seq_before = queue_seq(stand)
            review_before = budget_view(stand)["reviewIndex"]
            decisions_before = json.dumps(recorded_transfer_state(load_epic_state(stand)), sort_keys=True)
            self.assertNotEqual(decisions_before, "[]")
            launch = load_epic_state(stand).get("launch") or data.get("launch") or "L1"
            ok = stand.run_op(
                "new-launch",
                {"previousLaunch": launch, "reason": "owner-stop", "ownerDecision": True},
                request_id="W15-03-c-new-launch",
                expected_seq=seq_before,
            )
            self._cli(stand, ok, variant_id="W15-03-c-new-launch", op="new-launch")
            self.assertEqual(ok.get("status"), "OK", msg=ok)
            self.assertEqual((ok.get("data") or {}).get("launch"), "L2")
            self.assertGreater(int(ok.get("seq") or 0), seq_before)
            self.assertEqual(budget_view(stand)["reviewIndex"], review_before)
            local = (load_epic_state(stand).get("launchBudgets") or {}).get("L2") or budget_view(stand)
            self.assertEqual(int(local.get("attemptsConsumed") or 0), 0)
            transferred = recorded_transfer_state(
                {
                    "decisions": (ok.get("data") or {}).get("decisions") or load_epic_state(stand).get("decisions"),
                    "openFindings": (ok.get("data") or {}).get("openFindings")
                    or load_epic_state(stand).get("openFindings"),
                    "findings": load_epic_state(stand).get("findings"),
                }
            )
            self.assertTrue(transferred, msg=ok)
            self.assertIn("F-W15-NL-1", json.dumps(transferred))
            self.assertEqual(json.dumps(transferred, sort_keys=True), decisions_before)
            l1_participants = json.dumps(
                ((load_epic_state(stand).get("participants") or {}).get("L1") or load_epic_state(stand).get("participants") or {})
            )
            participants = json.dumps(load_epic_state(stand).get("participants") or {})
            for chat_id in ("C-ex", "G-rev", "C-l1"):
                if chat_id in l1_participants:
                    self.assertNotIn(chat_id, json.dumps((load_epic_state(stand).get("participants") or {}).get("L2") or {}))
            self.assertNotIn("C-l1", participants)
            l2 = ((load_epic_state(stand).get("participants") or {}).get("L2") or {})
            self.assertTrue(l2 == {} or all(not (info or {}).get("chatId") for info in l2.values() if isinstance(info, dict)))
            replay = stand.run_op(
                "new-launch",
                {"previousLaunch": launch, "reason": "owner-stop", "ownerDecision": True},
                request_id="W15-03-c-new-launch",
                expected_seq=queue_seq(stand),
            )
            self.assertEqual((replay.get("data") or {}).get("launch"), "L2")
            self.assertTrue((replay.get("data") or {}).get("replay") is True, msg=replay)

        sequences = load_w08_fixture("budget-sequences.json")

        with self.case("W15-03-d-return-new-launch"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            ctx = self._w15_03_d_through_impl_changes(
                stand, sequences, variant_id="W15-03-d-return-new-launch"
            )
            path, task = ctx["path"], ctx["task"]
            finding_id = ctx["finding_id"]
            before_budget = ctx["budget_after_impl_cr"]
            adm_before = (load_epic_state(stand).get("admissions") or {}).get(task) or {}
            self.assertTrue(adm_before.get("testsReviewPass"), msg=adm_before)
            ret = stand.run_op(
                "return",
                return_payload_for_finding(
                    finding_id=finding_id,
                    assignment=ctx["assignment_id"],
                    revision=ctx["revision"],
                ),
                request_id="W15-03-d-return",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, ret, variant_id="W15-03-d-return", op="return")
            self.assertEqual(ret.get("status"), "OK", msg=ret)
            after_return = load_epic_state(stand)
            adm_after = (after_return.get("admissions") or {}).get(task) or {}
            self.assertFalse(adm_after.get("implementationReviewPass"))
            self.assertFalse(adm_after.get("testsPass"))
            after_budget = budget_view(stand)
            self.assertEqual(after_budget["reviewsConducted"], before_budget["reviewsConducted"])
            self.assertEqual(after_budget["attemptsConsumed"], before_budget["attemptsConsumed"])
            self.assertEqual(after_budget["reviewIndex"], before_budget["reviewIndex"])
            impl_blocked = stand.next(
                request_id="W15-03-d-impl-blocked", extra_payload=default_next_payload()
            )
            self.assertNotEqual(
                (impl_blocked.get("data") or {}).get("phase"),
                "IMPLEMENTATION",
                msg=impl_blocked,
            )
            launch = after_return.get("launch") or ctx["ri_data"].get("launch") or "L1"
            seq_before = queue_seq(stand)
            nl = stand.run_op(
                "new-launch",
                {
                    "previousLaunch": launch,
                    "reason": "owner-return-tests",
                    "ownerDecision": True,
                },
                request_id="W15-03-d-new-launch",
                expected_seq=seq_before,
            )
            self._cli(stand, nl, variant_id="W15-03-d-new-launch", op="new-launch")
            self.assertEqual(nl.get("status"), "OK", msg=nl)
            nl_data = nl.get("data") or {}
            self.assertEqual(nl_data.get("launch"), "L2")
            self.assertEqual(budget_view(stand)["launch"], "L2")
            self.assertEqual(budget_view(stand)["reviewIndex"], before_budget["reviewIndex"])
            self.assertEqual(before_budget["reviewIndex"], 7)
            transferred = recorded_transfer_state(nl_data) or recorded_transfer_state(
                load_epic_state(stand)
            )
            transferred_json = json.dumps(transferred)
            self.assertIn(finding_id, transferred_json)
            self.assertIn(ctx["tests_finding_id"], transferred_json)
            tests_only = stand.next(
                request_id="W15-03-d-l2-tests", extra_payload=default_next_payload()
            )
            self._cli(stand, tests_only, variant_id="W15-03-d-l2-tests", op="next")
            self.assertEqual(tests_only.get("status"), "OK", msg=tests_only)
            tdata = tests_only.get("data") or {}
            self.assertEqual(tdata.get("phase"), "TESTS", msg=tests_only)
            self.assertEqual(tdata.get("role"), "executor", msg=tests_only)
            self.assertEqual(int(tdata.get("attempt") or 0), 1)
            self._register_actual_role(stand, task, tdata, request_id="W15-03-d-l2-exec-reg")
            stand.write_text(
                path.replace(path.split("/")[-1], "0100-tests.md"),
                stand.read_text(path.replace(path.split("/")[-1], "0100-tests.md"))
                + "\n# launch-2 revision\n",
            )
            self._complete_and_submit(
                stand,
                path,
                task,
                variant_id="W15-03-d-l2-submit",
                workflow="STRICT",
                step="0100",
                selection_id="SEL-W90-01",
                phase="TESTS",
            )
            rev2 = stand.next(
                request_id="W15-03-d-l2-rev", extra_payload=default_next_payload()
            )
            self._cli(stand, rev2, variant_id="W15-03-d-l2-rev", op="next")
            self.assertEqual(rev2.get("status"), "OK", msg=rev2)
            r2data = rev2.get("data") or {}
            self.assertEqual(r2data.get("role"), "reviewer", msg=rev2)
            l2_reviewer_chat = r2data.get("chatId")
            self._review_pass_from_data(
                stand, path, task, r2data, variant_id="W15-03-d-l2-pass", phase="TESTS"
            )
            self.assertTrue(ctx["l1_reviewer_chat"] and l2_reviewer_chat)
            self.assertNotEqual(l2_reviewer_chat, ctx["l1_reviewer_chat"])
            impl2 = stand.next(
                request_id="W15-03-d-impl2", extra_payload=default_next_payload()
            )
            impl2_data = impl2.get("data") or {}
            self.assertEqual(impl2_data.get("phase"), "IMPLEMENTATION", msg=impl2)
            self.assertGreaterEqual(int(impl2_data.get("attempt") or 0), 2)
            self.assertGreater(int(impl2_data.get("attempt") or 0), ctx["first_attempt"])
            v1 = snapshot_paths(stand, path)
            self.assertEqual(impl2_data.get("launch"), "L2", msg=impl2)
            stale = stand.resume_queue(request_id="W15-03-d-stale-resume")
            self._cli(stand, stale, variant_id="W15-03-d-stale-resume", op="resume")
            self.assertEqual((stale["status"], stale["reason"]), ("INVALID", "launch_mismatch"))
            self.assertEqual(snapshot_paths(stand, path), v1)
            resumed = stand.run_op(
                "resume",
                {"launch": impl2_data["launch"], "action": "recover"},
                actor="orchestrator",
                request_id="W15-03-d-resume",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, resumed, variant_id="W15-03-d-resume", op="resume")
            self.assertEqual(resumed.get("status"), "OK", msg=resumed)
            self.assertEqual(snapshot_paths(stand, path), v1)
            nl_replay = stand.run_op(
                "new-launch",
                {
                    "previousLaunch": launch,
                    "reason": "owner-return-tests",
                    "ownerDecision": True,
                },
                request_id="W15-03-d-new-launch",
                expected_seq=queue_seq(stand),
            )
            self.assertEqual((nl_replay.get("data") or {}).get("launch"), "L2")
            self.assertTrue((nl_replay.get("data") or {}).get("replay") is True, msg=nl_replay)

        def _try_neg_from_d(
            variant_id: str,
            *,
            mutate_return: dict | None = None,
            mutate_new_launch: dict | None = None,
            skip_return: bool = False,
        ) -> None:
            stand = W15Stand()
            self.addCleanup(stand.close)
            ctx = self._w15_03_d_through_impl_changes(
                stand, sequences, variant_id=f"{variant_id}-d"
            )
            task = ctx["task"]
            budget_before = budget_view(stand)
            launch = load_epic_state(stand).get("launch") or "L1"
            adm_pass_before = (load_epic_state(stand).get("admissions") or {}).get(task) or {}
            if not skip_return:
                body = return_payload_for_finding(
                    finding_id=ctx["finding_id"],
                    assignment=ctx["assignment_id"],
                    revision=ctx["revision"],
                )
                if mutate_return:
                    body = {**body, **mutate_return}
                    if "evidence" in mutate_return:
                        body["evidence"] = {**return_payload_for_finding(
                            finding_id=ctx["finding_id"],
                            assignment=ctx["assignment_id"],
                            revision=ctx["revision"],
                        )["evidence"], **mutate_return["evidence"]}
                resp = stand.run_op(
                    "return",
                    body,
                    request_id=f"{variant_id}-return",
                    expected_seq=queue_seq(stand),
                )
                self._cli(stand, resp, variant_id=variant_id, op="return")
                self.assertNotEqual(resp.get("status"), "OK", msg=resp)
            if mutate_new_launch is not None:
                nl_body = {
                    "previousLaunch": launch,
                    "reason": "owner-stop",
                    "ownerDecision": True,
                    **mutate_new_launch,
                }
                resp = stand.run_op(
                    "new-launch",
                    nl_body,
                    request_id=variant_id,
                    expected_seq=queue_seq(stand),
                )
                self._cli(stand, resp, variant_id=variant_id, op="new-launch")
                self.assertNotEqual(resp.get("status"), "OK", msg=resp)
            self.assertEqual(budget_view(stand)["launch"], budget_before["launch"])
            if adm_pass_before.get("testsReviewPass"):
                adm = (load_epic_state(stand).get("admissions") or {}).get(task) or {}
                self.assertTrue(adm.get("testsReviewPass"), msg=adm)

        with self.case("W15-03-e-no-owner"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            ctx = self._w15_03_d_through_impl_changes(
                stand, sequences, variant_id="W15-03-e-no-owner-d"
            )
            task = ctx["task"]
            budget_before = budget_view(stand)
            launch = load_epic_state(stand).get("launch") or "L1"
            ret = stand.run_op(
                "return",
                return_payload_for_finding(
                    finding_id=ctx["finding_id"],
                    assignment=ctx["assignment_id"],
                    revision=ctx["revision"],
                ),
                request_id="W15-03-e-no-owner-return",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, ret, variant_id="W15-03-e-no-owner-return", op="return")
            self.assertEqual(ret.get("status"), "OK", msg=ret)
            nl = stand.run_op(
                "new-launch",
                {"previousLaunch": launch, "reason": "owner-stop", "ownerDecision": False},
                request_id="W15-03-e-no-owner",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, nl, variant_id="W15-03-e-no-owner", op="new-launch")
            self.assertNotEqual(nl.get("status"), "OK", msg=nl)
            self.assertEqual(budget_view(stand)["launch"], budget_before["launch"])

        with self.case("W15-03-e-wrong-launch"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            ctx = self._w15_03_d_through_impl_changes(
                stand, sequences, variant_id="W15-03-e-wrong-d"
            )
            budget_before = budget_view(stand)
            launch = load_epic_state(stand).get("launch") or "L1"
            ret = stand.run_op(
                "return",
                return_payload_for_finding(
                    finding_id=ctx["finding_id"],
                    assignment=ctx["assignment_id"],
                    revision=ctx["revision"],
                ),
                request_id="W15-03-e-wrong-return",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, ret, variant_id="W15-03-e-wrong-return", op="return")
            self.assertEqual(ret.get("status"), "OK", msg=ret)
            nl = stand.run_op(
                "new-launch",
                {"previousLaunch": "L9", "reason": "owner-stop", "ownerDecision": True},
                request_id="W15-03-e-wrong-launch",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, nl, variant_id="W15-03-e-wrong-launch", op="new-launch")
            self.assertNotEqual(nl.get("status"), "OK", msg=nl)
            self.assertEqual(budget_view(stand)["launch"], launch)
            self.assertEqual(budget_view(stand)["launch"], budget_before["launch"])

        with self.case("W15-03-e-bad-finding"):
            _try_neg_from_d(
                "W15-03-e-bad-finding",
                mutate_return={"evidence": {"findingId": "F-foreign"}},
            )

        with self.case("W15-03-e-bad-revision"):
            _try_neg_from_d(
                "W15-03-e-bad-revision",
                mutate_return={"evidence": {"revision": "wrong-revision"}},
            )

        with self.case("W15-03-e-active-assignment"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task = self._strict_tests_budget_pass(
                stand, variant_id="W15-03-e-active-d", sequences=sequences
            )
            budget_before = budget_view(stand)
            impl = stand.next(
                request_id="W15-03-e-act-impl", extra_payload=default_next_payload()
            )
            self._cli(stand, impl, variant_id="W15-03-e-act-impl", op="next")
            impl_pkg = impl.get("data") or {}
            self.assertEqual(impl_pkg.get("phase"), "IMPLEMENTATION", msg=impl)
            self._register_actual_role(
                stand, task, impl_pkg, request_id="W15-03-e-act-impl-reg"
            )
            ret = stand.run_op(
                "return",
                return_payload_for_finding(
                    finding_id="F-W15-03-e-active",
                    assignment=str(impl_pkg.get("assignment") or ""),
                    revision=str(impl_pkg.get("revision") or REVISION_DEFAULT),
                ),
                request_id="W15-03-e-active-assignment",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, ret, variant_id="W15-03-e-active-assignment", op="return")
            self.assertNotEqual(ret.get("status"), "OK", msg=ret)
            self.assertEqual(budget_view(stand)["reviewsConducted"], budget_before["reviewsConducted"])
            wait = stand.next(
                request_id="W15-03-e-act-wait", extra_payload=default_next_payload()
            )
            self.assertIn(wait.get("status"), {"WAIT", "OK"}, msg=wait)

        with self.case("W15-03-e-mid-tests-return"):
            stand = W15Stand()
            self.addCleanup(stand.close)
            path, task, sub = self._drive_to_review(
                stand, "STRICT", variant_id="W15-03-e-mid-tests-return"
            )
            self.assertEqual(sub.get("status"), "OK", msg=sub)
            review_next = stand.next(
                request_id="W15-03-e-mid-rn0", extra_payload=default_next_payload()
            )
            self._cli(stand, review_next, variant_id="W15-03-e-mid-rn0", op="next")
            data = review_next.get("data") or {}
            self._register_actual_role(stand, task, data, request_id="W15-03-e-mid-rreg0")
            finding_id = "F-W15-03-e-mid-tests"
            summary = full_review_summary(
                task=task,
                data=data,
                verdict="CHANGES_REQUIRED",
                findings=[
                    review_finding(
                        finding_id=finding_id,
                        origin="INITIAL",
                        severity="BLOCKER",
                        requirement="mid-tests-return",
                        location="W15-03-e-mid-tests-return",
                    )
                ],
            )
            rel = ".cursor/W15-03-e-mid-cr.json"
            digest = stand.write_review_summary(rel, summary)
            cr = stand.run_op(
                "review",
                {"reportPath": rel, "digest": digest},
                request_id="W15-03-e-mid-cr",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, cr, variant_id="W15-03-e-mid-cr", op="review")
            budget_mid = budget_view(stand)
            assignment_id = str(data.get("assignment") or "")
            revision = str(data.get("revision") or REVISION_DEFAULT)
            ret = stand.run_op(
                "return",
                return_payload_for_finding(
                    finding_id=finding_id,
                    assignment=assignment_id,
                    revision=revision,
                ),
                request_id="W15-03-e-mid-return",
                expected_seq=queue_seq(stand),
            )
            self._cli(stand, ret, variant_id="W15-03-e-mid-return", op="return")
            self.assertEqual(ret.get("status"), "OK", msg=ret)
            after = budget_view(stand)
            self.assertEqual(after["reviewsConducted"], budget_mid["reviewsConducted"])
            self.assertEqual(after["attemptsConsumed"], budget_mid["attemptsConsumed"])
            self.assertEqual(after["launch"], budget_mid["launch"])
            adm = (load_epic_state(stand).get("admissions") or {}).get(task) or {}
            self.assertFalse(adm.get("testsReviewPass"))
            self.assertEqual(budget_view(stand)["launch"], budget_mid["launch"])
            impl = stand.next(
                request_id="W15-03-e-mid-impl", extra_payload=default_next_payload()
            )
            self.assertNotEqual((impl.get("data") or {}).get("phase"), "IMPLEMENTATION", msg=impl)
            continue_tests = stand.next(
                request_id="W15-03-e-mid-continue", extra_payload=default_next_payload()
            )
            self._cli(stand, continue_tests, variant_id="W15-03-e-mid-continue", op="next")
            self.assertIn(continue_tests.get("status"), {"OK", "WAIT"}, msg=continue_tests)
            cdata = continue_tests.get("data") or {}
            self.assertNotEqual(cdata.get("phase"), "IMPLEMENTATION", msg=continue_tests)
            if continue_tests.get("status") == "OK":
                self.assertIn(cdata.get("phase"), {"TESTS", "EXECUTE"}, msg=continue_tests)
                self.assertEqual(cdata.get("role"), "executor", msg=continue_tests)
            else:
                self.assertEqual(continue_tests.get("status"), "WAIT", msg=continue_tests)
                self.assertNotEqual(
                    (cdata.get("phase"), cdata.get("role")),
                    ("IMPLEMENTATION", "executor"),
                    msg=continue_tests,
                )
            self.assertEqual(budget_view(stand)["reviewsConducted"], budget_mid["reviewsConducted"])
            self.assertEqual(budget_view(stand)["attemptsConsumed"], budget_mid["attemptsConsumed"])


if __name__ == "__main__":
    unittest.main()
