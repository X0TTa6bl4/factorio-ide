"""Валидация постановки задачи (WF-02)."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from .json_strict import JsonStrictError, load_strict_object_bytes
from .paths import resolve_inside_root

_LINK_RE = re.compile(r"\]\((\./[^)]+)\)")
_HEADING_ID_RE = re.compile(r"^#{1,6}\s+.+\{#([^}]+)\}\s*$", re.MULTILINE)

# Эталон WF-02 stand (requirements-stand.json); не читать копию из каталога задачи.
WF02_STAND_ETALON_RULES: tuple[dict[str, Any], ...] = (
    {
        "id": "R1",
        "source": ".cursor/workflow.json policy.push",
        "scenarioKey": "policy-push",
        "kind": "negative",
        "expected": False,
        "criterionId": "AC-03",
    },
    {
        "id": "R2",
        "source": ".cursor/workflow.json policy.parallelTasks",
        "scenarioKey": "policy-parallel",
        "kind": "positive",
        "expected": 1,
        "criterionId": "AC-03",
    },
)


def _viol(vid: str, **extra: Any) -> dict[str, Any]:
    item: dict[str, Any] = {"id": vid}
    item.update(extra)
    return item


def _load_plan(root: Path, task_md: Path) -> dict[str, Any] | None:
    plan_path = task_md.parent / "plan.json"
    if not plan_path.is_file():
        return None
    try:
        return load_strict_object_bytes(plan_path.read_bytes())
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None


def _load_workflow(root: Path) -> dict[str, Any] | None:
    wf_path = resolve_inside_root(root, ".cursor/workflow.json")
    if wf_path is None or not wf_path.is_file():
        return None
    try:
        return load_strict_object_bytes(wf_path.read_bytes())
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None


def _resolve_doc(root: Path, task_dir: Path, ref: str) -> Path | None:
    ref_clean = ref.split("#", 1)[0]
    if not ref_clean:
        return None
    if ref_clean.startswith("/"):
        return None
    candidate = (task_dir / ref_clean).resolve()
    root_abs = root.resolve()
    try:
        candidate.relative_to(root_abs)
    except ValueError:
        return None
    if not candidate.is_file():
        return None
    return candidate


def _anchor_exists(file_path: Path, anchor: str) -> bool:
    text = file_path.read_text(encoding="utf-8")
    if f"{{#{anchor}}}" in text:
        return True
    slug = anchor.lower()
    for line in text.splitlines():
        if not line.startswith("#"):
            continue
        body = line.lstrip("#").strip()
        implicit = re.sub(r"[^\w\s-]", "", body.lower())
        implicit = re.sub(r"\s+", "-", implicit.strip())
        if implicit == slug:
            return True
    return False


def _map_entries(map_text: str) -> set[str]:
    found: set[str] = set()
    for match in _LINK_RE.finditer(map_text):
        href = match.group(1)
        if href.startswith("./"):
            found.add(href[2:])
    for line in map_text.splitlines():
        if "./" in line:
            for part in re.findall(r"\./([\w./-]+\.md)", line):
                found.add(part)
    return found


def _scenario_value(workflow: dict[str, Any], scenario_key: str) -> Any | None:
    policy = workflow.get("policy") or {}
    if scenario_key == "policy-push":
        return policy.get("push")
    if scenario_key == "policy-parallel":
        return policy.get("parallelTasks")
    return None


def _probe_applies(probe: dict[str, Any], validating_actor: str) -> bool:
    explicit = probe.get("actor")
    if explicit is None:
        return True
    return str(explicit) == validating_actor


def _load_stand_etalon_rules(
    root: Path,
    task_dir: Path,
    requirements_path: str | None,
) -> list[dict[str, Any]]:
    task_resolved = task_dir.resolve()
    if requirements_path:
        resolved = resolve_inside_root(root, requirements_path)
        if resolved is not None and resolved.is_file():
            try:
                inside_task = False
                try:
                    resolved.resolve().relative_to(task_resolved)
                    inside_task = True
                except ValueError:
                    inside_task = False
                if not inside_task:
                    stand = load_strict_object_bytes(resolved.read_bytes())
                    rules = stand.get("rules") if isinstance(stand, dict) else None
                    if isinstance(rules, list):
                        return [r for r in rules if isinstance(r, dict)]
            except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
                pass
    return [dict(r) for r in WF02_STAND_ETALON_RULES]


def _check_requirements(
    plan: dict[str, Any],
    workflow: dict[str, Any] | None,
    root: Path,
    task_dir: Path,
    *,
    actor: str,
    requirements_path: str | None,
) -> list[dict[str, Any]]:
    violations: list[dict[str, Any]] = []
    if workflow is None:
        return violations
    requirements = plan.get("requirements") or []
    rules_by_id = {str(r.get("id")): r for r in requirements if isinstance(r, dict) and r.get("id")}

    for rule in _load_stand_etalon_rules(root, task_dir, requirements_path):
        rid = str(rule.get("id", ""))
        if rid and rid not in rules_by_id:
            violations.append(_viol("REQ-R2" if rid == "R2" else f"REQ-{rid}"))

    selections = {str(s.get("id")): s for s in plan.get("selections") or [] if isinstance(s, dict)}
    step_selections: set[str] = set()
    for step in plan.get("steps") or []:
        if isinstance(step, dict):
            for sid in step.get("selections") or []:
                step_selections.add(str(sid))

    def selection_covers(case_id: str, variant: str) -> bool:
        for sel_id in step_selections:
            sel = selections.get(sel_id)
            if not sel:
                continue
            for item in sel.get("cases") or []:
                if isinstance(item, dict) and item.get("id") == case_id and item.get("variant") == variant:
                    return True
        return False

    seen_expected: dict[tuple[str, ...], Any] = {}

    for rule in requirements:
        if not isinstance(rule, dict):
            continue
        rule_id = str(rule.get("id", ""))
        probes = [p for p in rule.get("probes") or [] if isinstance(p, dict)]
        has_pos = any(p.get("kind") == "positive" for p in probes)
        has_neg = any(p.get("kind") == "negative" for p in probes)
        if not has_neg:
            violations.append(_viol(f"REQ-{rule_id}-NEG"))
        if not has_pos:
            violations.append(_viol(f"REQ-{rule_id}-POS"))

        sel_ok = True
        for probe in probes:
            case_id = str(probe.get("caseId", ""))
            variant = str(probe.get("variant", ""))
            if not selection_covers(case_id, variant):
                sel_ok = False
                break
        if not sel_ok:
            violations.append(_viol(f"REQ-{rule_id}-SEL"))

        for probe in probes:
            if not _probe_applies(probe, actor):
                continue
            scenario_key = str(probe.get("scenarioKey", ""))
            kind = str(probe.get("kind", ""))
            variant = str(probe.get("variant", "base"))
            role_key = str(probe.get("actor") or actor)
            identity: tuple[str, ...] = (rule_id, scenario_key, kind, role_key)
            expected = probe.get("expected")
            actual = _scenario_value(workflow, scenario_key)
            if variant == "base" and kind == "positive":
                if actual is not None and expected is not None and expected != actual:
                    violations.append(_viol("REQ-R2" if rule_id == "R2" else f"REQ-{rule_id}"))
            if identity in seen_expected and seen_expected[identity] != expected:
                violations.append(_viol("REQ-R2" if rule_id == "R2" else f"REQ-{rule_id}"))
            seen_expected[identity] = expected

    return violations


def _dedupe_violations(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: set[str] = set()
    out: list[dict[str, Any]] = []
    for item in items:
        vid = str(item.get("id", ""))
        if vid in seen:
            continue
        seen.add(vid)
        out.append(item)
    return out


def validate_task_at(
    root: Path,
    task_path_rel: str,
    *,
    actor: str = "author",
    requirements_path: str | None = None,
) -> list[dict[str, Any]]:
    resolved = resolve_inside_root(root, task_path_rel)
    if resolved is None or not resolved.is_file():
        return [_viol("PATH-TASK", path=task_path_rel)]
    task_md = resolved
    task_dir = task_md.parent
    violations: list[dict[str, Any]] = []

    plan = _load_plan(root, task_md)
    if plan is None:
        violations.append(_viol("PLAN-MISSING"))
        return violations

    map_text = task_md.read_text(encoding="utf-8")
    map_refs = _map_entries(map_text)

    for step in plan.get("steps") or []:
        if not isinstance(step, dict):
            continue
        file_name = step.get("file")
        if not isinstance(file_name, str):
            continue
        if file_name not in map_refs:
            violations.append(_viol("MAP-STEP", file=file_name))

    for step in plan.get("steps") or []:
        if not isinstance(step, dict):
            continue
        file_name = step.get("file")
        if not isinstance(file_name, str):
            continue
        step_path = task_dir / file_name
        if not step_path.is_file():
            violations.append(_viol("FILE-STEP", file=file_name))

    for match in _LINK_RE.finditer(map_text):
        href = match.group(1)
        if not href.startswith("./"):
            continue
        target = href[2:]
        if not (task_dir / target).is_file():
            violations.append(_viol("LINK-MD", path=target))

    for contract in plan.get("contracts") or []:
        if not isinstance(contract, str):
            continue
        anchor = None
        ref = contract
        if "#" in contract:
            ref, anchor = contract.split("#", 1)
        doc = _resolve_doc(root, task_dir, ref)
        if anchor:
            if doc is None or not _anchor_exists(doc, anchor):
                violations.append(_viol("CONTRACT-ANCHOR", contract=contract))

    task_resolved = task_dir.resolve()
    for scope in plan.get("writeScope") or []:
        if not isinstance(scope, str):
            continue
        scope_resolved = resolve_inside_root(root, scope.rstrip("/"))
        if scope_resolved is None:
            violations.append(_viol("WRITE-SCOPE", path=scope))
            continue
        try:
            scope_resolved.resolve().relative_to(task_resolved)
        except ValueError:
            violations.append(_viol("WRITE-SCOPE", path=scope))

    case_ids: list[str] = []
    for case in plan.get("cases") or []:
        if isinstance(case, dict) and isinstance(case.get("id"), str):
            case_ids.append(case["id"])
    if len(case_ids) != len(set(case_ids)):
        violations.append(_viol("DUP-CASE"))

    covered: set[str] = set()
    for case in plan.get("cases") or []:
        if isinstance(case, dict):
            for cid in case.get("criterionIds") or []:
                covered.add(str(cid))
    for crit in plan.get("criteria") or []:
        if isinstance(crit, dict):
            cid = crit.get("id")
            if isinstance(cid, str) and cid not in covered:
                violations.append(_viol("CRIT-UNCOVERED", criterion=cid))

    graph: dict[str, list[str]] = {}
    for step in plan.get("steps") or []:
        if isinstance(step, dict) and isinstance(step.get("file"), str):
            graph[step["file"]] = [str(x) for x in step.get("after") or []]
    for edge in plan.get("dependencies") or []:
        if isinstance(edge, dict):
            fr = edge.get("from")
            to = edge.get("to")
            if isinstance(fr, str) and isinstance(to, str):
                graph.setdefault(fr, []).append(to)

    visiting: set[str] = set()
    visited: set[str] = set()
    cycle = False

    def dfs(node: str) -> None:
        nonlocal cycle
        if cycle:
            return
        if node in visiting:
            cycle = True
            return
        if node in visited:
            return
        visiting.add(node)
        for nxt in graph.get(node, []):
            dfs(nxt)
        visiting.remove(node)
        visited.add(node)

    for node in list(graph):
        dfs(node)
    if cycle:
        violations.append(_viol("DEP-CYCLE"))

    for sel in plan.get("selections") or []:
        if isinstance(sel, dict) and "timeout" not in sel:
            violations.append(_viol("TIMEOUT-MISSING", selection=sel.get("id")))

    workflow = _load_workflow(root)
    violations.extend(
        _check_requirements(
            plan,
            workflow,
            root,
            task_dir,
            actor=actor,
            requirements_path=requirements_path,
        )
    )

    return _dedupe_violations(violations)