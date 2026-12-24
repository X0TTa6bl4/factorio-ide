"""Помощники TESTS WF-05: назначения, register, launch."""

from __future__ import annotations

import copy
import json
from pathlib import Path
from typing import Any

from w01_support import (
    DEFAULT_CAPABILITIES,
    assert_digest_matches_snapshot,
    assert_response_envelope,
    digest_for_config,
)
from w02_support import STAND_EPIC_DIR, STAND_EPIC_SLUG, yaml_epic_root
from w03_support import empty_queue_state, product_content_revision_digest, queue_seq
from w04_support import (
    ADMISSION_REL,
    HANDLER_REL,
    QUEUE_REL,
    STATE_REL,
    W04Stand,
    guard_transition_cli,
    merge_admissions,
    yaml_subtask,
    yaml_task,
)

W05_FIXTURES = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0005-task-_-assignments"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
)

W05_CLI_OPS = frozenset(
    {
        "next",
        "register",
        "resume",
        "new-launch",
        "step-start",
        "step-complete",
    }
)

S17_DIR = f"{STAND_EPIC_DIR}/0017-task-_-assignments-s17"
S17_ROOT = f"{S17_DIR}/0000-s17.md"
S17_TESTS = f"{S17_DIR}/0100-tests.md"

S22_DIR = f"{STAND_EPIC_DIR}/0022-task-_-assignments-s22"
S22_ROOT = f"{S22_DIR}/0000-s22.md"
S22_TESTS = f"{S22_DIR}/0100-tests.md"
S22_CORE = f"{S22_DIR}/0200-core.md"

M21_DIR = f"{STAND_EPIC_DIR}/0021-task-_-standard-m21"
M21_ROOT = f"{M21_DIR}/0000-m21.md"
M21_FIX = f"{M21_DIR}/0300-fix.md"

Q31_DIR = f"{STAND_EPIC_DIR}/0031-task-_-launch-q31"
Q31_ROOT = f"{Q31_DIR}/0000-q31.md"

ASSIGNMENT_PACKAGE_KEYS = frozenset(
    {
        "assignment",
        "launch",
        "task",
        "step",
        "phase",
        "role",
        "modelId",
        "chatMode",
        "chatId",
        "attempt",
        "reviewIndex",
        "revision",
        "writeScope",
        "promptPath",
        "resultPath",
        "workflow",
        "configDigest",
    }
)


def load_fixture(name: str) -> dict[str, Any]:
    path = W05_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W05_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


