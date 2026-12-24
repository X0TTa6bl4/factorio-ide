"""Помощники TESTS WF-02: временный Git-корень, create/validate CLI и чистый допуск draft."""

from __future__ import annotations

import copy
import importlib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Callable

from w01_support import (
    CLI_CONTRACT_EXIT_CODES,
    SCRIPTS_DIR,
    STATUS_TO_EXIT,
    WORKFLOW_PY,
    assert_exit_matches_status,
    assert_response_envelope,
    parse_cli_envelope,
)
from w13_support import assert_reject_envelope, assert_trees_equal, tree_fingerprint

W02_FIXTURES = (
    Path(__file__).resolve().parents[3]
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0002-task-_-validation"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
)

REQUEST_REL = ".cursor/w02-request.json"
STAND_EPIC_SLUG = "9001-epic-_-workflow-stand"
STAND_EPIC_DIR = f".cursor/tasks/{STAND_EPIC_SLUG}"

CREATE_KINDS = (
    "epic",
    "task",
    "bug",
    "step",
    "tests-step",
    "fix-up",
    "test-case",
    "test-matrix",
)

KIND_TO_YAML_TYPE = {
    "epic": "epic",
    "task": "task",
    "bug": "bug",
    "step": "subtask",
    "tests-step": "subtask",
    "fix-up": "fix-up",
    "test-case": "test-case",
    "test-matrix": "test-matrix",
}

TASK_YAML_KEYS = frozenset(
    {"type", "status", "priority", "created", "updated", "module", "workflow", "parent"}
)

_STAND_WORKFLOW = {
    "schema": 1,
    "roles": {
        "orchestrator": "orch",
        "executor": "exec",
        "fallbackExecutor": "fb",
        "reviewer": "rev",
    },
    "models": {
        "orch": "composer-2.5",
        "exec": "composer-2.5",
        "fb": "grok",
        "rev": "grok",
    },
    "limits": {
        "primary": 3,
        "fallback": 3,
        "earlySwitch": 2,
        "reviews": 8,
        "sameInfra": 2,
    },
    "timeouts": {"list": 60, "targeted": 180, "integration": 600, "full": 1800},
    "containers": {"tests": "f-logic-tests", "server": "f-logic-server"},
    "policy": {
        "parallelTasks": 1,
        "localCommit": True,
        "push": False,
        "architectureRequired": True,
    },
}


def load_fixture(name: str) -> dict[str, Any]:
    path = W02_FIXTURES / name
    if not path.is_file():
        raise AssertionError(f"нет фикстуры {name!r} в {W02_FIXTURES}")
    return json.loads(path.read_text(encoding="utf-8"))


def load_product_evaluate_draft_admission() -> Callable[..., dict[str, Any]]:
    try:
        module = importlib.import_module("workflow_v2.postings")
    except ModuleNotFoundError as exc:
        raise AssertionError(
            "отсутствует продуктовый модуль workflow_v2.postings для чистого допуска draft"
        ) from exc
    fn = getattr(module, "evaluate_draft_admission", None)
    if not callable(fn):
        raise AssertionError(
            "workflow_v2.postings.evaluate_draft_admission не является вызываемым входом"
        )
    return fn


def admission_product_available() -> bool:
    try:
        module = importlib.import_module("workflow_v2.postings")
    except ModuleNotFoundError:
        return False
    return callable(getattr(module, "evaluate_draft_admission", None))


def evaluate_draft_admission_pure(
    root: Path,
    *,
    task_path: str,
    requirements_path: str,
    decision: dict[str, Any],
    variant_id: str,
) -> dict[str, Any]:
    fn = load_product_evaluate_draft_admission()
    result = fn(root, task_path, requirements_path, decision)
    if not isinstance(result, dict):
        raise AssertionError(f"{variant_id}: evaluate_draft_admission вернул не объект: {result!r}")
    return result


def observe_draft_admission(
    root: Path,
    *,
    task_path: str,
    requirements_path: str,
    decision: dict[str, Any],
    variant_id: str,
) -> dict[str, Any] | None:
    """Пока входа нет, вариант закрывает парный mock. После IMPLEMENTATION читает продукт."""
    if not admission_product_available():
        return None
    return evaluate_draft_admission_pure(
        root,
        task_path=task_path,
        requirements_path=requirements_path,
        decision=decision,
        variant_id=variant_id,
    )


