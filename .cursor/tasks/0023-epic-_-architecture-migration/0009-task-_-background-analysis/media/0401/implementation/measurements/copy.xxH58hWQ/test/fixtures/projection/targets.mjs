import { buildNavigationContext, navigationIntentPayload } from "../navigation/harness.mjs";
import {
  navigationEventPlanOracle,
  targetKeyForEvent,
} from "../navigation/events-oracle.mjs";
import {
  navigationOpenPlanOracle,
  targetKeyForDevice,
} from "../navigation/ranges-oracle.mjs";
import { nav01DualSectionSnapshot, nav03Pub03Snapshot } from "../navigation/scenarios.mjs";
import { networkPanelFixture } from "../../../src/modules/network-presentation/fixtures/index.mjs";

const FIXTURE_SESSION = "fixture-presentation-session";

export function fixturePresentationTargets() {
  const overview = networkPanelFixture("overview");
  const local = overview.groups.find((group) => group.key === "local");
  const network = local?.networks?.[0];
  const connectionTarget = {
    kind: "connection",
    ...network.connections[0].navigationTarget,
  };
  const contributionTarget = {
    kind: "output",
    ...network.signals[0].contributions[0].navigationTarget,
  };
  return {
    connection: connectionTarget,
    output: contributionTarget,
    event: {
      kind: "event",
      targetKey: "fixture-event-target",
      sectionId: "s1",
      view: "events",
      port: null,
      bindingId: null,
    },
    binding: {
      kind: "binding",
      targetKey: "fixture-binding-target",
      sectionId: "s1",
      view: "events",
      port: { direction: "out", color: "green" },
      bindingId: "b_out",
    },
  };
}

export function livePresentationTargets() {
  const sessionId = "ct-live-nav-targets";
  const dualContext = buildNavigationContext(nav01DualSectionSnapshot(), sessionId);
  const targetKey = targetKeyForDevice(dualContext.sourceIndex, "s2", "A1");
  assertTargetKey(targetKey);
  const dualOutput = {
    kind: "output",
    targetKey,
    sectionId: "s2",
    view: "code",
    port: { direction: "out", color: "red" },
    bindingId: null,
  };
  const dualConnection = {
    kind: "connection",
    targetKey,
    sectionId: "s2",
    view: "code",
    port: null,
    bindingId: null,
  };

  const eventContext = buildNavigationContext(nav03Pub03Snapshot(), sessionId);
  const eventKey = targetKeyForEvent(eventContext.sourceIndex, "paired");
  assertTargetKey(eventKey);
  const eventTarget = {
    kind: "event",
    targetKey: eventKey,
    sectionId: "s1",
    view: "events",
    port: null,
    bindingId: null,
  };
  const bindingTarget = {
    kind: "binding",
    targetKey: eventKey,
    sectionId: "s1",
    view: "events",
    port: { direction: "out", color: "green" },
    bindingId: "b_out",
  };

  return {
    connection: dualConnection,
    output: dualOutput,
    event: eventTarget,
    binding: bindingTarget,
    dualContext,
    eventContext,
    eventPlan: navigationEventPlanOracle(
      eventContext.compiled,
      eventContext.sourceIndex,
      { targetKey: eventKey, bindingId: "b_out", port: { direction: "out", color: "green" } },
    ),
    outputPlan: navigationOpenPlanOracle(dualContext.compiled, dualContext.sourceIndex, {
      targetKey,
      port: { direction: "out", color: "red" },
    }),
    intentFromTarget(target) {
      const context = target.kind === "event" || target.kind === "binding"
        ? eventContext
        : dualContext;
      return navigationIntentPayload(context, {
        sectionId: target.sectionId,
        view: target.view,
        targetKey: target.targetKey,
        port: target.port,
        bindingId: target.bindingId,
      });
    },
  };
}

function assertTargetKey(value) {
  if (typeof value !== "string" || value === "") {
    throw new Error("ожидался targetKey живой цели");
  }
}