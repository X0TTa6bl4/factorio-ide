"""TESTS WF-01 fix-up 0014: UTF-8, точные причины отказа и связь попыток."""

from __future__ import annotations

import copy
import json
import unittest

from w01_support import LaunchContext, mock_config_ok_response
from w13_support import (
    assert_reject_envelope,
    baseline_config,
    capabilities_without_model,
    config_request,
    duplicate_key_request_raw,
    load_fixture,
    nan_request_raw,
    reconcile_run_records,
    RunRecord,
)
from w14_support import (
    AttemptArtifact,
    assert_no_secret_leak,
    assert_ok_config_pair,
    assert_reject_without_payload,
    decode_cli_stdout,
    drop_one_variant_keep_method_count,
    duplicate_resume_request_raw,
    encode_request,
    expected_for,
    independent_digest,
    mutate_model_id_one_byte,
    prepare_valid_stand,
    reconcile_attempt_artifacts,
    replace_request_id_first_char_bytes,
    request_with_id,
    run_cli_bytes,
    substitute_first_attempt_link,
    write_stand_config_bytes,
)
from w13_support import tree_fingerprint, write_request_bytes


class WorkflowW14Tests(unittest.TestCase):
    def setUp(self) -> None:
        self.ctx = LaunchContext()
        self.addCleanup(self.ctx.close)
        prepare_valid_stand(self.ctx)

    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def invoke_bytes(
        self,
        *,
        request_rel: str | None = ".cursor/w01-request.json",
        stdin_bytes: bytes | None = None,
        op: str = "config",
    ):
        proc = run_cli_bytes(
            cwd=self.ctx.root,
            op=op,
            request_rel=None if stdin_bytes is not None else request_rel,
            stdin_bytes=stdin_bytes,
        )
        response = decode_cli_stdout(proc)
        return proc, response

    def restore_base_ok(self, variant_id: str) -> None:
        prepare_valid_stand(self.ctx)
        raw = encode_request(request_with_id(f"{variant_id}-restore"))
        write_request_bytes(self.ctx, raw)
        proc, response = self.invoke_bytes()
        self.assertEqual(proc.returncode, 0, variant_id)
        self.assertEqual(response.get("status"), "OK", response)
        self.assertEqual(response.get("reason"), "config_valid", response)

    # --- чувствительность ---

    def test_W14_01_sensitivity(self) -> None:
        good = mock_config_ok_response(baseline_config())
        with self.assertRaises(AssertionError):
            assert_reject_without_payload(
                good,
                type("P", (), {"returncode": 0, "stdout": b"{}", "stderr": b""})(),
                expected_status="INVALID",
                exit_code=2,
                expected_reason="request_parse",
                expected_next=[],
            )
        error = {
            "schema": 1,
            "seq": 0,
            "status": "ERROR",
            "action": "NONE",
            "reason": "internal",
            "data": {"detail": "utf-8"},
            "next": [],
        }
        with self.assertRaises(AssertionError):
            assert_reject_without_payload(
                error,
                type("P", (), {"returncode": 5, "stdout": b"{}", "stderr": b""})(),
                expected_status="INVALID",
                exit_code=2,
                expected_reason="config_parse",
                expected_next=["config"],
            )

    def test_W14_02_sensitivity(self) -> None:
        table_ids = [
            key
            for key in (
                "W13-01-b-policy-push-true",
                "W13-01-b-timeout-list-bool",
                "W13-01-c-agent-reviews-9",
                "W13-01-d-missing-grok",
            )
        ]
        for variant_id in table_ids:
            exp = expected_for(variant_id)
            fake = {
                "schema": 1,
                "seq": 0,
                "status": exp["status"],
                "action": "NONE",
                "reason": exp["reason"],
                "data": {"field": exp["field"]} if exp.get("field") else {},
                "next": list(exp["next"]),
            }
            with self.case(f"{variant_id}-reason-swap"):
                swapped = copy.deepcopy(fake)
                swapped["reason"] = "request_parse" if exp["reason"] != "request_parse" else "duplicate_key"
                with self.assertRaises(AssertionError):
                    assert_reject_envelope(
                        swapped,
                        expected_status=exp["status"],
                        exit_code=exp["exit"],
                        expected_reason=exp["reason"],
                        field_path=exp.get("field"),
                    )
            if exp.get("field"):
                with self.case(f"{variant_id}-field-swap"):
                    swapped = copy.deepcopy(fake)
                    swapped["data"]["field"] = "limits.reviews"
                    with self.assertRaises(AssertionError):
                        assert_reject_envelope(
                            swapped,
                            expected_status=exp["status"],
                            exit_code=exp["exit"],
                            expected_reason=exp["reason"],
                            field_path=exp["field"],
                        )
        with self.case("W14-02-c-reason-swap-denied"):
            denied = {
                "schema": 1,
                "seq": 0,
                "status": "DENIED",
                "action": "NONE",
                "reason": "model_unavailable",
                "data": {"unavailableModels": ["grok"]},
                "next": [],
            }
            with self.assertRaises(AssertionError):
                assert_reject_envelope(
                    denied,
                    expected_status="DENIED",
                    exit_code=3,
                    expected_reason="agent_limit_override_denied",
                )

    def test_W14_03_sensitivity(self) -> None:
        first = AttemptArtifact(
            attempt=1,
            run_id="run-1",
            version="ver-a",
            log_path="logs/a1.log",
            summary_path="sum-a1.json",
            green_path="green-a1.json",
            step_log_path="logs/a1.log",
            step_summary_path="sum-a1.json",
            step_green_path="green-a1.json",
            method_count=2,
            variant_ids=("V1", "V2"),
            variant_outcomes=(("V1", "PASS"), ("V2", "PASS")),
        )
        second = AttemptArtifact(
            attempt=2,
            run_id="run-2",
            version="ver-b",
            log_path="logs/a2.log",
            summary_path="sum-a2.json",
            green_path="green-a2.json",
            step_log_path="logs/a2.log",
            step_summary_path="sum-a2.json",
            step_green_path="green-a2.json",
            method_count=2,
            variant_ids=("V1", "V2"),
            variant_outcomes=(("V1", "FAIL"), ("V2", "PASS")),
        )
        reconcile_attempt_artifacts((first, second), expected_variant_ids=("V1", "V2"))
        swapped = substitute_first_attempt_link((first, second), field="log")
        with self.assertRaises(AssertionError):
            reconcile_attempt_artifacts(swapped)
        restored = (first, second)
        reconcile_attempt_artifacts(restored)
        reverse = substitute_first_attempt_link((second, first), field="summary")
        with self.assertRaises(AssertionError):
            reconcile_attempt_artifacts(reverse)
        versioned = substitute_first_attempt_link((first, second), field="version")
        with self.assertRaises(AssertionError):
            reconcile_attempt_artifacts(versioned)
        lost = drop_one_variant_keep_method_count(first)
        with self.assertRaises(AssertionError):
            reconcile_attempt_artifacts((lost, second), expected_variant_ids=("V1", "V2"))
        reused = AttemptArtifact(**{**second.__dict__, "run_id": first.run_id, "log_path": first.log_path, "step_log_path": first.log_path})
        with self.assertRaises(AssertionError):
            reconcile_attempt_artifacts((first, reused))
        good = (
            RunRecord("run-a", "W13-01-a-base", "test_W13_01", "FAIL"),
            RunRecord("run-b", "W13-01-a-b-senior", "test_W13_01", "FAIL"),
        )
        reconcile_run_records(good)

    # --- W14-01 ---

    def test_W14_01(self) -> None:
        expected_snap = json.loads(json.dumps(baseline_config(), ensure_ascii=False, sort_keys=True))
        expected_digest = independent_digest(baseline_config())
        body = request_with_id("тест-1")
        raw = encode_request(body)

        with self.case("W14-01-a-file-stdin"):
            write_request_bytes(self.ctx, raw)
            tree_before = tree_fingerprint(self.ctx.root)
            file_proc, file_resp = self.invoke_bytes()
            stdin_proc, stdin_resp = self.invoke_bytes(stdin_bytes=raw)
            self.assertEqual(file_proc.returncode, 0)
            self.assertEqual(stdin_proc.returncode, 0)
            assert_ok_config_pair(
                file_resp,
                stdin_resp,
                expected_digest=expected_digest,
                expected_snapshot=expected_snap,
            )
            self.assertEqual(tree_fingerprint(self.ctx.root), tree_before)

        ff_raw = replace_request_id_first_char_bytes(raw, "тест-1", b"\xff")
        d0_body = request_with_id("test-1")
        d0_raw = replace_request_id_first_char_bytes(encode_request(d0_body), "test-1", b"\xd0")

        for transport, payload, tag in (
            ("file", ff_raw, "ff-file"),
            ("stdin", ff_raw, "ff-stdin"),
            ("file", d0_raw, "d0-file"),
            ("stdin", d0_raw, "d0-stdin"),
        ):
            with self.case(f"W14-01-b-{tag}"):
                prepare_valid_stand(self.ctx)
                if transport == "file":
                    write_request_bytes(self.ctx, payload)
                    tree_before = tree_fingerprint(self.ctx.root)
                    proc, response = self.invoke_bytes()
                else:
                    tree_before = tree_fingerprint(self.ctx.root)
                    proc, response = self.invoke_bytes(stdin_bytes=payload)
                assert_reject_without_payload(
                    response,
                    proc,
                    expected_status="INVALID",
                    exit_code=2,
                    expected_reason="request_parse",
                    expected_next=[],
                )
                assert_no_secret_leak(proc, "тест-1", "config_valid")
                self.assertEqual(tree_fingerprint(self.ctx.root), tree_before)

        with self.case("W14-01-c-config-ff"):
            prepare_valid_stand(self.ctx)
            original = (self.ctx.root / ".cursor" / "workflow.json").read_bytes()
            damaged = mutate_model_id_one_byte(original)
            write_stand_config_bytes(self.ctx, damaged)
            write_request_bytes(self.ctx, encode_request(request_with_id("w14-01-c")))
            tree_before = tree_fingerprint(self.ctx.root)
            proc, response = self.invoke_bytes()
            assert_reject_without_payload(
                response,
                proc,
                expected_status="INVALID",
                exit_code=2,
                expected_reason="config_parse",
                expected_next=["config"],
            )
            assert_no_secret_leak(proc, "composer-2.5", "utf-8")
            self.assertEqual(tree_fingerprint(self.ctx.root), tree_before)
            write_stand_config_bytes(self.ctx, original)
            proc_ok, resp_ok = self.invoke_bytes()
            self.assertEqual(proc_ok.returncode, 0)
            self.assertEqual(resp_ok.get("reason"), "config_valid")

        with self.case("W14-01-c-executor-damaged"):
            prepare_valid_stand(self.ctx)
            original = (self.ctx.root / ".cursor" / "workflow.json").read_bytes()
            write_stand_config_bytes(self.ctx, mutate_model_id_one_byte(original))
            write_request_bytes(
                self.ctx,
                encode_request(request_with_id("w14-01-c-ex", actor="executor")),
            )
            proc, response = self.invoke_bytes()
            assert_reject_without_payload(
                response,
                proc,
                expected_status="DENIED",
                exit_code=3,
                expected_reason="agent_limit_override_denied",
                expected_next=[],
            )
            assert_no_secret_leak(proc, "composer-2.5")

        whitespace_cases = (
            ("empty", ""),
            ("spaces", "   "),
            ("escapes", "\t\n"),
        )
        for transport in ("file", "stdin"):
            for tag, rid in whitespace_cases:
                with self.case(f"W14-01-d-{tag}-{transport}"):
                    prepare_valid_stand(self.ctx)
                    payload = encode_request(request_with_id(rid))
                    if transport == "file":
                        write_request_bytes(self.ctx, payload)
                        proc, response = self.invoke_bytes()
                    else:
                        proc, response = self.invoke_bytes(stdin_bytes=payload)
                    assert_reject_without_payload(
                        response,
                        proc,
                        expected_status="INVALID",
                        exit_code=2,
                        expected_reason="request_id",
                        expected_next=[],
                    )
            with self.case(f"W14-01-d-one-char-{transport}"):
                prepare_valid_stand(self.ctx)
                payload = encode_request(request_with_id("x"))
                if transport == "file":
                    write_request_bytes(self.ctx, payload)
                    written = (self.ctx.root / ".cursor" / "w01-request.json").read_bytes()
                    self.assertIn(b'"requestId":"x"', written)
                    proc, response = self.invoke_bytes()
                else:
                    proc, response = self.invoke_bytes(stdin_bytes=payload)
                self.assertEqual(proc.returncode, 0, response)
                self.assertEqual(response.get("status"), "OK")
                self.assertEqual(response.get("reason"), "config_valid")

    # --- W14-02 ---

    def test_W14_02(self) -> None:
        with self.case("W14-02-a-ref-w13-01-b"):
            table = __import__("w14_support", fromlist=["load_expected_reasons"]).load_expected_reasons()
            policy_ids = [key for key in table if key.startswith("W13-01-b-")]
            self.assertEqual(len(policy_ids), 38)
            for variant_id in policy_ids:
                exp = expected_for(variant_id)
                self.assertEqual(exp["status"], "INVALID")
                self.assertEqual(exp["exit"], 2)
                self.assertIn(exp["reason"], ("limit_out_of_policy", "role_model_missing"))
                self.assertTrue(exp["field"])

        with self.case("W14-02-b-dup-schema"):
            prepare_valid_stand(self.ctx)
            write_request_bytes(self.ctx, duplicate_key_request_raw().encode("utf-8"))
            proc, response = self.invoke_bytes()
            exp = expected_for("W14-02-b-dup-schema")
            assert_reject_without_payload(
                response,
                proc,
                expected_status=exp["status"],
                exit_code=exp["exit"],
                expected_reason=exp["reason"],
                expected_next=exp["next"],
            )
            self.restore_base_ok("W14-02-b-dup-schema")

        with self.case("W14-02-b-dup-resume"):
            prepare_valid_stand(self.ctx)
            raw = duplicate_resume_request_raw()
            self.assertIn(b'"resume":true,"resume":true', raw)
            write_request_bytes(self.ctx, raw)
            proc, response = self.invoke_bytes()
            exp = expected_for("W14-02-b-dup-resume")
            assert_reject_without_payload(
                response,
                proc,
                expected_status=exp["status"],
                exit_code=exp["exit"],
                expected_reason=exp["reason"],
                expected_next=exp["next"],
            )
            self.restore_base_ok("W14-02-b-dup-resume")

        with self.case("W14-02-b-nan"):
            prepare_valid_stand(self.ctx)
            write_request_bytes(self.ctx, nan_request_raw().encode("utf-8"))
            proc, response = self.invoke_bytes()
            exp = expected_for("W14-02-b-nan")
            assert_reject_without_payload(
                response,
                proc,
                expected_status=exp["status"],
                exit_code=exp["exit"],
                expected_reason=exp["reason"],
                expected_next=exp["next"],
            )
            self.restore_base_ok("W14-02-b-nan")

        with self.case("W14-02-b-expected-bool"):
            prepare_valid_stand(self.ctx)
            body = config_request(request_id="expected-bool")
            body["expectedSeq"] = True
            write_request_bytes(self.ctx, encode_request(body))
            proc, response = self.invoke_bytes()
            exp = expected_for("W14-02-b-expected-bool")
            assert_reject_without_payload(
                response,
                proc,
                expected_status=exp["status"],
                exit_code=exp["exit"],
                expected_reason=exp["reason"],
                expected_next=exp["next"],
            )
            self.restore_base_ok("W14-02-b-expected-bool")

        with self.case("W14-02-c-agent-reviews-9"):
            prepare_valid_stand(self.ctx)
            cfg9 = load_fixture("workflow-agent-reviews-9.json")
            self.ctx.write_workflow_at(".cursor/workflow-agent-reviews-9.json", cfg9)
            write_request_bytes(
                self.ctx,
                encode_request(
                    config_request(
                        actor="executor",
                        config_path=".cursor/workflow-agent-reviews-9.json",
                        request_id="w14-02-c-agent9",
                    )
                ),
            )
            proc, response = self.invoke_bytes()
            exp = expected_for("W13-01-c-agent-reviews-9")
            assert_reject_without_payload(
                response,
                proc,
                expected_status=exp["status"],
                exit_code=exp["exit"],
                expected_reason=exp["reason"],
                expected_next=exp["next"],
            )
            self.restore_base_ok("W14-02-c-agent9")

        with self.case("W14-02-c-missing-grok"):
            prepare_valid_stand(self.ctx)
            write_request_bytes(
                self.ctx,
                encode_request(
                    config_request(
                        capabilities=capabilities_without_model("grok"),
                        request_id="w14-02-c-miss",
                    )
                ),
            )
            proc, response = self.invoke_bytes()
            exp = expected_for("W13-01-d-missing-grok")
            assert_reject_without_payload(
                response,
                proc,
                expected_status=exp["status"],
                exit_code=exp["exit"],
                expected_reason=exp["reason"],
                expected_next=exp["next"],
            )
            self.assertEqual(response.get("data", {}).get("unavailableModels"), ["grok"])
            self.restore_base_ok("W14-02-c-miss")

        with self.case("W14-02-d-drop-schema"):
            prepare_valid_stand(self.ctx)
            cfg = baseline_config()
            cfg.pop("schema")
            self.ctx.write_workflow_json(cfg)
            write_request_bytes(self.ctx, encode_request(request_with_id("drop-schema")))
            proc, response = self.invoke_bytes()
            exp = expected_for("W14-02-d-drop-schema")
            assert_reject_without_payload(
                response,
                proc,
                expected_status=exp["status"],
                exit_code=exp["exit"],
                expected_reason=exp["reason"],
                expected_next=exp["next"],
                field_path=exp["field"],
            )
            self.restore_base_ok("W14-02-d-drop-schema")

        with self.case("W14-02-d-schema-2"):
            prepare_valid_stand(self.ctx)
            cfg = baseline_config()
            cfg["schema"] = 2
            self.ctx.write_workflow_json(cfg)
            write_request_bytes(self.ctx, encode_request(request_with_id("schema-2")))
            proc, response = self.invoke_bytes()
            exp = expected_for("W14-02-d-schema-2")
            assert_reject_without_payload(
                response,
                proc,
                expected_status=exp["status"],
                exit_code=exp["exit"],
                expected_reason=exp["reason"],
                expected_next=exp["next"],
                field_path=exp["field"],
            )
            self.restore_base_ok("W14-02-d-schema-2")

        with self.case("W14-02-d-ref-w13-negatives"):
            table = __import__("w14_support", fromlist=["load_expected_reasons"]).load_expected_reasons()
            covered = [
                key
                for key in table
                if key.startswith("W13-01-c-") or key.startswith("W13-02-a-")
            ]
            self.assertGreaterEqual(len(covered), 80)
            for variant_id in covered:
                exp = expected_for(variant_id)
                self.assertTrue(exp["reason"], variant_id)
                self.assertIn(exp["status"], ("INVALID", "DENIED"), variant_id)
                self.assertIsInstance(exp.get("next"), list, variant_id)
                if variant_id.startswith("W13-01-c-") and variant_id != "W13-01-c-agent-reviews-9":
                    self.assertTrue(
                        exp.get("field"),
                        f"{variant_id}: в таблице должен быть путь нарушенного поля",
                    )
                    self.assertEqual(exp["next"], ["config"], variant_id)
                if variant_id.startswith("W13-02-a-"):
                    self.assertIsNone(exp.get("field"), variant_id)

    # --- W14-03 ---

    def test_W14_03(self) -> None:
        first = AttemptArtifact(
            attempt=1,
            run_id="w14-run-1",
            version="sha-attempt-1",
            log_path="runs/0100/1-w14-run-1/p14.log",
            summary_path="runs/0100/1-w14-run-1/p14-summary.json",
            green_path=None,
            step_log_path="runs/0100/1-w14-run-1/p14.log",
            step_summary_path="runs/0100/1-w14-run-1/p14-summary.json",
            step_green_path=None,
            method_count=3,
            variant_ids=("W14-01", "W14-02", "W14-03"),
            variant_outcomes=(("W14-01", "FAIL"), ("W14-02", "FAIL"), ("W14-03", "PASS")),
        )
        second = AttemptArtifact(
            attempt=2,
            run_id="w14-run-2",
            version="sha-attempt-2",
            log_path="runs/0100/2-w14-run-2/p14.log",
            summary_path="runs/0100/2-w14-run-2/p14-summary.json",
            green_path="runs/0100/2-w14-run-2/p14-green.json",
            step_log_path="runs/0100/2-w14-run-2/p14.log",
            step_summary_path="runs/0100/2-w14-run-2/p14-summary.json",
            step_green_path="runs/0100/2-w14-run-2/p14-green.json",
            method_count=3,
            variant_ids=("W14-01", "W14-02", "W14-03"),
            variant_outcomes=(("W14-01", "PASS"), ("W14-02", "PASS"), ("W14-03", "PASS")),
        )
        with self.case("W14-03-a-consistent"):
            reconcile_attempt_artifacts((first, second))

        with self.case("W14-03-a-swap-log"):
            with self.assertRaises(AssertionError) as raised:
                reconcile_attempt_artifacts(substitute_first_attempt_link((first, second), field="log"))
            self.assertIn("лог", str(raised.exception).lower() + str(raised.exception))

        with self.case("W14-03-a-reverse-ok"):
            reconcile_attempt_artifacts((first, second))

        with self.case("W14-03-a-version"):
            with self.assertRaises(AssertionError):
                reconcile_attempt_artifacts(
                    substitute_first_attempt_link((first, second), field="version")
                )

        with self.case("W14-03-a-lost-id"):
            lost = drop_one_variant_keep_method_count(first)
            with self.assertRaises(AssertionError) as raised:
                reconcile_attempt_artifacts(
                    (lost, second),
                    expected_variant_ids=first.variant_ids,
                )
            self.assertIn("потерян", str(raised.exception))
            self.assertEqual(lost.method_count, first.method_count)

        with self.case("W14-03-a-reuse-path"):
            reused = AttemptArtifact(
                **{
                    **second.__dict__,
                    "log_path": first.log_path,
                    "step_log_path": first.log_path,
                }
            )
            with self.assertRaises(AssertionError) as raised:
                reconcile_attempt_artifacts((first, reused))
            self.assertIn("переиспользован", str(raised.exception))

        with self.case("W14-03-c-w13-control"):
            reconcile_run_records(
                (
                    RunRecord("r1", "v1", "test_W14_03", "PASS"),
                    RunRecord("r2", "v2", "test_W14_03", "PASS"),
                )
            )
            with self.assertRaises(AssertionError):
                reconcile_run_records(
                    (
                        RunRecord("r1", "v1", "test_W14_03", "PASS"),
                        RunRecord("r1", "v2", "test_W14_03", "PASS"),
                    )
                )
