"""WF-08: архитектурный пакет, версионный допуск и блокировка зависимостей."""

from __future__ import annotations

import copy
import hashlib
import json
from pathlib import Path
from typing import Any

from .paths import resolve_inside_root
from .json_strict import load_strict_object_bytes

STATE_REL = ".cursor/workflow-v2-architecture/state.json"
PACKAGE_DIR = "media/architecture-review"
PROMPT_NAME = "senior-prompt.md"

_INFRA_RED_MARKERS = (
    "importerror",
    "modulenotfounderror",
    "no module named",
)

VERDICTS_BLOCKING = frozenset({"BLOCKED", "CHANGES_REQUIRED"})


def digest_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def is_contract_red_reason(reason: str) -> bool:
    blob = (reason or "").lower()
    return not any(marker in blob for marker in _INFRA_RED_MARKERS)


def classify_red_outcome(exc: BaseException) -> str:
    if isinstance(exc, (ImportError, ModuleNotFoundError)):
        return "infra"
    return "contract" if is_contract_red_reason(str(exc)) else "infra"


def _canonical_json(obj: Any) -> bytes:
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def implementation_revision_digest(repo_root: Path, rel_paths: list[str]) -> str:
    """Содержательный digest реализации по байтам файлов во временном дереве."""
    pairs: list[str] = []
    for rel in sorted(rel_paths):
        path = repo_root / rel
        if not path.is_file():
            raise FileNotFoundError(rel)
        pairs.append(f"{rel}:{digest_bytes(path.read_bytes())}")
    return digest_bytes("\n".join(pairs).encode("utf-8"))


def contract_revision_digest(repo_root: Path, contract_rel: str) -> str:
    path = repo_root / contract_rel
    if not path.is_file():
        raise FileNotFoundError(contract_rel)
    body = path.read_bytes()
    return digest_bytes(body)


def _task_evidence_paths(tasks: list[dict[str, Any]]) -> list[str]:
    out: list[str] = []
    for task in tasks:
        if not isinstance(task, dict):
            continue
        ev = task.get("evidencePath")
        if isinstance(ev, str) and ev:
            out.append(ev)
    return out


def validate_acceptance_package(pkg: dict[str, Any]) -> list[str]:
    """Список именованных пробелов пакета приёмки."""
    gaps: list[str] = []
    required = (
        "schema",
        "module",
        "contractVersion",
        "implementationRevision",
        "packageDigest",
        "tasks",
        "tests",
        "contracts",
        "dependencies",
        "promptPath",
    )
    for key in required:
        if key not in pkg:
            gaps.append(f"missing:{key}")
    if gaps:
        return gaps
    if pkg.get("schema") != 1:
        gaps.append("schema")
    tasks = pkg.get("tasks")
    if not isinstance(tasks, list) or not tasks:
        gaps.append("tasks_empty")
    else:
        for task in tasks:
            if not isinstance(task, dict):
                gaps.append("task_entry_invalid")
                continue
            if task.get("status") != "done":
                gaps.append(f"task_not_done:{task.get('id', '?')}")
            ev = task.get("evidencePath")
            if not ev:
                gaps.append(f"missing_evidence:{task.get('id', '?')}")
            elif task.get("evidenceMissing"):
                gaps.append(f"evidence_absent:{task.get('id', '?')}")
    tests = pkg.get("tests")
    if not isinstance(tests, list):
        gaps.append("tests_invalid")
    perf = pkg.get("performance")
    deviations = pkg.get("deviations")
    if perf is None and deviations is None and not pkg.get("performanceNA"):
        gaps.append("performance_or_deviations")
    req = pkg.get("requirementsMap")
    if isinstance(req, dict):
        for rule_id, entry in req.items():
            if not isinstance(entry, dict):
                gaps.append(f"requirement_invalid:{rule_id}")
                continue
            if entry.get("required") and not entry.get("satisfied"):
                gaps.append(f"requirement_gap:{rule_id}")
    stored = pkg.get("packageDigest")
    if isinstance(stored, str):
        shadow = dict(pkg)
        shadow.pop("packageDigest", None)
        for ephemeral in ("packagePath", "promptPath"):
            shadow.pop(ephemeral, None)
        current = digest_bytes(_canonical_json(shadow))
        if stored != current:
            gaps.append("package_digest_mismatch")
    run_id = pkg.get("acceptedRunId")
    if isinstance(run_id, str) and pkg.get("finalRunId") and run_id != pkg["finalRunId"]:
        gaps.append("run_id_substitution")
    return gaps


