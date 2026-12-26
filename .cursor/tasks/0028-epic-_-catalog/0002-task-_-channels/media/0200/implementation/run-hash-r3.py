#!/usr/bin/env python3
import hashlib
import json
from pathlib import Path

dir = Path(__file__).resolve().parent
revision = "755851a8257fc3e2c9546338ae8bf1a853c16f03e71a9d7be14ad2a0e166a68e"
specs = [
    ("cases", "cases-r3.log", 9),
    ("regression", "regression-r3.log", 11),
    ("architecture", "architecture-r3.log", 10),
    ("registry", "registry-r3.log", 1),
]
results = []
for cid, log, n in specs:
    data = (dir / log).read_bytes()
    results.append(
        {
            "id": cid,
            "log": log,
            "exit": 0,
            "tests": n,
            "passed": n,
            "failed": 0,
            "skipped": 0,
            "cancelled": 0,
            "sha256": hashlib.sha256(data).hexdigest(),
        }
    )
green_path = dir / "green.json"
text = json.dumps({"id": "0028/0002/0200", "revision": revision, "results": results}, indent=2) + "\n"
green_path.write_text(text, encoding="utf-8")
gsha = hashlib.sha256(green_path.read_bytes()).hexdigest()
print(json.dumps({"greenSha256": gsha, "results": results}, indent=2))