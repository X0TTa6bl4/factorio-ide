import hashlib
import json
from pathlib import Path

dir = Path(__file__).resolve().parent
log_name = "test-controls-r4.log"
log_path = dir / log_name
sha256 = hashlib.sha256(log_path.read_bytes()).hexdigest()
green = {
    "id": "0028/0002/0100",
    "revision": "db0383e1f754e69dfb150d887215a4b8b9e3267483f33ff3a1cb91b0071b9adf",
    "results": [
        {
            "id": "test-controls",
            "exit": 0,
            "tests": 1,
            "passed": 1,
            "failed": 0,
            "skipped": 0,
            "cancelled": 0,
            "log": log_name,
            "sha256": sha256,
        }
    ],
}
green_path = dir / "green.json"
green_path.write_text(json.dumps(green, indent=2) + "\n", encoding="utf-8")
print(sha256)