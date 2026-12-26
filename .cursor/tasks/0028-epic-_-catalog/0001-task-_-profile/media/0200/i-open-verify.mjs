import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../../../");
const { openProfile } = await import(pathToFileURL(path.join(root, "src/catalog/profile.js")).href);

function loadFactory(mainPath, qualitiesPath) {
  const main = JSON.parse(readFileSync(path.join(root, mainPath), "utf8"));
  const qualities = JSON.parse(readFileSync(path.join(root, qualitiesPath), "utf8"));
  return {
    main,
    qualities,
    async load(relPath) {
      if (relPath === mainPath) return this.main;
      if (relPath === qualitiesPath) return this.qualities;
      throw new Error(`unexpected path ${relPath}`);
    },
  };
}

const mainPath = "data/signal-catalog/2.1.24/space-age.json";
const qualitiesPath = "data/signal-catalog/2.1.24/space-age-qualities.json";

const cases = [
  {
    name: "epic.level=5 при legendary=5",
    apply(q) {
      const epic = q.entries.find((e) => e.prototypeId === "quality/epic");
      epic.level.value = 5;
    },
  },
  {
    name: "uncommon.level=9",
    apply(q) {
      const uncommon = q.entries.find((e) => e.prototypeId === "quality/uncommon");
      uncommon.level.value = 9;
    },
  },
  {
    name: "удалить quality/legendary",
    apply(q) {
      q.entries = q.entries.filter((e) => e.prototypeId !== "quality/legendary");
    },
  },
  {
    name: "rare.prototypeId=quality/wrong",
    apply(q) {
      const rare = q.entries.find((e) => e.prototypeId === "quality/rare");
      rare.prototypeId = "quality/wrong";
    },
  },
  {
    name: "rare.gameName=wrong",
    apply(q) {
      const rare = q.entries.find((e) => e.prototypeId === "quality/rare");
      rare.gameName = "wrong";
    },
  },
  {
    name: "legendary role=technical level=3",
    apply(q) {
      const legendary = q.entries.find((e) => e.prototypeId === "quality/legendary");
      legendary.role = "technical";
      legendary.level.value = 3;
    },
  },
  {
    name: "qualities без schemaVersion",
    apply(q) {
      delete q.schemaVersion;
    },
  },
  {
    name: "main без schemaVersion",
    applyMain(m) {
      delete m.schemaVersion;
    },
  },
  {
    name: "I-QUAL uncommon role=technical level=9",
    apply(q) {
      const uncommon = q.entries.find((e) => e.prototypeId === "quality/uncommon");
      uncommon.role = "technical";
      uncommon.level.value = 9;
    },
  },
  {
    name: "I-QUAL rare role=technical и epic.level=2",
    apply(q) {
      const rare = q.entries.find((e) => e.prototypeId === "quality/rare");
      rare.role = "technical";
      const epic = q.entries.find((e) => e.prototypeId === "quality/epic");
      epic.level.value = 2;
    },
  },
];

let failed = 0;
const originals = [
  ["space-age", mainPath, qualitiesPath],
  ["base", "data/signal-catalog/2.1.24/base.json", "data/signal-catalog/2.1.24/base-qualities.json"],
];
for (const [profile, mPath, qPath] of originals) {
  const factory = loadFactory(mPath, qPath);
  const result = await openProfile(profile, factory.load.bind(factory));
  const ok = result.ok === true && result.value?.profile === profile;
  console.log(`${ok ? "PASS" : "FAIL"} исходный ${profile} -> ok=${result.ok}`);
  if (!ok) failed += 1;
}

for (const variant of cases) {
  const factory = loadFactory(mainPath, qualitiesPath);
  if (variant.applyMain) {
    variant.applyMain(factory.main);
  } else {
    variant.apply(factory.qualities);
  }
  const result = await openProfile("space-age", factory.load.bind(factory));
  const ok = result.ok === false && result.error?.code === "invalid-catalog" && result.value === undefined;
  const line = `${ok ? "PASS" : "FAIL"} ${variant.name} -> ok=${result.ok} code=${result.error?.code ?? "n/a"} hasValue=${result.value !== undefined}`;
  console.log(line);
  if (!ok) failed += 1;
}

if (failed > 0) {
  process.exit(1);
}