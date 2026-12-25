"""TESTS WF-02: create, validate и чистый допуск draft (этап RED)."""

from __future__ import annotations

import json
import unittest
from typing import Callable

from w02_support import (
    CREATE_KINDS,
    STAND_EPIC_DIR,
    W02Stand,
    apply_w02_02_a_markdown,
    apply_w02_02_b,
    apply_w02_02_c,
    apply_w02_02_x,
    admission_product_available,
    assert_admission_result,
    assert_create_ok,
    assert_create_reject,
    assert_create_replay,
    assert_scenario_actors_need_product,
    assert_validate_denied,
    assert_validate_invalid,
    assert_validate_ok,
    observe_draft_admission,
    load_fixture,
    mock_create_ok,
    mock_validate_invalid,
    mock_validate_ok,
    mutate_plan_dependency_cycle,
    mutate_plan_drop_negative_probe,
    mutate_plan_drop_positive_probe,
    mutate_plan_drop_r2_with_case_and_selection,
    mutate_plan_drop_selection_for_case,
    mutate_plan_duplicate_case_id,
    mutate_plan_missing_timeout,
    mutate_plan_add_opposite_probe_for_actor,
    mutate_plan_opposite_expectation,
    mutate_plan_uncovered_criterion,
    minimal_plan,
    run_admission_paired_mock_control,
    run_scenario_actor_etalon_mock_control,
    run_scenario_actor_glue_negative_mock,
    snapshot_bytes,
    watch_task_tree_bytes,
)
from w13_support import assert_reject_envelope


