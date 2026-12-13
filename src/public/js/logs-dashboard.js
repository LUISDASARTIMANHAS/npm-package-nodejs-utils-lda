const el = (id) => document.getElementById(id);

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return (bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2) + " " + units[i];
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function loadAnalytics() {
  const params = new URLSearchParams();
  if (el("filterFile").value) params.set("file", el("filterFile").value);
  if (el("filterLevel").value) params.set("level", el("filterLevel").value);
  if (el("filterTag").value.trim()) params.set("tag", el("filterTag").value.trim());
  if (el("filterSearch").value.trim()) params.set("search", el("filterSearch").value.trim());
  params.set("limit", "100");

  const res = await fetch("/logs/api/analytics?" + params.toString());
  if (!res.ok) return;
  const data = await res.json();

  renderSummary(data.summary);
  renderFileFilter(data.byFile);
  renderTimeline(data.timeline);
  renderBars("topTagsBox", data.topTags, (item) => {
    el("filterTag").value = item.name;
    loadAnalytics();
  });
  renderRoutes(data.topRoutes);
  renderFilesTable(data.byFile);
  renderLogsTable(data.recentLogs);
}

function renderSummary(s) {
  el("kpiTotal").textContent = s.totalLines;
  el("kpiRange").textContent = s.lastTimestamp ? "Último: " + new Date(s.lastTimestamp).toLocaleString("pt-BR") : "Sem timestamps";
  el("kpiErrors").textContent = s.errorCount;
  el("kpiErrorRate").textContent = "Taxa de erro: " + s.errorRate + "%";
  el("kpiInfo").textContent = s.infoCount;
  el("kpiWarn").textContent = "Warnings: " + s.warnCount;
  el("kpiFiles").textContent = s.totalFiles;
  el("kpiSize").textContent = "Tamanho total: " + formatBytes(s.totalSizeBytes);
}

function renderFileFilter(files) {
  const select = el("filterFile");
  const current = select.value;
  select.innerHTML = '<option value="">Todos os arquivos</option>';
  for (const f of files) {
    const opt = document.createElement("option");
    opt.value = f.filename;
    opt.textContent = f.filename + " (" + f.lines + ")";
    if (f.filename === current) opt.selected = true;
    select.appendChild(opt);
  }
}

function renderTimeline(timeline) {
  const box = el("timelineBox");
  if (!timeline.length) {
    box.innerHTML = '<div class="empty">Sem dados temporais registrados.</div>';
    return;
  }
  const slice = timeline.slice(-24);
  const maxTotal = Math.max(...slice.map((t) => t.total), 1);
  box.innerHTML = slice.map((t) => {
    const hPct = Math.max(4, Math.round((t.total / maxTotal) * 100));
    const errPct = t.total > 0 ? Math.round((t.error / t.total) * 100) : 0;
    const label = t.hour.slice(11, 16);
    return '<div class="t-col" title="' + escapeHtml(t.hour + " | Total: " + t.total + " | Erros: " + t.error) + '">' +
      '<div class="t-bar" style="height:' + hPct + '%">' +
        (errPct > 0 ? '<div class="t-err" style="height:' + errPct + '%"></div>' : "") +
      '</div>' +
      '<div class="t-label">' + escapeHtml(label) + '</div>' +
    '</div>';
  }).join("");
}

function renderBars(targetId, items, onClick) {
  const box = el(targetId);
  if (!items.length) {
    box.innerHTML = '<div class="empty">Nenhum dado encontrado.</div>';
    return;
  }
  const max = Math.max(...items.map((i) => i.count), 1);
  box.innerHTML = "";
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "bar-row clickable";
    row.innerHTML =
      '<div class="bar-head"><span>' + escapeHtml(item.name) + '</span><span>' + item.count + '</span></div>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + Math.round((item.count / max) * 100) + '%"></div></div>';
    row.addEventListener("click", () => onClick(item));
    box.appendChild(row);
  }
}

function renderRoutes(routes) {
  const box = el("topRoutesBox");
  if (!routes.length) {
    box.innerHTML = '<div class="empty">Nenhuma rota HTTP registrada nos logs.</div>';
    return;
  }
  const max = Math.max(...routes.map((r) => r.count), 1);
  box.innerHTML = routes.map((r) =>
    '<div class="bar-row">' +
      '<div class="bar-head"><span class="mono">' + escapeHtml(r.route) + '</span><span>' + r.count + '</span></div>' +
      '<div class="bar-track"><div class="bar-fill" style="width:' + Math.round((r.count / max) * 100) + '%"></div></div>' +
    '</div>'
  ).join("");
}

function renderFilesTable(files) {
  const tbody = el("filesBody");
  if (!files.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty">Nenhum arquivo encontrado em /logs</td></tr>';
    return;
  }
  tbody.innerHTML = files.map((f) =>
    '<tr>' +
      '<td class="mono">' + escapeHtml(f.filename) + '</td>' +
      '<td>' + f.lines + '</td>' +
      '<td class="' + (f.error > 0 ? "value-error" : "muted") + '">' + f.error + '</td>' +
      '<td>' + formatBytes(f.sizeBytes) + '</td>' +
      '<td><a href="/logs/' + encodeURIComponent(f.filename) + '" target="_blank" rel="noopener noreferrer">Abrir</a></td>' +
    '</tr>'
  ).join("");
}

function renderLogsTable(logs) {
  const tbody = el("logsBody");
  if (!logs.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty">Nenhum log corresponde aos filtros.</td></tr>';
    return;
  }
  tbody.innerHTML = logs.map((l) => {
    const cls = ["info", "error", "warn"].includes(l.level) ? "lvl-" + l.level : "lvl-unknown";
    const time = l.timestamp ? new Date(l.timestamp).toLocaleString("pt-BR") : "-";
    return '<tr>' +
      '<td class="mono no-wrap">' + escapeHtml(time) + '</td>' +
      '<td><span class="lvl ' + cls + '">' + escapeHtml(l.level) + '</span></td>' +
      '<td class="mono">' + escapeHtml(l.tag) + '</td>' +
      '<td class="mono">' + escapeHtml(l.file) + '</td>' +
      '<td class="mono">' + escapeHtml(l.message) + '</td>' +
    '</tr>';
  }).join("");
}

el("refreshBtn").addEventListener("click", loadAnalytics);
el("filterFile").addEventListener("change", loadAnalytics);
el("filterLevel").addEventListener("change", loadAnalytics);
el("filterTag").addEventListener("input", loadAnalytics);
el("filterSearch").addEventListener("input", loadAnalytics);
el("clearFiltersBtn").addEventListener("click", () => {
  el("filterFile").value = "";
  el("filterLevel").value = "";
  el("filterTag").value = "";
  el("filterSearch").value = "";
  loadAnalytics();
});

setInterval(() => {
  if (el("autoRefresh").checked) loadAnalytics();
}, 10000);

loadAnalytics();
