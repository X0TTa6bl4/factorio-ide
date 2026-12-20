/** DOM-замеры протокола BASE-02: только панель, без planner fallback. */

export const NETWORK_BLOCK_SELECTOR =
  "#live-signals [data-signal-body] .fl-network-block[data-network], #live-signals .fl-network-block[data-network]";

export function domProbeScript() {
  return ({ net, channel, selector }) => {
    const blocks = [...document.querySelectorAll(selector)];
    const domKeys = [...new Set(blocks.map((n) => n.getAttribute("data-network")).filter(Boolean))].sort();
    const readValue = (network) => {
      const row = document.querySelector(`#live-signals .fl-live-signals__row[data-network='${network}'][data-signal='${channel}']`)
        ?? document.querySelector(`#live-signals .fl-live-signals__row[data-network='${network}'][data-channel='signal_A']`);
      if (!row) return { missingRow: true, value: null };
      const text = row.querySelector(".fl-live-signals__value")?.textContent?.trim() ?? null;
      const data = row.dataset.value;
      return {
        missingBlock: false,
        missingRow: false,
        value: data ?? text ?? null,
        datasetValue: data ?? null,
      };
    };
    const valuesSnapshot = Object.fromEntries(domKeys.map((k) => [k, readValue(k).value]));
    const target = readValue(net);
    return {
      tick: document.querySelector("#tick-value")?.textContent ?? null,
      networkKeys: domKeys,
      networkKeyCount: domKeys.length,
      valuesSnapshot,
      targetBefore: target.value,
      targetDom: target,
      revision: Number(document.querySelector("#editor-status")?.dataset.revision ?? 0),
    };
  };
}

export function topologyNetworkNamesScript() {
  return () => {
    const current = document.__topologyPlanner?.current;
    const networkNames = (current?.networks ?? []).map((n) => n.name).filter(Boolean).sort();
    return { ok: Boolean(current), networkNames, digest: networkNames.join("\n") };
  };
}

export function topologyFingerprintScript() {
  return () => {
    const current = document.__topologyPlanner?.current;
    if (!current) return { ok: false, reason: "no-planner-current" };
    const networkNames = (current.networks ?? []).map((n) => n.name).filter(Boolean).sort();
    const connectionKeys = (current.connections ?? [])
      .map((row) => `${row.networkId ?? ""}:${row.deviceId ?? ""}:${row.view ?? ""}`)
      .sort();
    const portEndpoints = (current.ports ?? [])
      .map((p) => `${p.networkName ?? ""}:${p.port ?? ""}:${p.deviceId ?? ""}`)
      .sort();
    const revision = current.revision ?? null;
    const pending = document.__topologyPlanner?.pendingRevision?.() ?? "";
    return {
      ok: true,
      revision,
      pendingRevision: pending,
      networkCount: networkNames.length,
      networkNames,
      connectionKeys,
      portEndpoints,
      digest: JSON.stringify({ revision, networkNames, connectionKeys }),
    };
  };
}

export function wireLinkCountScript() {
  return (wireName) => {
    const block = document.querySelector(`#live-signals .fl-network-block[data-network='${wireName}']`);
    const linkCount = block?.querySelectorAll("details.fl-network-block__links ul.fl-network-panel__connections > li").length ?? 0;
    const plannerNet = document.__topologyPlanner?.current?.networks?.find((n) => n.name === wireName);
    const plannerConnections = plannerNet
      ? (document.__topologyPlanner?.current?.connections ?? []).filter((c) => c.networkId === plannerNet.id).length
      : null;
    return { wireName, domLinkCount: linkCount, plannerConnectionCount: plannerConnections };
  };
}