def package_digest(pkg: dict[str, Any]) -> str:
    shadow = dict(pkg)
    shadow.pop("packageDigest", None)
    for ephemeral in ("packagePath", "promptPath"):
        shadow.pop(ephemeral, None)
    return digest_bytes(_canonical_json(shadow))


def build_acceptance_package(runtime: dict[str, Any]) -> dict[str, Any]:
    root = Path(runtime["root"])
    module = runtime["moduleId"]
    contract_version = runtime["contractVersion"]
    impl_rev = runtime["implementationRevision"]
    revision = f"{contract_version}+{impl_rev[:12]}"
    tasks = copy.deepcopy(runtime.get("tasks") or [])
    tests = copy.deepcopy(runtime.get("tests") or [])
    pkg: dict[str, Any] = {
        "schema": 1,
        "module": module,
        "contractVersion": contract_version,
        "implementationRevision": impl_rev,
        "tasks": tasks,
        "tests": tests,
        "contracts": copy.deepcopy(runtime.get("contracts") or []),
        "dependencies": copy.deepcopy(runtime.get("dependencies") or []),
        "performance": runtime.get("performance"),
        "deviations": runtime.get("deviations"),
        "performanceNA": bool(runtime.get("performanceNA")),
        "requirementsMap": copy.deepcopy(runtime.get("requirementsMap") or {}),
        "acceptedRunId": runtime.get("acceptedRunId"),
        "finalRunId": runtime.get("finalRunId"),
    }
    for field in ("contractDigest", "inputDigest"):
        if field in runtime:
            pkg[field] = runtime[field]
    pkg["packageDigest"] = package_digest(pkg)
    out_dir = root / PACKAGE_DIR / revision
    out_dir.mkdir(parents=True, exist_ok=True)
    rel_pkg = f"{PACKAGE_DIR}/{revision}/package.json"
    pkg_path = root / rel_pkg
    pkg_path.write_text(json.dumps(pkg, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    prompt_rel = f"{PACKAGE_DIR}/{revision}/{PROMPT_NAME}"
    prompt_path = root / prompt_rel
    lines = [
        f"# Архитектурная приёмка {module}",
        "",
        f"Версия контракта: {contract_version}",
        f"Ревизия реализации: {impl_rev}",
        "",
        "Передайте пакет старшему архитектору. Автоматизация не назначает зависимого исполнителя.",
    ]
    prompt_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    pkg["packagePath"] = rel_pkg
    pkg["promptPath"] = prompt_rel
    runtime["lastPackage"] = pkg
    runtime["packageRevision"] = revision
    return pkg


def _group_digest(parts: list[tuple[str, str]]) -> str:
    if len(parts) == 1:
        return parts[0][1]
    return digest_bytes(_canonical_json(sorted(parts)))


def module_snapshot(root: Path, epic_dir: Path, module: str, members: dict[str, Path],
                    events: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute the public version from files and journal receipts, without runtime state."""
    receipts = {e["scope"]["task"]: e["result"]["intent"] for e in events
                if e["kind"] == "close_receipt"}
    contracts, inputs, impl, tasks, tests, dependencies = [], [], [], [], [], []
    for number, task in sorted(members.items()):
        receipt = receipts.get(number)
        rel = task.relative_to(root).as_posix()
        if not receipt or receipt["taskPath"] != rel or receipt["module"] != module:
            raise ValueError("module_not_complete")
        if resolve_inside_root(root, rel) != task:
            raise ValueError("architecture_path")
        contracts.append((rel, contract_revision_digest(root, rel)))
        for path in sorted(task.parent.glob("[0-9][0-9][0-9][0-9]-*.md")):
            step = path.relative_to(root).as_posix()
            if path == task:
                continue
            if resolve_inside_root(root, step) != path:
                raise ValueError("architecture_path")
            if path.name.startswith("0100-"):
                inputs.append((step, digest_bytes(path.read_bytes())))
            else:
                impl.append(step)
        plan = task.parent / "plan.json"
        if plan.is_symlink():
            raise ValueError("architecture_path")
        dependencies.extend(load_strict_object_bytes(plan.read_bytes()).get("dependencies", []))
        evidence = receipt["evidence"]
        proofs = [evidence] if not evidence.get("implementation") else [
            evidence[k] for k in ("tests", "implementation") if evidence.get(k)]
        for proof in proofs:
            path = proof.get("resultsPath") or proof.get("path")
            resolved = resolve_inside_root(root, path) if path else None
            if not resolved or not resolved.is_file() or (
                    proof.get("digest") and proof["digest"] != digest_bytes(resolved.read_bytes())):
                raise ValueError("evidence_absent")
            tests.append({"task": number, "path": path, "digest": digest_bytes(resolved.read_bytes()),
                          "runId": proof.get("runId"), "selectionId": proof.get("selectionId")})
        tasks.append({"id": number, "status": "done", "commit": receipt["commit"],
                      "evidencePath": tests[-1]["path"]})
    contract, public = _group_digest(contracts), _group_digest(inputs)
    implementation = implementation_revision_digest(root, impl)
    version = digest_bytes(_canonical_json([module, contract, public, implementation, tasks, tests]))
    return {
        "root": epic_dir, "moduleId": module, "contractDigest": contract, "inputDigest": public,
        "contractVersion": version, "implementationRevision": implementation,
        "tasks": tasks, "tests": tests, "contracts": [name for name, _ in contracts],
        "dependencies": dependencies, "performanceNA": True, "deviations": [],
        "requirementsMap": {n: {"required": True, "satisfied": True,
                                "contract": p.relative_to(root).as_posix()} for n, p in members.items()},
    }


def current_package(snapshot: dict[str, Any], events: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Require the journalled version and the same published package on disk."""
    module = snapshot["moduleId"]
    latest = next((e for e in reversed(events) if e["kind"] == "architecture_package"
                   and e["scope"]["module"] == module), None)
    if not latest or latest["result"]["contractVersion"] != snapshot["contractVersion"]:
        return None
    version = snapshot["contractVersion"] + "+" + snapshot["implementationRevision"][:12]
    rel = f"{PACKAGE_DIR}/{version}/package.json"
    path = resolve_inside_root(snapshot["root"], rel)
    if (not path or not path.is_file() or not path.with_name(PROMPT_NAME).is_file()
            or path.with_name(PROMPT_NAME).is_symlink()):
        return None
    pkg = load_strict_object_bytes(path.read_bytes())
    if package_digest(pkg) != latest["result"]["packageDigest"] or pkg.get("packageDigest") != package_digest(pkg):
        return None
    return pkg


def gate_approved(events: list[dict[str, Any]], package: dict[str, Any], root: Path) -> bool:
    for ev in reversed(events):
        if ev["kind"] == "architecture_package" and ev["scope"]["module"] == package["module"]:
            return False
        if ev["kind"] != "architecture" or ev["scope"]["module"] != package["module"]:
            continue
        result = ev["result"]
        decision = resolve_inside_root(root, result["decisionPath"])
        return bool(ev["actor"] == "senior" and result["verdict"] == "APPROVED"
                    and result["packageDigest"] == package["packageDigest"]
                    and decision and decision.is_file()
                    and digest_bytes(decision.read_bytes()) == result["decisionDigest"])
    return False


def check_document(root: Path, payload: dict[str, Any], package: dict[str, Any]) -> str:
    decision = resolve_inside_root(root, payload["decisionPath"])
    if not decision or not decision.is_file():
        raise ValueError("decision_path")
    raw = decision.read_bytes()
    doc = load_strict_object_bytes(raw)
    if (doc.get("schema") != 1 or any(doc.get(k) != payload[k] for k in ("module", "revision", "verdict"))):
        raise ValueError("decision_mismatch")
    revision = package["contractVersion"] + "+" + package["implementationRevision"][:12]
    if payload["revision"] != revision:
        raise ValueError("revision_mismatch")
    if doc.get("packageDigest") != package["packageDigest"]:
        raise ValueError("package_digest_mismatch")
    if any(doc.get(k) != package[k] for k in ("contractDigest", "inputDigest", "implementationRevision", "contractVersion")):
        raise ValueError("revision_mismatch")
    return digest_bytes(raw)


def _load_state(root: Path) -> dict[str, Any]:
    path = resolve_inside_root(root, STATE_REL)
    if path is None or not path.is_file():
        return {"schema": 1, "decisions": [], "dependentOpened": False}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"schema": 1, "decisions": [], "dependentOpened": False}
    if not isinstance(data.get("decisions"), list):
        data["decisions"] = []
    return data


def _save_state(root: Path, state: dict[str, Any]) -> None:
    path = resolve_inside_root(root, STATE_REL)
    if path is None:
        raise ValueError("state_outside_root")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(state, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")


def create_runtime(spec: dict[str, Any]) -> dict[str, Any]:
    """Независимый контекст стенда; R1/R2 вычисляются из переданных путей."""
    root = Path(spec["root"])
    impl_root = Path(spec["implementationRoot"])
    impl_paths = list(spec.get("implementationPaths") or [])
    impl_rev = implementation_revision_digest(impl_root, impl_paths)
    contract_rel = spec["contractPath"]
    contract_digest = contract_revision_digest(root, contract_rel)
    runtime: dict[str, Any] = {
        "root": str(root),
        "moduleId": spec["moduleId"],
        "contractPath": contract_rel,
        "contractVersion": spec.get("contractVersion") or "M-v1",
        "contractDigest": contract_digest,
        "implementationRoot": str(impl_root),
        "implementationPaths": impl_paths,
        "implementationRevision": impl_rev,
        "tasks": copy.deepcopy(spec.get("tasks") or []),
        "tests": copy.deepcopy(spec.get("tests") or []),
        "contracts": copy.deepcopy(spec.get("contracts") or []),
        "dependencies": copy.deepcopy(spec.get("dependencies") or []),
        "requirementsMap": copy.deepcopy(spec.get("requirementsMap") or {}),
        "independentTask": spec.get("independentTask"),
        "dependentTask": spec.get("dependentTask"),
        "moduleComplete": bool(spec.get("moduleComplete")),
        "performance": spec.get("performance"),
        "deviations": spec.get("deviations"),
        "performanceNA": spec.get("performanceNA"),
        "acceptedRunId": spec.get("acceptedRunId"),
        "finalRunId": spec.get("finalRunId"),
        "slotFree": True,
    }
    runtime["_journal"] = _load_state(root)
    return runtime


def clone_runtime(runtime: dict[str, Any]) -> dict[str, Any]:
    cloned = copy.deepcopy(runtime)
    cloned["_journal"] = copy.deepcopy(runtime.get("_journal") or {"decisions": [], "dependentOpened": False})
    cloned["slotFree"] = True
    return cloned


def mark_module_task_done(runtime: dict[str, Any], task_id: str) -> None:
    tasks = runtime.setdefault("tasks", [])
    seen = False
    for task in tasks:
        if isinstance(task, dict) and task.get("id") == task_id:
            task["status"] = "done"
            seen = True
    if not seen:
        raise KeyError(task_id)
    module_tasks = [t for t in tasks if isinstance(t, dict) and t.get("module") == runtime["moduleId"]]
    runtime["moduleComplete"] = module_tasks and all(t.get("status") == "done" for t in module_tasks)


def _effective_approval(runtime: dict[str, Any]) -> dict[str, Any] | None:
    journal = runtime.get("_journal") or {}
    decisions = journal.get("decisions") or []
    for item in reversed(decisions):
        if not isinstance(item, dict):
            continue
        if item.get("verdict") != "APPROVED":
            continue
        if item.get("revoked"):
            continue
        if item.get("implementationRevision") != runtime.get("implementationRevision"):
            continue
        if item.get("contractVersion") != runtime.get("contractVersion"):
            continue
        if item.get("contractDigest") != runtime.get("contractDigest"):
            continue
        return item
    return None


def validate_decision_admission(runtime: dict[str, Any], decision: dict[str, Any]) -> dict[str, Any]:
    issues: list[str] = []
    verdict = str(decision.get("verdict") or "")
    if verdict != "APPROVED":
        return {"allowed": True, "issues": []}
    actor = str(decision.get("actor") or "")
    if verdict == "APPROVED" and actor != "senior":
        issues.append("actor_not_senior")
    module = decision.get("module")
    if module is not None and module != runtime.get("moduleId"):
        issues.append("module_mismatch")
    pkg_digest = decision.get("packageDigest")
    last = runtime.get("lastPackage") or {}
    if isinstance(pkg_digest, str) and last and pkg_digest != last.get("packageDigest"):
        issues.append("package_digest_mismatch")
    impl = decision.get("implementationRevision")
    if isinstance(impl, str) and impl != runtime.get("implementationRevision"):
        issues.append("implementation_revision_mismatch")
    contract_v = decision.get("contractVersion")
    if isinstance(contract_v, str) and contract_v != runtime.get("contractVersion"):
        issues.append("contract_version_mismatch")
    if verdict == "APPROVED" and _effective_approval(runtime) and not decision.get("allowRepeat"):
        issues.append("duplicate_approved")
    return {"allowed": not issues, "issues": issues}


def register_architecture_decision(runtime: dict[str, Any], decision: dict[str, Any]) -> dict[str, Any]:
    admission = validate_decision_admission(runtime, decision)
    if not admission["allowed"] and str(decision.get("verdict")) == "APPROVED":
        return {"status": "BLOCKED", "reason": "decision_rejected", "issues": admission["issues"]}
    journal = runtime.setdefault("_journal", {"decisions": [], "dependentOpened": False})
    entry = copy.deepcopy(decision)
    entry.setdefault("module", runtime["moduleId"])
    entry.setdefault("implementationRevision", runtime["implementationRevision"])
    entry.setdefault("contractVersion", runtime["contractVersion"])
    entry.setdefault("contractDigest", runtime["contractDigest"])
    if isinstance(runtime.get("lastPackage"), dict):
        entry.setdefault("packageDigest", runtime["lastPackage"].get("packageDigest"))
    journal.setdefault("decisions", []).append(entry)
    root = Path(runtime["root"])
    _save_state(root, journal)
    runtime["_journal"] = journal
    if str(decision.get("verdict")) in VERDICTS_BLOCKING:
        journal["dependentOpened"] = False
    return {"status": "OK", "reason": "registered", "admission": admission}


def _assignment_response(
    *,
    seq: int,
    task: str,
    opened: bool,
    replay: bool,
) -> dict[str, Any]:
    return {
        "status": "OK",
        "reason": "assign" if opened else "same_assignment",
        "action": "EXECUTE",
        "seq": seq,
        "data": {"task": task, "assignmentOpened": opened, "replay": replay},
    }


def request_workflow_next(
    runtime: dict[str, Any],
    *,
    seq: int = 1,
    intent: str | None = None,
) -> dict[str, Any]:
    """Следующее действие после завершения задач модуля или регистрации решения."""
    approval = _effective_approval(runtime)
    dep = runtime.get("dependentTask")
    indep = runtime.get("independentTask")
    journal = runtime.get("_journal") or {}

    if runtime.get("moduleComplete") and not runtime.get("lastPackage"):
        pkg = build_acceptance_package(runtime)
        gaps = validate_acceptance_package(pkg)
        if gaps:
            return {
                "status": "BLOCKED",
                "reason": "package_incomplete",
                "action": "ARCHITECTURE_REVIEW",
                "seq": seq,
                "data": {"gaps": gaps, "packagePath": pkg.get("packagePath")},
            }
        return {
            "status": "ARCHITECTURE_REQUIRED",
            "reason": "module_acceptance_pending",
            "action": "ARCHITECTURE_REVIEW",
            "seq": seq,
            "data": {
                "packagePath": pkg["packagePath"],
                "packageDigest": pkg["packageDigest"],
                "promptPath": pkg["promptPath"],
                "contractVersion": pkg["contractVersion"],
                "implementationRevision": pkg["implementationRevision"],
            },
        }

    if dep and approval:
        if journal.get("dependentOpened"):
            return _assignment_response(seq=seq, task=str(dep), opened=False, replay=True)
        journal["dependentOpened"] = True
        _save_state(Path(runtime["root"]), journal)
        return _assignment_response(seq=seq, task=str(dep), opened=True, replay=False)

    if (
        intent != "dependent"
        and indep
        and runtime.get("slotFree")
        and runtime.get("lastPackage")
    ):
        runtime["slotFree"] = False
        return _assignment_response(seq=seq, task=str(indep), opened=True, replay=False)

    if dep and approval is None:
        return {
            "status": "BLOCKED",
            "reason": "architecture_not_approved",
            "action": "WAIT",
            "seq": seq,
            "data": {"task": dep, "dependentBlocked": True},
        }

    if runtime.get("moduleComplete") and runtime.get("lastPackage"):
        pkg = runtime["lastPackage"]
        return {
            "status": "ARCHITECTURE_REQUIRED",
            "reason": "module_acceptance_pending",
            "action": "ARCHITECTURE_REVIEW",
            "seq": seq,
            "data": {
                "packagePath": pkg.get("packagePath"),
                "packageDigest": pkg.get("packageDigest"),
                "promptPath": pkg.get("promptPath"),
            },
        }

    return {
        "status": "BLOCKED",
        "reason": "no_task",
        "action": "NONE",
        "seq": seq,
        "data": {},
    }


def release_slot(runtime: dict[str, Any]) -> None:
    runtime["slotFree"] = True


def apply_version_change(runtime: dict[str, Any], change: dict[str, Any]) -> dict[str, Any]:
    """Существенная правка отзывает допуск; метаданные и учёт — нет."""
    kind = str(change.get("kind") or "")
    root = Path(runtime["root"])
    impl_root = Path(runtime["implementationRoot"])
    revoked = False
    if kind == "contract":
        rel = runtime["contractPath"]
        new_body = change.get("content")
        if not isinstance(new_body, str):
            raise ValueError("content_required")
        (root / rel).write_text(new_body, encoding="utf-8")
        runtime["contractVersion"] = change.get("contractVersion") or runtime["contractVersion"]
        runtime["contractDigest"] = digest_bytes(new_body.encode("utf-8"))
        revoked = True
    elif kind == "implementation":
        for rel, text in (change.get("files") or {}).items():
            path = impl_root / rel
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(str(text), encoding="utf-8")
        runtime["implementationRevision"] = implementation_revision_digest(
            impl_root, runtime["implementationPaths"]
        )
        revoked = True
    elif kind == "metadata":
        runtime["packageNote"] = change.get("note")
        runtime["finalRunId"] = change.get("finalRunId", runtime.get("finalRunId"))
    elif kind == "accounting":
        runtime["accountingSeq"] = change.get("seq")
    else:
        raise ValueError(f"unknown_change:{kind}")
    if revoked:
        journal = runtime.setdefault("_journal", {"decisions": [], "dependentOpened": False})
        for item in journal.get("decisions") or []:
            if isinstance(item, dict) and item.get("verdict") == "APPROVED":
                item["revoked"] = True
        journal["dependentOpened"] = False
        runtime["lastPackage"] = None
        _save_state(root, journal)
    return {"revoked": revoked, "implementationRevision": runtime.get("implementationRevision")}


def prove_architecture_red(*, fixture_root: str) -> dict[str, Any]:
    """Контрактный RED: неполный пакет до реализации WF-08."""
    root = Path(fixture_root)
    sample = root / ".cursor" / "architecture-fixture" / "package-incomplete.json"
    if sample.is_file():
        try:
            pkg = json.loads(sample.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return {"status": "ERROR", "detail": classify_red_outcome(exc)}
    else:
        pkg = {
            "schema": 1,
            "module": "module-M",
            "contractVersion": "M-v1",
            "implementationRevision": "deadbeef",
            "tasks": [{"id": "t1", "status": "done"}],
            "tests": [],
            "contracts": [],
            "dependencies": [],
            "promptPath": "media/architecture-review/x/prompt.md",
        }
    gaps = validate_acceptance_package(pkg)
    if not gaps:
        return {"status": "FAILED", "reason": "false_red", "profile": "TESTS"}
    return {
        "status": "RED",
        "reason": "incomplete_architecture_package",
        "profile": "TESTS",
        "gaps": gaps,
    }


def manual_architecture_guard_issues(
    root: Path,
    spec: dict[str, Any],
    *,
    package_tampered: bool = False,
    decision_tampered: bool = False,
) -> list[str]:
    issues: list[str] = []
    pkg_rel = spec.get("packagePath")
    if isinstance(pkg_rel, str):
        resolved = resolve_inside_root(root, pkg_rel)
        expected = spec.get("packageDigest")
        if resolved and resolved.is_file() and isinstance(expected, str):
            try:
                pkg = json.loads(resolved.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                issues.append("package_parse")
                pkg = {}
            actual = pkg.get("packageDigest")
            if package_tampered or (actual and actual != expected):
                issues.append("package_manual_change")
    decision_rel = spec.get("decisionPath")
    if decision_tampered and isinstance(decision_rel, str):
        issues.append("decision_manual_change")
    return issues
