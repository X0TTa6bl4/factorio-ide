"""TESTS WF-01 fix-up 0013: политика, конверт CLI и неизменность снимков (RED)."""

from __future__ import annotations

import copy
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from w01_support import (
    CONTRACT_LIMITS,
    STATUS_TO_EXIT,
    LaunchContext,
    SnapshotStand,
    assert_config_ok_envelope,
    assert_digest_matches_snapshot,
    assert_response_envelope,
    digest_for_config,
    mock_config_ok_response,
)
from w13_support import (
    RunRecord,
    approved_b_config,
    assert_error_envelope,
    assert_reject_envelope,
    assert_reject_matches_table,
    assert_roles_distinct_with_shared_model,
    assert_single_json_stdout,
    assert_trees_equal,
    baseline_config,
    capabilities_duplicate_ids,
    capabilities_resume_false,
    capabilities_without_model,
    config_request,
    duplicate_key_request_raw,
    StructureVariant,
    factory_from_ok_response,
    iter_nested_structure_breaks,
    paired_digest_positive_control,
    product_create_context,
    iter_policy_violations,
    iter_request_field_drops,
    iter_request_invalid_bodies,
    iter_timeout_edges,
    load_expected_reject,
    load_fixture,
    mock_ok_for_policy_violation,
    nan_request_raw,
    non_git_stand,
    reconcile_run_records,
    run_cli,
    run_cli_no_request,
    shared_model_roles_config,
    tree_fingerprint,
    write_request,
    write_request_bytes,
)


