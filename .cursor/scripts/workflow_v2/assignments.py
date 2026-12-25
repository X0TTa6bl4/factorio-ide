"""Формирование назначений, register и участники launch (WF-05)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .config import evaluate_config, load_config_file
from .digest import digest_for_config
from .envelope import response_envelope, validate_capabilities_shape
from .json_strict import JsonStrictError
from .paths import resolve_inside_root


ASSIGNMENT_FIELDS = frozenset(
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
        "action",
        "workflow",
        "configDigest",
        "replay",
    }
)

_REGISTER_IDENTITY = frozenset(
    {"modelId", "role", "assignment", "launch", "revision", "chatId"}
)


def _admissions(state: dict[str, Any], task: str) -> dict[str, Any]:
    bucket = (state.get("admissions") or {}).get(task)
    return bucket if isinstance(bucket, dict) else {}


def participants_for_launch(state: dict[str, Any], launch: str) -> dict[str, Any]:
    all_p = state.get("participants")
    if not isinstance(all_p, dict):
        return {}
    bucket = all_p.get(launch)
    return bucket if isinstance(bucket, dict) else {}


def config_digest_binding(state: dict[str, Any], launch: str) -> str | None:
    binding = state.get("configBinding")
    if not isinstance(binding, dict):
        return None
    if binding.get("launch") != launch:
        return None
    digest = binding.get("digest")
    return digest if isinstance(digest, str) else None


def evaluate_assignment_config(
    root: Path,
    *,
    config_path: str | None,
    capabilities: dict[str, Any] | None,
) -> tuple[str | None, str | None, dict[str, Any] | None, list[str]]:
    """(digest, reason, snapshot, unavailable_models) — reason set when BLOCKED."""
    if not isinstance(config_path, str) or not isinstance(capabilities, dict):
        return None, "capabilities_required", None, []
    cap_err = validate_capabilities_shape(capabilities)
    if cap_err is not None:
        return None, cap_err, None, []
    resolved = resolve_inside_root(root, config_path)
    if resolved is None or not resolved.is_file():
        return None, "config_path", None, []
    try:
        config = load_config_file(resolved)
    except (JsonStrictError, OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None, "config_parse", None, []
    outcome = evaluate_config(actor="owner", config=config, capabilities=capabilities)
    if outcome.status == "BLOCKED":
        return None, outcome.reason or "model_unavailable", None, outcome.unavailable_models or []
    if outcome.status != "OK" or outcome.snapshot is None:
        return None, outcome.reason or "config_denied", None, outcome.unavailable_models or []
    digest = digest_for_config(outcome.snapshot)
    return digest, None, outcome.snapshot, outcome.unavailable_models or []


def strict_phase_after_gate(
    state: dict[str, Any],
    *,
    task: str,
) -> tuple[str, str, str, str] | None:
    """phase, step, role, action after transition gate passed."""
    adm = _admissions(state, task)
    if not adm.get("testsPass") or not adm.get("manifestChecked"):
        if adm.get("returnedStep") and adm.get("returnReason"):
            step = str(adm.get("returnedStep") or "0100")
            return "TESTS", step, "executor", "EXECUTE_TESTS"
        return None
    if adm.get("fixPending") and adm.get("lastReviewVerdict") == "CHANGES_REQUIRED":
        return "FIX", "0100", "executor", "EXECUTE_FIX"
    if not adm.get("testsReviewPass"):
        return "REVIEW_TESTS", "0100", "reviewer", "REVIEW_TESTS"
    if not adm.get("implementationStarted"):
        return "IMPLEMENTATION", "0200", "executor", "EXECUTE"
    if not adm.get("implementationReviewPass"):
        return "REVIEW_IMPLEMENTATION", "0200", "reviewer", "REVIEW_IMPLEMENTATION"
    return "IMPLEMENTATION", "0200", "executor", "EXECUTE"


def standard_assignment_intent(
    state: dict[str, Any],
    *,
    task: str,
    task_status: str,
    task_root: Path | None = None,
) -> tuple[str, str, str, str] | None:
    adm = _admissions(state, task)
    if task_status == "planned":
        if not adm.get("combinedReviewPass") and adm.get("finalGreen") and not adm.get("combinedReviewPort"):
            return "REVIEW_COMBINED", "0300", "reviewer", "REVIEW_COMBINED"
        return None
    if adm.get("returnedStep") and adm.get("returnReason"):
        step = str(adm.get("returnedStep") or "0300")
        return "FIX", step, "executor", "EXECUTE_FIX"
    if adm.get("finalGreen") is False:
        return "TESTS", str(adm.get("returnedStep") or "0100"), "executor", "EXECUTE_TESTS"
    if not adm.get("combinedReviewPass") and (
        adm.get("testsPass") or adm.get("lightEvidence")
    ):
        step = str(adm.get("returnedStep") or "0100")
        return "REVIEW_COMBINED", step, "reviewer", "REVIEW_COMBINED"
    return "IMPLEMENTATION", "0200", "executor", "EXECUTE"


def _chat_used_in_prior_launches(state: dict[str, Any], launch: str, chat_id: str | None) -> bool:
    if not chat_id:
        return False
    participants = state.get("participants")
    if not isinstance(participants, dict):
        return False
    for launch_key, bucket in participants.items():
        if launch_key == launch or not isinstance(bucket, dict):
            continue
        for info in bucket.values():
            if isinstance(info, dict) and info.get("chatId") == chat_id:
                return True
    return False


def pick_chat_id(
    state: dict[str, Any],
    *,
    launch: str,
    task: str,
    role: str,
    adm: dict[str, Any],
    profile: dict[str, Any] | None,
) -> str | None:
    launch_p = participants_for_launch(state, launch)
    role_p = launch_p.get(role)
    if isinstance(role_p, dict) and isinstance(role_p.get("chatId"), str):
        return role_p["chatId"]
    if role == "executor" and isinstance(adm.get("executorChatId"), str):
        return adm["executorChatId"]
    if role == "reviewer" and isinstance(adm.get("reviewerChatId"), str):
        return adm["reviewerChatId"]
    if isinstance(profile, dict):
        chats = profile.get("chats")
        if isinstance(chats, dict) and isinstance(chats.get(role), str):
            return chats[role]
    return None


def model_for_role(snapshot: dict[str, Any], role: str) -> str | None:
    roles = snapshot.get("roles")
    models = snapshot.get("models")
    if not isinstance(roles, dict) or not isinstance(models, dict):
        return None
    key = roles.get(role)
    if not isinstance(key, str):
        return None
    mid = models.get(key)
    return mid if isinstance(mid, str) else None


def write_prompt_file(
    root: Path,
    rel_path: str,
    *,
    body: dict[str, Any],
) -> None:
    resolved = resolve_inside_root(root, rel_path)
    if resolved is None:
        raise OSError("prompt_path_outside_root")
    resolved.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(body, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    resolved.write_text(text, encoding="utf-8")


def build_assignment_package(
    root: Path,
    *,
    state: dict[str, Any],
    task: str,
    workflow: str,
    launch: str,
    assignment_id: str,
    phase: str,
    step: str,
    role: str,
    action: str,
    config_digest: str,
    snapshot: dict[str, Any],
    adm: dict[str, Any],
    profile: dict[str, Any] | None,
    seq: int,
) -> dict[str, Any]:
    model_id = model_for_role(snapshot, role) or ""
    chat_id = pick_chat_id(state, launch=launch, task=task, role=role, adm=adm, profile=profile)
    base_chat = "G-rev" if role == "reviewer" else "C-ex"
    if launch != "L1" and (not chat_id or chat_id == base_chat or _chat_used_in_prior_launches(state, launch, chat_id)):
        chat_id = f"{base_chat}-{launch}"
    phase_upper = str(phase or "").upper()
    launch_budgets = state.get("launchBudgets") if isinstance(state.get("launchBudgets"), dict) else {}
    launch_bucket = launch_budgets.get(launch) if isinstance(launch_budgets, dict) else None
    if phase_upper in ("IMPLEMENTATION", "REVIEW_IMPLEMENTATION"):
        attempt = int(adm.get("implementationAttempt") or adm.get("attempt") or state.get("attempt") or 1)
    elif isinstance(launch_bucket, dict):
        attempt = int(launch_bucket.get("attemptsConsumed") or 0) + 1
    else:
        attempt = int(adm.get("attempt") or state.get("attempt") or 1)
    review_index = int(adm.get("reviewIndex") or state.get("reviewIndex") or 1)
    task_dir = profile.get("taskDir") if isinstance(profile, dict) else None
    if not isinstance(task_dir, str):
        task_dir = f".cursor/tasks/9001-epic-_-workflow-stand/{task[:4]}-task"
    prompt_rel = f"{task_dir}/media/queue/prompts/{assignment_id}.json"
    result_rel = f"{task_dir}/media/{step}/implementation/results/{assignment_id}.json"
    write_scope = profile.get("writeScope") if isinstance(profile, dict) else f"{task_dir}/"
    if not isinstance(write_scope, str):
        write_scope = f"{task_dir}/"
    prompt_body = {
        "schema": 1,
        "task": task,
        "phase": phase,
        "role": role,
        "action": action,
        "configDigest": config_digest,
        "inputs": adm.get("promptInputs") or [],
        "criteria": adm.get("criteriaRefs") or [],
        "cases": adm.get("caseRefs") or [],
        "limitSeconds": int((snapshot.get("timeouts") or {}).get("targeted") or 180),
        "expected": adm.get("expectedResult") or "GREEN",
    }
    write_prompt_file(root, prompt_rel, body=prompt_body)
    pkg = {
        "assignment": assignment_id,
        "launch": launch,
        "task": task,
        "step": step,
        "phase": phase,
        "role": role,
        "modelId": model_id,
        "chatMode": "agent",
        "chatId": chat_id,
        "attempt": attempt,
        "reviewIndex": review_index,
        "revision": config_digest,
        "writeScope": write_scope,
        "promptPath": prompt_rel,
        "resultPath": result_rel,
        "action": action,
        "workflow": workflow,
        "configDigest": config_digest,
        "replay": False,
    }
    return pkg


def assignment_response(
    *,
    seq: int,
    package: dict[str, Any],
    publish: bool = True,
) -> dict[str, Any]:
    action = package.get("action") or "EXECUTE"
    exec_action = "EXECUTE" if action in {"EXECUTE", "EXECUTE_FIX", "EXECUTE_TESTS"} else action
    return response_envelope(
        status="OK",
        reason="reserved",
        action=exec_action,
        seq=seq,
        data=package,
        next_ops=[],
    )


def wait_active_response(
    *,
    seq: int,
    state: dict[str, Any],
    launch: str,
) -> dict[str, Any]:
    pkg = state.get("activePackage")
    data: dict[str, Any] = {
        "assignment": state.get("assignment"),
        "launch": launch,
        "replay": True,
    }
    if isinstance(pkg, dict):
        data.update({k: pkg[k] for k in ("phase", "step", "role", "action", "chatId") if k in pkg})
    return response_envelope(
        status="WAIT",
        reason="active",
        action="WAIT",
        seq=seq,
        data=data,
        next_ops=["register", "resume"],
    )


def validate_register_against_package(
    active: dict[str, Any],
    payload: dict[str, Any],
    *,
    state: dict[str, Any],
) -> str | None:
    assignment_id = str(active.get("assignment") or "")
    registered = (state.get("registeredAgents") or {}).get(assignment_id)
    if not registered:
        for field in ("modelId", "role"):
            if field not in payload or payload.get(field) != active.get(field):
                return "register_identity_mismatch"
        if "chatId" in payload and active.get("chatId") and payload.get("chatId") != active.get("chatId"):
            return "register_identity_mismatch"
    for field in _REGISTER_IDENTITY:
        if field not in payload:
            continue
        active_val = active.get(field)
        if field == "chatId" and not active_val:
            continue
        if payload[field] != active_val:
            return "register_identity_mismatch"
    new_chat = payload.get("chatId")
    active_chat = active.get("chatId")
    if isinstance(new_chat, str) and isinstance(active_chat, str) and new_chat != active_chat:
        role = active.get("role")
        launch = str(active.get("launch") or "L1")
        used = participants_for_launch(state, launch)
        for other_role, info in used.items():
            if other_role == role:
                continue
            if isinstance(info, dict) and info.get("chatId") == new_chat:
                return "chat_role_conflict"
    return None


def apply_register(
    state: dict[str, Any],
    *,
    package: dict[str, Any],
    payload: dict[str, Any],
) -> dict[str, Any]:
    launch = str(package.get("launch") or state.get("launch") or "L1")
    role = str(package.get("role") or "executor")
    chat_id = payload.get("chatId") if isinstance(payload.get("chatId"), str) else package.get("chatId")
    model_id = payload.get("modelId") if isinstance(payload.get("modelId"), str) else package.get("modelId")
    state = dict(state)
    participants = dict(state.get("participants") or {})
    launch_bucket = dict(participants.get(launch) or {})
    launch_bucket[role] = {
        "chatId": chat_id,
        "modelId": model_id,
        "assignment": package.get("assignment"),
    }
    participants[launch] = launch_bucket
    state["participants"] = participants
    state["registers"] = int(state.get("registers") or 0) + 1
    agent_id = payload.get("agentId")
    if isinstance(agent_id, str) and agent_id:
        reg_agents = dict(state.get("registeredAgents") or {})
        assignment_id = str(package.get("assignment") or state.get("assignment") or "")
        if assignment_id:
            reg_agents[assignment_id] = agent_id
        state["registeredAgents"] = reg_agents
    phase = package.get("phase")
    task = package.get("task")
    if isinstance(task, str) and isinstance(phase, str):
        adm_all = dict(state.get("admissions") or {})
        bucket = dict(_admissions(state, task))
        if phase in ("REVIEW_TESTS", "REVIEW_COMBINED"):
            if phase == "REVIEW_TESTS":
                bucket["testsReviewRegistered"] = True
            else:
                bucket["combinedReviewRegistered"] = True
            if payload.get("reviewPass") is True or payload.get("verdict") == "PASS":
                if phase == "REVIEW_TESTS":
                    bucket["testsReviewPass"] = True
                else:
                    bucket["combinedReviewPass"] = True
        elif phase == "IMPLEMENTATION":
            bucket["implementationStarted"] = True
            bucket.setdefault("implementationAttempt", int(package.get("attempt") or 1))
        elif phase == "REVIEW_IMPLEMENTATION":
            bucket["implementationReviewRegistered"] = True
            if payload.get("reviewPass") is True or payload.get("verdict") == "PASS":
                bucket["implementationReviewPass"] = True
        adm_all[task] = bucket
        state["admissions"] = adm_all
    return state


def clear_participants_new_launch(state: dict[str, Any], new_launch: str) -> dict[str, Any]:
    state = dict(state)
    participants = dict(state.get("participants") or {})
    participants[new_launch] = {}
    state["participants"] = participants
    state["assignment"] = None
    state.pop("activePackage", None)
    return state


def deny_reuse_previous_chat(
    state: dict[str, Any],
    *,
    launch: str,
    previous_launch: str,
    chat_id: str | None,
) -> bool:
    if not chat_id:
        return False
    prev = participants_for_launch(state, previous_launch)
    for info in prev.values():
        if isinstance(info, dict) and info.get("chatId") == chat_id:
            return True
    return False


def recover_chat_assignment(
    state: dict[str, Any],
    *,
    task: str,
    role: str,
    launch: str,
    adm: dict[str, Any],
    new_chat_id: str,
) -> dict[str, Any] | None:
    if not adm.get("chatLossConfirmed"):
        return None
    if adm.get("externalCallOutcome") != "completed":
        return None
    ctx = adm.get("recoveryContext")
    if not isinstance(ctx, dict):
        return None
    return {
        "role": role,
        "chatId": new_chat_id,
        "launch": launch,
        "task": task,
        "recovery": True,
        "summaryPath": ctx.get("summaryPath"),
        "openIds": ctx.get("openIds") or [],
        "decisions": ctx.get("decisions") or [],
        "revision": ctx.get("revision"),
    }