import { check } from "../workers/observe.mjs";
import { createPwEnvironment } from "./pw-harness.mjs";

export async function withProductRoute(mode, prefix, run) {
  const env = createPwEnvironment(mode, prefix);
  try {
    const evidence = await run(env);
    check(env.maxProjects() === 1 && env.livingProjectCount() === 1, "один владелец");
    return { mode, evidence };
  } catch (error) {
    // Различаем отсутствие входа на исходной версии и сбой подлинного Worker.
    if (error.message.includes("worker-lost")) {
      const entry = await fetch(prefix + "/src/application/project-worker.js");
      if (entry.status === 404) throw new Error("RED bootstrap — src/application/project-worker.js HTTP 404, " + error.message);
    }
    throw error;
  } finally {
    try {
      for (const s of env.scopesToRelease.reverse()) await env.release(s);
    } finally {
      env.cleanup();
    }
  }
}
