/* Atlas do Fogo - Tocantins */
const YEAR_COLORS = { 2022: "#ffd166", 2023: "#ef476f", 2024: "#ff7a18" };
const REDUCE = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* guard: dados/bibliotecas obrigatórios */
if (!window.SUMMARY || !window.L) {
  document.addEventListener("DOMContentLoaded", () => {
    const m = document.getElementById("map");
    if (m) m.innerHTML = '<div style="padding:40px;color:#e8eef5;font-family:sans-serif">N\u00e3o foi poss\u00edvel carregar os dados ou as bibliotecas (Leaflet/Chart.js via CDN). Verifique a conex\u00e3o com a internet e recarregue.</div>';
    const l = document.getElementById("loader"); if (l) l.remove();
  });
  throw new Error("Dependencias ausentes: SUMMARY/Leaflet");
}

const S = window.SUMMARY;
const fmt = n => (n == null ? "-" : Number(n).toLocaleString("pt-BR"));
const fmt1 = n => (n == null ? "-" : Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 1 }));
const cov = (S.selecao.cobertura_area_media != null ? S.selecao.cobertura_area_media * 100 : 86);

/* ---------------- Tabs ---------------- */
const tabs = document.querySelectorAll(".tab");
let chartsReady = false, aboutReady = false;
tabs.forEach(t => t.addEventListener("click", () => {
  tabs.forEach(x => { x.classList.remove("active"); x.setAttribute("aria-selected", "false"); });
  t.classList.add("active"); t.setAttribute("aria-selected", "true");
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById(t.dataset.view).classList.add("active");
  if (t.dataset.view === "mapView") setTimeout(() => map.invalidateSize(), 60);
  if (t.dataset.view === "dashView" && !chartsReady) {
    if (!window.Chart) { document.getElementById("kpis").innerHTML = '<p class="muted">N\u00e3o foi poss\u00edvel carregar o Chart.js (CDN). Verifique a conex\u00e3o.</p>'; return; }
    buildDashboard(); chartsReady = true;
  }
  if (t.dataset.view === "aboutView" && !aboutReady) { buildAbout(); aboutReady = true; }
}));

/* ---------------- Map ---------------- */
const map = L.map("map", { preferCanvas: true, center: [-9.9, -48.3], zoom: 7, zoomControl: true });
L.control.scale({ imperial: false, position: "bottomleft" }).addTo(map);

const dark = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap &copy; CARTO" });
const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "&copy; OpenStreetMap" });
const sat = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "&copy; Esri" });
dark.addTo(map);
L.control.layers({ "Escuro": dark, "Mapa (OSM)": osm, "Sat\u00e9lite": sat }, null, { position: "topright" }).addTo(map);

const sel = { years: new Set([2022, 2023, 2024]), protOnly: false, munMode: "abs" };

/* ---- Fire polygons ---- */
function fogoStyle(f) {
  const p = f.properties;
  return { color: YEAR_COLORS[p.ano], weight: 0.6, opacity: 0.9, fillColor: YEAR_COLORS[p.ano], fillOpacity: 0.5 };
}
function fogoFilter(f) {
  const p = f.properties;
  if (!sel.years.has(p.ano)) return false;
  if (sel.protOnly && !(p.em_uc || p.em_ti)) return false;
  return true;
}
function fogoPopup(f, layer) {
  const p = f.properties;
  let tags = "";
  if (p.em_uc) tags += '<span class="pp-tag" style="background:#2dd4bf;color:#06241f">UC</span>';
  if (p.em_ti) tags += '<span class="pp-tag" style="background:#c084fc;color:#2a1140">TI</span>';
  layer.bindPopup(
    `<b>${p.NM_MUN || "-"}</b> ${tags}<br>` +
    `Ano: <b style="color:${YEAR_COLORS[p.ano]}">${p.ano}</b><br>` +
    `&Aacute;rea queimada: <b>${fmt(p.area_ha)} ha</b><br>` +
    `Regi&atilde;o: ${p.NM_RGINT || "-"}<br>` +
    `Vegeta&ccedil;&atilde;o: ${p.nm_uveg || "-"}<br>` +
    `Solo: ${p.ordem || "-"}${p.grande_gru ? " / " + p.grande_gru : ""}`
  );
  layer.on({
    mouseover: e => e.target.setStyle({ weight: 1.6, color: "#fff", fillOpacity: 0.75 }),
    mouseout: e => e.target.setStyle(fogoStyle(e.target.feature)),
  });
}
let fogoLayer = L.geoJSON(window.FOGO, { style: fogoStyle, filter: fogoFilter, onEachFeature: fogoPopup }).addTo(map);
function refreshFogo() {
  const on = document.getElementById("tgFogo").checked;
  map.removeLayer(fogoLayer);
  fogoLayer = L.geoJSON(window.FOGO, { style: fogoStyle, filter: fogoFilter, onEachFeature: fogoPopup });
  if (on) fogoLayer.addTo(map);
}

