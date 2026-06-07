/* Camada ao vivo — focos de calor INPE (Programa Queimadas) */
window.LiveFire = (function () {
  const INPE = "https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv";
  const INPE_WMS = "https://terrabrasilis.dpi.inpe.br/geoserver/ows";
  const TO_BBOX = { latMin: -13.6, latMax: -5.0, lonMin: -51.2, lonMax: -45.5 };
  const REFRESH_MS = 10 * 60 * 1000;

  let map, layerGroup, wmsLayer, timer = null, lastMeta = null;

  function pad(n) { return String(n).padStart(2, "0"); }
  function brDate(d) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  }
  function utcSlot(d) {
    const t = new Date(d);
    t.setUTCMinutes(Math.floor(t.getUTCMinutes() / 10) * 10, 0, 0);
    return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}_${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}`;
  }
  function inTO(lat, lon) {
    return lat >= TO_BBOX.latMin && lat <= TO_BBOX.latMax && lon >= TO_BBOX.lonMin && lon <= TO_BBOX.lonMax;
  }
  function parseCsv(text) {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return [];
    const hdr = lines[0].split(",").map(h => h.trim().toLowerCase());
    const idx = k => hdr.indexOf(k);
    const out = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",");
      if (cols.length < 4) continue;
      const lat = parseFloat((cols[idx("lat")] || cols[1] || "").trim());
      const lon = parseFloat((cols[idx("lon")] || cols[2] || "").trim());
      if (isNaN(lat) || isNaN(lon)) continue;
      const estado = (cols[idx("estado")] || "").trim().toUpperCase();
      if (estado && estado !== "TOCANTINS" && !inTO(lat, lon)) continue;
      if (!estado && !inTO(lat, lon)) continue;
      out.push({
        lat, lon,
        id: cols[idx("id")] || `${lat},${lon}`,
        data: cols[idx("data_hora_gmt")] || cols[idx("data")] || "",
        sat: cols[idx("satelite")] || "",
        mun: cols[idx("municipio")] || "",
        estado: estado,
        frp: cols[idx("frp")] || "",
        risco: cols[idx("risco_fogo")] || "",
        dias: cols[idx("numero_dias_sem_chuva")] || cols[idx("diassemchuva")] || "",
        fonte: "INPE",
      });
    }
    return out;
  }
  function dedupe(rows) {
    const m = new Map();
    rows.forEach(r => m.set(`${r.lat.toFixed(4)},${r.lon.toFixed(4)},${r.data}`, r));
    return [...m.values()];
  }
  async function fetchText(url) {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const t = await r.text();
    if (t.length < 80) throw new Error("empty");
    return t;
  }
  async function fetchDaily() {
    const base = brDate(new Date());
    const y = new Date(); y.setDate(y.getDate() - 1);
    const dates = [base, brDate(y)];
    for (const d of dates) {
      const url = `${INPE}/diario/Brasil/focos_diario_br_${d.replace(/-/g, "")}.csv`;
      try {
        const filtered = parseCsv(await fetchText(url)).filter(r =>
          r.estado === "TOCANTINS" || (!r.estado && inTO(r.lat, r.lon))
        );
        if (filtered.length) return { rows: filtered, url, tipo: "diário" };
      } catch (_) { /* try next date */ }
    }
    return { rows: [], url: "", tipo: "diário" };
  }
  async function fetch10min() {
    const rows = [];
    const now = Date.now();
    for (let i = 0; i < 12; i++) {
      const slot = utcSlot(now - i * 10 * 60000);
      const url = `${INPE}/10min/focos_10min_${slot}.csv`;
      try {
        parseCsv(await fetchText(url)).forEach(r => { if (inTO(r.lat, r.lon)) rows.push(r); });
      } catch (_) { /* slot may not exist yet */ }
    }
    return { rows, tipo: "10 min" };
  }
  function render(rows, meta) {
    if (!layerGroup) return;
    layerGroup.clearLayers();
    rows.forEach(r => {
      const ageH = r.data ? (Date.now() - new Date(r.data.replace(" ", "T") + "Z").getTime()) / 36e5 : 99;
      const rad = ageH < 3 ? 5 : ageH < 12 ? 4 : 3;
      const op = ageH < 6 ? 0.9 : 0.65;
      L.circleMarker([r.lat, r.lon], {
        radius: rad, color: "#ff2d55", weight: 1, fillColor: "#ff2d55", fillOpacity: op,
      }).bindPopup(
        `<b>Foco ativo (INPE)</b><br>` +
        `${r.mun ? `<b>${r.mun}</b> — Tocantins<br>` : "Tocantins (aprox.)<br>"}` +
        `Detectado: <b>${r.data || "—"}</b> UTC<br>` +
        `Satélite: ${r.sat || "—"}<br>` +
        (r.frp ? `FRP: <b>${r.frp}</b> MW<br>` : "") +
        (r.risco ? `Risco de fogo: ${r.risco}<br>` : "") +
        (r.dias ? `Dias sem chuva: ${r.dias}<br>` : "") +
        `<span class="muted">Fonte: Programa Queimadas / INPE</span>`
      ).addTo(layerGroup);
    });
    lastMeta = { ...meta, count: rows.length, at: new Date() };
    updateStatus();
    if (typeof buildLegend === "function") buildLegend();
    if (typeof window.onLiveCount === "function") window.onLiveCount(rows.length, lastMeta);
  }
  function updateStatus() {
    const el = document.getElementById("liveStatus");
    if (!el || !lastMeta) return;
    const t = lastMeta.at.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    el.innerHTML = lastMeta.error
      ? `<span class="live-err">&#9888; ${lastMeta.error}</span>`
      : `<span class="live-dot"></span> <b>${lastMeta.count}</b> focos em TO &middot; ${lastMeta.tipo} &middot; ${t}`;
  }
  async function fetchCache() {
    try {
      const r = await fetch("live_focos.json", { cache: "no-store" });
      if (!r.ok) return [];
      const fc = await r.json();
      return (fc.features || []).map(f => ({
        lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
        mun: f.properties.municipio || "", data: f.properties.data_hora || "",
        sat: f.properties.satelite || "", frp: f.properties.frp || "",
        estado: "TOCANTINS",
      }));
    } catch (_) { return []; }
  }

  async function fetchApi() {
    if (!location.hostname.match(/localhost|127\.0\.0\.1/)) return null;
    try {
      const r = await fetch("/api/live/focos", { cache: "no-store" });
      if (!r.ok) return null;
      const fc = await r.json();
      return (fc.features || []).map(f => ({
        lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
        mun: f.properties.municipio || "", data: f.properties.data_hora || "",
        sat: f.properties.satelite || "", frp: f.properties.frp || "",
        estado: "TOCANTINS",
      }));
    } catch (_) { return null; }
  }

  async function refresh() {
    const el = document.getElementById("liveStatus");
    if (el) el.innerHTML = `<span class="live-pulse">Atualizando INPE…</span>`;
    try {
      const [d10, dd, api, cache] = await Promise.all([fetch10min(), fetchDaily(), fetchApi(), fetchCache()]);
      let rows = dedupe([...(api || []), ...d10.rows, ...dd.rows, ...cache]);
      const tipo = [api && api.length ? "API local" : "", d10.rows.length ? "10 min" : "", dd.rows.length ? "diário" : "", cache.length ? "cache local" : ""].filter(Boolean).join(" + ") || "sem dados";
      render(rows, { tipo, error: null });
    } catch (e) {
      lastMeta = { count: 0, at: new Date(), tipo: "—", error: "Falha ao buscar INPE (verifique a conexão)" };
      updateStatus();
    }
  }
  function startTimer() {
    stopTimer();
    timer = setInterval(refresh, REFRESH_MS);
  }
  function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

  function init(m) {
    map = m;
    layerGroup = L.layerGroup();
    wmsLayer = L.tileLayer.wms(INPE_WMS, {
      layers: "ams1h:active-fire-today",
      format: "image/png", transparent: true, version: "1.1.1",
      attribution: "INPE/TerraBrasilis — focos hoje",
      opacity: 0.85,
    });

    document.getElementById("tgLive").addEventListener("change", e => {
      if (e.target.checked) {
        layerGroup.addTo(map);
        wmsLayer.addTo(map);
        layerGroup.bringToFront();
        refresh();
        startTimer();
      } else {
        map.removeLayer(layerGroup);
        map.removeLayer(wmsLayer);
        stopTimer();
        const el = document.getElementById("liveStatus");
        if (el) el.innerHTML = "Camada ao vivo desligada";
        if (typeof buildLegend === "function") buildLegend();
        if (typeof window.onLiveCount === "function") window.onLiveCount(0, null);
      }
    });
    document.getElementById("btnLiveRefresh").addEventListener("click", () => {
      if (document.getElementById("tgLive").checked) refresh();
    });

  }

  return { init, refresh, getCount: () => lastMeta && lastMeta.count };
})();
