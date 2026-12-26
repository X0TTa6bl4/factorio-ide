"""Запись проверенного изменения под блокировкой каталога задач."""
from datetime import date
import os
import re
from tempfile import NamedTemporaryFile

from .check import check
from .tasks import require


def replace(path, text):
    with NamedTemporaryFile(dir=path.parent, delete=False) as f:
        try:
            f.write(text.encode())
            f.close()
            os.chmod(f.name, path.stat().st_mode)
            os.replace(f.name, path)
        finally:
            if os.path.exists(f.name):
                os.unlink(f.name)


def change(item, state, dry_run):
    if state == "done":
        check(item)
    owner = item.parent
    while owner:
        require(owner.fields["status"] not in ("cancelled", "done") or
                item.fields["status"] == state, "Сначала открой родителя")
        owner = owner.parent
    head = item.text[:len(item.text)-len(item.body)]
    values = dict(status=state, updated=date.today().isoformat())
    if state != item.fields["status"]:
        for field, value in values.items():
            head, n = re.subn(r"^(" + field + r":[ \t]*)[^ \t\r\n#]+", r"\g<1>" + value, head, flags=re.M)
            require(n == 1, f"Нужно поле {field}")
    edits = [(item, head + item.body)]
    if item.parent:
        _, flag, pos = item.parent.rows()[item.key[-4:]]
        require(flag is not None, "Нужна строка карты с отметкой")
        old = item.parent.text
        mark = "x" if state == "done" else " "
        if flag.lower() != mark:
            edits.append((item.parent, old[:pos] + mark + old[pos+1:]))
    changes = [(obj, text) for obj, text in edits if obj.text != text]
    if not dry_run:
        written = []
        try:
            for obj, text in changes:
                require(obj.path.read_bytes() == obj.text.encode(), f"Изменился файл {obj.path}")
                replace(obj.path, text)
                written.append(obj)
        except BaseException:
            for obj in reversed(written):
                replace(obj.path, obj.text)
            raise
    return dict(id=item.key, status=state, dryRun=dry_run, files=[str(obj.path) for obj, _ in changes])
