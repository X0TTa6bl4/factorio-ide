/** Временный реестр для RUN-02.03 / RUN-03 без discovery проекта. */

import { writeFileSync } from "node:fs";

export const PASS = "test/fixtures/runner-cli/pass.test.mjs";
export const FAIL = "test/fixtures/runner-cli/fail.test.mjs";

export function cliRegistryDocument() {
  return {
    entries: [
      {
        path: PASS,
        level: "unit",
        areas: ["cli-alpha"],
        executionProfile: "default",
      },
      {
        path: FAIL,
        level: "integration",
        areas: ["cli-beta"],
        executionProfile: "default",
      },
      {
        path: "test/fixtures/runner-cli/browser-case.test.mjs",
        level: "contract",
        areas: ["cli-alpha"],
        executionProfile: "browser",
      },
    ],
    dependencyMap: {},
  };
}

export function writeRegistryFile(targetPath, doc = cliRegistryDocument()) {
  writeFileSync(targetPath, JSON.stringify(doc, null, 2));
  return targetPath;
}