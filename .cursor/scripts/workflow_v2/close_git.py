"""WF-03: локальный автокоммит при close через Git-адаптер."""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from .paths import resolve_inside_root

CLOSE_TRAILER = "Workflow-Close-Key"
STATE_REL = ".cursor/workflow-v2-close/state.json"
FORBIDDEN_GIT_OPS = frozenset({"push", "amend", "reset", "stash"})

_INFRA_RED_MARKERS = (
    "importerror",
    "modulenotfounderror",
    "no module named",
)


def digest_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def is_contract_red_reason(reason: str) -> bool:
    blob = (reason or "").lower()
    return not any(marker in blob for marker in _INFRA_RED_MARKERS)


def classify_red_outcome(exc: BaseException) -> str:
    if isinstance(exc, (ImportError, ModuleNotFoundError)):
        return "infra"
    return "contract" if is_contract_red_reason(str(exc)) else "infra"


def _git(cwd: Path, *args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        ["git", *args],
        cwd=cwd,
        capture_output=True,
        text=True,
        check=check,
    )


def head_sha(repo: Path) -> str:
    return _git(repo, "rev-parse", "HEAD").stdout.strip()


def read_file_digest(repo: Path, rel: str) -> str | None:
    resolved = resolve_inside_root(repo, rel)
    if resolved is None or not resolved.is_file():
        return None
    return digest_bytes(resolved.read_bytes())


def ls_tree_paths(repo: Path, commit: str) -> dict[str, str]:
    out = _git(repo, "ls-tree", "-r", "--name-only", commit).stdout
    return {line.strip(): line.strip() for line in out.splitlines() if line.strip()}


def commit_has_trailer(repo: Path, commit: str, close_key: str) -> bool:
    body = _git(repo, "log", "-1", "--format=%B", commit).stdout
    needle = f"{CLOSE_TRAILER}: {close_key}"
    return needle in body


def _state_path(repo: Path) -> Path | None:
    return resolve_inside_root(repo, STATE_REL)


def load_close_state(repo: Path) -> dict[str, Any]:
    path = _state_path(repo)
    if path is None or not path.is_file():
        return {"schema": 1, "intents": {}, "receipts": {}}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"schema": 1, "intents": {}, "receipts": {}}
    if not isinstance(data.get("intents"), dict):
        data["intents"] = {}
    if not isinstance(data.get("receipts"), dict):
        data["receipts"] = {}
    return data


