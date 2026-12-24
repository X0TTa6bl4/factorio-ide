"""Шаблоны create (WF-02) — пакет CLI."""

from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path
from typing import Any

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

_SLUG_EPIC = re.compile(r"^\d{4}-epic-_-[^/\\]+$")
_SLUG_STEP = re.compile(r"^\d{4}-[^/\\]+$")
_SLUG_TESTS = re.compile(r"^tests/[^/\\][^/\\]*$")


def validate_slug(kind: str, slug: str) -> str | None:
    if not slug or slug.startswith("/") or slug.startswith("\\"):
        return "slug_path"
    if ".." in Path(slug).parts:
        return "slug_traversal"
    if kind == "epic":
        if not _SLUG_EPIC.match(slug):
            return "slug_format"
    elif kind == "task":
        if not (
            re.match(r"^\d+-task-_-", slug)
            or re.match(r"^\d+-kind-_-task$", slug)
        ):
            return "slug_format"
    elif kind == "bug":
        if not (
            re.match(r"^\d+-bug-_-", slug)
            or re.match(r"^\d+-kind-_-bug$", slug)
        ):
            return "slug_format"
    elif kind in ("step", "fix-up"):
        if ".." in Path(slug).parts or "/" in slug or "\\" in slug:
            return "slug_traversal"
        if not slug.strip():
            return "slug_format"
    elif kind in ("tests-step", "test-case", "test-matrix"):
        norm = slug.replace("\\", "/")
        if ".." in Path(norm).parts:
            return "slug_traversal"
        if not norm.strip():
            return "slug_format"
    else:
        return "kind_unknown"
    return None


def _today() -> str:
    return date.today().isoformat()


def _root_stem_from_dir_slug(slug: str) -> str:
    """0001-task-_-sample → sample; 9001-epic-_-workflow-stand → stand."""
    if "-_- " in slug:
        pass
    if "-_-" in slug:
        tail = slug.split("-_-", 1)[1]
        if "-" in tail:
            return tail.rsplit("-", 1)[-1]
        return tail
    return slug


def yaml_front(
    *,
    yaml_type: str,
    status: str,
    module: str,
    workflow: str | None = None,
    parent: str | None = None,
    predecessor: str | None = None,
) -> str:
    lines = [
        "---",
        f"type: {yaml_type}",
        f"status: {status}",
        "priority: high",
        f"created: {_today()}",
        f"updated: {_today()}",
        f"module: {module}",
    ]
    if workflow is not None:
        lines.append(f"workflow: {workflow}")
    if parent is not None:
        lines.append(f"parent: {parent}")
    if predecessor is not None:
        lines.append(f"predecessor: {predecessor}")
    lines.append("---\n")
    return "\n".join(lines)