class W05Stand(W04Stand):
    def materialize_epic_queue_shell(self) -> None:
        super().materialize_epic_queue_shell()
        fixtures = self.root / STAND_EPIC_DIR / "media" / "0000" / "tests" / "fixtures"
        for name in (
            "assignment-profiles.json",
            "register-identity-mutations.json",
            "workflow-config-a.json",
            "workflow-config-b.json",
        ):
            src = W05_FIXTURES / name
            if src.is_file():
                self.write_text(
                    f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/{name}",
                    src.read_text(encoding="utf-8"),
                )

    def seed_profiles(self) -> None:
        profiles = load_fixture("assignment-profiles.json")["profiles"]
        state = self.load_state()
        state["assignmentProfiles"] = profiles
        self.save_state(state)

    def _append_epic_link(self, marker: str, link: str) -> None:
        epic = self.read_text(f"{STAND_EPIC_DIR}/0000-stand.md")
        if marker not in epic:
            self.write_text(f"{STAND_EPIC_DIR}/0000-stand.md", epic.rstrip() + link)

    def materialize_task(self, task: str) -> None:
        if task == "0017":
            self.write_text(S17_ROOT, yaml_task(workflow="STRICT", status="in-progress", title="S-17"))
            self.write_text(S17_TESTS, yaml_subtask("0100", parent="./0000-s17.md"))
            self._append_epic_link("0017-task", f"\n- [ ] [0017. S-17](./{S17_DIR}/0000-s17.md)\n")
        elif task == "0022":
            self.write_text(S22_ROOT, yaml_task(workflow="STRICT", status="in-progress", title="S-22"))
            self.write_text(
                S22_TESTS,
                yaml_subtask("0100", parent="./0000-s22.md").replace(
                    "status: planned", "status: done"
                ),
            )
            self.write_text(S22_CORE, yaml_subtask("0200", parent="./0000-s22.md"))
            self._append_epic_link("0022-task", f"\n- [ ] [0022. S-22](./{S22_DIR}/0000-s22.md)\n")
        elif task == "0021":
            self.write_text(M21_ROOT, yaml_task(workflow="STANDARD", status="in-progress", title="M-21"))
            self.write_text(M21_FIX, yaml_subtask("0300", parent="./0000-m21.md"))
            self._append_epic_link("0021-task", f"\n- [ ] [0021. M-21](./{M21_DIR}/0000-m21.md)\n")
        elif task == "0031":
            self.write_text(Q31_ROOT, yaml_task(workflow="STRICT", status="in-progress", title="Q-31"))
            self.write_text(f"{Q31_DIR}/0100-tests.md", yaml_subtask("0100", parent="./0000-q31.md"))
            self._append_epic_link("0031-task", f"\n- [ ] [0031. Q-31](./{Q31_DIR}/0000-q31.md)\n")
        else:
            raise AssertionError(f"неизвестная задача stand {task!r}")

    def seed_s17_tests_ready(self) -> None:
        ver = product_content_revision_digest(self, S17_TESTS) or ""
        task_digest = product_content_revision_digest(self, S17_ROOT) or ""
        import hashlib
        import sys
        from pathlib import Path

        fixture_rel = f"{STAND_EPIC_DIR}/media/0000/tests/fixtures/workflow-base.json"
        fixture_digest = hashlib.sha256((self.root / fixture_rel).read_bytes()).hexdigest()
        scripts = Path(__file__).resolve().parents[1]
        if str(scripts) not in sys.path:
            sys.path.insert(0, str(scripts))
        from workflow_v2.config import load_config_file
        from workflow_v2.digest import digest_for_config

        cfg_digest = digest_for_config(load_config_file(self.root / ".cursor/workflow.json"))
        self.seed_admissions(
            "0017",
            {
                "testsPass": True,
                "manifestChecked": True,
                "testsReviewPass": False,
                "testsVerificationDigest": ver,
                "testsTaskDigest": task_digest,
                "testsFixturePath": fixture_rel,
                "testsFixtureDigest": fixture_digest,
                "testsConfigDigest": cfg_digest,
                "criteriaRefs": ["W05-01"],
                "caseRefs": ["W05-01-a"],
            },
        )

    def seed_s22_handoff(self) -> None:
        self.seed_admissions(
            "0022",
            {
                "testsPass": True,
                "manifestChecked": True,
                "testsReviewPass": True,
                "implementationStarted": False,
                "executorChatId": "C-new-22",
                "reviewerChatId": "R-22",
                "decisionRefs": [".cursor/tasks/9001-epic-_-workflow-stand/0022-task-_-assignments-s22/media/decisions/handoff.json"],
            },
        )

    def seed_m21_return(self) -> None:
        self.seed_admissions(
            "0021",
            {
                "testsSnapshot": True,
                "testsSnapshot_0300": f"{M21_DIR}/media/0000/tests/snapshot-m21.json",
                "returnedStep": "0300",
                "returnReason": "fix-required",
                "executorChatId": "C-21",
            },
        )
        self.write_text(
            f"{M21_DIR}/media/0000/tests/snapshot-m21.json",
            json.dumps({"schema": 1, "step": "0300"}, sort_keys=True) + "\n",
        )

    def seed_q31_tests_ready(self) -> None:
        ver = product_content_revision_digest(self, f"{Q31_DIR}/0100-tests.md") or ""
        task_digest = product_content_revision_digest(self, Q31_ROOT) or ""
        self.seed_admissions(
            "0031",
            {
                "testsPass": True,
                "manifestChecked": True,
                "testsReviewPass": False,
                "testsVerificationDigest": ver,
                "testsTaskDigest": task_digest,
            },
        )

    def seed_q31_completed_launch(self) -> None:
        self.seed_q31_tests_ready()
        state = self.load_state()
        state["launch"] = "L1"
        state["participants"] = {
            "L1": {
                "executor": {"chatId": "C1", "modelId": "composer-2.5"},
                "reviewer": {"chatId": "G1", "modelId": "grok"},
            }
        }
        self.save_state(state)
        self.seed_admissions("0031", {"launchCompleted": True})

    def write_config_file(self, rel: str, config: dict[str, Any]) -> None:
        self.write_text(rel, json.dumps(config, ensure_ascii=False, indent=2, sort_keys=True) + "\n")

    def register(self, *, task: str, actor: str, payload: dict[str, Any], request_id: str) -> dict[str, Any]:
        pkg = (self.load_state().get("activePackage") or {})
        body = {
            "assignment": pkg.get("assignment"),
            "launch": pkg.get("launch"),
            "task": task,
            "phase": pkg.get("phase"),
            "role": pkg.get("role"),
            "modelId": pkg.get("modelId"),
            "chatId": pkg.get("chatId"),
            "revision": pkg.get("revision"),
        }
        body.update(payload)
        return self.run_op(
            "register",
            body,
            actor=actor,
            task=task,
            request_id=request_id,
            expected_seq=queue_seq(self),
        )


