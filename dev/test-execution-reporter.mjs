import {
  createExecutionSummary,
  observeTestEvent,
} from "./test-execution.mjs";

export default async function* reporter(source) {
  const planned = JSON.parse(process.env.F_LOGIC_TEST_FILES ?? "[]");
  const summary = createExecutionSummary(planned);
  for await (const event of source) {
    observeTestEvent(summary, event);
  }
  yield `${JSON.stringify(summary)}\n`;
}
