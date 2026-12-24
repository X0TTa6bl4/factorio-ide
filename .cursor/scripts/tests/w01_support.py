"""Помощники TESTS WF-01: временный Git-корень и вызов будущего workflow CLI."""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import tempfile
from copy import deepcopy
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
SCRIPTS_DIR = REPO_ROOT / ".cursor" / "scripts"
WORKFLOW_PY = SCRIPTS_DIR / "workflow.py"
FIXTURES = (
    REPO_ROOT
    / ".cursor"
    / "tasks"
    / "0024-epic-_-development-workflow"
    / "0001-task-_-configuration"
    / "media"
    / "0000"
    / "tests"
    / "fixtures"
)

ROLE_KEYS = frozenset({"orchestrator", "executor", "fallbackExecutor", "reviewer"})

CONTRACT_LIMITS: dict[str, int] = {
    "primary": 3,
    "fallback": 3,
    "earlySwitch": 2,
    "reviews": 8,
    "sameInfra": 2,
}

DEFAULT_CAPABILITIES: dict[str, Any] = {
    "schema": 1,
    "models": [
        {"modelId": "composer-2.5", "resume": True},
        {"modelId": "composer-2.5-medium", "resume": True},
        {"modelId": "grok", "resume": True},
    ],
}

CLI_CONTRACT_EXIT_CODES = frozenset({0, 1, 2, 3, 4, 5})

RESPONSE_FIELDS = ("schema", "seq", "status", "action", "reason", "next", "data")

STATUS_TO_EXIT: dict[str, int] = {
    "OK": 0,
    "WAIT": 0,
    "FAILED": 1,
    "INVALID": 2,
    "DENIED": 3,
    "BLOCKED": 4,
    "ERROR": 5,
}

TIMEOUT_MAX: dict[str, int] = {
    "list": 60,
    "targeted": 180,
    "integration": 600,
    "full": 1800,
}

CONTAINERS_FIXED = {"tests": "f-logic-tests", "server": "f-logic-server"}

POLICY_FIXED = {
    "parallelTasks": 1,
    "localCommit": True,
    "push": False,
    "architectureRequired": True,
}

REQUEST_REL = ".cursor/w01-request.json"
STAND_SNAPSHOTS_REL = ".cursor/test-stand/snapshots"


def load_fixture(name: str) -> dict[str, Any]:
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))


def baseline_config() -> dict[str, Any]:
    return load_fixture("workflow-base.json")


def contract_reject(
    response: dict[str, Any],
    *,
    allowed=frozenset({"INVALID", "DENIED", "BLOCKED", "FAILED"}),
) -> bool:
    return response.get("schema") == 1 and response.get("status") in allowed


def resolve_config_snapshot(response: dict[str, Any]) -> dict[str, Any] | None:
    data = response.get("data") or {}
    if isinstance(data.get("snapshot"), dict):
        return data["snapshot"]
    if isinstance(data.get("normalized"), dict):
        return data["normalized"]
    for key in ("roles", "models", "limits"):
        if key in data:
            return data
    return None


def require_config_snapshot(response: dict[str, Any]) -> dict[str, Any]:
    snap = resolve_config_snapshot(response)
    if not snap:
        raise AssertionError(f"ответ config без снимка в data: {response!r}")
    for field in ("roles", "models", "limits"):
        if field not in snap:
            raise AssertionError(f"снимок config без {field}: {snap!r}")
    return snap


def assert_digest_matches_snapshot(digest: str, snapshot: dict[str, Any]) -> None:
    computed = digest_for_config(snapshot)
    if digest != computed:
        raise AssertionError(f"digest {digest!r} != SHA-256 снимка {computed!r}")


def assert_roles_separate_from_config(config: dict[str, Any]) -> None:
    roles = config["roles"]
    models = config["models"]
    if set(roles) != ROLE_KEYS:
        raise AssertionError(f"ожидались роли {sorted(ROLE_KEYS)}, получено {roles!r}")
    for role, model_key in roles.items():
        if not isinstance(model_key, str):
            raise AssertionError(f"{role}: ключ модели должен быть строкой, не {model_key!r}")
        if model_key in models.values():
            raise AssertionError(f"{role}: значение похоже на modelId, ожидался ключ models — {model_key!r}")
        if model_key not in models:
            raise AssertionError(f"{role}: неизвестный ключ модели {model_key!r}")


def assert_models_match_fixture(config: dict[str, Any], expected: dict[str, Any]) -> None:
    assert_roles_separate_from_config(config)
    for role in ROLE_KEYS:
        key = config["roles"][role]
        exp_key = expected["roles"][role]
        if key not in config["models"]:
            raise AssertionError(f"{role}: нет ключа модели {key!r}")
        if exp_key not in expected["models"]:
            raise AssertionError(f"{role}: в эталоне нет ключа {exp_key!r}")
        if not models_equal(config["models"][key], expected["models"][exp_key]):
            raise AssertionError(
                f"{role}: modelId {config['models'][key]!r} != {expected['models'][exp_key]!r}"
            )


