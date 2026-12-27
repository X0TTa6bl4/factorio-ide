import { natural, record, sameData, sameScope, validRevision, validSnapshot } from "./snapshot.js";
import { applyConfirmed } from "./change.js";
import { createCompiler } from "./configuration.js";

export { createAssistant } from "./assistant.js";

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
  const compile = createCompiler(catalog, facts.value, parameters);
  let base;
  let previous;
  let publication;

  function snapshot(next) {
    if (!validSnapshot(next)) return fault("invalid-input");
    if (base) {
      if (!sameScope(base, next) || next.projectRevision < base.projectRevision) return fault("stale");
      if (next.projectRevision === base.projectRevision) {
        return sameData(base, next) ? ok(null) : fault("invalid-input");
      }
    }
    base = structuredClone(next);
    previous = undefined;
    publication = undefined;
    return ok(null);
  }

  function change(packet) {
    if (!base) return fault("not-ready");
    const revision = base.projectRevision;
    const error = applyConfirmed(base, packet, previous);
    if (error) return fault(error);
    if (base.projectRevision !== revision) {
      previous = structuredClone(packet);
      publication = undefined;
    }
    return ok(null);
  }

  async function analyze(revision, profile, version) {
    if (!base) return fault("not-ready");
    if (!validRevision(revision)) return fault("invalid-input");
    if (!sameScope(base, revision) || revision.projectRevision !== base.projectRevision) return fault("stale");
    if (profile !== base.content.profile || profile !== catalog.profile) return fault("invalid-input");
    if (typeof version !== "string" || !version) return fault("invalid-input");
    if (version !== catalog.version) return fault("unsupported-version");
    const analysis = compile(base);
    const analysisId = crypto.randomUUID();
    publication = { analysisId, sources: structuredClone(analysis.sources ?? []) };
    return ok({ ...revision, analysisId, ...analysis });
  }

  function resolve(analysisId, target) {
    if (!publication || publication.analysisId !== analysisId) return fault("stale");
    if (!record(target, ["deviceId", "networkId", "direction", "color"])) return fault("invalid-input");
    const entry = publication.sources.find((entry) => sameData(entry.target, target));
    return entry ? ok({ ...entry.source }) : fault("unknown-id");
  }

  return ok(Object.freeze({ snapshot, change, analyze, resolve }));
}
