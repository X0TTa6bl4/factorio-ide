import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { STATION_SCHEME_ID } from "./station.mjs";
import { programFor, seal } from "./trusted-variant-publication.mjs";

const fixture = JSON.parse(readFileSync(new URL("./trusted-programs.json", import.meta.url), "utf8"));

// Конкретная выдача создаётся сервером до открытия браузерного контекста.
export async function supply({ testId, kind, executionProfile }) {
  const labels = { projectId: randomUUID(), sessionId: randomUUID(), projectRevision: fixture.projectRevision,
    analysisId: randomUUID(), schemeId: STATION_SCHEME_ID };
  const publication = { ...labels, program: programFor(testId, kind) };
  const expectedSeal = await seal(publication);
  const dataPath = fixture.preparationPath + labels.analysisId + ".json";
  const enabled = kind !== "supplier-off";
  const bootstrap = { labels, executionProfile, confirmed: kind !== "no-confirmation", provenance: kind !== "untrusted" };
  return { labels, publication, expectedSeal, dataPath, enabled, bootstrap };
}
