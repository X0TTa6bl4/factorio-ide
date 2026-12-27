import { buildEmptyContent } from "./pw00-pt01.mjs";
import { openCatalogVersion } from "./pw-catalog-open.mjs";
import { modeObservation } from "./pw-delivery.mjs";

self.addEventListener("message", async ({ data: { prefix, projectId, large, cell } }) => {
  try {
    const version = await openCatalogVersion(prefix);
    const content = buildEmptyContent(projectId, large ? "PT12" : "W", version);
    if (large) {
      content.tree = Array.from({ length: 1000 }, (_, i) => ({
        id: "s" + (i + 1), name: "S" + (i + 1), type: "section",
        scope: "local", configuration: "AB", events: "",
      }));
    }
    postMessage({ content, mode: modeObservation(cell) });
  } catch (error) {
    postMessage({ error: error.stack ?? String(error) });
  }
});
