// Подключается только в служебной выдаче настоящего SimulationWorker для EV-14.
import { runRandomPortControl } from "./event-turns-session.mjs";

self.addEventListener("message", async ({ data }) => {
  if (data?.fixture !== "turns-random-port-control") return;
  const { id, setup } = data;
  try {
    const result = await runRandomPortControl({ ...setup, nestedControl: false, observed: false });
    self.postMessage({ fixture: "turns-random-port-result", id, result });
  } catch (error) {
    self.postMessage({ fixture: "turns-random-port-result", id, error: error.stack ?? String(error) });
  }
});
