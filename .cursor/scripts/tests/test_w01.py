"""TESTS WF-01: конфигурация workflow.json и снимок launch (этап RED)."""

from __future__ import annotations

import copy
import unittest

from w01_support import (
    LaunchContext,
    assert_config_ok_envelope,
    assert_denied_without_config_snapshot,
    assert_contract_limits,
    assert_digest_matches_snapshot,
    assert_exit_matches_status,
    assert_models_match_fixture,
    assert_response_envelope,
    assert_roles_separate_from_config,
    contract_reject,
    load_fixture,
    mock_config_invalid_response,
    mock_config_ok_response,
    mock_config_ok_response_empty,
    require_config_snapshot,
    resolve_config_snapshot,
    snapshot_from_fixture,
)

AGENT_REVIEWS_9_PATH = ".cursor/workflow.agent-reviews-9.json"


class WorkflowW01Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.ctx = LaunchContext()
        self.addCleanup(self.ctx.close)

    def assert_product_response(self, response: dict, variant_id: str) -> None:
        self.assertEqual(response.get("schema"), 1, variant_id)
        self.assertNotEqual(
            response.get("status"),
            "ERROR",
            f"{variant_id}: ожидался продуктовый ответ, получено {response!r}",
        )
        if response.get("reason") in ("workflow_entry_missing", "workflow_cli_failed"):
            self.fail(f"{variant_id}: вход workflow.py не реализован: {response!r}")
        if self.ctx.last_proc is not None:
            assert_exit_matches_status(response, self.ctx.last_proc.returncode)
        assert_response_envelope(response)

    def config_view_from_response(self, response: dict) -> dict:
        return require_config_snapshot(response)

    def assert_w01_01_outcome(
        self,
        response: dict,
        fixture_name: str,
        expected_status: str,
        *,
        disk_bytes_before: bytes | None = None,
        disk_bytes_after: bytes | None = None,
    ) -> None:
        expected_cfg = load_fixture(fixture_name)
        self.assertEqual(response.get("schema"), 1)
        self.assertEqual(response["status"], expected_status, response)
        if expected_status == "OK":
            assert_config_ok_envelope(response)
            view = self.config_view_from_response(response)
            assert_models_match_fixture(view, expected_cfg)
            self.assertEqual(response.get("next"), [])
        else:
            self.assertTrue(contract_reject(response), response)
            self.assertEqual(response.get("action"), "NONE")
            self.assertEqual(response.get("seq"), 0)
        if disk_bytes_before is not None and disk_bytes_after is not None:
            self.assertEqual(disk_bytes_after, disk_bytes_before)

    def assert_w01_02_base(self, response: dict) -> None:
        assert_config_ok_envelope(response)
        view = self.config_view_from_response(response)
        assert_contract_limits(view["limits"])

    def assert_w01_02_variant(
        self,
        response: dict,
        *,
        allowed_statuses: frozenset[str],
        disk_bytes: bytes,
    ) -> None:
        self.assertIn(response["status"], allowed_statuses, response)
        self.assertNotIn("assignment", response.get("data", {}))
        self.assertEqual(self.ctx.workflow_bytes_on_disk(), disk_bytes)

    def assert_w01_02_b_outcome(self, response: dict, *, disk_bytes: bytes) -> None:
        self.assertEqual(response["status"], "DENIED", response)
        if self.ctx.last_proc is not None:
            self.assertEqual(self.ctx.last_proc.returncode, 3)
        self.assertEqual(response.get("data", {}).get("unavailableModels"), ["composer-2.5-pro"])
        self.assertNotIn("assignment", response.get("data", {}))
        self.assertEqual(self.ctx.workflow_bytes_on_disk(), disk_bytes)

    def assert_w01_02_c_outcome(self, response: dict, *, disk_bytes: bytes) -> None:
        assert_denied_without_config_snapshot(response)
        if self.ctx.last_proc is not None:
            self.assertEqual(self.ctx.last_proc.returncode, 3)
        self.assertNotIn("assignment", response.get("data", {}))
        self.assertEqual(self.ctx.workflow_bytes_on_disk(), disk_bytes)
        self.assertEqual(self.ctx.workflow_on_disk()["limits"]["reviews"], 8)

    def read_snapshot_file(self, rel_path: str, *, digest: str) -> dict:
        snap = self.ctx.read_snapshot_at(rel_path)
        assert_digest_matches_snapshot(digest, snap)
        return snap

    def assert_w01_03_snapshot(
        self,
        response: dict,
        fixture_name: str,
        *,
        stand_label: str,
        digest: str | None = None,
    ) -> str:
        assert_config_ok_envelope(response)
        data = response["data"]
        digest_val = data["digest"]
        if digest is not None:
            self.assertEqual(digest_val, digest)
        snap_on_stand, stand_digest = self.ctx.stand.read(stand_label)
        self.assertEqual(stand_digest, digest_val)
        expected = load_fixture(fixture_name)
        assert_roles_separate_from_config(snap_on_stand)
        assert_contract_limits(snap_on_stand["limits"])
        self.assertEqual(snap_on_stand["timeouts"]["targeted"], expected["timeouts"]["targeted"])
        self.assertEqual(snap_on_stand["roles"], expected["roles"])
        self.assertEqual(snap_on_stand["models"], expected["models"])
        return stand_digest

    def assert_snapshots_a_unchanged_by_b(
        self,
        ctx_a: LaunchContext,
        stand_label_a: str,
        fixture_a: str,
        fixture_b: str,
    ) -> None:
        snap_a, _digest_a = ctx_a.stand.read(stand_label_a)
        expected_a = load_fixture(fixture_a)
        expected_b = load_fixture(fixture_b)
        self.assertEqual(snap_a["roles"], expected_a["roles"])
        self.assertEqual(snap_a["models"], expected_a["models"])
        self.assertEqual(snap_a["timeouts"]["targeted"], expected_a["timeouts"]["targeted"])
        self.assertEqual(snap_a["limits"]["reviews"], 8)
        self.assertNotEqual(snap_a["roles"], expected_b["roles"])
        self.assertNotEqual(snap_a["models"], expected_b["models"])
        self.assertNotEqual(snap_a["timeouts"]["targeted"], expected_b["timeouts"]["targeted"])

    def agent_attempt_raise_reviews_config(self, *, request_id: str | None = None) -> dict:
        self.ctx.write_workflow_at(
            AGENT_REVIEWS_9_PATH,
            load_fixture("workflow-agent-reviews-9.json"),
        )
        return self.ctx.config(
            actor="executor",
            config_path=AGENT_REVIEWS_9_PATH,
            request_id=request_id,
        )

    # --- чувствительные контроли ---

    def test_W01_01_sensitivity(self) -> None:
        base = load_fixture("workflow-base.json")
        good = mock_config_ok_response(base)
        bad = mock_config_invalid_response("role_model_missing")
        empty_ok = mock_config_ok_response_empty()
        self.assert_w01_01_outcome(good, "workflow-base.json", "OK")
        with self.assertRaises(AssertionError):
            self.assert_w01_01_outcome(empty_ok, "workflow-base.json", "OK")
        with self.assertRaises(AssertionError):
            self.assert_w01_01_outcome(bad, "workflow-base.json", "OK")
        mixed = mock_config_ok_response(load_fixture("workflow-W01-01-c.json"))
        with self.assertRaises(AssertionError):
            self.assert_w01_01_outcome(mixed, "workflow-W01-01-c.json", "OK")

    def test_W01_02_sensitivity(self) -> None:
        base = load_fixture("workflow-base.json")
        good = mock_config_ok_response(base)
        bad_limit = mock_config_invalid_response("limit_out_of_policy")
        empty_ok = mock_config_ok_response_empty()
        denied = mock_config_invalid_response("agent_limit_override_denied")
        denied["status"] = "DENIED"
        denied["action"] = "NONE"
        self.ctx.write_workflow_fixture("workflow-base.json")
        disk = self.ctx.workflow_bytes_on_disk()
        self.assert_w01_02_base(good)
        with self.assertRaises(AssertionError):
            self.assert_w01_02_base(empty_ok)
        with self.assertRaises(AssertionError):
            self.assert_w01_02_base(bad_limit)
        with self.assertRaises(AssertionError):
            self.assert_w01_02_variant(
                good,
                allowed_statuses=frozenset({"DENIED"}),
                disk_bytes=disk,
            )
        empty_denied = mock_config_invalid_response("agent_limit_override_denied")
        empty_denied["status"] = "DENIED"
        empty_denied["action"] = "NONE"
        self.assert_w01_02_c_outcome(empty_denied, disk_bytes=disk)
        denied_snap8 = mock_config_ok_response(base)
        denied_snap8["status"] = "DENIED"
        denied_snap8["action"] = "NONE"
        denied_snap8["reason"] = "agent_limit_override_denied"
        with self.assertRaises(AssertionError):
            self.assert_w01_02_c_outcome(denied_snap8, disk_bytes=disk)
        cfg9 = copy.deepcopy(base)
        cfg9["limits"]["reviews"] = 9
        denied_snap9 = mock_config_ok_response(cfg9)
        denied_snap9["status"] = "DENIED"
        denied_snap9["action"] = "NONE"
        denied_snap9["reason"] = "agent_limit_override_denied"
        with self.assertRaises(AssertionError):
            self.assert_w01_02_c_outcome(denied_snap9, disk_bytes=disk)
        with self.assertRaises(AssertionError):
            self.assert_w01_02_c_outcome(good, disk_bytes=disk)

    def test_W01_03_sensitivity(self) -> None:
        cfg_a = snapshot_from_fixture("workflow-W01-03-a.json")
        cfg_b = snapshot_from_fixture("workflow-W01-03-b.json")
        good = mock_config_ok_response(cfg_a)
        self.ctx.stand.persist("sens-a", cfg_a, good["data"]["digest"])
        self.assert_w01_03_snapshot(good, "workflow-W01-03-a.json", stand_label="sens-a")
        polluted = copy.deepcopy(cfg_a)
        polluted["roles"] = cfg_b["roles"]
        polluted["models"] = cfg_b["models"]
        polluted["timeouts"]["targeted"] = cfg_b["timeouts"]["targeted"]
        self.ctx.stand.persist("sens-a", polluted, good["data"]["digest"])
        with self.assertRaises(AssertionError):
            self.ctx.stand.read("sens-a")
        with self.assertRaises(AssertionError):
            self.assert_snapshots_a_unchanged_by_b(
                self.ctx,
                "sens-a",
                "workflow-W01-03-a.json",
                "workflow-W01-03-b.json",
            )

    # --- W01-01 ---

    def test_W01_01(self) -> None:
        variants = (
            ("W01-01-base", "workflow-base.json", "OK"),
            ("W01-01-a", "workflow-W01-01-a.json", "INVALID"),
            ("W01-01-b", "workflow-W01-01-b.json", "OK"),
            ("W01-01-c", "workflow-W01-01-c.json", "INVALID"),
        )
        baseline_bytes = None
        for variant_id, fixture, expected_status in variants:
            with self.subTest(variant_id):
                self.ctx.write_workflow_fixture(fixture)
                disk_after_write = self.ctx.workflow_bytes_on_disk()
                response = self.ctx.config()
                self.assert_product_response(response, variant_id)
                self.assert_w01_01_outcome(
                    response,
                    fixture,
                    expected_status,
                    disk_bytes_before=disk_after_write,
                    disk_bytes_after=self.ctx.workflow_bytes_on_disk(),
                )
                if variant_id == "W01-01-base":
                    baseline_bytes = disk_after_write
        if baseline_bytes is not None:
            self.ctx.write_workflow_fixture("workflow-base.json")
            retry = self.ctx.config()
            self.assert_product_response(retry, "W01-01-base-retry")
            self.assert_w01_01_outcome(retry, "workflow-base.json", "OK")
            self.assertEqual(self.ctx.workflow_bytes_on_disk(), baseline_bytes)

    # --- W01-02 ---

    def test_W01_02(self) -> None:
        with self.subTest("W01-02-base"):
            self.ctx.write_workflow_fixture("workflow-base.json")
            base_disk = self.ctx.workflow_bytes_on_disk()
            base = self.ctx.config()
            self.assert_product_response(base, "W01-02-base")
            self.assert_w01_02_base(base)
            self.assertEqual(self.ctx.workflow_bytes_on_disk(), base_disk)

        with self.subTest("W01-02-a"):
            self.ctx.write_workflow_fixture("workflow-W01-02-a.json")
            disk_after_write = self.ctx.workflow_bytes_on_disk()
            response = self.ctx.config()
            self.assert_product_response(response, "W01-02-a")
            self.assert_w01_02_variant(
                response,
                allowed_statuses=frozenset({"INVALID"}),
                disk_bytes=disk_after_write,
            )

        with self.subTest("W01-02-b"):
            self.ctx.write_workflow_fixture("workflow-W01-02-b.json")
            disk_after_write = self.ctx.workflow_bytes_on_disk()
            response = self.ctx.config()
            self.assert_product_response(response, "W01-02-b")
            self.assert_w01_02_b_outcome(response, disk_bytes=disk_after_write)

        with self.subTest("W01-02-c"):
            self.ctx.write_workflow_fixture("workflow-base.json")
            disk_after_write = self.ctx.workflow_bytes_on_disk()
            response = self.agent_attempt_raise_reviews_config(request_id="w01-02-c")
            self.assert_product_response(response, "W01-02-c")
            self.assert_w01_02_c_outcome(response, disk_bytes=disk_after_write)

    # --- W01-03 ---

    def test_W01_03(self) -> None:
        ctx_a = LaunchContext()
        ctx_b = LaunchContext()
        self.addCleanup(ctx_a.close)
        self.addCleanup(ctx_b.close)
        stand_a = "launch-a"
        stand_b = "launch-b"

        with self.subTest("W01-03-setup-A"):
            ctx_a.write_workflow_fixture("workflow-W01-03-a.json")
            launch_a = ctx_a.config_into_stand(stand_a, request_id="w01-03-launch-a")
            self.ctx = ctx_a
            self.assert_product_response(launch_a, "W01-03-launch-a")
            digest_a = self.assert_w01_03_snapshot(
                launch_a,
                "workflow-W01-03-a.json",
                stand_label=stand_a,
            )

        with self.subTest("W01-03-a"):
            ctx_b.write_workflow_fixture("workflow-W01-03-b.json")
            launch_b = ctx_b.config_into_stand(stand_b, request_id="w01-03-launch-b")
            self.ctx = ctx_b
            self.assert_product_response(launch_b, "W01-03-launch-b")
            self.assert_w01_03_snapshot(launch_b, "workflow-W01-03-b.json", stand_label=stand_b)
            self.ctx = ctx_a
            self.assert_snapshots_a_unchanged_by_b(
                ctx_a,
                stand_a,
                "workflow-W01-03-a.json",
                "workflow-W01-03-b.json",
            )

        with self.subTest("W01-03-b"):
            ctx_a.write_workflow_fixture("workflow-W01-03-b.json")
            disk_before = ctx_a.workflow_bytes_on_disk()
            self.ctx = ctx_a
            response = self.agent_attempt_raise_reviews_config(request_id="w01-03-b-denied")
            self.assert_product_response(response, "W01-03-b")
            self.assert_w01_02_c_outcome(response, disk_bytes=disk_before)
            self.assert_snapshots_a_unchanged_by_b(
                ctx_a,
                stand_a,
                "workflow-W01-03-a.json",
                "workflow-W01-03-b.json",
            )
            _snap_a, dig = ctx_a.stand.read(stand_a)
            self.assertEqual(dig, digest_a)
            self.ctx = ctx_a