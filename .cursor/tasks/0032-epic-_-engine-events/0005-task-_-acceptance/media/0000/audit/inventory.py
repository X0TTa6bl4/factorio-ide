"""Compare independent declarations against terminal records. No invocation of the runner."""
from collections import Counter
from pathlib import Path
import hashlib, json, re, sys

out = Path(__file__).resolve().parent
epic = out.parents[3]
root = epic.parents[2]
source = out.parent / "implementation"
def text(path):
    return path.read_text(encoding="utf8")

def save(name, lines):
    data = "\n".join(lines) + "\n"
    target = out / name
    if target.exists():
        assert text(target) == data, name
    else:
        target.write_text(data, encoding="utf8")

def suite(path):
    cmd = next(row for row in text(path).splitlines() if row.startswith("./dev/") and row.count("--file") > 10)
    return re.findall(r"--file (\S+)", cmd)

old = suite(next(epic.parent.glob("0031-*/0006-*/0000*.md")))
selected = suite(next(epic.glob("0005-*/0000*.md")))
extra = ["test/module/engine/event-program.test.mjs"] + [
    f"test/integration/engine/event-{part}.test.mjs" for part in ("runtime","turns","faults")]
assert len(old) == 22 and Counter(selected) == Counter(old + extra)
levels = "unit browser module viewmodel contract ui-component integration e2e performance".split()
actual = [str(p.relative_to(root)) for level in levels for p in (root/"test"/level).rglob("*.test.mjs")
          if p.name != "fail.test.mjs" and "browser/performance/editor-timing/" not in str(p)]
full = re.findall(r'"(test/.*?\.test\.mjs)"', text(root/"test/fixtures/runner-acceptance/expected-cleaned-suite.mjs"))
assert Counter(full) == Counter(actual) and len(set(full)) == 43

def names(path):
    code = text(root/path)
    items = re.findall(r'^test\("([^"]+)"', code, re.M)
    # The only generated outer declarations. Do not count fixture source inside template strings.
    if path.endswith("runtime-evidence.test.mjs"):
        items += [s.replace("$"+"{profile}", profile) for s in re.findall(r'^  test\(\x60([^\x60]+)\x60',code,re.M)
                  for profile in ("base","space-age")]
        items += re.findall(r'^    test\("([^"]+)"',code,re.M)
    if path.endswith("test-select.test.mjs"):
        items += [s.replace("$"+"{command}",cmd).replace("$"+"{file}",fn)
                  for s in re.findall(r'^ +test\(\x60([^\x60]+)\x60',code,re.M)
                  for cmd in ("test","test:select") for fn in (["empty","skipped"] if "{file}" in s else [""])]
    items += re.findall(r'^\s+await t\.test\("([^"]+)"',code,re.M)
    return items

groups = {"suite":selected, "full":full, "architecture":["test/unit/architecture.test.mjs"]}
assignment = {k:[(f,n) for f in files for n in names(f)] for k,files in groups.items()}
for k, count in [("suite",277),("full",420),("architecture",22)]:
    assert len(assignment[k]) == len(set(n for f,n in assignment[k])) == count
assignment["registry"] = [(f,n) for f,n in assignment["full"] if n.startswith("RUN-F4 ")]
assert len(assignment["registry"]) == 1
save("expected.tsv",["group\tpath\tname"]+[f"{k}\t{f}\t{n}" for k,items in assignment.items() for f,n in items])

modes = ("atomic","cooperative")
expected = []
def add(prefix, variants):
    for i, variants_i in enumerate(variants):
        for route in (["worker"] if prefix=="EF" and i>=8 else ["direct","worker"]):
            for mode in modes:
                for variant in variants_i.split():
                    expected.append(f"{prefix}-{i:02d} {route} {mode} {variant}")
add("EV",["default","default","default abstract super-plus","default reverse forbidden-peer-write","default","default",
    "default clear-signal","default","default","default nested-seq forbidden-address","default","default mutate-read",
    "i32-min i32-max pulse-i32-min pulse-i32-max over-max under-min float string pulse-over-max pulse-under-min pulse-float pulse-string pulse-dur-0 pulse-dur-neg pulse-dur-float pulse-max-safe pulse-over-safe pulse-two-steps",
    "default","default swapped default invalid-min-max-swap invalid-min-under invalid-max-over invalid-random-float-arg"])
lost = "lost-commit budget-lost-discard"
stall = "stall stall-revoke-failure stall-revoke-hang"
crash = "event-crash event-idle-crash simulation-crash"
add("EF",["default","fault","default","stepId runId commandId tick","copy duplicate unset-and-field NaN",
    "foreign-network unknown-signal above-i32 zero-duration","from to sentTick deliveryTick sequence type","budget",
    "before-commit after-commit","running-duplicate stored-decision different-input","default",lost,stall,crash,
    " ".join([lost,stall,crash])])
for mode in modes:
    expected.append("EW-00 "+mode+" production")
    for i, kinds in enumerate(["station syntax","next bad-base","discard","normal error held","99998 99999 100000",
        "99997 99998 99999","0 1 2","99998 99999 100000 dual fresh","cycle alias undefined function nan infinity network",
        "own inherited prototype constructor controller budget peer-field write-input undeclared-network init-network init-mail",
        "code original peer ports missing-main swapped device-mismatch extra missing-entry","station blocked byte",
        "no-confirmation supplier-off untrusted foreign-origin foreign-port","edge constructor main"],1):
        for kind in kinds.split():
            for probe in (["observed","native"] if 5<=i<=8 else ["observed"]):
                # EV-00 also exercises the EW-01 positive control.
                expected.extend([f"EW-{i:02d} {kind} {mode} {probe} production"] * (2 if i==1 else 1))