/* ---- Choropleth (4 modes) ---- */
const MODES = {
  abs: { acc: p => p.burn_total_km2, title: "Munic&iacute;pio (km&sup2; queimado)",
    scale: [{ m: 4000, c: "#7f0000", l: "&gt; 4.000" }, { m: 2000, c: "#b30000", l: "2.000&ndash;4.000" }, { m: 1000, c: "#d7301f", l: "1.000&ndash;2.000" }, { m: 500, c: "#ef6548", l: "500&ndash;1.000" }, { m: 200, c: "#fc8d59", l: "200&ndash;500" }, { m: 50, c: "#fdbb84", l: "50&ndash;200" }, { m: 0.0001, c: "#fdd49e", l: "&lt; 50" }] },
  pct: { acc: p => p.pct_burn, title: "Munic&iacute;pio (% do territ&oacute;rio)",
    scale: [{ m: 60, c: "#7f0000", l: "&gt; 60%" }, { m: 40, c: "#b30000", l: "40&ndash;60%" }, { m: 25, c: "#d7301f", l: "25&ndash;40%" }, { m: 15, c: "#ef6548", l: "15&ndash;25%" }, { m: 7, c: "#fc8d59", l: "7&ndash;15%" }, { m: 2, c: "#fdbb84", l: "2&ndash;7%" }, { m: 0.0001, c: "#fdd49e", l: "&lt; 2%" }] },
  rec: { acc: p => p.n_years, title: "Recorr&ecirc;ncia (anos com fogo)",
    scale: [{ m: 2.5, c: "#7f0000", l: "3 anos (cr&ocirc;nico)" }, { m: 1.5, c: "#ef6548", l: "2 anos" }, { m: 0.5, c: "#fdbb84", l: "1 ano" }] },
  vuln: { acc: p => p.vuln, title: "&Iacute;ndice de vulnerabilidade",
    scale: [{ m: 80, c: "#7f0000", l: "&gt; 80 (cr&iacute;tico)" }, { m: 60, c: "#b30000", l: "60&ndash;80" }, { m: 40, c: "#ef6548", l: "40&ndash;60" }, { m: 20, c: "#fc8d59", l: "20&ndash;40" }, { m: 0.0001, c: "#fdd49e", l: "&lt; 20" }] },
};
function colorFor(v, scale) { for (const s of scale) if (v > s.m) return s.c; return "#222a36"; }
function munStyle(f) {
  const m = MODES[sel.munMode];
  return { fillColor: colorFor(m.acc(f.properties), m.scale), weight: 0.7, color: "#0b0e12", fillOpacity: 0.78 };
}
const munLayer = L.geoJSON(window.MUNICIPIOS, {
  style: munStyle,
  onEachFeature: (f, l) => {
    const p = f.properties;
    l.bindPopup(
      `<b>${p.NM_MUN}</b><br>` +
      `Total queimado (2022&ndash;24): <b>${fmt1(p.burn_total_km2)} km&sup2;</b><br>` +
      `&Aacute;rea do munic&iacute;pio: ${fmt1(p.area_km2)} km&sup2;<br>` +
      `Propor&ccedil;&atilde;o queimada: <b>${fmt1(p.pct_burn)}%</b><br>` +
      `Em &aacute;rea protegida: ${Math.round(p.prot_frac * 100)}% &middot; Anos com fogo: <b>${p.n_years}</b><br>` +
      `Vulnerabilidade: <b>${fmt1(p.vuln)}</b>/100<br>` +
      `<span class="muted">2022:</span> ${fmt1(p.y2022)} &middot; <span class="muted">2023:</span> ${fmt1(p.y2023)} &middot; <span class="muted">2024:</span> ${fmt1(p.y2024)} km&sup2;`
    );
    l.on({
      mouseover: e => e.target.setStyle({ weight: 2, color: "#fff", fillOpacity: 0.9 }),
      mouseout: e => munLayer.resetStyle(e.target),
    });
  },
});
function restyleMun() { munLayer.setStyle(munStyle); buildLegend(); }

