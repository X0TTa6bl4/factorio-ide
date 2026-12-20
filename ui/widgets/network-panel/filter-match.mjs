/** Сопоставление сетей и сигналов тексту фильтра (filterTerms из Presentation). */

export const FILTER_EMPTY_HINT = "Нет сигналов по фильтру";

/**
 * @param {object} signal
 * @param {string} needle уже в lower case
 */
export function signalMatchesFilter(signal, needle) {
  const terms = signal.filterTerms;
  if (terms) {
    for (const value of [terms.name, terms.type, terms.quality, terms.label]) {
      if (typeof value === "string" && value.toLowerCase().includes(needle)) return true;
    }
    return false;
  }
  return (signal.label && signal.label.toLowerCase().includes(needle))
    || (signal.type && signal.type.toLowerCase().includes(needle))
    || (signal.name && signal.name.toLowerCase().includes(needle))
    || (typeof signal.quality === "string" && signal.quality.toLowerCase().includes(needle));
}

/**
 * @param {object} network
 * @param {string} needle lower case
 */
export function visibleSignalsForNetwork(network, needle) {
  const signals = network.signals ?? [];
  if (!needle) return signals;
  const label = (network.label ?? "").toLowerCase();
  if (label.includes(needle)) return signals;
  return signals.filter((signal) => signalMatchesFilter(signal, needle));
}

/**
 * @param {object[]} networks
 * @param {string} filterText
 * @returns {{ networks: object[], isFiltering: boolean }}
 */
export function filterNetworkList(networks, filterText) {
  const needle = filterText.trim().toLowerCase();
  if (!needle) return { networks: networks ?? [], isFiltering: false };
  const filtered = [];
  for (const network of networks ?? []) {
    const visible = visibleSignalsForNetwork(network, needle);
    const labelMatch = (network.label ?? "").toLowerCase().includes(needle);
    if (labelMatch || visible.length > 0) {
      filtered.push(labelMatch ? network : { ...network, signals: visible });
    }
  }
  return { networks: filtered, isFiltering: true };
}

/** Число видимых каналов по всем группам снимка (для счётчика filterTerms). */
export function visibleSignalCountInGroups(groups, filterText) {
  let total = 0;
  for (const group of groups ?? []) {
    const { networks } = filterNetworkList(group.networks ?? [], filterText);
    for (const network of networks) {
      total += network.signals?.length ?? 0;
    }
  }
  return total;
}