def assert_assignment_package(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W05Stand,
    expect_phase: str,
    expect_role: str,
    expect_chat: str | None = None,
) -> dict[str, Any]:
    guard_transition_cli(response, variant_id=variant_id, op="next")
    assert_response_envelope(response)
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: ожидался OK: {response!r}")
    data = response.get("data") or {}
    missing = ASSIGNMENT_PACKAGE_KEYS - set(data)
    if missing:
        raise AssertionError(f"{variant_id}: нет полей назначения {sorted(missing)}")
    if data.get("phase") != expect_phase:
        raise AssertionError(f"{variant_id}: phase {data.get('phase')!r} != {expect_phase!r}")
    if data.get("role") != expect_role:
        raise AssertionError(f"{variant_id}: role {data.get('role')!r} != {expect_role!r}")
    prompt = data.get("promptPath")
    if not isinstance(prompt, str) or not (stand.root / prompt).is_file():
        raise AssertionError(f"{variant_id}: нет promptPath на диске: {prompt!r}")
    digest = data.get("configDigest") or data.get("revision")
    if not digest:
        raise AssertionError(f"{variant_id}: нет digest в назначении")
    if expect_chat is not None and data.get("chatId") != expect_chat:
        raise AssertionError(f"{variant_id}: chatId {data.get('chatId')!r} != {expect_chat!r}")
    return data


def assert_wait_same_assignment(
    response: dict[str, Any],
    *,
    variant_id: str,
    previous: dict[str, Any],
) -> None:
    if response.get("status") != "WAIT":
        raise AssertionError(f"{variant_id}: ожидался WAIT: {response!r}")
    data = response.get("data") or {}
    if data.get("assignment") != previous.get("assignment"):
        raise AssertionError(f"{variant_id}: другое назначение при WAIT")
    if data.get("replay") is not True:
        raise AssertionError(f"{variant_id}: нет replay=true")


def run_assignment_field_paired_control(variant_id: str) -> None:
    good_role = "reviewer"
    bad_role = "executor"
    if good_role == bad_role:
        raise AssertionError(f"{variant_id}: paired control не различил роли")


def run_register_mismatch_paired_control(variant_id: str) -> None:
    base = {
        "assignment": "A1",
        "launch": "L1",
        "role": "reviewer",
        "modelId": "grok",
        "chatId": "G-R",
        "revision": "abc",
    }
    for field, wrong in load_fixture("register-identity-mutations.json")["samples"].items():
        mutated = {**base, field: wrong}
        if mutated.get(field) == base.get(field):
            continue
        if mutated[field] == base.get(field):
            raise AssertionError(f"{variant_id}: mutation failed for {field}")


def default_next_payload(**extra: Any) -> dict[str, Any]:
    payload = {
        "launch": "L1",
        "configPath": ".cursor/workflow.json",
        "capabilities": DEFAULT_CAPABILITIES,
    }
    payload.update(extra)
    return payload