def _minimal_plan(*, task_dir_rel: str, workflow: str) -> dict[str, Any]:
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
    requirements = [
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
    steps: list[dict[str, Any]]
    if workflow == "STRICT":
        steps = [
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
        ]
    elif workflow == "STANDARD":
        steps = [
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
        ]
    else:
        steps = [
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
        ]
    return {
        "schema": 1,
        "dependencies": [],
        "contracts": ["../../../docs/v2/stage-10-contract.md"],
        "steps": steps,
        "criteria": criteria,
        "cases": cases,
        "selections": selections,
        "writeScope": [f"{task_dir_rel.rstrip('/')}/"],
        "requirements": requirements,
    }


def epic_files(*, slug: str, module: str = "workflow-stand") -> list[tuple[str, str]]:
    task_dir = f".cursor/tasks/{slug}"
    stem = _root_stem_from_dir_slug(slug)
    root_rel = f"{task_dir}/0000-{stem}.md"
    parent_title = stem.replace("-", " ").title()
    body = (
        yaml_front(yaml_type="epic", status="draft", module=module)
        + f"# Stand epic\n\n"
        + f"- [ ] [0001. Sample](./0001-task-_-sample/0000-sample.md)\n"
    )
    return [(root_rel, body)]


def task_files(
    *,
    slug: str,
    parent_rel: str,
    workflow: str = "STRICT",
    module: str = "workflow-stand",
) -> list[tuple[str, str]]:
    epic_dir = str(Path(parent_rel).parent)
    task_dir = f"{epic_dir}/{slug}"
    stem = _root_stem_from_dir_slug(slug)
    root_rel = f"{task_dir}/0000-{stem}.md"
    parent_link = f"../{Path(parent_rel).name}"

    if workflow == "STRICT":
        map_lines = [
            f"- [ ] [0100. Tests](./0100-tests.md)",
            f"- [ ] [0200. Core](./0200-core.md)",
        ]
        step_files = [
            (f"{task_dir}/0100-tests.md", _step_stub(parent_rel=root_rel, title="TESTS step")),
            (f"{task_dir}/0200-core.md", _step_stub(parent_rel=root_rel, title="Core step")),
        ]
    elif workflow == "STANDARD":
        map_lines = [
            f"- [ ] [0100. Tests](./0100-tests.md)",
            f"- [ ] [0200. Core](./0200-core.md)",
        ]
        step_files = [
            (f"{task_dir}/0100-tests.md", _step_stub(parent_rel=root_rel, title="TESTS step")),
            (f"{task_dir}/0200-core.md", _step_stub(parent_rel=root_rel, title="Core step")),
        ]
    else:
        map_lines = [
            f"- [ ] [0100. Tests](./0100-tests.md)",
            f"- [ ] [0200. Core](./0200-core.md)",
        ]
        step_files = [
            (f"{task_dir}/0100-tests.md", _step_stub(parent_rel=root_rel, title="TESTS step")),
            (f"{task_dir}/0200-core.md", _step_stub(parent_rel=root_rel, title="Core step")),
        ]

    root_body = (
        yaml_front(
            yaml_type="task",
            status="draft",
            module=module,
            workflow=workflow,
            parent=parent_link,
        )
        + f"# Task {workflow}\n\n"
        + "\n".join(map_lines)
        + "\n"
    )
    plan_body = json.dumps(
        _minimal_plan(task_dir_rel=task_dir, workflow=workflow),
        ensure_ascii=False,
        indent=2,
        sort_keys=True,
    ) + "\n"
    out: list[tuple[str, str]] = [
        (root_rel, root_body),
        (f"{task_dir}/plan.json", plan_body),
        *step_files,
        (f"{task_dir}/tests/W90-01.md", "# W90-01\n"),
        (f"{task_dir}/tests/W90-02.md", "# W90-02\n"),
    ]
    return out


def _step_stub(*, parent_rel: str, title: str) -> str:
    return (
        yaml_front(
            yaml_type="subtask",
            status="planned",
            module="workflow-stand",
            workflow="STRICT",
            parent=f"./{Path(parent_rel).name}",
        )
        + f"# {title}\n"
    )


def bug_files(*, slug: str, parent_rel: str, module: str = "workflow-stand") -> list[tuple[str, str]]:
    task_parent = str(Path(parent_rel).parent)
    task_dir_full = f"{task_parent}/{slug}"
    stem = _root_stem_from_dir_slug(slug)
    root_rel = f"{task_dir_full}/0000-{stem}.md"
    parent_link = f"./{Path(parent_rel).name}"
    body = (
        yaml_front(
            yaml_type="bug",
            status="draft",
            module=module,
            workflow="STRICT",
            parent=parent_link,
        )
        + f"# Bug {stem}\n"
    )
    plan_body = json.dumps(
        _minimal_plan(task_dir_rel=task_dir_full, workflow="STRICT"),
        ensure_ascii=False,
        indent=2,
        sort_keys=True,
    ) + "\n"
    return [
        (root_rel, body),
        (f"{task_dir_full}/plan.json", plan_body),
    ]


def step_files(*, slug: str, parent_rel: str) -> list[tuple[str, str]]:
    task_dir = str(Path(parent_rel).parent)
    rel = f"{task_dir}/{slug}.md"
    parent_link = f"./{Path(parent_rel).name}"
    body = (
        yaml_front(
            yaml_type="subtask",
            status="planned",
            module="workflow-stand",
            workflow="STRICT",
            parent=parent_link,
        )
        + f"# Step {slug}\n"
    )
    return [(rel, body)]


def fixup_files(*, slug: str, parent_rel: str) -> list[tuple[str, str]]:
    task_dir = str(Path(parent_rel).parent)
    rel = f"{task_dir}/{slug}.md"
    parent_link = f"./{Path(parent_rel).name}"
    body = (
        yaml_front(
            yaml_type="fix-up",
            status="draft",
            module="workflow-stand",
            parent=parent_link,
        )
        + f"# Fix-up {slug}\n"
    )
    return [(rel, body)]


def tests_step_files(*, slug: str, parent_rel: str) -> list[tuple[str, str]]:
    task_dir = str(Path(parent_rel).parent)
    rel = f"{task_dir}/{slug}"
    parent_link = f"./{Path(parent_rel).name}"
    body = (
        yaml_front(
            yaml_type="subtask",
            status="planned",
            module="workflow-stand",
            workflow="STRICT",
            parent=parent_link,
        )
        + f"# Tests step\n"
    )
    return [(rel, body)]


def test_case_files(*, slug: str, parent_rel: str) -> list[tuple[str, str]]:
    task_dir = str(Path(parent_rel).parent)
    rel = f"{task_dir}/{slug}"
    body = (
        yaml_front(yaml_type="test-case", status="planned", module="workflow-stand")
        + f"# Test case\n"
    )
    return [(rel, body)]


def test_matrix_files(*, slug: str, parent_rel: str) -> list[tuple[str, str]]:
    task_dir = str(Path(parent_rel).parent)
    rel = f"{task_dir}/{slug}"
    body = (
        yaml_front(yaml_type="test-matrix", status="planned", module="workflow-stand")
        + f"# Test matrix\n"
    )
    return [(rel, body)]


def render_create(kind: str, *, slug: str, parent_rel: str | None, fields: dict[str, Any]) -> list[tuple[str, str]]:
    workflow = str(fields.get("workflow") or "STRICT")
    module = str(fields.get("module") or "workflow-stand")
    if kind == "epic":
        return epic_files(slug=slug, module=module)
    if parent_rel is None:
        raise ValueError("parent_required")
    if kind == "task":
        return task_files(slug=slug, parent_rel=parent_rel, workflow=workflow, module=module)
    if kind == "bug":
        return bug_files(slug=slug, parent_rel=parent_rel, module=module)
    if kind == "step":
        return step_files(slug=slug, parent_rel=parent_rel)
    if kind == "fix-up":
        return fixup_files(slug=slug, parent_rel=parent_rel)
    if kind == "tests-step":
        return tests_step_files(slug=slug, parent_rel=parent_rel)
    if kind == "test-case":
        return test_case_files(slug=slug, parent_rel=parent_rel)
    if kind == "test-matrix":
        return test_matrix_files(slug=slug, parent_rel=parent_rel)
    raise ValueError("kind_unknown")