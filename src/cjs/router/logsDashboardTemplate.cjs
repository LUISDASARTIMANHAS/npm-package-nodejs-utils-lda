/**
 * Gera o HTML completo do Dashboard de Analytics de Logs.
 * Toda renderização dinâmica no cliente usa textContent/escapeHtml para evitar XSS.
 *
 * @returns {string}
 */
function renderLogsAnalyticsDashboard() {
	return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Logs Analytics Dashboard</title>
  <style>
    :root {
      --bg: #0b1120;
      --surface: #111827;
      --surface-2: #1f2937;
      --border: #334155;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --info: #22c55e;
      --warn: #f59e0b;
      --error: #ef4444;
      --unknown: #a855f7;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1320px; margin: 0 auto; padding: 24px; }
    header {
      display: flex; flex-wrap: wrap; justify-content: space-between;
      align-items: center; gap: 16px; margin-bottom: 24px;
      padding-bottom: 16px; border-bottom: 1px solid var(--border);
    }
    h1 { margin: 0; font-size: 1.5rem; font-weight: 700; display: flex; align-items: center; gap: 10px; }
    .badge {
      font-size: 0.75rem; padding: 3px 8px; border-radius: 999px;
      background: rgba(56, 189, 248, 0.15); color: var(--accent); border: 1px solid rgba(56, 189, 248, 0.35);
    }
    .actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    button, select, input {
      background: var(--surface); color: var(--text); border: 1px solid var(--border);
      border-radius: 8px; padding: 8px 12px; font-size: 0.875rem;
    }
    button { cursor: pointer; transition: background 0.15s; }
    button:hover { background: var(--surface-2); }
    button.primary { background: #0284c7; border-color: #0369a1; font-weight: 600; }
    button.primary:hover { background: #0369a1; }
    .kpis {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 16px; margin-bottom: 24px;
    }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 12px; padding: 16px;
    }
    .kpi-label { font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi-value { font-size: 1.75rem; font-weight: 700; margin-top: 6px; }
    .kpi-sub { font-size: 0.8rem; color: var(--muted); margin-top: 4px; }
    .filters {
      display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 24px;
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 12px; padding: 14px;
    }
    .filters input { flex: 1; min-width: 220px; }
    .grid-2 {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
      gap: 16px; margin-bottom: 24px;
    }
    .card h2 { margin: 0 0 14px 0; font-size: 1rem; font-weight: 600; color: #e2e8f0; }
    .bar-row { margin-bottom: 10px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 0.85rem; margin-bottom: 4px; }
    .bar-track { height: 8px; background: var(--surface-2); border-radius: 999px; overflow: hidden; }
    .bar-fill { height: 100%; background: var(--accent); border-radius: 999px; }
    .bar-fill.error { background: var(--error); }
    .timeline {
      display: flex; align-items: flex-end; gap: 6px; height: 150px;
      padding-top: 16px; overflow-x: auto;
    }
    .t-col {
      flex: 1; min-width: 28px; display: flex; flex-direction: column;
      align-items: center; height: 100%; justify-content: flex-end;
    }
    .t-bar {
      width: 100%; max-width: 28px; background: var(--accent);
      border-radius: 4px 4px 0 0; position: relative; min-height: 2px;
    }
    .t-err { background: var(--error); width: 100%; border-radius: 4px 4px 0 0; }
    .t-label { font-size: 0.65rem; color: var(--muted); margin-top: 6px; white-space: nowrap; }
    table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 600; font-size: 0.78rem; text-transform: uppercase; }
    .lvl {
      display: inline-block; padding: 2px 8px; border-radius: 6px;
      font-size: 0.72rem; font-weight: 700; text-transform: uppercase;
    }
    .lvl-info { background: rgba(34, 197, 94, 0.15); color: var(--info); }
    .lvl-error { background: rgba(239, 68, 68, 0.15); color: var(--error); }
    .lvl-warn { background: rgba(245, 158, 11, 0.15); color: var(--warn); }
    .lvl-unknown { background: rgba(168, 85, 247, 0.15); color: var(--unknown); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 0.8rem; }
    a { color: var(--accent); text-decoration: none; }
    a:hover { text-decoration: underline; }
    .empty { color: var(--muted); font-size: 0.875rem; padding: 12px 0; }
    .clickable { cursor: pointer; }
    .clickable:hover { opacity: 0.85; }
    .table-wrap { overflow-x: auto; max-height: 460px; overflow-y: auto; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>Logs Analytics Dashboard <span class="badge">LDA Utils</span></h1>
      </div>
      <div class="actions">
        <label style="font-size:0.85rem; color:var(--muted); display:flex; align-items:center; gap:6px;">
          <input type="checkbox" id="autoRefresh" checked> Auto-atualizar (10s)
        </label>
        <button class="primary" id="refreshBtn">Atualizar</button>
        <a href="/status" style="padding:8px 12px; border:1px solid var(--border); border-radius:8px;">/status</a>
      </div>
    </header>

    <section class="kpis">
      <div class="card">
        <div class="kpi-label">Total de Logs</div>
        <div class="kpi-value" id="kpiTotal">-</div>
        <div class="kpi-sub" id="kpiRange">-</div>
      </div>
      <div class="card">
        <div class="kpi-label">Erros</div>
        <div class="kpi-value" id="kpiErrors" style="color:var(--error)">-</div>
        <div class="kpi-sub" id="kpiErrorRate">-</div>
      </div>
      <div class="card">
        <div class="kpi-label">Info / Warn</div>
        <div class="kpi-value" id="kpiInfo" style="color:var(--info)">-</div>
        <div class="kpi-sub" id="kpiWarn">-</div>
      </div>
      <div class="card">
        <div class="kpi-label">Arquivos de Log</div>
        <div class="kpi-value" id="kpiFiles">-</div>
        <div class="kpi-sub" id="kpiSize">-</div>
      </div>
    </section>

    <section class="filters">
      <select id="filterFile"><option value="">Todos os arquivos</option></select>
      <select id="filterLevel">
        <option value="">Todos os níveis</option>
        <option value="info">info</option>
        <option value="error">error</option>
        <option value="warn">warn</option>
        <option value="unknown">unknown</option>
      </select>
      <input type="text" id="filterTag" placeholder="Tag / função (ex: SYSTEM)">
      <input type="text" id="filterSearch" placeholder="Buscar mensagem ou rota...">
      <button id="clearFiltersBtn">Limpar</button>
    </section>

    <section class="grid-2">
      <div class="card">
        <h2>Volume por Hora (Azul: Total | Vermelho: Erros)</h2>
        <div id="timelineBox" class="timeline"></div>
      </div>
      <div class="card">
        <h2>Top Funções / Tags</h2>
        <div id="topTagsBox"></div>
      </div>
    </section>

    <section class="grid-2">
      <div class="card">
        <h2>Arquivos na Pasta /logs</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Arquivo</th><th>Linhas</th><th>Erros</th><th>Tamanho</th><th>Ação</th></tr>
            </thead>
            <tbody id="filesBody"></tbody>
          </table>
        </div>
      </div>
      <div class="card">
        <h2>Top Rotas HTTP</h2>
        <div id="topRoutesBox"></div>
      </div>
    </section>

    <section class="card">
      <h2>Logs Recentes (últimos 100 filtrados)</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Horário</th><th>Nível</th><th>Tag</th><th>Arquivo</th><th>Mensagem</th></tr>
          </thead>
          <tbody id="logsBody"></tbody>
        </table>
      </div>
    </section>
  </div>

  <script>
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
          '<td style="color:' + (f.error > 0 ? "var(--error)" : "var(--muted)") + '">' + f.error + '</td>' +
          '<td>' + formatBytes(f.sizeBytes) + '</td>' +
          '<td><a href="/logs/' + encodeURIComponent(f.filename) + '" target="_blank">Abrir</a></td>' +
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
          '<td class="mono" style="white-space:nowrap">' + escapeHtml(time) + '</td>' +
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
  </script>
</body>
</html>`;
}

module.exports = {
	renderLogsAnalyticsDashboard,
};
