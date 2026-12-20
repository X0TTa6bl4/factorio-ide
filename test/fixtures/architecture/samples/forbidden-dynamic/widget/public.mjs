export async function loadWorkspace() {
  return import("../workspace/app.mjs");
}