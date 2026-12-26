"""Чтение плоских полей Markdown и карт. Все пути относительно текущего проекта."""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import re

ROOT = Path(".cursor/tasks")
STATES = ("draft", "planned", "in-progress", "blocked", "done", "cancelled")
ROW = re.compile(r"^(?:- \[(?P<flag>[ xX])\] |\| )\[([0-9]{4})\b[^]]*\]\(([^)]+\.md)\)", re.M)


def require(ok, reason):
    if not ok:
        raise ValueError(str(reason))


def safe(path):
    path = Path(path)
    require(path.parts and not path.is_absolute() and ".." not in path.parts and ".git" not in path.parts
            and all(not p.is_symlink() for p in (path, *path.parents)), f"Небезопасный путь {path}")
    return path


def one(paths, label):
    matches = list(paths)
    require(len(matches) == 1, f"Ожидался один путь для {label}, найдено {len(matches)}")
    return safe(matches[0])


def section(body, name):
    matches = list(re.finditer(r"^## " + re.escape(name) + r"[ \t]*\r?\n(.*?)(?=^## |\Z)", body, re.M | re.S))
    require(len(matches) <= 1, f"Повтор раздела {name}")
    return matches[0] if matches else None


@dataclass
class Item:
    key: str
    path: Path
    parent: Item | None
    text: str
    fields: dict
    body: str

    @property
    def media(self):
        return safe(self.path.parent / "media" / self.path.name[:4])

    def values(self, field):
        raw = self.fields.get(field)
        values = [v.strip() for v in raw.split(",")] if raw else []
        require(all(values) and len(values) == len(set(values)), f"Некорректный список {field}")
        return values

    def rows(self):
        title = "Карта задач" if self.fields["type"] == "epic" else "План"
        group = section(self.body, title) or section(self.body, "Карта и зависимости")
        if not group:
            return {}
        result = {}
        for row in ROW.finditer(group[1]):
            flag, num, target = row.groups()
            require(num not in result and num != "0000", f"Повтор номера или 0000 в карте {self.path}")
            path = safe(self.path.parent / target)
            require(path.parent == self.path.parent or path.parent.parent == self.path.parent, path)
            offset = len(self.text) - len(self.body) + group.start(1) + row.start("flag")
            result[num] = (path, flag, offset)
        return result

    def children(self):
        if self.fields["type"] in ("subtask", "fix-up"):
            return []
        if self.fields["type"] == "epic":
            actual = self.path.parent.glob("[0-9][0-9][0-9][0-9]-*")
        else:
            actual = self.path.parent.glob("[0-9][0-9][0-9][0-9]-*.md")
        nums = [p.name[:4] for p in actual if p != self.path]
        rows = self.rows()
        require(sorted(nums) == sorted(rows), f"Состав карты расходится с каталогом {self.path}")
        return [load(self.key + "/" + n) for n in rows]

    def sibling(self, delta):
        if self.parent:
            nums = list(self.parent.rows())
            index = nums.index(self.key[-4:]) + delta
            if 0 <= index < len(nums):
                return self.parent.key + "/" + nums[index]
        return None


def load(key):
    require(re.fullmatch(r"[0-9]{4}(?:/[0-9]{4}){0,2}", key) and "0000" not in key.split("/"),
            f"Некорректный ID {key}")
    previous, _, num = key.rpartition("/")
    parent = load(previous) if previous else None
    base = parent.path.parent if parent else safe(ROOT)
    if parent and parent.fields["type"] != "epic":
        path = one(base.glob(num + "-*.md"), key)
        kinds = ("subtask", "fix-up")
    else:
        folder = one(base.glob(num + "-*"), key)
        path = one(folder.glob("0000-*.md"), key)
        kinds = ("task", "bug") if parent else ("epic", "task", "bug")
    text = path.read_bytes().decode("utf-8")
    match = re.match(r"---\r?\n(.*?)\r?\n---\r?\n", text, re.S)
    require(match, f"Нет заголовка {path}")
    fields = {}
    for line in match[1].splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        name, sep, value = line.partition(":")
        require(sep and re.fullmatch(r"[\w-]+", name) and name not in fields, f"Поле {line} в {path}")
        fields[name] = re.split(r"[ \t]+#", value, maxsplit=1)[0].strip()
    require(fields.get("type") in kinds and fields.get("status") in STATES, f"Тип или статус {path}")
    if parent:
        row = parent.rows().get(num)
        link = ("../" if parent.path.parent != path.parent else "") + parent.path.name
        require(row and row[0] == path and fields.get("parent") in (link, "./" + link),
                f"Карта или parent не совпадает для {path}")
    else:
        require("parent" not in fields, path)
    return Item(key, path, parent, text, fields, text[match.end():])