class WorkflowW13Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.ctx = LaunchContext()
        self.addCleanup(self.ctx.close)

    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def invoke_config(
        self,
        ctx: LaunchContext,
        *,
        actor: str = "owner",
        config_path: str = ".cursor/workflow.json",
        capabilities: dict | None = None,
        request_id: str | None = None,
    ) -> dict:
        response = ctx.config(
            actor=actor,
            config_path=config_path,
            capabilities=capabilities,
            request_id=request_id,
        )
        if ctx.last_proc is not None:
            assert_single_json_stdout(ctx.last_proc)
        return response

    def assert_product(self, response: dict, variant_id: str) -> None:
        self.assertEqual(response.get("schema"), 1, variant_id)
        self.assertNotIn(
            response.get("status"),
            ("ERROR",),
            f"{variant_id}: {response!r}",
        )
        if response.get("reason") in ("workflow_entry_missing", "workflow_cli_failed"):
            self.fail(f"{variant_id}: CLI недоступен: {response!r}")

    def reject_config(
        self,
        ctx: LaunchContext,
        *,
        variant_id: str,
        cfg: dict | None = None,
        fixture: str | None = None,
        expected_status: str = "INVALID",
        exit_code: int = 2,
        expected_reason: str | frozenset[str] | None = None,
        field_path: str | None = None,
        table_id: str | None = None,
        require_field: bool = False,
        **kwargs: object,
    ) -> dict:
        if fixture:
            ctx.write_workflow_fixture(fixture)
        elif cfg is not None:
            ctx.write_workflow_json(cfg)
        config_path = str(kwargs.get("config_path", ".cursor/workflow.json"))
        if not fixture and cfg is None and config_path != ".cursor/workflow.json":
            if not (ctx.root / ".cursor" / "workflow.json").is_file():
                ctx.write_workflow_fixture("workflow-base.json")
        before = ctx.workflow_bytes_on_disk() if (ctx.root / ".cursor" / "workflow.json").is_file() else None
        tree_before = ctx.tree_fingerprint()
        response = self.invoke_config(ctx, **kwargs)  # type: ignore[arg-type]
        self.assert_product(response, variant_id)
        if table_id:
            table_field = load_expected_reject(table_id).get("field")
            assert_reject_matches_table(
                response,
                table_id,
                require_field=bool(table_field) or require_field,
            )
        else:
            assert_reject_envelope(
                response,
                expected_status=expected_status,
                exit_code=exit_code,
                expected_reason=expected_reason,
                field_path=field_path,
            )
        if before is not None:
            self.assertEqual(ctx.workflow_bytes_on_disk(), before, variant_id)
        assert_trees_equal(tree_before, ctx.tree_fingerprint())
        return response

    def assert_path_rejected(
        self,
        proc: subprocess.CompletedProcess[str],
        *,
        secret: str,
        unchanged: Path | None = None,
        before: str | None = None,
    ) -> dict:
        response = assert_single_json_stdout(proc)
        assert_reject_envelope(response, expected_status="INVALID", exit_code=2)
        self.assertNotIn(secret, proc.stdout)
        if unchanged is not None and before is not None:
            self.assertEqual(unchanged.read_text(encoding="utf-8"), before)
        return response

    # --- чувствительность ---

    def test_W13_01_sensitivity(self) -> None:
        from w13_support import load_expected_reject

        for variant_id, cfg in iter_policy_violations(baseline_config()):
            fake_ok = mock_ok_for_policy_violation(cfg)
            table_id = f"W13-01-b-{variant_id}"
            expected = load_expected_reject(table_id)
            with self.case(variant_id):
                with self.assertRaises(AssertionError):
                    assert_reject_envelope(fake_ok, expected_status="INVALID", exit_code=2)
            fake_reject = {
                "schema": 1,
                "seq": 0,
                "status": "INVALID",
                "action": "NONE",
                "reason": expected["reason"],
                "data": {"field": expected["field"]},
                "next": ["config"],
            }
            with self.case(f"{variant_id}-reason-swap"):
                swapped = dict(fake_reject)
                swapped["reason"] = "request_parse"
                with self.assertRaises(AssertionError):
                    assert_reject_matches_table(swapped, table_id, require_field=True)
            with self.case(f"{variant_id}-field-swap"):
                swapped = dict(fake_reject)
                swapped["data"] = {"field": "limits.reviews" if expected["field"] != "limits.reviews" else "policy.push"}
                with self.assertRaises(AssertionError):
                    assert_reject_matches_table(swapped, table_id, require_field=True)

    def test_W13_02_sensitivity(self) -> None:
        good = mock_config_ok_response(baseline_config())
        broken = copy.deepcopy(good)
        broken.pop("action")
        with self.assertRaises(AssertionError):
            assert_response_envelope(broken)
        no_seq = copy.deepcopy(good)
        no_seq.pop("seq")
        with self.assertRaises(AssertionError):
            assert_response_envelope(no_seq)
        from w01_support import assert_exit_matches_status

        with self.assertRaises(AssertionError):
            assert_exit_matches_status(good, 2)
        line = json.dumps(good, ensure_ascii=False)
        two_lines = subprocess.CompletedProcess(
            args=[],
            returncode=0,
            stdout=line + "\n" + line + "\n",
            stderr="",
        )
        with self.assertRaises(AssertionError):
            assert_single_json_stdout(two_lines)

    def test_W13_03_sensitivity(self) -> None:
        paired_digest_positive_control()
        base = baseline_config()
        digest = digest_for_config(base)
        tampered = copy.deepcopy(base)
        tampered["limits"]["reviews"] = 9
        with self.assertRaises(AssertionError):
            assert_digest_matches_snapshot(digest, tampered)
        independent = copy.deepcopy(base)
        self.assertEqual(independent, base)
        self.assertIsNot(independent, base)
        independent["limits"]["reviews"] = 9
        self.assertEqual(base["limits"]["reviews"], 8)
        polluted = copy.deepcopy(base)
        polluted["limits"]["reviews"] = 9
        bad = mock_config_ok_response(polluted)
        bad["data"]["digest"] = digest
        with self.assertRaises(AssertionError):
            factory_from_ok_response(bad)

    # --- W13-01 ---

    def test_W13_01(self) -> None:
        with self.case("W13-01-a-base"):
            self.ctx.write_workflow_json(baseline_config())
            response = self.invoke_config(self.ctx, actor="owner")
            self.assert_product(response, "W13-01-a-base")
            assert_config_ok_envelope(response)
            snap = response["data"]["snapshot"]
            for key, value in CONTRACT_LIMITS.items():
                self.assertEqual(snap["limits"][key], value)
                self.assertEqual(self.ctx.workflow_on_disk()["limits"][key], value)

        with self.case("W13-01-a-b-senior"):
            self.ctx.write_workflow_json(approved_b_config())
            response = self.invoke_config(self.ctx, actor="senior")
            self.assert_product(response, "W13-01-a-b-senior")
            assert_config_ok_envelope(response)
            self.assertEqual(response["data"]["snapshot"]["timeouts"]["targeted"], 120)

        for variant_id, cfg in iter_timeout_edges(approved_b_config()):
            with self.case(f"W13-01-a-{variant_id}"):
                self.ctx.write_workflow_json(cfg)
                response = self.invoke_config(self.ctx)
                self.assert_product(response, variant_id)
                assert_config_ok_envelope(response)

        for variant_id, cfg in iter_policy_violations(baseline_config()):
            with self.case(f"W13-01-b-{variant_id}"):
                self.reject_config(
                    self.ctx,
                    variant_id=variant_id,
                    cfg=cfg,
                    table_id=f"W13-01-b-{variant_id}",
                    require_field=True,
                )

        for item in iter_nested_structure_breaks(baseline_config()):
            assert isinstance(item, StructureVariant)
            with self.case(f"W13-01-c-{item.variant_id}"):
                table_id = f"W13-01-c-{item.variant_id}"
                self.reject_config(
                    self.ctx,
                    variant_id=item.variant_id,
                    cfg=item.config,
                    table_id=table_id,
                    require_field=bool(load_expected_reject(table_id).get("field")),
                )

        with self.case("W13-01-c-agent-reviews-9"):
            self.ctx.write_workflow_fixture("workflow-base.json")
            cfg9 = load_fixture("workflow-agent-reviews-9.json")
            self.ctx.write_workflow_at(".cursor/workflow-agent-reviews-9.json", cfg9)
            self.reject_config(
                self.ctx,
                variant_id="W13-01-c-agent9",
                cfg=load_fixture("workflow-base.json"),
                expected_status="DENIED",
                exit_code=3,
                table_id="W13-01-c-agent-reviews-9",
                actor="executor",
                config_path=".cursor/workflow-agent-reviews-9.json",
                request_id="w13-01-c-agent9",
            )

        with self.case("W13-01-d-missing-grok"):
            self.ctx.write_workflow_fixture("workflow-base.json")
            caps = capabilities_without_model("grok")
            self.reject_config(
                self.ctx,
                variant_id="W13-01-d-miss",
                expected_status="DENIED",
                exit_code=3,
                table_id="W13-01-d-missing-grok",
                capabilities=caps,
                request_id="w13-01-d-miss",
            )
            response = self.invoke_config(
                self.ctx,
                capabilities=caps,
                request_id="w13-01-d-miss-check",
            )
            self.assertEqual(response.get("data", {}).get("unavailableModels"), ["grok"])

        with self.case("W13-01-d-resume-false"):
            self.ctx.write_workflow_fixture("workflow-base.json")
            response = self.invoke_config(
                self.ctx,
                capabilities=capabilities_resume_false("grok"),
                request_id="w13-01-d-resume",
            )
            assert_config_ok_envelope(response)
            self.assertIn("resumeUnavailable", response.get("data", {}))
            assert_roles_distinct_with_shared_model(response["data"]["snapshot"])

        with self.case("W13-01-d-dup-capabilities"):
            self.reject_config(
                self.ctx,
                variant_id="W13-01-d-dup",
                fixture="workflow-base.json",
                capabilities=capabilities_duplicate_ids(),
                request_id="w13-01-d-dup",
                table_id="W13-01-d-dup-capabilities",
            )

        with self.case("W13-01-d-shared-model-roles"):
            self.ctx.write_workflow_json(shared_model_roles_config())
            response = self.invoke_config(self.ctx, request_id="w13-01-d-roles")
            assert_config_ok_envelope(response)
            assert_roles_distinct_with_shared_model(response["data"]["snapshot"])

    # --- W13-02 ---

    def test_W13_02(self) -> None:
        self.ctx.write_workflow_fixture("workflow-base.json")

        with self.case("W13-02-a-envelope-ok"):
            response = self.invoke_config(self.ctx, request_id="w13-02-a-ok")
            self.assert_product(response, "W13-02-a-ok")
            assert_config_ok_envelope(response)
            self.assertEqual(self.ctx.last_proc.returncode, 0)

        for variant_id, body in iter_request_field_drops():
            with self.case(f"W13-02-a-{variant_id}"):
                write_request(self.ctx, body)
                proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
                response = assert_single_json_stdout(proc)
                assert_reject_matches_table(response, f"W13-02-a-{variant_id}")

        for variant_id, body in iter_request_invalid_bodies():
            with self.case(f"W13-02-a-{variant_id}"):
                write_request(self.ctx, body)
                proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
                response = assert_single_json_stdout(proc)
                assert_reject_matches_table(response, f"W13-02-a-{variant_id}")

        with self.case("W13-02-a-dup-key"):
            write_request_bytes(
                self.ctx,
                duplicate_key_request_raw().encode("utf-8"),
            )
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            response = assert_single_json_stdout(proc)
            assert_reject_matches_table(response, "W13-02-a-dup-key")

        with self.case("W13-02-a-nan"):
            write_request_bytes(self.ctx, nan_request_raw().encode("utf-8"))
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            response = assert_single_json_stdout(proc)
            assert_reject_matches_table(response, "W13-02-a-nan")

        with self.case("W13-02-a-utf8-broken"):
            write_request_bytes(self.ctx, b'{"schema": \xff}\n')
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            response = assert_single_json_stdout(proc)
            assert_reject_matches_table(response, "W13-02-a-utf8-broken")

        with self.case("W13-02-a-unknown-op"):
            proc = run_cli(cwd=self.ctx.root, op="bogus", request_rel=".cursor/w01-request.json")
            response = assert_single_json_stdout(proc)
            assert_reject_matches_table(response, "W13-02-a-unknown-op")

        with self.case("W13-02-a-no-request"):
            proc = run_cli_no_request(cwd=self.ctx.root, op="config")
            response = assert_single_json_stdout(proc)
            assert_reject_matches_table(response, "W13-02-a-no-request")

        with self.case("W13-02-a-executor-denied"):
            write_request(self.ctx, config_request(actor="executor"))
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            response = assert_single_json_stdout(proc)
            assert_reject_matches_table(response, "W13-02-a-executor-denied")

        with self.case("W13-02-a-stdin"):
            body = config_request(request_id="stdin-1")
            proc = run_cli(
                cwd=self.ctx.root,
                op="config",
                stdin_body=json.dumps(body, ensure_ascii=False),
            )
            response = assert_single_json_stdout(proc)
            assert_config_ok_envelope(response)

        secret = "LEAK_SECRET_0013"
        outside_dir = tempfile.mkdtemp()
        self.addCleanup(lambda: os.path.isdir(outside_dir) and shutil.rmtree(outside_dir, ignore_errors=True))
        outside_file = Path(outside_dir) / "control.json"
        outside_payload = json.dumps({"secret": secret})
        outside_file.write_text(outside_payload, encoding="utf-8")

        inner_cfg = self.ctx.root / ".cursor" / "wf-inner.json"
        inner_cfg.write_text(
            json.dumps(load_fixture("workflow-base.json"), ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        with self.case("W13-02-b-good-relative"):
            write_request(self.ctx, config_request(config_path=".cursor/wf-inner.json"))
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            response = assert_single_json_stdout(proc)
            assert_config_ok_envelope(response)

        bad_config_paths = [
            "/etc/passwd",
            "../outside.json",
            ".cursor/escape/out.json",
        ]
        for rel in bad_config_paths:
            with self.case(f"W13-02-b-config-{rel}"):
                write_request(self.ctx, config_request(config_path=rel))
                proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
                self.assert_path_rejected(proc, secret=secret)

        link_dir = self.ctx.root / ".cursor" / "links"
        link_dir.mkdir(parents=True, exist_ok=True)
        sym_out = link_dir / "to-outside"
        if sym_out.exists() or sym_out.is_symlink():
            sym_out.unlink()
        sym_out.symlink_to(outside_file)
        with self.case("W13-02-b-config-symlink-out"):
            before = outside_file.read_text(encoding="utf-8")
            write_request(self.ctx, config_request(config_path=".cursor/links/to-outside"))
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            self.assert_path_rejected(proc, secret=secret, unchanged=outside_file, before=before)

        leak_target = self.ctx.root / ".cursor" / "leak-target.json"
        leak_target.write_text(outside_payload, encoding="utf-8")
        with self.case("W13-02-b-config-leak-target"):
            write_request(self.ctx, config_request(config_path=".cursor/leak-target.json"))
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            response = assert_single_json_stdout(proc)
            assert_reject_envelope(
                response,
                expected_status="INVALID",
                exit_code=2,
                expected_reason=frozenset({"config_path", "config_parse", "role_model_missing"}),
            )
            self.assertNotIn(secret, proc.stdout)
            self.assertEqual(leak_target.read_text(encoding="utf-8"), outside_payload)

        inner = self.ctx.root / ".cursor" / "wf-inner.json"
        inner.write_text(json.dumps(load_fixture("workflow-base.json"), ensure_ascii=False) + "\n", encoding="utf-8")
        sym_in = self.ctx.root / ".cursor" / "wf-link.json"
        if sym_in.exists() or sym_in.is_symlink():
            sym_in.unlink()
        sym_in.symlink_to("wf-inner.json")
        with self.case("W13-02-b-config-symlink-in"):
            write_request(self.ctx, config_request(config_path=".cursor/wf-link.json"))
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            self.assert_path_rejected(proc, secret=secret)

        dir_inner = self.ctx.root / ".cursor" / "wf-dir"
        dir_inner.mkdir(parents=True, exist_ok=True)
        (dir_inner / "workflow.json").write_text(
            json.dumps(load_fixture("workflow-base.json"), ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        sym_dir = self.ctx.root / ".cursor" / "wf-dir-link"
        if sym_dir.exists() or sym_dir.is_symlink():
            if sym_dir.is_dir() and not sym_dir.is_symlink():
                shutil.rmtree(sym_dir)
            else:
                sym_dir.unlink()
        sym_dir.symlink_to("wf-dir", target_is_directory=True)
        with self.case("W13-02-b-config-symlink-dir-in"):
            write_request(self.ctx, config_request(config_path=".cursor/wf-dir-link/workflow.json"))
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            self.assert_path_rejected(proc, secret=secret)

        outside_cfg_dir = Path(outside_dir) / "cfg-dir"
        outside_cfg_dir.mkdir()
        outside_cfg = outside_cfg_dir / "workflow.json"
        outside_cfg_payload = json.dumps(
            {**load_fixture("workflow-base.json"), "secret": secret},
            ensure_ascii=False,
        )
        outside_cfg.write_text(outside_cfg_payload + "\n", encoding="utf-8")
        sym_dir_out = self.ctx.root / ".cursor" / "wf-dir-out-link"
        if sym_dir_out.exists() or sym_dir_out.is_symlink():
            sym_dir_out.unlink()
        sym_dir_out.symlink_to(outside_cfg_dir, target_is_directory=True)
        with self.case("W13-02-b-config-symlink-dir-out"):
            before = outside_cfg.read_text(encoding="utf-8")
            write_request(
                self.ctx,
                config_request(config_path=".cursor/wf-dir-out-link/workflow.json"),
            )
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            self.assert_path_rejected(proc, secret=secret, unchanged=outside_cfg, before=before)

        abs_request = str(self.ctx.root / ".cursor" / "w01-request.json")
        with self.case("W13-02-b-request-absolute"):
            write_request(self.ctx, config_request())
            from w01_support import WORKFLOW_PY

            proc = subprocess.run(
                [sys.executable, "-B", str(WORKFLOW_PY), "config", "--request", abs_request],
                cwd=self.ctx.root,
                capture_output=True,
                text=True,
            )
            self.assert_path_rejected(proc, secret=secret)

        with self.case("W13-02-b-request-parent"):
            write_request(self.ctx, config_request())
            proc = run_cli(
                cwd=self.ctx.root,
                op="config",
                request_rel="../.cursor/w01-request.json",
            )
            self.assert_path_rejected(proc, secret=secret)

        req_inner = self.ctx.root / ".cursor" / "req-inner.json"
        write_request(self.ctx, config_request())
        req_inner.write_text((self.ctx.root / ".cursor/w01-request.json").read_text(encoding="utf-8"), encoding="utf-8")
        req_link = self.ctx.root / ".cursor" / "req-link.json"
        if req_link.exists() or req_link.is_symlink():
            req_link.unlink()
        req_link.symlink_to("req-inner.json")
        with self.case("W13-02-b-request-symlink-in"):
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/req-link.json")
            self.assert_path_rejected(proc, secret=secret)

        outside_req = Path(outside_dir) / "request.json"
        outside_req_body = config_request(request_id="outside-req")
        outside_req_body["secret"] = secret
        outside_req.write_text(json.dumps(outside_req_body, ensure_ascii=False), encoding="utf-8")
        req_link_out = self.ctx.root / ".cursor" / "req-link-out.json"
        if req_link_out.exists() or req_link_out.is_symlink():
            req_link_out.unlink()
        req_link_out.symlink_to(outside_req)
        with self.case("W13-02-b-request-symlink-out"):
            before = outside_req.read_text(encoding="utf-8")
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/req-link-out.json")
            self.assert_path_rejected(proc, secret=secret, unchanged=outside_req, before=before)

        req_dir = self.ctx.root / ".cursor" / "req-dir"
        req_dir.mkdir(parents=True, exist_ok=True)
        (req_dir / "bundle.json").write_text(req_inner.read_text(encoding="utf-8"), encoding="utf-8")
        req_dir_link = self.ctx.root / ".cursor" / "req-dir-link"
        if req_dir_link.exists() or req_dir_link.is_symlink():
            req_dir_link.unlink()
        req_dir_link.symlink_to("req-dir", target_is_directory=True)
        with self.case("W13-02-b-request-symlink-dir-in"):
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/req-dir-link/bundle.json")
            self.assert_path_rejected(proc, secret=secret)

        outside_req_dir = Path(outside_dir) / "req-dir"
        outside_req_dir.mkdir()
        outside_bundle = outside_req_dir / "bundle.json"
        outside_bundle.write_text(json.dumps(outside_req_body, ensure_ascii=False), encoding="utf-8")
        req_dir_out_link = self.ctx.root / ".cursor" / "req-dir-out-link"
        if req_dir_out_link.exists() or req_dir_out_link.is_symlink():
            req_dir_out_link.unlink()
        req_dir_out_link.symlink_to(outside_req_dir, target_is_directory=True)
        with self.case("W13-02-b-request-symlink-dir-out"):
            before = outside_bundle.read_text(encoding="utf-8")
            proc = run_cli(
                cwd=self.ctx.root,
                op="config",
                request_rel=".cursor/req-dir-out-link/bundle.json",
            )
            self.assert_path_rejected(proc, secret=secret, unchanged=outside_bundle, before=before)

        with self.case("W13-02-c-non-git"):
            with non_git_stand() as root:
                tree_before = tree_fingerprint(root)
                outside_before = tree_fingerprint(Path(outside_dir))
                body = config_request()
                proc = run_cli(
                    cwd=root,
                    op="config",
                    stdin_body=json.dumps(body, ensure_ascii=False),
                )
                self.assertEqual(proc.returncode, STATUS_TO_EXIT["ERROR"])
                response = assert_single_json_stdout(proc)
                assert_error_envelope(response, proc)
                assert_trees_equal(tree_before, tree_fingerprint(root))
                assert_trees_equal(outside_before, tree_fingerprint(Path(outside_dir)))

        pending_parent = self.ctx.root / ".cursor" / "pending-link"
        pending_parent.parent.mkdir(parents=True, exist_ok=True)
        if pending_parent.exists() or pending_parent.is_symlink():
            pending_parent.unlink()
        pending_parent.symlink_to(Path(outside_dir) / "not-created-yet.json")
        with self.case("W13-02-c-ancestor-symlink"):
            tree_before = self.ctx.tree_fingerprint()
            write_request(self.ctx, config_request(config_path=".cursor/pending-link"))
            proc = run_cli(cwd=self.ctx.root, op="config", request_rel=".cursor/w01-request.json")
            response = assert_single_json_stdout(proc)
            assert_reject_envelope(response, expected_status="INVALID", exit_code=2)
            assert_trees_equal(tree_before, self.ctx.tree_fingerprint())

    # --- W13-03 ---

    def test_W13_03(self) -> None:
        with self.case("W13-03-a-idempotent"):
            self.ctx.write_workflow_fixture("workflow-W01-03-a.json")
            corrupt = self.ctx.root / "media/queue/workflow-v2-state.json"
            corrupt.parent.mkdir(parents=True, exist_ok=True)
            corrupt.write_text('{"nextLaunch": "oops"}\n', encoding="utf-8")
            tree_before = self.ctx.tree_fingerprint()
            first = self.invoke_config(self.ctx, request_id="w13-03-a-1")
            second = self.invoke_config(self.ctx, request_id="w13-03-a-2")
            assert_config_ok_envelope(first)
            assert_config_ok_envelope(second)
            self.assertEqual(first, second)
            self.assertEqual(corrupt.read_text(encoding="utf-8"), '{"nextLaunch": "oops"}\n')
            assert_trees_equal(tree_before, self.ctx.tree_fingerprint())

        with self.case("W13-03-a-w01-02-reject-tree"):
            self.ctx.write_workflow_fixture("workflow-W01-02-a.json")
            tree_before = self.ctx.tree_fingerprint()
            response = self.invoke_config(self.ctx, request_id="w13-03-a-deny")
            assert_reject_envelope(response, expected_status="INVALID", exit_code=2)
            assert_trees_equal(tree_before, self.ctx.tree_fingerprint())

        with self.case("W13-03-b-factory-entry"):
            snap = baseline_config()
            digest = digest_for_config(snap)
            source = copy.deepcopy(snap)
            created = product_create_context(source, digest)
            self.assertIsInstance(created, dict)
            self.assertEqual(created["roles"], snap["roles"])
            self.assertEqual(created["limits"], snap["limits"])
            self.assertIsNot(created, source)
            source["limits"]["reviews"] = 0
            self.assertEqual(created["limits"]["reviews"], 8)
            with self.assertRaises(Exception):
                product_create_context(copy.deepcopy(snap), "f" * 64)

        with self.case("W13-03-b-factory-isolation"):
            ctx_a = LaunchContext()
            ctx_b = LaunchContext()
            self.addCleanup(ctx_a.close)
            self.addCleanup(ctx_b.close)
            ctx_a.write_workflow_fixture("workflow-W01-03-a.json")
            ctx_b.write_workflow_fixture("workflow-W01-03-b.json")
            resp_a = ctx_a.config(request_id="fab-a")
            resp_b = ctx_b.config(request_id="fab-b")
            snap_a, dig_a = factory_from_ok_response(resp_a)
            snap_b, dig_b = factory_from_ok_response(resp_b)
            stand_a = SnapshotStand(ctx_a.root)
            stand_b = SnapshotStand(ctx_b.root)
            stand_a.persist("A", snap_a, dig_a)
            stand_b.persist("B", snap_b, dig_b)
            source_a = resp_a["data"]["snapshot"]
            source_b = resp_b["data"]["snapshot"]
            source_a["roles"]["executor"] = "MUTATED"
            source_a["limits"]["reviews"] = 0
            source_b["timeouts"]["targeted"] = 1
            ctx_a.write_workflow_fixture("workflow-W01-03-b.json")
            ctx_b.write_workflow_fixture("workflow-W01-03-a.json")
            read_a, _ = stand_a.read("A")
            read_b, _ = stand_b.read("B")
            self.assertNotEqual(read_a["roles"], read_b["roles"])
            self.assertEqual(read_a["limits"]["reviews"], 8)
            self.assertEqual(snap_a["limits"]["reviews"], 8)
            self.assertNotEqual(snap_a["roles"]["executor"], "MUTATED")

            with self.assertRaises(AssertionError):
                stand_a.read("missing")

            polluted_b = copy.deepcopy(read_b)
            stand_a.persist("A", polluted_b, dig_a)
            with self.assertRaises(AssertionError):
                stand_a.read("A")

            stand_a.persist("A", snap_a, dig_a)
            policy_bump = copy.deepcopy(read_a)
            policy_bump["policy"]["push"] = True
            stand_a.persist("A", policy_bump, dig_a)
            with self.assertRaises(AssertionError):
                stand_a.read("A")

            stand_a.persist("A", snap_a, dig_a)
            try:
                product_create_context(copy.deepcopy(read_a), "f" * 64)
            except AssertionError as exc:
                if "продуктовый вход" in str(exc) or "вызываемым входом" in str(exc):
                    raise
            except Exception:
                pass
            else:
                self.fail("фабрика приняла ошибочный digest")

        with self.case("W13-03-c-evidence-reconcile"):
            good = (
                RunRecord("run-a", "W13-01-a-base", "test_W13_01", "FAIL"),
                RunRecord("run-b", "W13-01-a-b-senior", "test_W13_01", "FAIL"),
                RunRecord("run-c", "W13-02-a-ok", "test_W13_02", "FAIL"),
            )
            reconcile_run_records(good)
            bad_reuse = good + (RunRecord("run-a", "other", "test_W13_03", "FAIL"),)
            with self.assertRaises(AssertionError):
                reconcile_run_records(bad_reuse)
            bad_missing = (
                RunRecord("r1", "v1", "test_W13_01", "FAIL"),
                RunRecord("r2", "v1", "test_W13_01", "FAIL"),
            )
            with self.assertRaises(AssertionError):
                reconcile_run_records(bad_missing)
