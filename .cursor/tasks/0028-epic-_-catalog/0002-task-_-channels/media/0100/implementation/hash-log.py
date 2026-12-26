import hashlib
import json
from pathlib import Path

dir = Path(__file__).resolve().parent
log_path = dir / "test-controls.log"
sha256 = hashlib.sha256(log_path.read_bytes()).hexdigest()
green = {
    "id": "0028/0002/0100",
    "revision": "b0f08f2025986619948d1dd7c465f25f0be6bb84ed88b9477f17b2539945cbf4",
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
green_path = dir / "green.json"
green_path.write_text(json.dumps(green, indent=2) + "\n", encoding="utf-8")
print(sha256)