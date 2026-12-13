/** Взаимодействие с модалками приложения вместо window.alert/confirm. */

export const APP_DIALOG_OPEN = "dialog[data-app-dialog][open]";

export async function waitAppDialog(page) {
  await page.locator(APP_DIALOG_OPEN).waitFor();
  return page.locator(APP_DIALOG_OPEN);
}

export async function appDialogKind(page) {
  return page.locator(APP_DIALOG_OPEN).getAttribute("data-app-dialog");
}

export async function cancelAppDialog(page) {
  await waitAppDialog(page);
  await page.evaluate(() => {
    const dialog = document.querySelector("dialog[data-app-dialog][open]");
    if (!dialog) return;
    if (dialog.dataset.appDialog === "confirm") dialog.close("cancel");
    else dialog.close("ok");
  });
  await page.waitForFunction(() => !document.querySelector("dialog[data-app-dialog][open]"));
}

export async function confirmAppDialog(page) {
  await waitAppDialog(page);
  await page.evaluate(() => {
    document.querySelector("dialog[data-app-dialog][open]")?.close("ok");
  });
  await page.waitForFunction(() => !document.querySelector("dialog[data-app-dialog][open]"));
}

export async function confirmAppDialogIfOpen(page) {
  if ((await page.locator(APP_DIALOG_OPEN).count()) === 0) return;
  await confirmAppDialog(page);
}

export async function acceptAppDialogs(page, count = 1) {
  for (let step = 0; step < count; step += 1) {
    await confirmAppDialog(page);
  }
}

export async function followEditorLink(page, linkLocator) {
  const target = await linkLocator.evaluate((node) => new URL(node.getAttribute("href"), location.href).href);
  await linkLocator.click({ noWaitAfter: true });
  if (await page.locator(APP_DIALOG_OPEN).count() > 0) {
    await confirmAppDialog(page);
  }
  await page.waitForURL(target);
}