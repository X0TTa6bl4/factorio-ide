#!/usr/bin/env python3
"""Извлечь пути из preview-includes.md задачи."""
from __future__ import annotations

import re
import sys
from pathlib import Path


def main() -> int:
    path = Path(sys.argv[1])
    text = path.read_text(encoding="utf-8")
    for line in re.findall(r"\| \d+ \| `([^`]+)` \|", text):
        print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())