def run_admission_paired_mock_control(variant_id: str, *, expect_allowed: bool) -> None:
    allowed = {"allowed": True, "status": "planned", "violations": []}
    denied = {"allowed": False, "status": "draft", "violations": [{"id": "REQ-R2"}]}
    assert_admission_result(allowed, variant_id=f"{variant_id}-mock-allow", allowed=True, status_after="planned")
    assert_admission_result(denied, variant_id=f"{variant_id}-mock-deny", allowed=False)
    sample = allowed if expect_allowed else denied
    assert_admission_result(
        sample,
        variant_id=f"{variant_id}-mock-expect",
        allowed=expect_allowed,
        status_after="planned" if expect_allowed else "draft",
    )
    try:
        assert_admission_result(
            denied if expect_allowed else allowed,
            variant_id=f"{variant_id}-mock-swap",
            allowed=expect_allowed,
        )
    except AssertionError:
        return
    raise AssertionError(f"{variant_id}: парный mock должен различать allow и deny")


def plan_requirements_block() -> list[dict[str, Any]]:
    """Согласовано с requirements-stand.json: оба kind и scenarioKey у R1/R2."""
    return [
        {
            "id": "R1",
            "source": ".cursor/workflow.json policy.push",
            "criterionId": "AC-03",
            "probes": [
                {
                    "caseId": "W90-01",
                    "variant": "base",
                    "kind": "negative",
                    "scenarioKey": "policy-push",
                    "expected": False,
                },
                {
                    "caseId": "W90-01",
                    "variant": "push-true",
                    "kind": "positive",
                    "scenarioKey": "policy-push",
                    "expected": True,
                },
            ],
        },
        {
            "id": "R2",
            "source": ".cursor/workflow.json policy.parallelTasks",
            "criterionId": "AC-03",
            "probes": [
                {
                    "caseId": "W90-02",
                    "variant": "base",
                    "kind": "positive",
                    "scenarioKey": "policy-parallel",
                    "expected": 1,
                },
                {
                    "caseId": "W90-02",
                    "variant": "contradict",
                    "kind": "negative",
                    "scenarioKey": "policy-parallel",
                    "expected": 2,
                },
            ],
        },
    ]


def minimal_plan(*, task_id: str = "0001") -> dict[str, Any]:
    criteria = [
        {"id": "AC-01", "requirement": "create templates", "checks": ["P(02)"]},
        {"id": "AC-02", "requirement": "validate map", "checks": ["P(02)"]},
        {"id": "AC-03", "requirement": "requirements coverage", "checks": ["P(02)"]},
    ]
    cases = [
        {
            "id": "W90-01",
            "spec": "tests/W90-01.md",
            "variants": ["base", "push-true"],
            "kind": "auto",
            "criterionIds": ["AC-01", "AC-03"],
        },
        {
            "id": "W90-02",
            "spec": "tests/W90-02.md",
            "variants": ["base", "contradict"],
            "kind": "auto",
            "criterionIds": ["AC-02", "AC-03"],
        },
    ]
    selections = [
        {
            "id": "SEL-W90-01",
            "scope": "step",
            "profile": "P(02)",
            "timeout": 180,
            "cases": [
                {"id": "W90-01", "variant": "base"},
                {"id": "W90-01", "variant": "push-true"},
            ],
        },
        {
            "id": "SEL-W90-02",
            "scope": "step",
            "profile": "P(02)",
            "timeout": 180,
            "cases": [
                {"id": "W90-02", "variant": "base"},
                {"id": "W90-02", "variant": "contradict"},
            ],
        },
    ]
    return {
        "schema": 1,
        "dependencies": [],
        "contracts": ["../../../docs/v2/stage-10-contract.md"],
        "steps": [
            {
                "file": "0100-tests.md",
                "after": [],
                "criteria": ["AC-01"],
                "selections": ["SEL-W90-01"],
            },
            {
                "file": "0200-core.md",
                "after": ["0100-tests.md"],
                "criteria": ["AC-02"],
                "selections": ["SEL-W90-02"],
            },
        ],
        "criteria": criteria,
        "cases": cases,
        "selections": selections,
        "writeScope": [f"{STAND_EPIC_DIR}/{task_id}-task-_-sample/"],
        "requirements": plan_requirements_block(),
    }


def yaml_task_root(*, workflow: str = "STRICT", status: str = "draft") -> str:
    return (
        f"---\n"
        f"type: task\n"
        f"status: {status}\n"
        f"priority: high\n"
        f"created: 2026-12-24\n"
        f"updated: 2026-12-24\n"
        f"module: workflow-stand\n"
        f"workflow: {workflow}\n"
        f"parent: ../{STAND_EPIC_SLUG}/0000-stand.md\n"
        f"---\n\n"
        f"# Stand task {workflow}\n\n"
        f"- [ ] [0100. Tests](./0100-tests.md)\n"
        f"- [ ] [0200. Core](./0200-core.md)\n"
    )


