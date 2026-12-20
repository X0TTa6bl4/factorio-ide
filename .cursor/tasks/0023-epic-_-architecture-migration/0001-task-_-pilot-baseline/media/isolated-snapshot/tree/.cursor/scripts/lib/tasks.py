"""Общая работа с задачами в .cursor/tasks (frontmatter, пути)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class TaskDoc:
    path: Path
    frontmatter: dict[str, str]
    body: str

    @property
    def status(self) -> str:
        return self.frontmatter.get("status", "unknown")


def find_repo_root(start: Path | None = None) -> Path:
    cur = (start or Path.cwd()).resolve()
    for candidate in [cur, *cur.parents]:
        if (candidate / ".cursor" / "tasks").is_dir():
            return candidate
        if (candidate / "AGENTS.md").is_file():
            return candidate
    raise SystemExit("Не найден корень репозитория (.cursor/tasks или AGENTS.md)")


def tasks_dir(root: Path | None = None) -> Path:
    root = root or find_repo_root()
    return root / ".cursor" / "tasks"


FRONTMATTER_RE = re.compile(r"\A---\r?\n([\s\S]*?)\r?\n---\r?\n?", re.MULTILINE)


def parse_frontmatter(text: str) -> tuple[dict[str, str], str]:
    m = FRONTMATTER_RE.match(text)
    if not m:
        return {}, text
    fm: dict[str, str] = {}
    for line in m.group(1).splitlines():
        if not line.strip() or line.strip().startswith("#"):
            continue
        kv = re.match(r"^([\w-]+):\s*(.*)$", line)
        if kv:
            fm[kv.group(1)] = kv.group(2).strip()
    body = text[m.end() :]
    return fm, body


def format_frontmatter(fm: dict[str, str], key_order: list[str] | None = None) -> str:
    lines = ["---"]
    keys: list[str] = []
    if key_order:
        keys.extend(k for k in key_order if k in fm)
        keys.extend(k for k in fm if k not in keys)
    else:
        keys = list(fm.keys())
    for key in keys:
        lines.append(f"{key}: {fm[key]}")
    lines.append("---")
    return "\n".join(lines) + "\n"


def read_task_doc(path: Path) -> TaskDoc:
    text = path.read_text(encoding="utf-8")
    fm, body = parse_frontmatter(text)
    return TaskDoc(path=path, frontmatter=fm, body=body)


def write_task_doc(
    path: Path,
    fm: dict[str, str],
    body: str,
    key_order: list[str] | None = None,
) -> None:
    path.write_text(format_frontmatter(fm, key_order) + body, encoding="utf-8")


def patch_frontmatter(
    path: Path,
    updates: dict[str, str],
    *,
    touch_updated: bool = True,
) -> dict[str, str]:
    doc = read_task_doc(path)
    key_order = list(doc.frontmatter.keys())
    fm = dict(doc.frontmatter)
    fm.update(updates)
    if touch_updated:
        fm["updated"] = date.today().isoformat()
        if "updated" not in key_order:
            key_order.append("updated")
    write_task_doc(path, fm, doc.body, key_order)
    return fm


def list_epic_dirs(root: Path | None = None) -> list[Path]:
    td = tasks_dir(root)
    return sorted(
        p for p in td.iterdir() if p.is_dir() and re.match(r"^\d{4}-epic-", p.name)
    )


def resolve_epic_dir(epic_id: str | int, root: Path | None = None) -> Path:
    eid = str(epic_id).zfill(4)
    for p in list_epic_dirs(root):
        if p.name.startswith(f"{eid}-epic"):
            return p
    raise SystemExit(f"Эпик не найден: {epic_id}")


def resolve_top_task_dir(top_id: str | int, root: Path | None = None) -> Path:
    tid = str(top_id).zfill(4)
    td = tasks_dir(root)
    matches = [
        p
        for p in td.iterdir()
        if p.is_dir()
        and p.name.startswith(f"{tid}-")
        and "-epic-" not in p.name
    ]
    if len(matches) != 1:
        raise SystemExit(f"Верхнеуровневая задача неоднозначна или не найдена: {top_id}")
    return matches[0]


def task_root_file(task_dir: Path) -> Path | None:
    roots = list(task_dir.glob("0000-*.md"))
    return roots[0] if len(roots) == 1 else None


def child_task_dirs(epic_dir: Path) -> list[Path]:
    return sorted(
        p
        for p in epic_dir.iterdir()
        if p.is_dir() and re.match(r"^\d{4}-(task|bug)-", p.name)
    )


@dataclass
class TaskMeta:
    number: str
    slug: str
    dir: Path
    root_file: Path
    status: str
    rel_root: str
    epic: str | None
    epic_id: str | None = None
    scope: str = "epic"


def meta_from_dir(task_dir: Path, epic_label: str | None, root: Path) -> TaskMeta | None:
    root_file = task_root_file(task_dir)
    if not root_file:
        return None
    doc = read_task_doc(root_file)
    number = task_dir.name[:4]
    return TaskMeta(
        number=number,
        slug=task_dir.name,
        dir=task_dir,
        root_file=root_file,
        status=doc.status,
        rel_root=str(root_file.relative_to(root)),
        epic=epic_label,
    )


def resolve_task_roots(
    *,
    root: Path | None = None,
    epic: str | int | None = None,
    task: str | int | None = None,
    path: str | Path | None = None,
    all_in_epic: bool = False,
) -> list[Path]:
    """Найти 0000-*.md задач по параметрам."""
    root = root or find_repo_root()
    if path:
        p = Path(path)
        if not p.is_absolute():
            p = root / p
        if p.is_dir():
            rf = task_root_file(p)
            return [rf] if rf else []
        if p.name.startswith("0000-") and p.suffix == ".md":
            return [p]
        raise SystemExit(f"Не файл задачи: {p}")

    if epic is None and task is None:
        raise SystemExit("Укажите --epic/--task, --path или --all-in-epic")

    if epic is not None and all_in_epic:
        epic_dir = resolve_epic_dir(epic, root)
        out: list[Path] = []
        for d in child_task_dirs(epic_dir):
            rf = task_root_file(d)
            if rf:
                out.append(rf)
        return out

    if epic is not None and task is not None:
        epic_dir = resolve_epic_dir(epic, root)
        tid = str(task).zfill(4)
        for d in child_task_dirs(epic_dir):
            if d.name.startswith(f"{tid}-"):
                rf = task_root_file(d)
                return [rf] if rf else []
        raise SystemExit(f"Задача {task} не найдена в эпике {epic}")

    if task is not None and epic is None:
        td = resolve_top_task_dir(task, root)
        rf = task_root_file(td)
        return [rf] if rf else []

    raise SystemExit("Недостаточно параметров для поиска задачи")