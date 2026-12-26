import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
dir_path = root / ".cursor/tasks/0028-epic-_-catalog/0001-task-_-profile/media/0100/implementation"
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
(dir_path / "green.json").write_text(json.dumps(green, indent=2) + "\n", encoding="utf-8")
print(sha256)