save("expected-variants.tsv",["multiplicity\tvariant"]+[f"{n}\t{v}" for v,n in sorted(Counter(expected).items())])

def events(log):
    return [(i,m[1]) for i,line in enumerate(log.splitlines(),1)
            if (m:=re.match(r"^\s*✔ (.+?) \([0-9.]+ms\)\s*$",line))]
def observations(log):
    return [(i,m[1]) for i,line in enumerate(log.splitlines(),1)
            if (m:=re.match(r"^ℹ (E[WFV]-\d\d [^{}]+?) ok(?:,| |$)",line))]
def same(a,b):
    x,y = Counter(a),Counter(b)
    assert x == y, ("missing", x-y, "extra", y-x)
def verified_cases():
    checks, logs = [], []
    for task in range(1,5):
        d=next(epic.glob(f"{task:04d}-*/media/0000/implementation"))
        green=json.loads(text(d/"green.json"))
        for result in green["results"]:
            path = d/result["log"]
            assert hashlib.sha256(path.read_bytes()).hexdigest()==result["sha256"]
            assert result["passed"]==result["tests"]>0 and not any(result[k] for k in ("failed","skipped","cancelled","exit"))
            checks.append(f"{green['id']}\t{green['revision']}\t{path.relative_to(epic)}\t{result['passed']}\t{result['sha256']}")
            if result["id"]=="cases":
                log=text(path)
                same(names(extra[task-1]), [n for _,n in events(log)])
                logs.append(log)
    save("accepted.tsv",["id\trevision\tlog\tpassed\tsha256"]+checks)
    same(expected,[n for log in logs for _,n in observations(log)])
    print("Previous cases: 56 names,",len(expected),"browser observations")
verified_cases()

for arg in sys.argv[1:]:
    group,name=arg.split("=",1)
    log=text(source/name)
    byName={n:f for f,n in assignment[group]}
    completed=events(log)
    if group=="full":
        # Isolated RUN-F7 embeds its own spec output. Validate its three
        # terminals against its fixture rows before subtracting this block.
        lines=log.splitlines()
        start=next(i for i,v in enumerate(lines,1) if v.startswith("RUN-F7 absent-e2e snapshot evidence"))
        end=lines.index("RUN-F7 empty-e2e events")+1
        inner=[n for i,n in completed if start<i<end]
        assigned=[v.split("\t")[1] for v in lines[start:end-1] if v.endswith("\tpass")]
        assert len(assigned)==3 and all(n.startswith("RUN-F7 —") for n in assigned)
        same(assigned,inner)
        assert "ℹ pass 3" in lines[start:end-1] and "ℹ fail 0" in lines[start:end-1]
        completed=[(i,n) for i,n in completed if not start<i<end]
    same(byName.keys(),[n for _,n in completed])
    for label,value in [("tests",len(byName)),("pass",len(byName)),("fail",0),("skipped",0),("cancelled",0),("todo",0)]:
        assert int(re.findall("^ℹ "+label+" (\\d+)",log,re.M)[-1])==value, label
    save(group+"-actual.tsv",["log\tline\tpath\tname"]+[f"{name}\t{i}\t{byName[n]}\t{n}" for i,n in completed])
    print(group,len(completed),"terminals")
    if group in ("suite","full"):
        variants=observations(log)
        same(expected,[n for _,n in variants])
        save(group+"-variants.tsv",["log\tline\tvariant"]+[f"{name}\t{i}\t{n}" for i,n in variants])
    if group=="suite":
        altered,count=re.subn(r"^✔ EW-12 (?=\([0-9.]+ms\))","✔ EW-11 ",log,count=1,flags=re.M)
        assert count==1
        bad=Counter(n for _,n in events(altered))
        good=Counter(byName.keys())
        assert sum(bad.values())==len(byName) and good-bad=={"EW-12":1} and bad-good=={"EW-11":1}
        # Preserve the byte-identical input except the single changed digit.
        save("suite-negative.log",altered.removesuffix("\n").split("\n"))
        save("sensitivity.txt",[f"{name}: {len(byName)}", "suite-negative.log: 277",
            "missing EW-12 x1", "unexpected EW-11 x1","same count, rejected by name multiplicities"])

# The 0031 suite is the accepted upstream observation list. Keep negative controls
# with mocked profiles separate from the actual production matrix.
def upstream(log):
    for i,line in enumerate(log.splitlines(),1):
        m=re.match(r"^ℹ (W[LCS]-.*? (?:production|fast-mock) PASS|WE-\d+ \w+ production ok|WP-\d+ PASS[^{}]*)(?:,|$)",line)
        if m:
            if "fast-mock PASS" in m[1]:
                assert m[1].startswith("WL-00") and "созданы и завершены 0" in line
            yield i,m[1]
prior = next(epic.parent.glob("0031-*/0006-*/media/0000/implementation/suite.log"))
reference=list(upstream(text(prior)))
assert len(reference)==268
for arg in sys.argv[1:]:
    group,name=arg.split("=",1)
    if group not in ("suite","full"):continue
    seen=list(upstream(text(source/name)))
    same([n for _,n in reference],[n for _,n in seen])
    save(group+"-workers.tsv",["log\tline\tobservation"]+[f"{name}\t{i}\t{n}" for i,n in seen])