def save_close_state(repo: Path, state: dict[str, Any]) -> None:
    path = _state_path(repo)
    if path is None:
        raise ValueError("state_path_outside_root")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(state, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


def validate_close_spec(spec: dict[str, Any], *, resume: bool = False) -> list[str]:
    issues: list[str] = []
    for field in ("taskId", "closeKey", "baseHead", "paths"):
        if field not in spec:
            issues.append(f"missing:{field}")
    paths = spec.get("paths")
    if not resume and (not isinstance(paths, list) or not paths):
        issues.append("paths_empty")
    elif isinstance(paths, list):
        for entry in paths:
            if not isinstance(entry, dict) or not entry.get("rel"):
                issues.append("path_entry_invalid")
    commit_paths = spec.get("commitPaths")
    if commit_paths is not None and not isinstance(commit_paths, list):
        issues.append("commit_paths_type")
    return issues


def _working_diff_paths(repo: Path) -> set[str]:
    out = _git(repo, "status", "--porcelain").stdout
    found: set[str] = set()
    for line in out.splitlines():
        if len(line) < 4:
            continue
        path = line[3:].strip()
        if " -> " in path:
            path = path.split(" -> ", 1)[1]
        found.add(path)
    return found


def _foreign_path_issues(repo: Path, spec: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    allowed_commit = {str(p) for p in (spec.get("commitPaths") or [])}
    allowed_verify = {str(e.get("rel")) for e in spec.get("paths") or [] if isinstance(e, dict)}
    allowed = allowed_commit | allowed_verify
    on_disk_only = {str(p) for p in (spec.get("diskOnly") or [])}
    for rel in _working_diff_paths(repo):
        if rel in allowed or rel in on_disk_only:
            continue
        if rel.startswith(".cursor/workflow-v2-close/"):
            continue
        issues.append(f"foreign_change:{rel}")
    return issues


def _path_digest_issues(repo: Path, spec: dict[str, Any]) -> list[str]:
    issues: list[str] = []
    for entry in spec.get("paths") or []:
        if not isinstance(entry, dict):
            issues.append("path_entry_invalid")
            continue
        rel = str(entry.get("rel", ""))
        expected = entry.get("digest")
        if not rel:
            issues.append("path_missing_rel")
            continue
        actual = read_file_digest(repo, rel)
        if actual is None:
            issues.append(f"missing_file:{rel}")
            continue
        if expected and actual != expected:
            issues.append(f"digest_mismatch:{rel}")
    return issues


def _stale_run_issues(spec: dict[str, Any]) -> list[str]:
    runs = spec.get("runResults") or []
    if not isinstance(runs, list) or len(runs) < 2:
        return []
    ordered = sorted(
        (r for r in runs if isinstance(r, dict) and r.get("index") is not None),
        key=lambda r: int(r["index"]),
    )
    if len(ordered) < 2:
        return []
    latest = ordered[-1]
    expected_latest = spec.get("expectedLatestRunIndex")
    if expected_latest is not None and int(latest.get("index")) != int(expected_latest):
        return ["stale_run_result"]
    stale = next((r for r in ordered if r.get("stale")), None)
    if stale and int(stale.get("index", 0)) < int(latest.get("index", 0)):
        if stale.get("digest") == latest.get("digest"):
            return ["stale_run_result"]
    return []


def prove_close_red(*, fixture_root: str) -> dict[str, Any]:
    """Контрактный RED: чужой diff блокирует close до реализации политики."""
    root = Path(fixture_root)
    sample = root / ".cursor" / "close-git-fixture" / "polluted-spec.json"
    if sample.is_file():
        try:
            spec = json.loads(sample.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            return {"status": "ERROR", "detail": classify_red_outcome(exc)}
    else:
        spec = {
            "taskId": "task-red",
            "closeKey": "key-red",
            "baseHead": "deadbeef",
            "paths": [{"rel": "task.md", "digest": "abc"}],
            "commitPaths": ["task.md"],
        }
        neighbor = root / "neighbor.md"
        neighbor.parent.mkdir(parents=True, exist_ok=True)
        neighbor.write_text("foreign\n", encoding="utf-8")
    issues = validate_close_spec(spec)
    if "paths_empty" in issues:
        return {"status": "RED", "reason": "invalid_spec", "issues": issues, "profile": "TESTS"}
    foreign = _foreign_path_issues(root, spec)
    digest_issues = _path_digest_issues(root, spec)
    if foreign or digest_issues or issues:
        return {
            "status": "RED",
            "reason": "foreign_or_invalid_close",
            "profile": "TESTS",
            "issues": issues + foreign + digest_issues,
        }
    return {"status": "FAILED", "reason": "false_red", "profile": "TESTS"}


def find_existing_close_commit(repo: Path, close_key: str, *, parent: str | None = None) -> str | None:
    fmt = "%H %P" if parent else "%H"
    log = _git(repo, "log", "--format=" + fmt, "HEAD").stdout
    for line in log.splitlines():
        parts = line.split()
        if not parts:
            continue
        commit = parts[0]
        if not commit_has_trailer(repo, commit, close_key):
            continue
        if parent:
            parents = parts[1:]
            if parent not in parents:
                continue
        return commit
    return None


def _git_env_index(index_path: Path) -> dict[str, str]:
    env = os.environ.copy()
    env["GIT_INDEX_FILE"] = str(index_path)
    return env


def _commit_paths_isolated(
    repo: Path,
    base_head: str,
    commit_paths: list[str],
    message: str,
) -> str:
    """Коммит только выбранных путей от base_head с отдельным индексом."""
    with tempfile.NamedTemporaryFile(prefix="wf-close-index-", delete=False) as tmp:
        index_path = Path(tmp.name)
    try:
        env = _git_env_index(index_path)
        subprocess.run(
            ["git", "read-tree", base_head],
            cwd=repo,
            env=env,
            check=True,
            capture_output=True,
        )
        for rel in commit_paths:
            subprocess.run(
                ["git", "update-index", "--add", "--replace", rel],
                cwd=repo,
                env=env,
                check=True,
                capture_output=True,
            )
        tree_proc = subprocess.run(
            ["git", "write-tree"],
            cwd=repo,
            env=env,
            check=True,
            capture_output=True,
            text=True,
        )
        tree = tree_proc.stdout.strip()
        commit_proc = subprocess.run(
            ["git", "commit-tree", tree, "-p", base_head, "-m", message],
            cwd=repo,
            check=True,
            capture_output=True,
            text=True,
        )
        commit = commit_proc.stdout.strip()
        subprocess.run(
            ["git", "update-ref", "HEAD", commit, base_head],
            cwd=repo,
            check=True,
            capture_output=True,
        )
        return commit
    finally:
        try:
            index_path.unlink(missing_ok=True)
        except OSError:
            pass


def _index_git(repo: Path, env: dict[str, str], *args: str, data: bytes | None = None) -> str:
    return subprocess.run(
        ["git", *args], cwd=repo, env=env, input=data, check=True, capture_output=True
    ).stdout.decode().strip()


def prepare_close_tree(
    repo: Path, base: str, files: dict[str, bytes], task_path: str, key: str
) -> dict[str, Any]:
    """Build an immutable candidate, leaving HEAD, the index and worktree alone."""
    paths = sorted(files)
    if not paths or task_path not in files:
        raise ValueError("empty_close")
    if _git(repo, "diff", "--cached", "--quiet", base, "--", *paths, check=False).returncode:
        raise ValueError("index_conflict")
    with tempfile.TemporaryDirectory(prefix="wf-tree-") as tmp:
        env = _git_env_index(Path(tmp) / "index")
        _index_git(repo, env, "read-tree", base)
        for rel in paths:
            path = resolve_inside_root(repo, rel)
            if not path or not path.is_file() or path.relative_to(repo.resolve()).as_posix() != rel:
                raise ValueError("unsafe_close_path")
            blob = _index_git(repo, env, "hash-object", "-w", "--stdin", data=files[rel])
            mode = "100755" if path.stat().st_mode & 0o111 else "100644"
            _index_git(repo, env, "update-index", "--add", "--cacheinfo", mode, blob, rel)
        tree = _index_git(repo, env, "write-tree")
        diff = _index_git(repo, env, "diff-tree", "-r", "--no-commit-id", "--name-only", "-z", base, tree)
        changed = set(diff.rstrip("\0").split("\0"))
        if task_path not in changed or not changed.issubset(paths):
            raise ValueError("unexpected_tree")
        message = f"workflow: закрыть {Path(task_path).parent.name}\n\n{CLOSE_TRAILER}: {key}\n"
        message_file = Path(tmp) / "message"
        message_file.write_text(message, encoding="utf-8")
        for hook, args in (("pre-commit", []), ("commit-msg", [str(message_file)])):
            hook_path = repo / _index_git(repo, env, "rev-parse", "--git-path", f"hooks/{hook}")
            if hook_path.is_file() and os.access(hook_path, os.X_OK):
                subprocess.run([str(hook_path), *args], cwd=repo, env=env, check=True, capture_output=True)
        if tree != _index_git(repo, env, "write-tree") or message_file.read_text(encoding="utf-8") != message:
            raise ValueError("hook_changed_tree")
        commit = _index_git(repo, env, "commit-tree", tree, "-p", base, "-m", message)
    return {"baseHead": base, "tree": tree, "commit": commit, "closeKey": key,
            "taskPath": task_path, "paths": {p: digest_bytes(files[p]) for p in paths}}


def apply_close_tree(repo: Path, intent: dict[str, Any]) -> None:
    """A retry can only publish the exact commit prepared before the crash."""
    base, commit = intent["baseHead"], intent["commit"]
    current = head_sha(repo)
    if current not in (base, commit):
        raise ValueError("head_moved")
    if (_git(repo, "show", "-s", "--format=%P %T", commit).stdout.strip() != f"{base} {intent['tree']}"
            or not commit_has_trailer(repo, commit, intent["closeKey"])):
        raise ValueError("close_ambiguous")
    for rel, digest in intent["paths"].items():
        expected = intent["original"] if rel == intent["taskPath"] else digest
        if read_file_digest(repo, rel) != expected:
            raise ValueError("version_mismatch")
    if _git(repo, "diff", "--cached", "--quiet", base, "--", *intent["paths"], check=False).returncode:
        raise ValueError("index_conflict")
    if current == base:
        _git(repo, "update-ref", "HEAD", commit, base)
    if head_sha(repo) != commit:
        raise ValueError("head_moved")


def project_close_tree(repo: Path, intent: dict[str, Any]) -> None:
    """Publish done only on receipt, preserving unrelated staged content."""
    from .journal import write_files_atomic

    commit, rel = intent["commit"], intent["taskPath"]
    if head_sha(repo) != commit:
        raise ValueError("head_moved")
    if read_file_digest(repo, rel) not in (intent["original"], intent["paths"][rel]):
        raise ValueError("version_mismatch")
    paths = list(intent["paths"])
    if not any(_git(repo, "diff", "--cached", "--quiet", ref, "--", *paths, check=False).returncode == 0
               for ref in (intent["baseHead"], commit)):
        raise ValueError("index_conflict")
    text = _git(repo, "show", f"{commit}:{rel}").stdout
    write_files_atomic({repo / rel: text})
    _git(repo, "restore", "--staged", f"--source={commit}", "--", *paths)


def _write_receipt(
    repo: Path,
    state: dict[str, Any],
    *,
    close_key: str,
    task_id: str,
    commit: str,
    base_head: str,
) -> dict[str, Any]:
    receipt = {
        "taskId": task_id,
        "closeKey": close_key,
        "commit": commit,
        "baseHead": base_head,
    }
    state.setdefault("receipts", {})[close_key] = receipt
    intents = state.setdefault("intents", {})
    intents.pop(close_key, None)
    save_close_state(repo, state)
    return receipt


def run_acceptance_close(
    repo: Path,
    spec: dict[str, Any],
    *,
    repo_root_expected: str | None = None,
    checkpoint: str | None = None,
    resume: bool = False,
) -> dict[str, Any]:
    """Один локальный коммит принятой задачи; resume без дубля."""
    if repo_root_expected is not None:
        try:
            expected = Path(repo_root_expected).resolve()
        except OSError:
            return {"status": "BLOCKED", "reason": "wrong_repo", "issues": ["repo_resolve"]}
        if expected != repo.resolve():
            return {
                "status": "BLOCKED",
                "reason": "wrong_repo",
                "issues": ["cross_root_denied"],
            }

    state = load_close_state(repo)
    receipts = state.get("receipts") or {}
    early_receipt = receipts.get(str(spec.get("closeKey", "")))
    if (
        resume
        and isinstance(early_receipt, dict)
        and early_receipt.get("commit")
    ):
        commit = str(early_receipt["commit"])
        base_head = str(early_receipt.get("baseHead") or spec.get("baseHead", ""))
        if find_existing_close_commit(repo, str(spec["closeKey"]), parent=base_head) == commit:
            return {
                "status": "OK",
                "reason": "receipt_replay",
                "replay": True,
                "commit": commit,
                "taskId": early_receipt.get("taskId"),
                "closeKey": spec["closeKey"],
            }

    issues = validate_close_spec(spec, resume=resume)
    if issues:
        return {"status": "BLOCKED", "reason": "invalid_spec", "issues": issues}

    task_id = str(spec["taskId"])
    close_key = str(spec["closeKey"])
    base_head = str(spec["baseHead"])

    try:
        current_head = head_sha(repo)
    except subprocess.CalledProcessError:
        return {"status": "ERROR", "reason": "git_unavailable", "issues": []}

    if current_head != base_head and not resume:
        drift = spec.get("allowHeadDrift") is True
        if not drift:
            return {"status": "BLOCKED", "reason": "head_moved", "issues": ["base_head_mismatch"]}

    issues = _stale_run_issues(spec) + _path_digest_issues(repo, spec)
    if issues:
        return {"status": "BLOCKED", "reason": "version_mismatch", "issues": issues}

    foreign = _foreign_path_issues(repo, spec)
    if foreign and spec.get("blockForeignPaths"):
        return {"status": "BLOCKED", "reason": "foreign_changes", "issues": foreign}

    mixed = spec.get("mixedAssignedConflict")
    if mixed:
        return {"status": "BLOCKED", "reason": "mixed_assigned_conflict", "issues": ["mixed_file"]}

    receipts = state.get("receipts") or {}
    existing = receipts.get(close_key)
    if isinstance(existing, dict) and existing.get("commit"):
        commit = str(existing["commit"])
        if find_existing_close_commit(repo, close_key, parent=base_head) == commit:
            return {
                "status": "OK",
                "reason": "receipt_replay",
                "replay": True,
                "commit": commit,
                "taskId": task_id,
                "closeKey": close_key,
            }

    found = find_existing_close_commit(repo, close_key, parent=base_head)
    if found:
        receipt = _write_receipt(
            repo,
            state,
            close_key=close_key,
            task_id=task_id,
            commit=found,
            base_head=base_head,
        )
        return {
            "status": "OK",
            "reason": "resume_existing_commit",
            "replay": resume,
            "commit": found,
            "receipt": receipt,
            "taskId": task_id,
            "closeKey": close_key,
        }

    if resume and close_key not in (state.get("intents") or {}):
        return {"status": "BLOCKED", "reason": "resume_without_intent", "issues": []}

    intent = {
        "taskId": task_id,
        "closeKey": close_key,
        "baseHead": base_head,
        "commitPaths": list(spec.get("commitPaths") or []),
        "paths": list(spec.get("paths") or []),
        "runResults": spec.get("runResults"),
        "treeDigest": spec.get("treeDigest"),
    }
    state.setdefault("intents", {})[close_key] = intent
    save_close_state(repo, state)

    if checkpoint == "after_intent":
        return {"status": "WAIT", "reason": "checkpoint_after_intent", "closeKey": close_key}

    commit_paths = [str(p) for p in (spec.get("commitPaths") or [])]
    if not commit_paths:
        return {"status": "BLOCKED", "reason": "empty_commit_paths", "issues": []}

    for rel in commit_paths:
        resolved = resolve_inside_root(repo, rel)
        if resolved is None or not resolved.is_file():
            return {"status": "BLOCKED", "reason": "missing_commit_file", "issues": [rel]}

    message = spec.get("message") or f"close: {task_id}"
    trailer = f"{CLOSE_TRAILER}: {close_key}"
    full_message = f"{message}\n\n{trailer}\n"
    try:
        commit = _commit_paths_isolated(repo, base_head, commit_paths, full_message)
    except subprocess.CalledProcessError as exc:
        return {
            "status": "BLOCKED",
            "reason": "commit_failed",
            "issues": [(exc.stderr or exc.stdout or str(exc)).strip()],
        }
    if commit_has_trailer(repo, commit, close_key) is False:
        return {"status": "ERROR", "reason": "trailer_missing", "issues": []}

    if checkpoint == "after_commit":
        return {
            "status": "WAIT",
            "reason": "checkpoint_after_commit",
            "commit": commit,
            "closeKey": close_key,
        }

    if checkpoint == "during_state":
        state = load_close_state(repo)
        state.setdefault("intents", {})[close_key] = {**intent, "receiptPending": True}
        save_close_state(repo, state)
        return {
            "status": "WAIT",
            "reason": "checkpoint_during_state",
            "commit": commit,
            "closeKey": close_key,
        }

    receipt = _write_receipt(
        repo,
        state,
        close_key=close_key,
        task_id=task_id,
        commit=commit,
        base_head=base_head,
    )

    return {
        "status": "OK",
        "reason": "committed",
        "replay": False,
        "commit": commit,
        "receipt": receipt,
        "taskId": task_id,
        "closeKey": close_key,
    }


def resume_acceptance_close(repo: Path, close_key: str) -> dict[str, Any]:
    state = load_close_state(repo)
    receipt = (state.get("receipts") or {}).get(close_key)
    if isinstance(receipt, dict) and receipt.get("commit"):
        spec = {
            "taskId": receipt.get("taskId", ""),
            "closeKey": close_key,
            "baseHead": receipt.get("baseHead", ""),
            "paths": [],
            "commitPaths": [],
        }
        return run_acceptance_close(repo, spec, resume=True)
    intent = (state.get("intents") or {}).get(close_key)
    if not isinstance(intent, dict):
        return {"status": "BLOCKED", "reason": "missing_intent", "issues": []}
    spec = {
        "taskId": intent.get("taskId"),
        "closeKey": close_key,
        "baseHead": intent.get("baseHead"),
        "paths": intent.get("paths") or [],
        "commitPaths": intent.get("commitPaths") or [],
    }
    if intent.get("runResults") is not None:
        spec["runResults"] = intent.get("runResults")
    return run_acceptance_close(repo, spec, resume=True)


def assert_tree_excludes(repo: Path, commit: str, excluded: list[str]) -> list[str]:
    tree = ls_tree_paths(repo, commit)
    return [rel for rel in excluded if rel in tree]


def content_digest_for_markdown(repo: Path, rel: str) -> str | None:
    resolved = resolve_inside_root(repo, rel)
    if resolved is None or not resolved.is_file():
        return None
    from .revision import content_revision_digest_from_text

    return content_revision_digest_from_text(resolved.read_text(encoding="utf-8"))


def manual_close_guard_issues(
    repo: Path,
    spec: dict[str, Any],
    *,
    head_tampered: bool = False,
    file_tampered: bool = False,
    status_tampered: bool = False,
) -> list[str]:
    """W09-02-x: ручные правки без события блокируют close."""
    issues: list[str] = []
    base = str(spec.get("baseHead", ""))
    if head_tampered:
        try:
            if head_sha(repo) == base:
                issues.append("head_not_tampered")
            else:
                issues.append("head_manual_change")
        except subprocess.CalledProcessError:
            issues.append("git_unavailable")
    if file_tampered:
        for entry in spec.get("paths") or []:
            if not isinstance(entry, dict):
                continue
            rel = str(entry.get("rel", ""))
            expected = entry.get("digest")
            actual = read_file_digest(repo, rel)
            if expected and actual and actual != expected:
                issues.append(f"file_manual_change:{rel}")
    if status_tampered and spec.get("expectedStatus"):
        # статус хранится вне Git; проверяем маркер в spec
        issues.append("status_manual_change")
    return issues