def yaml_step() -> str:
    return (
        "---\n"
        "type: subtask\n"
        "status: planned\n"
        "priority: high\n"
        "created: 2026-12-24\n"
        "updated: 2026-12-24\n"
        "module: workflow-stand\n"
        "workflow: STRICT\n"
        "parent: ./0000-sample.md\n"
        "---\n\n"
        "# TESTS step\n"
    )


def yaml_epic_root() -> str:
    return (
        "---\n"
        "type: epic\n"
        "status: draft\n"
        "priority: high\n"
        "created: 2026-12-24\n"
        "updated: 2026-12-24\n"
        "module: workflow-stand\n"
        "---\n\n"
        f"# Stand epic 9001\n\n"
        f"- [ ] [0001. Sample](./0001-task-_-sample/0000-sample.md)\n"
    )


def parse_yaml_front_matter(text: str) -> dict[str, str]:
    match = re.match(r"^---\s*\n(.*?)\n---", text, re.DOTALL)
    if not match:
        raise AssertionError("нет YAML front matter")
    result: dict[str, str] = {}
    for line in match.group(1).splitlines():
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        result[key.strip()] = value.strip()
    return result


def tree_fingerprint_w02(root: Path) -> frozenset[str]:
    return frozenset(p for p in tree_fingerprint(root) if p != REQUEST_REL)


def snapshot_bytes(stand: W02Stand, rel_paths: list[str]) -> dict[str, bytes]:
    out: dict[str, bytes] = {}
    for rel in rel_paths:
        path = stand.root / rel
        if path.is_file():
            out[rel] = stand.read_bytes(rel)
    return out


def watch_task_tree_bytes(stand: W02Stand, task_dir: str) -> dict[str, bytes]:
    candidates = [
        f"{task_dir}/0000-sample.md",
        f"{task_dir}/plan.json",
        f"{task_dir}/0100-tests.md",
        f"{task_dir}/0200-core.md",
        f"{task_dir}/tests/W90-01.md",
        f"{task_dir}/tests/W90-02.md",
    ]
    return snapshot_bytes(stand, candidates)


def _policy_parallel_base_probe(plan: dict[str, Any], *, variant_id: str) -> dict[str, Any]:
    for rule in plan.get("requirements") or []:
        for item in rule.get("probes") or []:
            if item.get("scenarioKey") == "policy-parallel" and item.get("variant") == "base":
                return item
    raise AssertionError(f"{variant_id}: нет probe policy-parallel/base в плане")


def mock_etalon_scenario_identity(
    actor: str,
    probe: dict[str, Any],
    *,
    include_actor: bool,
) -> tuple[str, ...]:
    key = (str(probe["scenarioKey"]), str(probe.get("kind", "")))
    if include_actor:
        return (actor, *key)
    return key


def run_scenario_actor_etalon_mock_control(plan: dict[str, Any], *, variant_id: str) -> None:
    """Парный mock эталона: роль входит в сценарий; склейка без actor должна отличаться."""
    probe = _policy_parallel_base_probe(plan, variant_id=variant_id)
    distinct = {
        mock_etalon_scenario_identity("author", probe, include_actor=True),
        mock_etalon_scenario_identity("senior", probe, include_actor=True),
    }
    if len(distinct) != 2:
        raise AssertionError(f"{variant_id}: mock эталона склеил actor при одном scenarioKey: {distinct!r}")
    glued = {
        mock_etalon_scenario_identity("author", probe, include_actor=False),
        mock_etalon_scenario_identity("senior", probe, include_actor=False),
    }
    if len(glued) != 1:
        raise AssertionError(f"{variant_id}: контроль склейки без actor не схлопнул сценарии: {glued!r}")
    try:
        if len(glued) != 2:
            raise AssertionError(f"{variant_id}: glued mock не различает actor")
    except AssertionError:
        return
    raise AssertionError(f"{variant_id}: mock без actor должен отклоняться")


def assert_scenario_actors_need_product(variant_id: str) -> None:
    """На RED без validate/admission нельзя закрыть правило сценариев ложным PASS."""
    raise AssertionError(
        f"{variant_id}: сценарии actor требуют наблюдения validate или evaluate_draft_admission; "
        "вход ещё недоступен (RED), mock эталона сам по себе не даёт PASS"
    )


