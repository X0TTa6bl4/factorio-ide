// Источник с origin страницы, но другим WindowProxy.
window.addEventListener("message", ({ data, ports, source, origin }) => {
  if (source === parent && origin === self.origin) {
    parent.frames[data.index].postMessage(data.packet, data.origin, ports);
  }
}, { once: true });
