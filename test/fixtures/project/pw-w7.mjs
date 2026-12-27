import { PT01_TEXT_AFTER_EACH_STEP } from "./pw00-pt01.mjs";
import { runBackgroundW } from "./pw-w-background-runner.mjs";
import { exchange } from "./pw-delivery.mjs";
import { read, textEdit, textResult } from "./pw-product-expectations.mjs";

const steps = [
  [0, 0, "A"], [1, 1, "B"], [1, 2, "C"], [1, 2, "B"],
  [1, 2, "C"], [1, 2, "D"], [1, 2, "B"],
];

export async function applySevenEdits(env, client) {
  await read(client, 0, "", 0);
  const observations = [];
  for (const [index, [from, to, insert]] of steps.entries()) {
    const request = client.edit(textEdit(index, insert, "s1", from, to));
    const result = await exchange(env, client, request, textResult(request, index, index + 1));
    const observed = await read(client, index + 1, PT01_TEXT_AFTER_EACH_STEP[index], index + 1);
    observations.push({
      requestId: request.requestId, operationId: request.operationId, seq: request.seq,
      text: observed.text, documentRevision: observed.documentRevision,
      projectRevision: result.value.projectRevision,
    });
  }
  await read(client, 7, "AB", 7);
  return observations;
}

export async function openW(env, { text = "", large = false } = {}) {
  const content = await runBackgroundW(env.prefix, env.projectId, large);
  if (text) content.tree[0].configuration = text;
  const { scope } = await env.openSession(content);
  const client = await env.client("Project", scope);
  return { content, scope, client };
}

export async function openW7(env) {
  const base = await openW(env);
  await applySevenEdits(env, base.client);
  return base;
}

export async function applyM(env, client) {
  const request = client.edit(textEdit(7, "C"));
  const expected = textResult(request, 7, 8);
  const result = await exchange(env, client, request, expected);
  const after = await read(client, 8, "AC", 8);
  return { request, result, expected, after };
}
