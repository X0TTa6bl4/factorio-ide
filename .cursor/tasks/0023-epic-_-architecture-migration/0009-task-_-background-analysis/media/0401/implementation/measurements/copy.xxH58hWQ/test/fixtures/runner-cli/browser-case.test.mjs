import test from "node:test";

test("browser marker", () => {
  if (!globalThis.browserSetup) throw new Error("Нет preload");
});