/* ---- UC & TI ---- */
const ucLayer = L.geoJSON(window.UC, {
  style: { color: "#2dd4bf", weight: 1.2, fillColor: "#2dd4bf", fillOpacity: 0.12, dashArray: "4 3" },
  onEachFeature: (f, l) => l.bindPopup(`<b>${f.properties.nome_uc || "UC"}</b><br>Categoria: ${f.properties.categoria || "-"}<br>Grupo: ${f.properties.grupo || "-"}`)
});
const tiLayer = L.geoJSON(window.TI, {
  style: { color: "#c084fc", weight: 1.4, fillColor: "#c084fc", fillOpacity: 0.14 },
  onEachFeature: (f, l) => l.bindPopup(`<b>${f.properties.terrai_nom || "TI"}</b><br>Etnia: ${f.properties.etnia_nome || "-"}<br>Situa&ccedil;&atilde;o: ${f.properties.fase_ti || "-"}`)
});

/* ---- Controls ---- */
function syncYearBtns() {
  document.querySelectorAll(".yb").forEach(b => b.classList.toggle("on", sel.years.has(+b.dataset.year)));
}
document.querySelectorAll(".yb").forEach(b => b.addEventListener("click", () => {
  stopPlay();
  const y = +b.dataset.year;
  if (sel.years.has(y)) sel.years.delete(y); else sel.years.add(y);
  syncYearBtns(); refreshFogo();
}));

/* timeline animation */
let playTimer = null, playIdx = 0;
const YEARS = [2022, 2023, 2024];
function stopPlay() { if (playTimer) { clearInterval(playTimer); playTimer = null; const b = document.getElementById("playBtn"); b.innerHTML = "&#9658;"; b.setAttribute("aria-pressed", "false"); } }
function startPlay() {
  if (!document.getElementById("tgFogo").checked) document.getElementById("tgFogo").checked = true;
  const pb = document.getElementById("playBtn"); pb.innerHTML = "&#10073;&#10073;"; pb.setAttribute("aria-pressed", "true");
  playIdx = 0;
  const step = () => {
    if (playIdx < YEARS.length) { sel.years = new Set([YEARS[playIdx]]); playIdx++; }
    else { sel.years = new Set(YEARS); stopPlay(); }
    syncYearBtns(); refreshFogo();
  };
  step();
  playTimer = setInterval(step, 1100);
}
document.getElementById("playBtn").addEventListener("click", () => playTimer ? stopPlay() : startPlay());

function bindToggle(id, layer) {
  document.getElementById(id).addEventListener("change", e => { if (e.target.checked) layer.addTo(map); else map.removeLayer(layer); });
}
document.getElementById("tgFogo").addEventListener("change", e => { if (e.target.checked) fogoLayer.addTo(map); else map.removeLayer(fogoLayer); });
bindToggle("tgUC", ucLayer);
bindToggle("tgTI", tiLayer);
document.getElementById("tgMun").addEventListener("change", e => {
  document.getElementById("munMode").hidden = !e.target.checked;
  if (e.target.checked) { munLayer.addTo(map); munLayer.bringToBack(); } else map.removeLayer(munLayer);
  buildLegend();
});
document.querySelectorAll("#munMode .seg").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll("#munMode .seg").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); sel.munMode = b.dataset.mode; restyleMun();
}));
document.getElementById("tgProt").addEventListener("change", e => { sel.protOnly = e.target.checked; refreshFogo(); });
document.getElementById("ctlToggle").addEventListener("click", () => document.getElementById("mapctl").classList.toggle("collapsed"));

document.getElementById("ctlNote").innerHTML =
  `${fmt(S.selecao.total_selecionados)} pol&iacute;gonos (10% de ${fmt(S.selecao.total_poligonos_originais)}) &middot; ~${cov.toFixed(0)}% da &aacute;rea preservada`;
