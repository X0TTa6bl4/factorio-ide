import { openBaseCatalog } from "./pw00-catalog.mjs";
import { applyM, runPt01ThroughR7 } from "./pw00-pt01.mjs";
import { modeObservation } from "./pw-delivery.mjs";
import { check, on } from "../workers/observe.mjs";

const prefix = new URL(location.href).searchParams.get("prefix") ?? "";

on.call(self, "message", async (event) => {
  if (event.data?.fixture !== "run-pt01") return;
  event.stopImmediatePropagation();
  try {
    const { createProject } = await import("../../../src/project/index.js");
    const { version } = await openBaseCatalog(prefix);
    const factory = createProject({ version });
    check(factory.ok, "createProject");
    const project = factory.value;
    const projectId = crypto.randomUUID();
    const pt = runPt01ThroughR7(project, version, projectId, "PW00-BG");
    const m = applyM(project, pt.r, pt.mId, pt.mChange);
    self.postMessage({
      fixture: "pt01-done",
      mode: modeObservation(event.data.cell),
      id: event.data.id,
      pt01: {
        finalText: pt.finalRead.text,
        finalDocumentRevision: pt.finalRead.documentRevision,
        projectRevision: pt.r.projectRevision,
        texts: pt.texts,
      },
      m,
    });
  } catch (error) {
    self.postMessage({ fixture: "pt01-done", id: event.data.id, error: String(error?.message ?? error) });
  }
});
