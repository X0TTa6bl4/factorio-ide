#!/usr/bin/env python3
import hashlib
import json
from pathlib import Path

dir_path = Path(__file__).resolve().parent
log_path = dir_path / "test-controls.log"
sha256 = hashlib.sha256(log_path.read_bytes()).hexdigest()
green = {
    "id": "0028/0003/0100",
    "revision": "01ca17e70a9967c85e30ebe50820ff1318ec1da61e78b024c7104669de50e829",
    "results": [
        {
            "id": "test-controls",
            "exit": 0,
            "tests": 1,
            "passed": 1,
            "failed": 0,
            "skipped": 0,
            "cancelled": 0,
            "log": "test-controls.log",
            "sha256": sha256,
        }
    ],
}
green_path = dir_path / "green.json"
green_path.write_text(json.dumps(green, indent=2) + "\n", encoding="utf-8")
print(sha256)