document.getElementById("hdrNote").innerHTML = `${fmt1(S.dashboard.total_km2)} km&sup2; queimados`;

/* ---- Insight ribbon ---- */
const pr = S.dashboard.protegidas;
document.getElementById("insight").innerHTML =
  `<span class="ico">&#9888;</span> <b>${fmt1(pr.prot_pct)}%</b> de toda a &aacute;rea queimada (2022&ndash;24) ocorreu dentro de <b>Terras Ind&iacute;genas e Unidades de Conserva&ccedil;&atilde;o</b>`;

/* ---- Legend ---- */
function buildLegend() {
  let html = `<b>Pol&iacute;gonos de fogo</b>
    <div class="row"><span class="sw" style="background:${YEAR_COLORS[2022]}"></span>2022</div>
    <div class="row"><span class="sw" style="background:${YEAR_COLORS[2023]}"></span>2023</div>
    <div class="row"><span class="sw" style="background:${YEAR_COLORS[2024]}"></span>2024</div>`;
  if (document.getElementById("tgMun").checked) {
    const m = MODES[sel.munMode];
    html += `<b style="margin-top:9px">${m.title}</b>`;
    m.scale.forEach(s => { html += `<div class="row"><span class="sw" style="background:${s.c}"></span>${s.l}</div>`; });
  }
  html += `<b style="margin-top:9px">Sobreposi&ccedil;&otilde;es</b>
    <div class="row"><span class="sw out" style="border-color:#2dd4bf;background:rgba(45,212,191,.18)"></span>Unidade de Conserva&ccedil;&atilde;o</div>
    <div class="row"><span class="sw out" style="border-color:#c084fc;background:rgba(192,132,252,.2)"></span>Terra Ind&iacute;gena</div>`;
  if (document.getElementById("tgLive") && document.getElementById("tgLive").checked) {
    html += `<b style="margin-top:9px">Focos ativos (INPE)</b>
      <div class="row"><span class="sw" style="background:#ff2d55"></span>&uacute;ltimas horas (TO)</div>
      <div class="row"><span class="sw out" style="border-color:#ff6b35;background:rgba(255,107,53,.25)"></span>WMS Brasil (hoje)</div>`;
  }
  document.getElementById("legend").innerHTML = html;
}
buildLegend();

if (window.LiveFire) LiveFire.init(map);

/* ---------------- Dashboard ---------------- */
const palette = ["#ff7a18","#ffd166","#ef476f","#06d6a0","#118ab2","#c084fc","#f78c6b","#83c5be","#e07a5f","#81b29a","#9aa7b4","#ffadad"];
const gridc = "#222a36", txtc = "#9aa7b4";
if (window.Chart) { Chart.defaults.color = txtc; Chart.defaults.borderColor = gridc; Chart.defaults.font.family = "Inter,system-ui,sans-serif"; if (REDUCE) Chart.defaults.animation = false; }
function barOpts(extra) {
  return Object.assign({ responsive: true, maintainAspectRatio: false, animation: { duration: 700 },
    plugins: { legend: { display: false } },
    scales: { x: { grid: { color: gridc } }, y: { grid: { color: gridc } } } }, extra || {});
}
const kmTip = axis => ({ plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmt1(c.parsed[axis]) + " km\u00b2" } } } });

