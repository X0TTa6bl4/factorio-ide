import hashlib
import json
import pathlib

impl = pathlib.Path(__file__).resolve().parent
obj = {
    "id": "0028/0004",
    "revision": "8fdc2df3bc1162c3793811715520be5ea6be95b5baec1b4412298fbaba051991",
    "results": [
        {
            "id": "suite",
            "log": "suite.log",
            "exit": 0,
            "tests": 79,
            "passed": 79,
            "failed": 0,
            "skipped": 0,
            "cancelled": 0,
            "sha256": "d5c82b10b804f464635f0598fba86b411ff511b49a42c157720ed2fbc4514c76",
        },
        {
            "id": "full",
            "log": "full.log",
            "exit": 0,
            "tests": 168,
            "passed": 168,
            "failed": 0,
            "skipped": 0,
            "cancelled": 0,
            "sha256": "cb6af88e4a649ddcccaf0ba620c30629f078097b4b6d3569a5e8443d5a5e8e4a",
        },
        {
            "id": "architecture",
            "log": "architecture.log",
            "exit": 0,
            "tests": 10,
            "passed": 10,
            "failed": 0,
            "skipped": 0,
            "cancelled": 0,
            "sha256": "50bd3eec62ac82473cc3df8e95c320023fe335cdaf2e0db2a020ab60f4b30d9e",
        },
        {
            "id": "registry",
            "log": "registry.log",
            "exit": 0,
            "tests": 1,
            "passed": 1,
            "failed": 0,
            "skipped": 0,
            "cancelled": 0,
            "sha256": "acf4c425934302c250d864d439b37cd23cb2058869305219322e2e3153c809fe",
        },
        {
            "id": "audit",
            "log": "audit.log",
            "exit": 0,
            "tests": 4,
            "passed": 4,
            "failed": 0,
            "skipped": 0,
            "cancelled": 0,
            "sha256": "76020305ff10fc0f9606772f1e47f31721a8c5d4b76994b4497f119ba295b710",
        },
    ],
}
path = impl / "green.json"
path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(hashlib.sha256(path.read_bytes()).hexdigest())