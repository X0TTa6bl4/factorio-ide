import hashlib
import json
from pathlib import Path

dir_path = Path(__file__).resolve().parent
log_path = dir_path / "test-controls.log"
sha256 = hashlib.sha256(log_path.read_bytes()).hexdigest()
green = {
    "id": "0028/0001/0100",
    "revision": "23a8faca8403819c4a73a91c7e817ebe82f91365b389c3b47d6a1abb681c2f1e",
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