/* count-up animation for KPIs */
function countUp(el, target, suffix) {
  const isIntFinal = Number.isInteger(target);
  if (REDUCE) { el.textContent = (isIntFinal ? fmt(Math.round(target)) : fmt1(target)) + (suffix || ""); return; }
  const dur = 900, t0 = performance.now(), isInt = isIntFinal;
  function tick(t) {
    const k = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3), v = target * e;
    el.textContent = (isInt ? fmt(Math.round(v)) : fmt1(v)) + (suffix || "");
    if (k < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function buildDashboard() {
  const d = S.dashboard, ap = S.analise_poligonos, M = window.MUNICIPIOS.features.map(f => f.properties);
  const peak = d.por_ano.reduce((a, b) => b.km2 > a.km2 ? b : a);
  const topMun = d.top_municipios[0];
  const cronicos = M.filter(p => p.n_years === 3).length;

  const fpi = d.footprint || {};
  document.getElementById("dashIntro").innerHTML =
    `Pol&iacute;gonos de &aacute;rea queimada do Tocantins (2022&ndash;2024) cruzados com munic&iacute;pio, solo, vegeta&ccedil;&atilde;o, ` +
    `rodovias e &aacute;reas protegidas. <b>${fmt1(fpi.distinta_km2)} km&sup2;</b> queimaram ao menos uma vez ` +
    `(<b>${fpi.distinta_pct_estado}%</b> do estado); a soma anual chega a ${fmt1(d.total_km2)} km&sup2; ` +
    `por reincid&ecirc;ncia (fator ${fpi.reincidencia_fator}&times;). O vetor tem <b>${fmt(S.selecao.total_poligonos_originais)}</b> pol&iacute;gonos; ` +
    `o mapa exibe os <b>10% maiores</b> por &aacute;rea (~${cov.toFixed(0)}% preservada).`;

  const fp = d.footprint || {};
  const kpis = [
    { v: Math.round(fp.distinta_km2 || 0), s: " km\u00b2", l: "\u00c1rea queimada (distinta)", n: (fp.distinta_pct_estado || 0) + "% do TO \u00b7 \u22651\u00d7 em 3 anos" },
    { v: Math.round(d.total_km2), s: " km\u00b2", l: "\u00c1rea acumulada (soma anual)", n: "reincid\u00eancia " + (fp.reincidencia_fator || "-") + "\u00d7" },
    { v: pr.prot_pct, s: "%", l: "Dentro de UC/TI", n: fmt1(pr.prot_total) + " km\u00b2 (acumulado)" },
    { v: cronicos, s: "", l: "Munic\u00edpios cr\u00f4nicos", n: "queimaram nos 3 anos" },
    { txt: topMun.nome, l: "Mais atingido (km\u00b2)", n: fmt1(topMun.km2) + " km\u00b2" },
  ];
  document.getElementById("kpis").innerHTML = kpis.map((k, i) =>
    `<div class="kpi"><div class="v" id="kpi${i}">${k.txt || "0"}</div><div class="l">${k.l}</div><div class="s">${k.n}</div></div>`).join("");
  kpis.forEach((k, i) => { if (!k.txt) countUp(document.getElementById("kpi" + i), k.v, k.s); });

  new Chart(chAno, { type: "bar",
    data: { labels: d.por_ano.map(x => x.ano), datasets: [{ data: d.por_ano.map(x => x.km2), backgroundColor: d.por_ano.map(x => YEAR_COLORS[x.ano]), borderRadius: 6 }] },
    options: barOpts(kmTip("y")) });

  const yrs = Object.keys(d.rodovias.por_distancia_ano);
  const bands = d.rodovias.por_distancia_ano[yrs[0]].map(x => x.faixa_km + " km");
  new Chart(chRod, { type: "line",
    data: { labels: bands, datasets: yrs.map(y => ({ label: y, data: d.rodovias.por_distancia_ano[y].map(x => x.pct), borderColor: YEAR_COLORS[y], backgroundColor: YEAR_COLORS[y], tension: 0.3, pointRadius: 3, fill: false })) },
    options: barOpts({ plugins: { legend: { display: true, position: "top" }, tooltip: { callbacks: { label: c => c.dataset.label + ": " + c.parsed.y + "% da \u00e1rea queimada" } } },
      scales: { y: { grid: { color: gridc }, ticks: { callback: v => v + "%" }, title: { display: true, text: "% da \u00e1rea queimada do ano" } }, x: { grid: { color: gridc }, title: { display: true, text: "dist\u00e2ncia at\u00e9 a rodovia (acumulada)" } } } }) });

  new Chart(chMun, { type: "bar",
    data: { labels: d.top_municipios.map(x => x.nome), datasets: [{ data: d.top_municipios.map(x => x.km2), backgroundColor: "#ff7a18", borderRadius: 4 }] },
    options: barOpts(Object.assign({ indexAxis: "y" }, kmTip("x"))) });

  const munPct = M.filter(p => p.pct_burn > 0).sort((a, b) => b.pct_burn - a.pct_burn).slice(0, 15);
  new Chart(chMunPct, { type: "bar",
    data: { labels: munPct.map(x => x.NM_MUN), datasets: [{ data: munPct.map(x => x.pct_burn), backgroundColor: "#ef476f", borderRadius: 4 }] },
    options: barOpts({ indexAxis: "y", scales: { x: { grid: { color: gridc }, ticks: { callback: v => v + "%" } }, y: { grid: { color: gridc } } }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => c.parsed.x + "% do territ\u00f3rio" } } } }) });

  // protected: stacked TI-only / UC-only / both / fora (inclusion-exclusion, no double counting)
  const pa = pr.por_ano;
  new Chart(chProt, { type: "bar",
    data: { labels: pa.map(x => x.ano), datasets: [
      { label: "Terra Ind\u00edgena", data: pa.map(x => x.ti_only), backgroundColor: "#c084fc", stack: "s", borderRadius: 4 },
      { label: "Unidade de Conserva\u00e7\u00e3o", data: pa.map(x => x.uc_only), backgroundColor: "#2dd4bf", stack: "s", borderRadius: 4 },
      { label: "UC \u2229 TI (sobreposi\u00e7\u00e3o)", data: pa.map(x => x.both), backgroundColor: "#8b5cf6", stack: "s", borderRadius: 4 },
      { label: "Fora de \u00e1reas protegidas", data: pa.map(x => x.fora), backgroundColor: "#5b6675", stack: "s", borderRadius: 4 } ] },
    options: barOpts({ plugins: { legend: { display: true, position: "top" }, tooltip: { callbacks: { label: c => c.dataset.label + ": " + fmt1(c.parsed.y) + " km\u00b2" } } },
      scales: { x: { stacked: true, grid: { color: gridc } }, y: { stacked: true, grid: { color: gridc } } } }) });

  // recurrence distribution
  const recCounts = [0, 1, 2, 3].map(n => M.filter(p => p.n_years === n).length);
  new Chart(chRec, { type: "bar",
    data: { labels: ["0 anos", "1 ano", "2 anos", "3 anos"], datasets: [{ data: recCounts, backgroundColor: ["#222a36", "#fdbb84", "#ef6548", "#7f0000"], borderRadius: 6 }] },
    options: barOpts({ plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => c.parsed.y + " munic\u00edpios" } } } }) });

  // vulnerability bubble chart
  const vColor = n => ["#5b6675", "#fdbb84", "#ef6548", "#7f0000"][n] || "#5b6675";
  const maxBurn = Math.max(...M.map(p => p.burn_total_km2));
  const vdata = M.filter(p => p.burn_total_km2 > 0).map(p => ({
    x: p.pct_burn, y: Math.round(p.prot_frac * 100), r: 4 + Math.sqrt(p.burn_total_km2 / maxBurn) * 22, nm: p.NM_MUN, ny: p.n_years, burn: p.burn_total_km2,
    backgroundColor: vColor(p.n_years) + "cc", borderColor: vColor(p.n_years),
  }));
  new Chart(chVuln, { type: "bubble",
    data: { datasets: [{ data: vdata, parsing: false,
      backgroundColor: vdata.map(d => d.backgroundColor), borderColor: vdata.map(d => d.borderColor), borderWidth: 1 }] },
    options: { responsive: true, maintainAspectRatio: false,
      scales: { x: { grid: { color: gridc }, title: { display: true, text: "% do territ\u00f3rio queimado" }, ticks: { callback: v => v + "%" } },
        y: { grid: { color: gridc }, title: { display: true, text: "% do munic\u00edpio em \u00e1rea protegida" }, ticks: { callback: v => v + "%" }, min: 0, max: 100 } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => { const d = c.raw; return `${d.nm}: ${fmt1(d.burn)} km\u00b2, ${d.x}% queimado, ${d.y}% protegido, ${d.ny} anos`; } } } } } });

  new Chart(chVeg, { type: "bar",
    data: { labels: d.por_vegetacao.map(x => x.nome.replace("floresta-de-galeria", "fl. galeria")), datasets: [{ data: d.por_vegetacao.map(x => x.km2), backgroundColor: palette, borderRadius: 4 }] },
    options: barOpts(Object.assign({ indexAxis: "y" }, kmTip("x"))) });

  new Chart(chSolo, { type: "bar",
    data: { labels: d.por_solo_ordem.map(x => x.nome), datasets: [{ data: d.por_solo_ordem.map(x => x.km2), backgroundColor: "#06d6a0", borderRadius: 4 }] },
    options: barOpts(Object.assign({ indexAxis: "y" }, kmTip("x"))) });

  new Chart(chReg, { type: "doughnut",
    data: { labels: d.por_regiao.map(x => x.nome), datasets: [{ data: d.por_regiao.map(x => x.km2), backgroundColor: palette, borderColor: "#161b22", borderWidth: 2 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: "58%", plugins: { legend: { position: "right" }, tooltip: { callbacks: { label: c => c.label + ": " + fmt1(c.parsed) + " km\u00b2" } } } } });

  let rows = `<tr><th>Ano</th><th class="num">Pol&iacute;gonos</th><th class="num">Selec. (10%)</th><th class="num">% &aacute;rea preservada</th><th class="num">&Aacute;rea (km&sup2;)</th><th class="num">Maior (ha)</th></tr>`;
  let tp = 0, ts = 0, ta = 0;
  ["2022", "2023", "2024"].forEach(y => {
    const r = ap[y]; tp += r.n_poligonos; ts += r.n_selecionados; ta += r.area_total_km2;
    rows += `<tr><td><b>${y}</b></td><td class="num">${fmt(r.n_poligonos)}</td><td class="num">${fmt(r.n_selecionados)}</td>
      <td class="num"><span class="badge" style="background:#06d6a0;color:#06241f">${(r.cobertura_area_top10pct * 100).toFixed(1)}%</span></td>
      <td class="num">${fmt1(r.area_total_km2)}</td><td class="num">${fmt(Math.round(r.area_max_ha))}</td></tr>`;
  });
  rows += `<tr style="font-weight:700"><td>Total</td><td class="num">${fmt(tp)}</td><td class="num">${fmt(ts)}</td><td class="num">~${cov.toFixed(0)}%</td><td class="num">${fmt1(Math.round(ta))}</td><td class="num">&mdash;</td></tr>`;
  document.getElementById("paretoTbl").innerHTML = rows;
}

/* ---------------- About ---------------- */
function buildAbout() {
  const d = S.dashboard, faixas = d.rodovias.faixas_km.join(", ");
  document.getElementById("about").innerHTML = `
  <div class="about-wrap">
    <h2>Metodologia &amp; limita&ccedil;&otilde;es</h2>
    <p class="lead">Como os dados foram tratados e o que &eacute; (e n&atilde;o &eacute;) poss&iacute;vel concluir a partir deste atlas.</p>

    <h3>Fontes</h3>
    <ul>
      <li><b>Pol&iacute;gonos de fogo</b> (<code>Fogo_Mun_Solo_Veg_2022/23/24.shp</code>): cicatrizes de queima cruzadas com munic&iacute;pio, solo e vegeta&ccedil;&atilde;o.</li>
      <li><b>Tabelas de apoio</b> (<code>mun_fogo.xlsx</code>, <code>rod_fogo.xlsx</code>): &aacute;rea queimada (km&sup2;) por atributo e por faixa de dist&acirc;ncia de rodovias.</li>
      <li><b>Contexto</b>: munic&iacute;pios (IBGE 2025), Unidades de Conserva&ccedil;&atilde;o e Terras Ind&iacute;genas.</li>
    </ul>

    <h3>C&aacute;lculo de &aacute;rea</h3>
    <p>Todas as camadas est&atilde;o em <b>CRS geogr&aacute;fico</b> (graus, WGS84/SIRGAS&nbsp;2000). As &aacute;reas s&atilde;o calculadas de forma <b>geod&eacute;sica</b> (elipsoide WGS84) &mdash; nunca em graus quadrados.</p>

    <h3 class="warn">&Aacute;rea acumulada &times; &aacute;rea distinta (importante)</h3>
    <p>Somar os tr&ecirc;s anos d&aacute; a &aacute;rea <b>acumulada</b> (${fmt1(d.footprint.acumulada_km2)} km&sup2;), que <b>superestima</b> o territ&oacute;rio atingido porque a mesma &aacute;rea pode queimar em mais de um ano. A <b>área distinta</b> (uni&atilde;o geod&eacute;sica dos pol&iacute;gonos dos 3 anos) &eacute; <b>${fmt1(d.footprint.distinta_km2)} km&sup2;</b> &mdash; ou seja, <b>${d.footprint.distinta_pct_estado}% do Tocantins</b> queimou ao menos uma vez. O <b>fator de reincid&ecirc;ncia</b> (acumulada &divide; distinta) &eacute; <b>${d.footprint.reincidencia_fator}&times;</b>. Use a &aacute;rea distinta para "quanto do estado queimou" e a acumulada (ou por ano) para "press&atilde;o de fogo".</p>

    <h3>&Iacute;ndice de vulnerabilidade municipal</h3>
    <p>Combina, por munic&iacute;pio, tr&ecirc;s dimens&otilde;es normalizadas: <b>intensidade</b> (% do territ&oacute;rio queimado, peso 0,45), <b>recorr&ecirc;ncia</b> (anos com fogo significativo, peso 0,30) e <b>sensibilidade</b> (fra&ccedil;&atilde;o do territ&oacute;rio em UC/TI, peso 0,25). Escala 0&ndash;100. &Eacute; um indicador relativo de prioriza&ccedil;&atilde;o, n&atilde;o uma medida absoluta de risco.</p>

    <h3>Impacto em &aacute;reas protegidas</h3>
    <p>A &aacute;rea queimada dentro de UC e TI foi medida por interse&ccedil;&atilde;o geod&eacute;sica dos pol&iacute;gonos de fogo com cada camada. Resultado: <b>${fmt1(d.protegidas.prot_pct)}%</b> de toda a &aacute;rea queimada no per&iacute;odo caiu dentro de &aacute;reas protegidas (UC ${fmt1(d.protegidas.uc_total)} km&sup2;, TI ${fmt1(d.protegidas.ti_total)} km&sup2;).</p>

    <h3>Sele&ccedil;&atilde;o dos 10% (Pareto)</h3>
    <p>O vetor tem <b>${fmt(S.selecao.total_poligonos_originais)}</b> pol&iacute;gonos. Ranqueados por &aacute;rea, os <b>10% maiores por ano</b> (${fmt(S.selecao.total_selecionados)}) concentram <b>~${cov.toFixed(0)}%</b> de toda a &aacute;rea queimada. Geometrias simplificadas (~165&nbsp;m) para fluidez.</p>

    <h3 class="warn">Corre&ccedil;&atilde;o: faixas de dist&acirc;ncia das rodovias</h3>
    <p>O campo <code>distance</code> de <code>rod_fogo.xlsx</code> foi gerado por an&eacute;is de buffer em <b>graus</b> (0,02&ndash;0,10&deg;), n&atilde;o em metros. Convertendo (1&deg;&nbsp;&asymp;&nbsp;111,32&nbsp;km), as faixas reais s&atilde;o ~<b>${faixas} km</b>. A leitura correta: o fogo se concentra a poucos <b>quil&ocirc;metros</b> das rodovias, n&atilde;o a poucos metros.</p>
    <p class="cav">Ressalva: buffers em graus s&atilde;o levemente distorcidos (leste-oeste &ne; norte-sul); os km s&atilde;o aproximados.</p>

    <h3>Monitoramento ao vivo (INPE)</h3>
    <p>A camada <b>Focos ativos hoje</b> consulta o <a href="https://queimadas.dgi.inpe.br/" target="_blank" rel="noopener">Programa Queimadas / INPE</a>: CSV di&aacute;rio e arquivos de 10&nbsp;min (detec&ccedil;&atilde;o por sat&eacute;lite) filtrados para Tocantins, mais camada WMS <code>ams1h:active-fire-today</code> (TerraBrasilis). Atualiza&ccedil;&atilde;o autom&aacute;tica a cada 10&nbsp;min.</p>
    <p class="cav">N&atilde;o &eacute; o mesmo produto do MapBiomas (mensal) nem MapBiomas Alerta (desmatamento). Para modo ao vivo completo, use <code>python3 scripts/serve.py</code> e abra <code>http://localhost:8000</code>.</p>

    <h3>Reprodutibilidade</h3>
    <p>Todo o <code>data.js</code> &eacute; gerado por <code>scripts/analyze.py</code> a partir dos dados-fonte. Focos ao vivo em cache: <code>python3 scripts/fetch_focos_live.py</code> &rarr; <code>webmap/live_focos.json</code>.</p>
  </div>`;
}

/* hide loader */
window.addEventListener("load", () => {
  const l = document.getElementById("loader");
  if (l) { l.style.opacity = "0"; setTimeout(() => l.remove(), 350); }
});