def mutate_plan_add_opposite_probe_for_actor(
    plan: dict[str, Any],
    *,
    actor: str,
    variant: str,
) -> dict[str, Any]:
    """Добавить противоположный expected при том же scenarioKey и заданной роли probe."""
    mutated = copy.deepcopy(plan)
    for case in mutated.get("cases") or []:
        if case.get("id") == "W90-02":
            variants = list(case.get("variants") or [])
            if variant not in variants:
                variants.append(variant)
            case["variants"] = variants
    for selection in mutated.get("selections") or []:
        if selection.get("id") == "SEL-W90-02":
            cases = list(selection.get("cases") or [])
            if not any(item.get("id") == "W90-02" and item.get("variant") == variant for item in cases):
                cases.append({"id": "W90-02", "variant": variant})
            selection["cases"] = cases
    for rule in mutated.get("requirements") or []:
        if rule.get("id") != "R2":
            continue
        probes = list(rule.get("probes") or [])
        for probe in probes:
            probe.setdefault("actor", "author")
        probes.append(
            {
                "caseId": "W90-02",
                "variant": variant,
                "kind": "positive",
                "scenarioKey": "policy-parallel",
                "expected": 2,
                "actor": actor,
            }
        )
        rule["probes"] = probes
    return mutated


def mock_plan_scenario_conflict(plan: dict[str, Any], *, include_actor: bool) -> bool:
    """True, если в одном нормализованном сценарии есть противоречащие expected."""
    seen: dict[tuple[str, ...], Any] = {}
    for rule in plan.get("requirements") or []:
        rule_id = str(rule.get("id", ""))
        for probe in rule.get("probes") or []:
            actor = str(probe.get("actor") or "author")
            identity: tuple[str, ...]
            if include_actor:
                identity = (rule_id, str(probe.get("scenarioKey", "")), str(probe.get("kind", "")), actor)
            else:
                identity = (rule_id, str(probe.get("scenarioKey", "")), str(probe.get("kind", "")))
            expected = probe.get("expected")
            if identity in seen and seen[identity] != expected:
                return True
            seen[identity] = expected
    return False


def run_scenario_actor_glue_negative_mock(plan: dict[str, Any], *, variant_id: str) -> None:
    """Негативный mock: склейка без роли считает разные actor одним сценарием."""
    same_actor = mutate_plan_add_opposite_probe_for_actor(
        plan, actor="author", variant="actor-same"
    )
    other_actor = mutate_plan_add_opposite_probe_for_actor(
        plan, actor="senior", variant="actor-other"
    )
    if not mock_plan_scenario_conflict(same_actor, include_actor=True):
        raise AssertionError(f"{variant_id}: opposite при той же роли должен конфликтовать")
    if mock_plan_scenario_conflict(other_actor, include_actor=True):
        raise AssertionError(f"{variant_id}: opposite при другой роли не должен склеиваться")
    if not mock_plan_scenario_conflict(other_actor, include_actor=False):
        raise AssertionError(f"{variant_id}: glued mock без actor должен увидеть конфликт")


def path_reflects_slug(rel: str, slug: str) -> bool:
    parts = Path(rel).parts
    slug_norm = slug.replace("\\", "/").strip("/")
    if slug_norm in rel.replace("\\", "/"):
        return True
    tail = slug_norm.split("/")[-1]
    return any(part == tail for part in parts)


def assert_bytes_unchanged(
    stand: W02Stand,
    before: dict[str, bytes],
    *,
    variant_id: str,
) -> None:
    for rel, old in before.items():
        current = stand.read_bytes(rel)
        if current != old:
            raise AssertionError(f"{variant_id}: байты {rel!r} изменились")