def models_equal(left: str, right: str) -> bool:
    return left == right


def assert_contract_limits(limits: dict[str, Any]) -> None:
    for key, value in CONTRACT_LIMITS.items():
        if limits.get(key) != value:
            raise AssertionError(f"limits.{key}: ожидалось {value}, получено {limits.get(key)!r}")


def snapshot_from_fixture(fixture_name: str) -> dict[str, Any]:
    return deepcopy(load_fixture(fixture_name))


def digest_for_config(config: dict[str, Any]) -> str:
    payload = json.dumps(config, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def assert_response_envelope(response: dict[str, Any]) -> None:
    for field in RESPONSE_FIELDS:
        if field not in response:
            raise AssertionError(f"ответ без поля {field!r}: {response!r}")


def assert_exit_matches_status(response: dict[str, Any], exit_code: int) -> None:
    status = response.get("status")
    expected = STATUS_TO_EXIT.get(status if isinstance(status, str) else "", 5)
    if exit_code != expected:
        raise AssertionError(f"exit {exit_code} != {expected} для status={status!r}")


def assert_denied_without_config_snapshot(response: dict[str, Any]) -> None:
    if response.get("status") != "DENIED":
        raise AssertionError(f"ожидался DENIED: {response!r}")
    data = response.get("data") or {}
    if isinstance(data.get("snapshot"), dict):
        raise AssertionError(f"DENIED не должен раскрывать снимок: {data!r}")


def assert_config_ok_envelope(response: dict[str, Any]) -> None:
    assert_response_envelope(response)
    if response.get("status") != "OK":
        raise AssertionError(f"ожидался OK: {response!r}")
    if response.get("action") != "NONE":
        raise AssertionError(f"ожидался action=NONE: {response!r}")
    if response.get("seq") != 0:
        raise AssertionError(f"ожидался seq=0: {response!r}")
    if response.get("next") != []:
        raise AssertionError(f"ожидался пустой next: {response!r}")
    data = response.get("data") or {}
    if "launch" in data or "snapshotPath" in data:
        raise AssertionError(f"config не должен выдавать launch/snapshotPath: {data!r}")
    digest = data.get("digest")
    snap = data.get("snapshot")
    if not isinstance(digest, str) or not digest:
        raise AssertionError(f"нет digest: {data!r}")
    if not isinstance(snap, dict):
        raise AssertionError(f"нет snapshot в data: {data!r}")
    assert_digest_matches_snapshot(digest, snap)


def mock_config_ok_response(config: dict[str, Any], *, launch: str = "L1") -> dict[str, Any]:
    snap = deepcopy(config)
    data: dict[str, Any] = {
        "snapshot": snap,
        "digest": digest_for_config(snap),
        "unavailableModels": [],
    }
    return {
        "schema": 1,
        "seq": 0,
        "status": "OK",
        "action": "NONE",
        "reason": "config_valid",
        "data": data,
        "next": [],
    }


def mock_config_ok_response_empty() -> dict[str, Any]:
    return {
        "schema": 1,
        "seq": 0,
        "status": "OK",
        "action": "NONE",
        "reason": "config_valid",
        "data": {},
        "next": [],
    }


def mock_config_invalid_response(reason: str) -> dict[str, Any]:
    return {
        "schema": 1,
        "seq": 0,
        "status": "INVALID",
        "action": "NONE",
        "reason": reason,
        "data": {},
        "next": [],
    }


class SnapshotStand:
    """Независимые копии снимка на стенде (не из ответа CLI при чтении)."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.base = root / STAND_SNAPSHOTS_REL

    def persist(self, label: str, snapshot: dict[str, Any], digest: str) -> None:
        self.base.mkdir(parents=True, exist_ok=True)
        snap_path = self.base / f"{label}.json"
        meta_path = self.base / f"{label}.meta.json"
        snap_path.write_text(
            json.dumps(snapshot, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        meta_path.write_text(
            json.dumps({"digest": digest}, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )

    def read(self, label: str) -> tuple[dict[str, Any], str]:
        snap_path = self.base / f"{label}.json"
        meta_path = self.base / f"{label}.meta.json"
        if not snap_path.is_file() or not meta_path.is_file():
            raise AssertionError(f"нет копии стенда {label!r} на диске")
        snapshot = json.loads(snap_path.read_text(encoding="utf-8"))
        digest = json.loads(meta_path.read_text(encoding="utf-8"))["digest"]
        assert_digest_matches_snapshot(digest, snapshot)
        return snapshot, digest


def parse_cli_envelope(stdout: str) -> dict[str, Any] | None:
    text = stdout.strip()
    if not text:
        return None
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        return None
    if parsed.get("schema") != 1:
        return None
    return parsed


class LaunchContext:
    """Изолированный Git-корень; CLI вызывается из исходного репозитория."""

    def __init__(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.capabilities = deepcopy(DEFAULT_CAPABILITIES)
        self._launch_counter = 0
        self.stand = SnapshotStand(self.root)
        self.last_proc: subprocess.CompletedProcess[str] | None = None
        self._init_git()

    def close(self) -> None:
        self._tmp.cleanup()

    def __enter__(self) -> LaunchContext:
        return self

    def __exit__(self, *exc: object) -> None:
        self.close()

    def _init_git(self) -> None:
        env = {
            **os.environ,
            "GIT_AUTHOR_NAME": "w01",
            "GIT_AUTHOR_EMAIL": "w01@test",
            "GIT_COMMITTER_NAME": "w01",
            "GIT_COMMITTER_EMAIL": "w01@test",
        }
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True, capture_output=True)
        subprocess.run(["git", "config", "user.email", "w01@test"], cwd=self.root, check=True)
        subprocess.run(["git", "config", "user.name", "w01"], cwd=self.root, check=True)
        (self.root / ".cursor").mkdir(parents=True, exist_ok=True)
        (self.root / "README.md").write_text("w01 stand\n", encoding="utf-8")
        subprocess.run(["git", "add", "."], cwd=self.root, check=True, capture_output=True)
        subprocess.run(["git", "commit", "-qm", "init"], cwd=self.root, check=True, capture_output=True, env=env)

    @property
    def workflow_entry_ready(self) -> bool:
        return WORKFLOW_PY.is_file()

    def write_workflow_json(self, data: dict[str, Any]) -> Path:
        path = self.root / ".cursor" / "workflow.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        req = self.root / REQUEST_REL
        if not req.is_file():
            req.write_text("{}\n", encoding="utf-8")
        return path

    def write_workflow_fixture(self, name: str) -> Path:
        return self.write_workflow_json(load_fixture(name))

    def write_workflow_at(self, rel_path: str, data: dict[str, Any]) -> Path:
        path = self.root / rel_path
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(
            json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        return path

    def write_snapshot_at(self, rel_path: str, snapshot: dict[str, Any]) -> Path:
        return self.write_workflow_at(rel_path, snapshot)

    def workflow_on_disk(self) -> dict[str, Any]:
        return json.loads((self.root / ".cursor" / "workflow.json").read_text(encoding="utf-8"))

    def workflow_bytes_on_disk(self) -> bytes:
        return (self.root / ".cursor" / "workflow.json").read_bytes()

    def run_op(
        self,
        op: str,
        payload: dict[str, Any],
        *,
        actor: str = "owner",
        epic: str | None = None,
        request_id: str | None = None,
        expected_seq: int | None = 0,
    ) -> dict[str, Any]:
        if not self.workflow_entry_ready:
            self.last_proc = None
            return {
                "schema": 1,
                "status": "ERROR",
                "reason": "workflow_entry_missing",
                "data": {"path": str(WORKFLOW_PY)},
                "next": [],
            }
        request = {
            "schema": 1,
            "epic": epic,
            "actor": actor,
            "requestId": request_id or f"w01-{op}-{id(self)}",
            "expectedSeq": expected_seq,
            "payload": payload,
        }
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

    def config(
        self,
        *,
        config_path: str = ".cursor/workflow.json",
        capabilities: dict[str, Any] | None = None,
        actor: str = "owner",
        request_id: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "configPath": config_path,
            "capabilities": capabilities or self.capabilities,
        }
        return self.run_op("config", payload, actor=actor, request_id=request_id)

    def create_launch(self, *, request_id: str | None = None) -> dict[str, Any]:
        """Чтение config и сохранение копии на стенде (отдельно от фабрики продукта)."""
        self._launch_counter += 1
        rid = request_id or f"w01-launch-{self._launch_counter}"
        return self.config_into_stand(f"launch-{self._launch_counter}", request_id=rid)

    def config_into_stand(self, label: str, *, request_id: str | None = None, **kwargs: Any) -> dict[str, Any]:
        response = self.config(request_id=request_id, **kwargs)
        if response.get("status") == "OK":
            data = response.get("data") or {}
            snap = require_config_snapshot(response)
            digest = data.get("digest")
            if not isinstance(digest, str) or not digest:
                raise AssertionError(f"OK без digest: {response!r}")
            assert_digest_matches_snapshot(digest, snap)
            self.stand.persist(label, snap, digest)
        return response

    def read_snapshot_at(self, rel_path: str) -> dict[str, Any]:
        if not (self.root / rel_path).is_file():
            raise AssertionError(f"файл снимка отсутствует: {rel_path!r}")
        return json.loads((self.root / rel_path).read_text(encoding="utf-8"))

    def tree_fingerprint(self) -> frozenset[str]:
        skip = {".git"}
        paths: set[str] = set()
        for path in sorted(self.root.rglob("*")):
            rel = path.relative_to(self.root).as_posix()
            if any(part in skip for part in path.parts):
                continue
            if path.is_file():
                paths.add(rel)
        return frozenset(paths)