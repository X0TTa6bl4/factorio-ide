/** Сочетания правки, общие для полей схемы и сценария. */

export function usesMacShortcut() {
  const platform = navigator.userAgentData?.platform ?? navigator.platform ?? "";
  return /mac/i.test(platform) || /Mac OS X/i.test(navigator.userAgent);
}

export function isFormatShortcut(event) {
  if (!event || event.isComposing || event.keyCode === 229 || event.repeat) return false;
  const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
  const letter = event.code === "KeyL" || key === "l";
  if (!letter || event.shiftKey) return false;
  if (usesMacShortcut()) return event.metaKey && event.altKey && !event.ctrlKey;
  return event.ctrlKey && event.altKey && !event.metaKey;
}