class WorkflowW02Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    # --- чувствительные контроли ---

    def test_W02_01_sensitivity(self) -> None:
        stand = W02Stand()
        self.addCleanup(stand.close)
        good = mock_create_ok(paths=[f"{STAND_EPIC_DIR}/0000-stand.md"])
        bad = {
            "schema": 1,
            "seq": 0,
            "status": "INVALID",
            "action": "NONE",
            "reason": "unknown_command",
            "data": {"op": "create"},
            "next": [],
        }
        assert_create_ok(good, variant_id="sens-good", stand=stand)
        with self.assertRaises(AssertionError):
            assert_create_ok(bad, variant_id="sens-bad", stand=stand)

    def test_W02_02_sensitivity(self) -> None:
        stand = W02Stand()
        self.addCleanup(stand.close)
        good = mock_validate_ok()
        bad = mock_validate_invalid(violation_ids=["MAP-STEP"])
        assert_validate_ok(good, variant_id="sens-good", stand=stand)
        with self.assertRaises(AssertionError):
            assert_validate_ok(bad, variant_id="sens-bad", stand=stand)
        with self.assertRaises(AssertionError):
            assert_validate_invalid(
                good,
                variant_id="sens-swap-miss",
                stand=stand,
                expected_ids=frozenset({"MAP-STEP"}),
            )
        ok_invalid = mock_validate_invalid(violation_ids=["MAP-STEP"])
        assert_validate_invalid(
            ok_invalid,
            variant_id="sens-good-invalid",
            stand=stand,
            expected_ids=frozenset({"MAP-STEP"}),
        )
        wrong_id = mock_validate_invalid(violation_ids=["OTHER"])
        with self.assertRaises(AssertionError):
            assert_validate_invalid(
                wrong_id,
                variant_id="sens-wrong-id",
                stand=stand,
                expected_ids=frozenset({"MAP-STEP"}),
            )

    def test_W02_03_sensitivity(self) -> None:
        run_admission_paired_mock_control("W02-03-sensitivity-admission", expect_allowed=True)
        allowed = {"allowed": True, "status": "planned", "violations": []}
        denied = {"allowed": False, "status": "draft", "violations": [{"id": "REQ-R2"}]}
        assert_admission_result(allowed, variant_id="sens-adm-allow", allowed=True, status_after="planned")
        with self.assertRaises(AssertionError):
            assert_admission_result(denied, variant_id="sens-adm-deny", allowed=True)
        with self.assertRaises(AssertionError):
            assert_admission_result(allowed, variant_id="sens-adm-status", allowed=True, status_after="draft")
        run_scenario_actor_etalon_mock_control(minimal_plan(), variant_id="W02-03-sensitivity-scenario-actor")
        run_scenario_actor_glue_negative_mock(minimal_plan(), variant_id="W02-03-sensitivity-scenario-glue")

    # --- W02-01 ---

    def test_W02_01(self) -> None:
        task_dir = f"{STAND_EPIC_DIR}/0001-task-_-sample"
        marker = "USER_MARKER_W02_01_A\n"
        epic_parent = f"{STAND_EPIC_DIR}/0000-stand.md"

        with self.case("W02-01-base-epic"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            resp = stand.create(kind="epic", slug=STAND_EPIC_DIR.split("/")[-1], parent=None)
            data = assert_create_ok(
                resp,
                variant_id="W02-01-base-epic",
                stand=stand,
                kind="epic",
                slug=STAND_EPIC_DIR.split("/")[-1],
                parent=None,
            )
            tree_after_first = stand.tree_fingerprint()
            epic_bytes = snapshot_bytes(stand, [f"{STAND_EPIC_DIR}/0000-stand.md"])
            assert_create_reject(
                stand.create(kind="epic", slug="duplicate-epic", parent=None, request_id="w02-01-epic-2"),
                variant_id="W02-01-base-epic-no-overwrite",
                stand=stand,
                expected_status="INVALID",
                tree_before=tree_after_first,
                bytes_before=epic_bytes,
            )

        with self.case("W02-01-base-task-strict"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task(workflow="STRICT", include_task_tree=False)
            resp = stand.create(
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "STRICT"},
            )
            assert_create_ok(
                resp,
                variant_id="W02-01-base-task-strict",
                stand=stand,
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "STRICT"},
            )

        with self.case("W02-01-base-task-standard"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task(workflow="STANDARD", include_task_tree=False)
            resp = stand.create(
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "STANDARD"},
            )
            assert_create_ok(
                resp,
                variant_id="W02-01-base-task-standard",
                stand=stand,
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "STANDARD"},
            )

        with self.case("W02-01-base-task-light"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task(workflow="LIGHT", include_task_tree=False)
            resp = stand.create(
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "LIGHT"},
            )
            assert_create_ok(
                resp,
                variant_id="W02-01-base-task-light",
                stand=stand,
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "LIGHT"},
            )

        with self.case("W02-01-base-step"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            task_root = stand.materialize_valid_task()
            resp = stand.create(
                kind="step",
                slug="0300-extra",
                parent=task_root,
            )
            assert_create_ok(
                resp,
                variant_id="W02-01-base-step",
                stand=stand,
                kind="step",
                slug="0300-extra",
                parent=task_root,
            )

        with self.case("W02-01-base-fixup"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            task_root = stand.materialize_valid_task()
            resp = stand.create(
                kind="fix-up",
                slug="0005-fixup",
                parent=task_root,
            )
            assert_create_ok(
                resp,
                variant_id="W02-01-base-fixup",
                stand=stand,
                kind="fix-up",
                slug="0005-fixup",
                parent=task_root,
            )

        with self.case("W02-01-base-tests-step"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            task_root = stand.materialize_valid_task()
            resp = stand.create(
                kind="tests-step",
                slug="tests/W90-03.md",
                parent=task_root,
            )
            assert_create_ok(
                resp,
                variant_id="W02-01-base-tests-step",
                stand=stand,
                kind="tests-step",
                slug="tests/W90-03.md",
                parent=task_root,
            )

        with self.case("W02-01-a"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_epic_shell()
            first = stand.create(
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "STRICT"},
                request_id="w02-01-a-create-1",
            )
            first_data = assert_create_ok(
                first,
                variant_id="W02-01-a-first",
                stand=stand,
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "STRICT"},
            )
            note_path = first_data["paths"][0] if first_data["paths"] else f"{task_dir}/0000-sample.md"
            before = stand.read_bytes(note_path)
            stand.write_bytes(note_path, before + marker.encode("utf-8"))
            after_marker = stand.read_bytes(note_path)
            bytes_snap = snapshot_bytes(stand, [note_path])
            repeat_new_id = stand.create(
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "STRICT"},
                request_id="w02-01-a-create-2",
            )
            assert_create_reject(
                repeat_new_id,
                variant_id="W02-01-a-repeat",
                stand=stand,
                bytes_before=bytes_snap,
            )
            self.assertEqual(stand.read_bytes(note_path), after_marker)
            replay = stand.create(
                kind="task",
                slug="0001-task-_-sample",
                parent=epic_parent,
                fields={"workflow": "STRICT"},
                request_id="w02-01-a-create-1",
            )
            assert_create_replay(first, replay, variant_id="W02-01-a-replay", stand=stand, bytes_before=bytes_snap)
            self.assertEqual(stand.read_bytes(note_path), after_marker)

        with self.case("W02-01-b-validate"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            task_root = stand.materialize_valid_task()
            bug = stand.create(
                kind="bug",
                slug="0009-bug-_-sample",
                parent=task_root,
                request_id="w02-01-b-bug",
            )
            assert_create_ok(
                bug,
                variant_id="W02-01-b-bug",
                stand=stand,
                kind="bug",
                slug="0009-bug-_-sample",
                parent=task_root,
            )
            matrix = stand.create(
                kind="test-matrix",
                slug="tests/matrix-W90.md",
                parent=task_root,
                request_id="w02-01-b-matrix",
            )
            assert_create_ok(
                matrix,
                variant_id="W02-01-b-matrix",
                stand=stand,
                kind="test-matrix",
                slug="tests/matrix-W90.md",
                parent=task_root,
            )
            val = stand.validate(path=task_root)
            assert_validate_ok(val, variant_id="W02-01-b-validate", stand=stand)

        with self.case("W02-01-b-admission"):
            run_admission_paired_mock_control("W02-01-b-admission", expect_allowed=True)
            stand = W02Stand()
            self.addCleanup(stand.close)
            task_root = stand.materialize_valid_task()
            decision = load_fixture("decision-valid.json")
            req_rel = f"{task_dir}/.cursor/requirements-stand.json"
            adm = observe_draft_admission(
                stand.root,
                task_path=task_root,
                requirements_path=req_rel,
                decision=decision,
                variant_id="W02-01-b-admission",
            )
            if adm is not None:
                assert_admission_result(adm, variant_id="W02-01-b-admission", allowed=True, status_after="planned")
            self.assertEqual(stand.read_text(task_root).splitlines()[2], "status: draft")

        for kind in CREATE_KINDS:
            with self.case(f"W02-01-x-{kind}"):
                stand = W02Stand()
                self.addCleanup(stand.close)
                if kind == "epic":
                    parent = None
                    slug = "9002-epic-_-extra"
                elif kind in ("task", "bug"):
                    stand.materialize_valid_task(include_task_tree=False)
                    parent = epic_parent
                    slug = f"00{CREATE_KINDS.index(kind)}-kind-_-{kind}"
                else:
                    task_root = stand.materialize_valid_task()
                    parent = task_root
                    slug = f"kind-{kind}"
                resp = stand.create(kind=kind, slug=slug, parent=parent, request_id=f"w02-01-x-{kind}")
                assert_create_ok(
                    resp,
                    variant_id=f"W02-01-x-{kind}",
                    stand=stand,
                    kind=kind,
                    slug=slug,
                    parent=parent,
                )

        with self.case("W02-01-x-parent-symlink"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            outside = stand.root / "outside-parent"
            outside.mkdir()
            (outside / "fake-parent.md").write_text("---\ntype: epic\n---\n", encoding="utf-8")
            link = stand.root / task_dir / "parent-link"
            if link.exists() or link.is_symlink():
                link.unlink()
            link.symlink_to(outside / "fake-parent.md")
            watch = watch_task_tree_bytes(stand, task_dir)
            tree_before = stand.tree_fingerprint()
            resp = stand.create(
                kind="task",
                slug="symlink-child",
                parent=f"{task_dir}/parent-link",
            )
            assert_create_reject(
                resp,
                variant_id="W02-01-x-parent-symlink",
                stand=stand,
                tree_before=tree_before,
                bytes_before=watch,
            )

        with self.case("W02-01-x-slug-traversal"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            task_root = stand.materialize_valid_task()
            watch = watch_task_tree_bytes(stand, task_dir)
            tree_before = stand.tree_fingerprint()
            resp = stand.create(
                kind="step",
                slug="../escape-step",
                parent=task_root,
            )
            assert_create_reject(
                resp,
                variant_id="W02-01-x-slug-traversal",
                stand=stand,
                tree_before=tree_before,
                bytes_before=watch,
            )

    # --- W02-02 ---

    def test_W02_02(self) -> None:
        task_dir = f"{STAND_EPIC_DIR}/0001-task-_-sample"
        task_root = f"{task_dir}/0000-sample.md"

        with self.case("W02-02-base"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            resp = stand.validate(path=task_root)
            assert_validate_ok(resp, variant_id="W02-02-base", stand=stand)

        with self.case("W02-02-a"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            apply_w02_02_a_markdown(task_dir, stand)
            watch = snapshot_bytes(stand, [task_root, f"{task_dir}/plan.json"])
            tree_before = stand.tree_fingerprint()
            resp = stand.validate(path=task_root)
            assert_validate_invalid(
                resp,
                variant_id="W02-02-a",
                stand=stand,
                expected_ids=frozenset({"MAP-STEP"}),
                tree_before=tree_before,
                bytes_before=watch,
            )

        with self.case("W02-02-b"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            apply_w02_02_b(task_dir, stand)
            watch = snapshot_bytes(stand, [task_root])
            tree_before = stand.tree_fingerprint()
            resp = stand.validate(path=task_root)
            assert_validate_invalid(
                resp,
                variant_id="W02-02-b",
                stand=stand,
                expected_ids=frozenset({"LINK-MD"}),
                tree_before=tree_before,
                bytes_before=watch,
            )

        with self.case("W02-02-c"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            apply_w02_02_c(task_dir, stand)
            watch = snapshot_bytes(stand, [task_root, f"{task_dir}/plan.json"])
            tree_before = stand.tree_fingerprint()
            resp = stand.validate(path=task_root)
            assert_validate_invalid(
                resp,
                variant_id="W02-02-c",
                stand=stand,
                expected_ids=frozenset({"FILE-STEP"}),
                tree_before=tree_before,
                bytes_before=watch,
            )

        with self.case("W02-02-x-validate"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            apply_w02_02_x(task_dir, stand)
            watch = snapshot_bytes(stand, [task_root, f"{task_dir}/plan.json"])
            tree_before = stand.tree_fingerprint()
            resp = stand.validate(path=task_root)
            assert_validate_invalid(
                resp,
                variant_id="W02-02-x-validate",
                stand=stand,
                expected_ids=frozenset({"MAP-STEP", "CONTRACT-ANCHOR", "WRITE-SCOPE"}),
                tree_before=tree_before,
                bytes_before=watch,
            )

        with self.case("W02-02-x-admission-deny"):
            run_admission_paired_mock_control("W02-02-x-admission-deny", expect_allowed=False)
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            apply_w02_02_x(task_dir, stand)
            decision = load_fixture("decision-valid.json")
            adm_bad = observe_draft_admission(
                stand.root,
                task_path=task_root,
                requirements_path=f"{task_dir}/.cursor/requirements-stand.json",
                decision=decision,
                variant_id="W02-02-x-admission-deny",
            )
            if adm_bad is not None:
                assert_admission_result(adm_bad, variant_id="W02-02-x-admission-deny", allowed=False)

        with self.case("W02-02-x-repair-validate"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            val_ok = stand.validate(path=task_root)
            assert_validate_ok(val_ok, variant_id="W02-02-x-repair-validate", stand=stand)

        with self.case("W02-02-x-admission-allow"):
            run_admission_paired_mock_control("W02-02-x-admission-allow", expect_allowed=True)
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            decision = load_fixture("decision-valid.json")
            adm_ok = observe_draft_admission(
                stand.root,
                task_path=task_root,
                requirements_path=f"{task_dir}/.cursor/requirements-stand.json",
                decision=decision,
                variant_id="W02-02-x-admission-allow",
            )
            if adm_ok is not None:
                assert_admission_result(
                    adm_ok,
                    variant_id="W02-02-x-admission-allow",
                    allowed=True,
                    status_after="planned",
                )
            from w02_support import parse_yaml_front_matter

            decision_rel = f"{task_dir}/.cursor/admission-decision.json"
            stand.write_text(
                decision_rel,
                json.dumps(
                    {
                        **load_fixture("requirements-stand.json"),
                        "decision": "approve",
                        "actor": "senior",
                    },
                    indent=2,
                    sort_keys=True,
                )
                + "\n",
            )
            appr = stand.run_op(
                "approve",
                {"path": task_root, "revision": "stand-admission-v1", "decisionPath": decision_rel},
                actor="senior",
                epic="9001",
                task="0001",
                request_id="w02-02-x-admission-allow-cli",
            )
            if stand.last_proc is not None:
                from w01_support import assert_exit_matches_status, assert_response_envelope

                assert_response_envelope(appr)
                assert_exit_matches_status(appr, stand.last_proc.returncode)
            status_after = parse_yaml_front_matter(stand.read_text(task_root)).get("status")
            if appr.get("status") == "OK" and status_after != "planned":
                raise AssertionError(
                    f"W02-02-x-admission-allow: CLI approve OK без planned, status={status_after!r}: {appr!r}"
                )
            if status_after != "planned":
                raise AssertionError(
                    f"W02-02-x-admission-allow: после допуска CLI задача {status_after!r}, нужен planned: {appr!r}"
                )

    # --- W02-03 ---

    def test_W02_03(self) -> None:
        task_dir = f"{STAND_EPIC_DIR}/0001-task-_-sample"
        task_root = f"{task_dir}/0000-sample.md"

        with self.case("W02-03-base"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            assert_validate_ok(stand.validate(path=task_root), variant_id="W02-03-base", stand=stand)

        mutations: tuple[tuple[str, str, Callable[[], dict]], ...] = (
            ("W02-03-a", "DUP-CASE", lambda: mutate_plan_duplicate_case_id(minimal_plan())),
            ("W02-03-b", "CRIT-UNCOVERED", lambda: mutate_plan_uncovered_criterion(minimal_plan())),
            ("W02-03-c", "DEP-CYCLE", lambda: mutate_plan_dependency_cycle(minimal_plan())),
            ("W02-03-d", "TIMEOUT-MISSING", lambda: mutate_plan_missing_timeout(minimal_plan())),
        )

        for variant_id, viol_id, factory in mutations:
            with self.case(variant_id):
                stand = W02Stand()
                self.addCleanup(stand.close)
                stand.materialize_valid_task(plan=factory())
                watch = watch_task_tree_bytes(stand, task_dir)
                tree_before = stand.tree_fingerprint()
                resp = stand.validate(path=task_root)
                assert_validate_invalid(
                    resp,
                    variant_id=variant_id,
                    stand=stand,
                    expected_ids=frozenset({viol_id}),
                    tree_before=tree_before,
                    bytes_before=watch,
                )
                if stand.last_proc is not None:
                    assert_reject_envelope(
                        {**resp, "action": resp.get("action", "NONE")},
                        expected_status="INVALID",
                        exit_code=2,
                    )

        req_mutations: tuple[tuple[str, str, Callable[[dict], dict]], ...] = (
            (
                "W02-03-x-drop-R2-with-test",
                "REQ-R2",
                lambda p: mutate_plan_drop_r2_with_case_and_selection(p),
            ),
            (
                "W02-03-x-drop-negative",
                "REQ-R1-NEG",
                lambda p: mutate_plan_drop_negative_probe(p, "R1"),
            ),
            (
                "W02-03-x-drop-positive",
                "REQ-R2-POS",
                lambda p: mutate_plan_drop_positive_probe(p, "R2"),
            ),
            (
                "W02-03-x-drop-selection",
                "REQ-R2-SEL",
                lambda p: mutate_plan_drop_selection_for_case(p, "W90-02"),
            ),
            (
                "W02-03-x-opposite",
                "REQ-R2",
                lambda p: mutate_plan_opposite_expectation(p, "R2"),
            ),
        )

        for variant_id, viol_id, mutator in req_mutations:
            with self.case(variant_id):
                stand = W02Stand()
                self.addCleanup(stand.close)
                stand.materialize_valid_task(plan=mutator(minimal_plan()))
                watch = watch_task_tree_bytes(stand, task_dir)
                tree_before = stand.tree_fingerprint()
                resp = stand.validate(path=task_root)
                assert_validate_invalid(
                    resp,
                    variant_id=variant_id,
                    stand=stand,
                    expected_ids=frozenset({viol_id}),
                    tree_before=tree_before,
                    bytes_before=watch,
                )

        with self.case("W02-03-x-scenarioKey-actors"):
            plan = minimal_plan()
            run_scenario_actor_etalon_mock_control(plan, variant_id="W02-03-x-scenarioKey-actors")
            run_scenario_actor_glue_negative_mock(plan, variant_id="W02-03-x-scenarioKey-actors")
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task(plan=plan)
            req_rel = f"{task_dir}/.cursor/requirements-stand.json"
            resp_author = stand.validate(path=task_root, actor="author", request_id="w02-03-x-actor-author")
            if resp_author.get("reason") != "unknown_command":
                self._assert_actor_scenarios_on_validate(plan, task_dir, task_root)
            elif admission_product_available():
                self._assert_actor_scenarios_on_admission(plan, task_dir, task_root, req_rel)
            else:
                assert_scenario_actors_need_product("W02-03-x-scenarioKey-actors")

        with self.case("W02-03-x-actor-orchestrator"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            resp = stand.validate(path=task_root, actor="orchestrator", request_id="w02-03-x-orch")
            assert_validate_denied(resp, variant_id="W02-03-x-actor-orchestrator", stand=stand)

        with self.case("W02-03-x-actor-executor"):
            stand = W02Stand()
            self.addCleanup(stand.close)
            stand.materialize_valid_task()
            resp = stand.validate(path=task_root, actor="executor", request_id="w02-03-x-exec")
            assert_validate_denied(resp, variant_id="W02-03-x-actor-executor", stand=stand)

    def _assert_actor_scenarios_on_validate(
        self,
        plan: dict,
        task_dir: str,
        task_root: str,
    ) -> None:
        stand_base = W02Stand()
        self.addCleanup(stand_base.close)
        stand_base.materialize_valid_task(plan=plan)
        assert_validate_ok(
            stand_base.validate(path=task_root, actor="author", request_id="w02-03-x-actor-author-ok"),
            variant_id="W02-03-x-scenarioKey-actors-author",
            stand=stand_base,
        )
        assert_validate_ok(
            stand_base.validate(path=task_root, actor="senior", request_id="w02-03-x-actor-senior-ok"),
            variant_id="W02-03-x-scenarioKey-actors-senior",
            stand=stand_base,
        )
        same_plan = mutate_plan_add_opposite_probe_for_actor(
            plan, actor="author", variant="actor-same"
        )
        stand_same = W02Stand()
        self.addCleanup(stand_same.close)
        stand_same.materialize_valid_task(plan=same_plan)
        assert_validate_invalid(
            stand_same.validate(path=task_root, actor="author", request_id="w02-03-x-actor-same"),
            variant_id="W02-03-x-scenarioKey-actors-same-role",
            stand=stand_same,
            expected_ids=frozenset({"REQ-R2"}),
        )
        other_plan = mutate_plan_add_opposite_probe_for_actor(
            plan, actor="senior", variant="actor-other"
        )
        stand_other = W02Stand()
        self.addCleanup(stand_other.close)
        stand_other.materialize_valid_task(plan=other_plan)
        assert_validate_ok(
            stand_other.validate(path=task_root, actor="author", request_id="w02-03-x-actor-other"),
            variant_id="W02-03-x-scenarioKey-actors-other-role",
            stand=stand_other,
        )

    def _assert_actor_scenarios_on_admission(
        self,
        plan: dict,
        task_dir: str,
        task_root: str,
        req_rel: str,
    ) -> None:
        decision = load_fixture("decision-valid.json")
        stand_base = W02Stand()
        self.addCleanup(stand_base.close)
        stand_base.materialize_valid_task(plan=plan)
        for actor in ("author", "senior"):
            actor_decision = dict(decision)
            actor_decision["actor"] = actor
            adm = observe_draft_admission(
                stand_base.root,
                task_path=task_root,
                requirements_path=req_rel,
                decision=actor_decision,
                variant_id=f"W02-03-x-scenarioKey-actors-{actor}",
            )
            if adm is None:
                assert_scenario_actors_need_product("W02-03-x-scenarioKey-actors")
            assert_admission_result(
                adm,
                variant_id=f"W02-03-x-scenarioKey-actors-{actor}",
                allowed=True,
                status_after="planned",
            )
        same_plan = mutate_plan_add_opposite_probe_for_actor(
            plan, actor="author", variant="actor-same"
        )
        stand_same = W02Stand()
        self.addCleanup(stand_same.close)
        stand_same.materialize_valid_task(plan=same_plan)
        adm_same = observe_draft_admission(
            stand_same.root,
            task_path=task_root,
            requirements_path=req_rel,
            decision=decision,
            variant_id="W02-03-x-scenarioKey-actors-same-role",
        )
        if adm_same is None:
            assert_scenario_actors_need_product("W02-03-x-scenarioKey-actors")
        assert_admission_result(
            adm_same,
            variant_id="W02-03-x-scenarioKey-actors-same-role",
            allowed=False,
        )
        other_plan = mutate_plan_add_opposite_probe_for_actor(
            plan, actor="senior", variant="actor-other"
        )
        stand_other = W02Stand()
        self.addCleanup(stand_other.close)
        stand_other.materialize_valid_task(plan=other_plan)
        adm_other = observe_draft_admission(
            stand_other.root,
            task_path=task_root,
            requirements_path=req_rel,
            decision=decision,
            variant_id="W02-03-x-scenarioKey-actors-other-role",
        )
        if adm_other is None:
            assert_scenario_actors_need_product("W02-03-x-scenarioKey-actors")
        assert_admission_result(
            adm_other,
            variant_id="W02-03-x-scenarioKey-actors-other-role",
            allowed=True,
            status_after="planned",
        )