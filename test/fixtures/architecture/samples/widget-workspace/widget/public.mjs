import { openSession } from "../workspace/app.mjs";

export function mountWidget() {
  return openSession();
}