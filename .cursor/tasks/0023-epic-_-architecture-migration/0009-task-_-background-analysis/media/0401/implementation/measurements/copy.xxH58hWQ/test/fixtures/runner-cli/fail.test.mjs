import test from "node:test";

test("FAIL marker", () => {
  throw new Error("CLI_FAIL_RAN");
});