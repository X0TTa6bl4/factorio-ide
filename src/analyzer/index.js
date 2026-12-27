import { natural, record, sameContent, sameScope, validRevision, validSnapshot } from "./snapshot.js";
import { compileConfiguration } from "./configuration.js";

function ok(value) {
  return { ok: true, value };
}

function fault(code) {
  return { ok: false, error: { code, retryable: false } };
}

export function createAnalyzer(options) {
  if (!record(options, ["catalog"]) && !record(options, ["catalog", "world"])) return fault("invalid-input");
  const { catalog, world } = options;
  if (!catalog || !["base", "space-age"].includes(catalog.profile)
    || typeof catalog.version !== "string" || !catalog.version
    || !["getByKey", "validateSignal", "getEngineData"].every((key) => typeof catalog[key] === "function")) {
    return fault("invalid-input");
  }
  if (world !== undefined && (!record(world, ["origin", "dayLength"])
    || !natural(world.origin) || !natural(world.dayLength) || world.dayLength === 0)) return fault("invalid-input");
  const parameters = world && Object.freeze({ ...world });
  const facts = catalog.getEngineData();
  if (!facts.ok) return facts;
  let base;
  let schemeId;

  function snapshot(next) {
    if (!validSnapshot(next)) return fault("invalid-input");
    if (base) {
      if (!sameScope(base, next) || next.projectRevision < base.projectRevision) return fault("stale");
      if (next.projectRevision === base.projectRevision) {
        return sameContent(base, next) ? ok(null) : fault("invalid-input");
      }
    }
    base = structuredClone(next);
    schemeId = crypto.randomUUID();
    return ok(null);
  }

  async function analyze(revision, profile, version) {
    if (!base) return fault("not-ready");
    if (!validRevision(revision)) return fault("invalid-input");
    if (!sameScope(base, revision) || revision.projectRevision !== base.projectRevision) return fault("stale");
    if (profile !== base.content.profile || profile !== catalog.profile) return fault("invalid-input");
    if (typeof version !== "string" || !version) return fault("invalid-input");
    if (version !== catalog.version) return fault("unsupported-version");
    const analysis = compileConfiguration(base, catalog, facts.value, parameters, schemeId);
    return ok({ ...revision, analysisId: crypto.randomUUID(), ...analysis });
  }

  return ok(Object.freeze({ snapshot, analyze }));
}
