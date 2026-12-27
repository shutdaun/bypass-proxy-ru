"use strict";

const el = (id) => document.getElementById(id);
const send = (message) => browser.runtime.sendMessage(message);

const DATE = new Intl.DateTimeFormat(STRINGS.locale, { dateStyle: "medium", timeStyle: "short" });
const MB = 1048576;

function applyText() {
  el("page-title").textContent = STRINGS.title;
  el("heading").textContent = STRINGS.title;
  el("enabled-text").textContent = STRINGS.enabled;
  el("geosite-text").textContent = STRINGS.geosite;
  el("proxy-heading").textContent = STRINGS.proxy;
  el("socks-host-label").textContent = STRINGS.host;
  el("socks-port-label").textContent = STRINGS.port;
  el("socks-username-label").textContent = STRINGS.username;
  el("socks-password-label").textContent = STRINGS.password;
  el("socks-proxydns-label").textContent = STRINGS.proxyDns;
  el("domains-heading").textContent = STRINGS.domains;
  el("domain-input").placeholder = STRINGS.domainPlaceholder;
  el("domain-add").textContent = STRINGS.addDomain;
  el("geosite-heading").textContent = STRINGS.geositeTitle;
  el("update").textContent = STRINGS.update;
  el("auto-update-text").textContent = STRINGS.autoUpdate;
  el("interval-label").textContent = STRINGS.period;
  el("interval-1").textContent = STRINGS.intervals[1];
  el("interval-7").textContent = STRINGS.intervals[7];
  el("interval-30").textContent = STRINGS.intervals[30];
  el("geo-source").textContent = STRINGS.source;
  const openOptions = el("open-options");
  if (openOptions) openOptions.textContent = STRINGS.openOptions;
}

function renderRules() {
  const list = el("rules");
  if (!list) return;
  list.textContent = "";
  for (const rule of STRINGS.rules) {
    const item = document.createElement("li");
    const code = document.createElement("code");
    const text = document.createElement("span");
    code.textContent = rule.code;
    text.textContent = STRINGS.separator + rule.text;
    item.append(code);
    item.append(text);
    list.append(item);
  }
}

function renderProgress(geo) {
  const bar = el("geo-bar");
  const fill = el("geo-bar-fill");
  bar.hidden = !geo.pending;
  if (!geo.pending) return;

  const done = geo.loaded > 0;
  const ratio = geo.total ? Math.min(1, geo.loaded / geo.total) : 0;
  fill.style.width = (ratio * 100).toFixed(1) + "%";

  const status = el("geo-status");
  if (!done) {
    status.textContent = STRINGS.loading;
    return;
  }
  status.textContent = STRINGS.loadingProgress(
    (geo.loaded / MB).toFixed(1),
    (geo.total / MB).toFixed(1),
    Math.round(ratio * 100)
  );
}

function renderGeo(state) {
  const geo = state.geo;
  renderProgress(geo);
  if (!geo.size) {
    el("geo-status").textContent = geo.error
      ? STRINGS.geoNotLoadedError(geo.error)
      : STRINGS.geoNotLoaded;
    return;
  }
  const when = geo.updatedAt ? DATE.format(new Date(geo.updatedAt)) : STRINGS.empty;
  let text = STRINGS.geoSummary(geo.size, geo.categories, when);
  if (geo.error) {
    text += STRINGS.geoLastError(geo.error);
    if (geo.retryAt > Date.now()) {
      text += STRINGS.geoRetry(DATE.format(new Date(geo.retryAt)));
    }
  }
  el("geo-status").textContent = text;
}

function renderDomains(domains) {
  const list = el("domains");
  list.textContent = "";
  if (!domains.length) {
    const item = document.createElement("li");
    item.className = "muted";
    item.textContent = STRINGS.domainsEmpty;
    list.append(item);
    return;
  }
  for (const domain of domains) {
    const item = document.createElement("li");
    item.textContent = domain;
    const remove = document.createElement("button");
    remove.textContent = STRINGS.removeDomain;
    remove.addEventListener("click", async () => {
      render(await send({ action: "removeDomain", domain }));
    });
    item.append(remove);
    list.append(item);
  }
}

function renderSocks(state) {
  const socks = state.socks;
  el("socks-host").value = socks.host;
  el("socks-port").value = socks.port ? String(socks.port) : "";
  el("socks-username").value = socks.username;
  el("socks-password").value = socks.password;
  el("socks-proxydns").checked = socks.proxyDNS;
}

function collectSocks() {
  const port = Number(el("socks-port").value.trim());
  return {
    host: el("socks-host").value.trim(),
    port,
    username: el("socks-username").value,
    password: el("socks-password").value,
    proxyDNS: el("socks-proxydns").checked,
  };
}

function render(state) {
  el("enabled").checked = state.enabled;
  el("geosite").checked = state.geosite;
  el("geosite").disabled = !state.enabled;
  el("autoUpdate").checked = state.autoUpdate;
  el("interval").value = String(state.interval);
  el("interval").disabled = !state.autoUpdate;
  el("domain-input").disabled = !state.enabled;
  el("domain-add").disabled = !state.enabled;
  el("geo-source").href = state.geo.source;
  renderSocks(state);
  renderGeo(state);
  renderDomains(state.domains);
  el("domains-status").textContent = state.domains.length
    ? STRINGS.domainsCount(state.domains.length)
    : "";
}

async function update(message) {
  render(await send(message));
}

for (const key of ["enabled", "geosite", "autoUpdate"]) {
  el(key).addEventListener("change", (event) =>
    update({ action: "flag", key, value: event.target.checked })
  );
}

el("interval").addEventListener("change", (event) =>
  update({ action: "interval", value: Number(event.target.value) })
);

for (const name of ["host", "port", "username", "password", "proxydns"]) {
  el("socks-" + name).addEventListener("change", () =>
    update({ action: "socks", value: collectSocks() })
  );
}

el("update").addEventListener("click", async () => {
  el("update").disabled = true;
  renderProgress({ pending: true, loaded: 0, total: 0 });
  try {
    render(await send({ action: "update" }));
  } finally {
    el("update").disabled = false;
  }
});

el("domain-add").addEventListener("click", async () => {
  const input = el("domain-input");
  const value = input.value.trim();
  if (!value) return;
  try {
    render(await send({ action: "addDomain", domain: value }));
    input.value = "";
  } catch (error) {
    el("domains-status").textContent = String(error.message || error);
  }
});

el("domain-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter") el("domain-add").click();
});

const openOptions = el("open-options");
if (openOptions) {
  openOptions.addEventListener("click", () => {
    browser.runtime.openOptionsPage().then(() => window.close());
  });
}

applyText();
renderRules();
update({ action: "state" });

if (browser.runtime.connect) {
  const port = browser.runtime.connect({ name: "geo" });
  port.onMessage.addListener((message) => {
    if (message && message.action === "progress") renderProgress(message.progress);
  });
}