class W02Stand:
    """Изолированный Git-корень; CLI — из исходного репозитория."""

    def __init__(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.last_proc: subprocess.CompletedProcess[str] | None = None
        self._req_counter = 0
        self._init_git()

    def close(self) -> None:
        self._tmp.cleanup()

    def __enter__(self) -> W02Stand:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def _init_git(self) -> None:
        env = {
            **os.environ,
            "GIT_AUTHOR_NAME": "w02",
            "GIT_AUTHOR_EMAIL": "w02@test",
            "GIT_COMMITTER_NAME": "w02",
            "GIT_COMMITTER_EMAIL": "w02@test",
        }
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True, capture_output=True)
        subprocess.run(["git", "config", "user.email", "w02@test"], cwd=self.root, check=True)
        subprocess.run(["git", "config", "user.name", "w02"], cwd=self.root, check=True)
        (self.root / ".cursor").mkdir(parents=True, exist_ok=True)
        (self.root / "README.md").write_text("w02 stand\n", encoding="utf-8")
        self.write_stand_workflow_json()
        subprocess.run(["git", "add", "."], cwd=self.root, check=True, capture_output=True)
        subprocess.run(
            ["git", "commit", "-qm", "init"],
            cwd=self.root,
            check=True,
            capture_output=True,
            env=env,
        )

    def write_stand_workflow_json(self) -> None:
        self.write_text(
            ".cursor/workflow.json",
            json.dumps(_STAND_WORKFLOW, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        )

    def tree_fingerprint(self) -> frozenset[str]:
        return tree_fingerprint_w02(self.root)

    def write_bytes(self, rel: str, data: bytes) -> Path:
        path = self.root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return path

    def write_text(self, rel: str, text: str) -> Path:
        return self.write_bytes(rel, text.encode("utf-8"))

    def read_bytes(self, rel: str) -> bytes:
        return (self.root / rel).read_bytes()

    def read_text(self, rel: str) -> str:
        return self.read_bytes(rel).decode("utf-8")

    def materialize_epic_shell(self) -> str:
        epic_dir = self.root / STAND_EPIC_DIR
        epic_dir.mkdir(parents=True, exist_ok=True)
        path = f"{STAND_EPIC_DIR}/0000-stand.md"
        self.write_text(path, yaml_epic_root())
        return path

    def materialize_valid_task(
        self,
        *,
        task_dir: str = f"{STAND_EPIC_DIR}/0001-task-_-sample",
        workflow: str = "STRICT",
        status: str = "draft",
        plan: dict[str, Any] | None = None,
        include_task_tree: bool = True,
    ) -> str:
        self.materialize_epic_shell()
        if not include_task_tree:
            return f"{STAND_EPIC_DIR}/0000-stand.md"
        task_path = self.root / task_dir
        task_path.mkdir(parents=True, exist_ok=True)
        self.write_text(f"{task_dir}/0000-sample.md", yaml_task_root(workflow=workflow, status=status))
        self.write_text(f"{task_dir}/0100-tests.md", yaml_step())
        self.write_text(f"{task_dir}/0200-core.md", yaml_step().replace("TESTS", "Core"))
        (task_path / "tests").mkdir(exist_ok=True)
        self.write_text(f"{task_dir}/tests/W90-01.md", "# W90-01\n")
        self.write_text(f"{task_dir}/tests/W90-01-push-true.md", "# W90-01 push=true counter\n")
        self.write_text(f"{task_dir}/tests/W90-02.md", "# W90-02\n")
        self.write_text(f"{task_dir}/tests/W90-02-contradict.md", "# W90-02 contradict\n")
        self.write_text(f"{task_dir}/tests/W90-02-actor-same.md", "# W90-02 actor-same opposite\n")
        self.write_text(f"{task_dir}/tests/W90-02-actor-other.md", "# W90-02 actor-other opposite\n")
        plan_body = plan if plan is not None else minimal_plan()
        self.write_text(
            f"{task_dir}/plan.json",
            json.dumps(plan_body, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        )
        self.write_text(
            f"{task_dir}/.cursor/requirements-stand.json",
            json.dumps(load_fixture("requirements-stand.json"), ensure_ascii=False, indent=2) + "\n",
        )
        return f"{task_dir}/0000-sample.md"

    def _next_request_id(self, prefix: str) -> str:
        self._req_counter += 1
        return f"{prefix}-{self._req_counter}"

    def run_op(
        self,
        op: str,
        payload: dict[str, Any],
        *,
        actor: str = "author",
        epic: str | None = None,
        task: str | None = None,
        step: str | None = None,
        request_id: str | None = None,
        expected_seq: int | None = 0,
    ) -> dict[str, Any]:
        if not WORKFLOW_PY.is_file():
            self.last_proc = None
            return {
                "schema": 1,
                "status": "ERROR",
                "reason": "workflow_entry_missing",
                "data": {"path": str(WORKFLOW_PY)},
                "next": [],
            }
        request: dict[str, Any] = {
            "schema": 1,
            "epic": epic,
            "actor": actor,
            "requestId": request_id or self._next_request_id(f"w02-{op}"),
            "expectedSeq": expected_seq,
            "payload": payload,
        }
        if task is not None:
            request["task"] = task
        if step is not None:
            request["step"] = step
        req_path = self.root / REQUEST_REL
        req_path.parent.mkdir(parents=True, exist_ok=True)
        req_path.write_text(json.dumps(request, ensure_ascii=False), encoding="utf-8")
        proc = subprocess.run(
            [sys.executable, "-B", str(WORKFLOW_PY), op, "--request", REQUEST_REL],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.last_proc = proc
        parsed = parse_cli_envelope(proc.stdout)
        if parsed is not None and proc.returncode in CLI_CONTRACT_EXIT_CODES:
            return parsed
        detail = proc.stdout.strip() or proc.stderr.strip() or f"exit {proc.returncode}"
        return {
            "schema": 1,
            "status": "ERROR",
            "reason": "workflow_cli_failed",
            "data": {"detail": detail, "code": proc.returncode},
            "next": [],
        }

    def create(
        self,
        *,
        kind: str,
        slug: str,
        parent: str | None,
        template: str | None = None,
        fields: dict[str, Any] | None = None,
        request_id: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "author": "author",
            "kind": kind,
            "slug": slug,
            "parent": parent,
            "template": template or kind,
            "fields": fields or {},
        }
        return self.run_op("create", payload, actor="author", epic=None, request_id=request_id)

    def validate(self, *, path: str, actor: str = "author", request_id: str | None = None) -> dict[str, Any]:
        payload = {"path": path}
        if actor == "author":
            payload["author"] = actor
        else:
            payload["author"] = actor
        return self.run_op("validate", payload, actor=actor, request_id=request_id)


def assert_cli_available(response: dict[str, Any], *, variant_id: str, op: str) -> None:
    reason = response.get("reason")
    if reason == "unknown_command":
        raise AssertionError(f"{variant_id}: операция {op!r} CLI ещё не реализована: {response!r}")
    if reason in ("workflow_entry_missing", "workflow_cli_failed"):
        raise AssertionError(f"{variant_id}: сбой входа workflow.py: {response!r}")


def verify_created_structure(
    stand: W02Stand,
    *,
    kind: str,
    slug: str,
    parent: str | None,
    paths: list[str],
    fields: dict[str, Any] | None,
    variant_id: str,
) -> None:
    expected_type = KIND_TO_YAML_TYPE[kind]
    slug_matched = False
    for rel in paths:
        full = stand.root / rel
        if not full.is_file():
            raise AssertionError(f"{variant_id}: после create нет файла {rel!r}")
        if path_reflects_slug(rel, slug):
            slug_matched = True
        if rel.endswith(".md"):
            meta = parse_yaml_front_matter(stand.read_text(rel))
            if meta.get("type") != expected_type:
                raise AssertionError(
                    f"{variant_id}: type {meta.get('type')!r} != {expected_type!r} в {rel!r}"
                )
            for key in ("status", "priority", "created", "updated", "module"):
                if key not in meta:
                    raise AssertionError(f"{variant_id}: нет {key} в {rel!r}")
            if kind == "task":
                wf = (fields or {}).get("workflow", "STRICT")
                if meta.get("workflow") != wf:
                    raise AssertionError(f"{variant_id}: workflow {meta.get('workflow')!r} != {wf!r}")
                plan_rel = str(Path(rel).parent / "plan.json")
                if not (stand.root / plan_rel).is_file():
                    raise AssertionError(f"{variant_id}: у задачи нет plan.json")
            if parent and "parent" in meta:
                if not meta["parent"].endswith(Path(parent).name):
                    raise AssertionError(
                        f"{variant_id}: parent {meta['parent']!r} не указывает на {parent!r}"
                    )
        if kind == "task" and rel.endswith("0000-sample.md"):
            body = stand.read_text(rel)
            for token in ("./0100-tests.md", "./0200-core.md"):
                if token not in body:
                    raise AssertionError(f"{variant_id}: в карте нет ссылки {token}")
    if not slug_matched:
        raise AssertionError(
            f"{variant_id}: ни один из data.paths {paths!r} не отражает slug {slug!r}"
        )


def assert_create_ok(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W02Stand,
    kind: str | None = None,
    slug: str | None = None,
    parent: str | None = None,
    fields: dict[str, Any] | None = None,
) -> dict[str, Any]:
    assert_cli_available(response, variant_id=variant_id, op="create")
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: ожидался OK create: {response!r}")
    data = response.get("data") or {}
    paths = data.get("paths")
    if not isinstance(paths, list) or not paths:
        raise AssertionError(f"{variant_id}: create без data.paths: {data!r}")
    if kind is not None and slug is not None:
        verify_created_structure(
            stand,
            kind=kind,
            slug=slug,
            parent=parent,
            paths=paths,
            fields=fields,
            variant_id=variant_id,
        )
    return data


def assert_create_reject(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W02Stand,
    expected_status: str = "INVALID",
    tree_before: frozenset[str] | None = None,
    bytes_before: dict[str, bytes] | None = None,
) -> None:
    assert_cli_available(response, variant_id=variant_id, op="create")
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != expected_status:
        raise AssertionError(f"{variant_id}: ожидался {expected_status}: {response!r}")
    if tree_before is not None:
        assert_trees_equal(tree_before, stand.tree_fingerprint())
    if bytes_before is not None:
        assert_bytes_unchanged(stand, bytes_before, variant_id=variant_id)


def assert_create_replay(
    first: dict[str, Any],
    replay: dict[str, Any],
    *,
    variant_id: str,
    stand: W02Stand,
    bytes_before: dict[str, bytes],
) -> None:
    assert_cli_available(replay, variant_id=variant_id, op="create")
    assert_create_ok(replay, variant_id=f"{variant_id}-replay", stand=stand)
    if replay.get("data", {}).get("replay") is not True:
        raise AssertionError(f"{variant_id}: ожидался replay=true: {replay!r}")
    for key in ("status", "reason", "action"):
        if replay.get(key) != first.get(key):
            raise AssertionError(f"{variant_id}: поле {key} replay != first")
    assert_bytes_unchanged(stand, bytes_before, variant_id=variant_id)


def assert_validate_ok(response: dict[str, Any], *, variant_id: str, stand: W02Stand) -> None:
    assert_cli_available(response, variant_id=variant_id, op="validate")
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != "OK":
        raise AssertionError(f"{variant_id}: ожидался OK validate: {response!r}")
    data = response.get("data") or {}
    violations = data.get("violations")
    if violations not in (None, []):
        raise AssertionError(f"{variant_id}: валидная задача не должна иметь violations: {data!r}")


def assert_validate_invalid(
    response: dict[str, Any],
    *,
    variant_id: str,
    stand: W02Stand,
    expected_ids: set[str] | frozenset[str],
    tree_before: frozenset[str] | None = None,
    bytes_before: dict[str, bytes] | None = None,
) -> None:
    assert_cli_available(response, variant_id=variant_id, op="validate")
    assert_response_envelope(response)
    if stand.last_proc is not None:
        assert_exit_matches_status(response, stand.last_proc.returncode)
    if response.get("status") != "INVALID":
        raise AssertionError(f"{variant_id}: ожидался INVALID validate: {response!r}")
    data = response.get("data") or {}
    raw = data.get("violations") or data.get("reasons") or []
    found: set[str] = set()
    for item in raw:
        if isinstance(item, dict) and isinstance(item.get("id"), str):
            found.add(item["id"])
        elif isinstance(item, str):
            found.add(item)
    missing = set(expected_ids) - found
    if missing:
        raise AssertionError(f"{variant_id}: не найдены violation id {sorted(missing)} в {data!r}")
    if tree_before is not None:
        assert_trees_equal(tree_before, stand.tree_fingerprint())
    if bytes_before is not None:
        assert_bytes_unchanged(stand, bytes_before, variant_id=variant_id)


def assert_validate_denied(response: dict[str, Any], *, variant_id: str, stand: W02Stand) -> None:
    assert_cli_available(response, variant_id=variant_id, op="validate")
    if stand.last_proc is not None:
        assert_reject_envelope(response, expected_status="DENIED", exit_code=3)
    data = response.get("data") or {}
    if data.get("violations"):
        raise AssertionError(f"{variant_id}: DENIED не должен перечислять violations постановки: {data!r}")


def assert_admission_result(
    result: dict[str, Any],
    *,
    variant_id: str,
    allowed: bool,
    status_after: str | None = None,
) -> None:
    if result.get("allowed") is not allowed:
        raise AssertionError(f"{variant_id}: allowed={allowed!r} ожидался, получено {result!r}")
    if status_after is not None and result.get("status") != status_after:
        raise AssertionError(f"{variant_id}: status {status_after!r} ожидался, {result!r}")
    if allowed and result.get("violations"):
        raise AssertionError(f"{variant_id}: при допуске не должно быть violations: {result!r}")


def mutate_plan_duplicate_case_id(plan: dict[str, Any]) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    cases = mutated.get("cases") or []
    if len(cases) < 2:
        raise AssertionError("plan need >=2 cases for duplicate mutation")
    cases[1]["id"] = cases[0]["id"]
    return mutated


def mutate_plan_uncovered_criterion(plan: dict[str, Any]) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    mutated["criteria"].append(
        {"id": "AC-orphan", "requirement": "no case", "checks": ["P(02)"]}
    )
    return mutated


def mutate_plan_dependency_cycle(plan: dict[str, Any]) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    mutated["dependencies"] = [
        {"from": "0100-tests.md", "to": "0200-core.md"},
        {"from": "0200-core.md", "to": "0100-tests.md"},
    ]
    return mutated


def mutate_plan_missing_timeout(plan: dict[str, Any]) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    for sel in mutated.get("selections") or []:
        sel.pop("timeout", None)
    return mutated


def mutate_plan_drop_r2_with_case_and_selection(plan: dict[str, Any]) -> dict[str, Any]:
    mutated = mutate_plan_missing_requirement_rule(plan, "R2")
    mutated["cases"] = [c for c in mutated.get("cases") or [] if c.get("id") != "W90-02"]
    mutated["selections"] = [
        s for s in mutated.get("selections") or [] if not s.get("id", "").endswith("W90-02")
    ]
    return mutated


def mutate_plan_missing_requirement_rule(plan: dict[str, Any], rule_id: str) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    mutated["requirements"] = [r for r in mutated.get("requirements") or [] if r.get("id") != rule_id]
    return mutated


def mutate_plan_drop_negative_probe(plan: dict[str, Any], rule_id: str) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    for rule in mutated.get("requirements") or []:
        if rule.get("id") == rule_id:
            rule["probes"] = [p for p in rule.get("probes") or [] if p.get("kind") != "negative"]
    return mutated


def mutate_plan_drop_positive_probe(plan: dict[str, Any], rule_id: str) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    for rule in mutated.get("requirements") or []:
        if rule.get("id") == rule_id:
            rule["probes"] = [p for p in rule.get("probes") or [] if p.get("kind") != "positive"]
    return mutated


def mutate_plan_drop_selection_for_case(plan: dict[str, Any], case_id: str) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    mutated["selections"] = [
        s
        for s in mutated.get("selections") or []
        if not any(c.get("id") == case_id for c in s.get("cases") or [])
    ]
    for step in mutated.get("steps") or []:
        step["selections"] = [
            sid
            for sid in step.get("selections") or []
            if sid in {s.get("id") for s in mutated.get("selections") or []}
        ]
    return mutated


def mutate_plan_opposite_expectation(plan: dict[str, Any], rule_id: str) -> dict[str, Any]:
    mutated = copy.deepcopy(plan)
    for rule in mutated.get("requirements") or []:
        if rule.get("id") == rule_id:
            for probe in rule.get("probes") or []:
                if probe.get("kind") == "positive" and probe.get("scenarioKey") == "policy-parallel":
                    probe["expected"] = 2
    return mutated


def apply_w02_02_a_markdown(task_dir: str, stand: W02Stand) -> None:
    text = stand.read_text(f"{task_dir}/0000-sample.md")
    lines = [ln for ln in text.splitlines() if "./0200-core.md" not in ln]
    stand.write_text(f"{task_dir}/0000-sample.md", "\n".join(lines) + "\n")


def apply_w02_02_b(task_dir: str, stand: W02Stand) -> None:
    text = stand.read_text(f"{task_dir}/0000-sample.md")
    stand.write_text(f"{task_dir}/0000-sample.md", text.replace("./0200-core.md", "./9999-missing.md"))


def apply_w02_02_c(task_dir: str, stand: W02Stand) -> None:
    path = stand.root / task_dir / "0200-core.md"
    if path.is_file():
        path.unlink()


def apply_w02_02_x(task_dir: str, stand: W02Stand) -> None:
    map_text = stand.read_text(f"{task_dir}/0000-sample.md")
    stand.write_text(
        f"{task_dir}/0000-sample.md",
        map_text.replace("./0100-tests.md", "./9999-missing-step.md"),
    )
    plan = json.loads(stand.read_text(f"{task_dir}/plan.json"))
    plan = copy.deepcopy(plan)
    plan["contracts"] = ["../../../docs/v2/stage-10-contract.md#ZZZ-nonexistent-anchor"]
    plan["writeScope"] = [".cursor/outside-root/"]
    stand.write_text(f"{task_dir}/plan.json", json.dumps(plan, ensure_ascii=False, indent=2) + "\n")


def mock_create_ok(*, paths: list[str]) -> dict[str, Any]:
    return {
        "schema": 1,
        "seq": 0,
        "status": "OK",
        "action": "NONE",
        "reason": "created",
        "data": {"paths": paths, "replay": False},
        "next": [],
    }


def mock_validate_ok() -> dict[str, Any]:
    return {
        "schema": 1,
        "seq": 0,
        "status": "OK",
        "action": "NONE",
        "reason": "valid",
        "data": {"violations": []},
        "next": ["approve"],
    }


def mock_validate_invalid(*, violation_ids: list[str]) -> dict[str, Any]:
    return {
        "schema": 1,
        "seq": 0,
        "status": "INVALID",
        "action": "NONE",
        "reason": "validation_failed",
        "data": {"violations": [{"id": vid} for vid in violation_ids]},
        "next": [],
    }


def ensure_scripts_on_path() -> None:
    scripts = str(SCRIPTS_DIR)
    if scripts not in sys.path:
        sys.path.insert(0, scripts)