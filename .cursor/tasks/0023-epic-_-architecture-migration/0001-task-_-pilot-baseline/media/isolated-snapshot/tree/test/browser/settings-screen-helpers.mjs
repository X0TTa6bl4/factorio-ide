/** Общие действия полноэкранных настроек в браузерных тестах. */

export const PAGE_HEADING = "h1.fl-sr, h1.fl-screen-name";

export const APP_TABLIST = "[role='tablist']:not(.fl-settings-page__nav)";

export function settingsScreenSelector() {
  return "[data-settings-screen]:not([hidden])";
}

export async function openSettings(page) {
  await page.getByRole("button", { name: "Меню" }).click();
  await page.getByRole("button", { name: "Настройки" }).click();
  const screen = page.locator("[data-settings-screen]");
  await screen.waitFor();
  await page.waitForFunction(() => !document.querySelector("[data-settings-screen]")?.hidden);
  return page.locator("[data-settings-panel='editor']");
}

export async function openCloudSettings(page) {
  await openSettings(page);
  await page.locator("[data-settings-section='cloud']").click();
  await page.locator("[data-cloud-settings]").waitFor();
  return page.locator("[data-settings-panel='cloud']");
}

export async function closeSettings(page, { via = "escape" } = {}) {
  if (via === "back") {
    await page.locator("[data-settings-back]").click();
  } else {
    await page.keyboard.press("Escape");
  }
  await page.waitForFunction(() => document.querySelector("[data-settings-screen]")?.hidden !== false);
}

export async function waitSettingsClosed(page, focusSummary = true) {
  await page.waitForFunction((wantSummary) => {
    const closed = document.querySelector("[data-settings-screen]")?.hidden !== false;
    if (!closed) return false;
    if (!wantSummary) return true;
    const summary = document.querySelector("[data-topbar-menu] summary");
    return summary && document.activeElement === summary;
  }, focusSummary);
}