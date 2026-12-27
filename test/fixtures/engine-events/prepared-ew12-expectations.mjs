import { loaded, rejected, blocked, isolatedWorker } from "./prepared-ew12-browser-literals.mjs";
import { checkImport, checkIsolation } from "./runtime-shared-checks.mjs";
import { loading } from "./runtime-isolation.mjs";

export function isolationPairs(id, kind, pair) {
  const transport = ["code", "original", "peer", "ports"].includes(kind);
  const sample = id === "EW-13" || transport ? rejected : kind === "byte" ? { ...rejected, byteChanged: true }
    : kind === "blocked" ? blocked : loaded;
  const verify = (row) => checkImport(row, loading(id, kind), kind);
  for (const field of Object.keys(sample)) {
    pair(verify, sample, (row) => {
      row[field] = typeof row[field] === "boolean" ? !row[field] : row[field] + 1;
    }, "load." + field);
  }
  if (kind === "station" && id === "EW-12") {
    for (const field of Object.keys(isolatedWorker)) {
      pair(checkIsolation, isolatedWorker, (row) => {
        row[field] = field === "externalRequests" ? 1 : !row[field];
      }, "isolation." + field);
    }
  }
}
