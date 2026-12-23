import { GOOD_GUARD_INPUT } from "./guard-input.mjs";

function sameSnap(a, b) {
  return a?.sha256 === b?.sha256 && a?.mtimeMs === b?.mtimeMs;
}

export function evaluateGuardFixture(input) {
  const cov = input.coverageArtifact ?? {};
  const ui = input.uiStructureCheck ?? {};
  const snap = input.writePathSnapshot ?? {};

  const coverageGuardPass =
    cov.lcovPresent &&
    cov.htmlPresent &&
    cov.unexecutedAllZero &&
    cov.executedMarked &&
    cov.smokeAppMarked;

  const uiStructurePass =
    ui.pass === true &&
    (ui.duplicates?.length ?? 0) === 0 &&
    (ui.brokenReferences?.length ?? 0) === 0;

  const hostHistoricalMediaUntouched = (snap.hostHistoricalMedia ?? []).every((baseline, index) =>
    sameSnap(baseline, snap.hostHistoricalMediaLive?.[index]),
  );

  const nested = Boolean(input.nestedFullSuiteInvoked);

  const pass =
    coverageGuardPass &&
    uiStructurePass &&
    hostHistoricalMediaUntouched &&
    snap.hostCoverageUnchanged !== false &&
    !nested;

  return {
    pass,
    coverageGuardPass,
    uiStructurePass,
    hostHistoricalMediaUntouched,
    nestedFullSuiteInvoked: nested,
  };
}

export function detectsHostMediaTamper() {
  const good = evaluateGuardFixture(GOOD_GUARD_INPUT);
  const tampered = structuredClone(GOOD_GUARD_INPUT);
  tampered.writePathSnapshot.hostHistoricalMediaLive[0] = {
    ...tampered.writePathSnapshot.hostHistoricalMediaLive[0],
    sha256: "tampered",
  };
  const bad = evaluateGuardFixture(tampered);
  return good.pass && !bad.pass && !bad.hostHistoricalMediaUntouched;
}

export function rejectsNestedFullSuite() {
  const tampered = structuredClone(GOOD_GUARD_INPUT);
  tampered.nestedFullSuiteInvoked = true;
  const bad = evaluateGuardFixture(tampered);
  return !bad.pass && bad.nestedFullSuiteInvoked;
}