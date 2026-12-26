import assert from "node:assert/strict";
import { startServer } from "../../../ui/tests/server.mjs";
import {
  createPlaywrightChromium,
  createRunnerBrowserContext,
  initScriptSourceForProfile,
} from "../../../dev/browser-test-profile.mjs";
import { wireShellBridge } from "./shell-harness.mjs";

const viewport = { width: 1280, height: 900 };

/**
 * Браузерная сессия на ui/tests/server.mjs (каталог + только src/ui).
 * @param {import('node:test').TestContext} t
 * @param {(ctx: { page: any, origin: string, request: any, networkErrors: string[] }) => Promise<void>} run
 */
export async function withUiServer(t, run) {
  const server = await startServer({ host: "127.0.0.1", port: 0 });
  const browser = await createPlaywrightChromium().launch({
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  let context;
  try {
    const touchViewport = { viewport, hasTouch: true };
    if (Object.hasOwn(browser, "newContext")) {
      context = await browser.newContext({ flBrowserProfile: "production", ...touchViewport });
    } else {
      context = await browser.newContext(touchViewport);
      await context.addInitScript(initScriptSourceForProfile("production"));
      context.setDefaultTimeout(20_000);
      context.setDefaultNavigationTimeout(30_000);
    }
    context.setDefaultTimeout(20_000);
    context.setDefaultNavigationTimeout(30_000);
    const page = await context.newPage();
    const networkErrors = [];
    page.on("response", (response) => {
      if (response.status() >= 400) networkErrors.push(`${response.status()} ${response.url()}`);
    });
    page.on("requestfailed", (request) => networkErrors.push(`failed ${request.url()}`));
    page.on("worker", () => networkErrors.push("worker-created"));
    await wireShellBridge(page);
    const origin = `http://127.0.0.1:${server.address().port}`;
    await run({ page, origin, request: context.request, networkErrors });
  } finally {
    await context?.close().catch(() => {});
    await browser.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }
}

/** @deprecated используйте withUiServer */
export const withAppBrowser = withUiServer;