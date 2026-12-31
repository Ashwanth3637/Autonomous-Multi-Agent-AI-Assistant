import { apiRequest, escapeHtml } from "./api.js";

const DISPLAY_NAMES = {
  calculate: "Calculator",
  get_current_datetime: "Date & Time",
  read_file: "Read File",
  write_file: "Create File",
  search_files: "Search Files",
  generate_report: "Generate Report",
  create_task: "Create Task",
  list_tasks: "List Tasks",
  retrieve_memory: "Search Memory",
};

const CATEGORIES = [
  { key: "utilities", title: "Utilities", tools: ["calculate", "get_current_datetime"] },
  { key: "files", title: "File Operations", tools: ["read_file", "write_file", "search_files", "generate_report"] },
  { key: "tasks", title: "Task Management", tools: ["create_task", "list_tasks"] },
  { key: "memory", title: "Memory", tools: ["retrieve_memory"] },
];

const DEFAULT_ARGS = {
  calculate: { expression: "25 * 48" },
  get_current_datetime: {},
  read_file: { path: "mcp_test.txt" },
  write_file: { path: "mcp_test.txt", content: "Hello DoDo AI" },
  search_files: { pattern: "*" },
  generate_report: { filename: "test_report.md", title: "Test Report", content: "Generated via MCP" },
  create_task: { title: "MCP Test Task" },
  list_tasks: {},
  retrieve_memory: { query: "programming language" },
};

let toolQuery = "";
let categoryFilter = "all";
let drawerToolName = null;
let drawerArgs = {};
let lastResult = null;
let isRunning = false;
let advancedJsonMode = false;

function toolIcon(name) {
  const icons = {
    calculate: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="16" y2="10"/>',
    get_current_datetime: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    read_file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
    write_file: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
    search_files: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    generate_report: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
    create_task: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    list_tasks: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
    retrieve_memory: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  };
  const path = icons[name] || '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>';
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2" style="flex-shrink:0">${path}</svg>`;
}

function formatToolResult(toolName, raw) {
  let data = raw;
  if (typeof data === "string") {
    try { data = JSON.parse(data); } catch {}
  }
  if (data && typeof data === "object" && typeof data.output === "string") {
    try { data = JSON.parse(data.output); } catch { return escapeHtml(data.output); }
  }
  if (toolName === "calculate" && data?.result !== undefined) {
    return `<div>Expression: <strong>${escapeHtml(data.expression || "")}</strong></div><div style="margin-top:4px;font-size:16px;color:#059669">Result: <strong>${escapeHtml(String(data.result))}</strong></div>`;
  }
  if (toolName === "get_current_datetime" && (data?.local || data?.date)) {
    return `<div>Local: <strong>${escapeHtml(data.date || "")} ${escapeHtml(data.time || "")}</strong></div>${data.utc ? `<div style="margin-top:2px;color:var(--muted)">UTC: ${escapeHtml(data.utc)}</div>` : ""}`;
  }
  if (toolName === "read_file" && data?.content !== undefined) {
    return `<pre style="margin:0;white-space:pre-wrap;font-size:12px;max-height:220px;overflow-y:auto;background:var(--bg);padding:10px;border-radius:8px">${escapeHtml(data.content)}</pre>`;
  }
  if ((toolName === "write_file" || toolName === "generate_report") && data?.path) {
    const fname = String(data.path).split(/[/\\]/).pop();
    return `
      <div>Saved <strong>${escapeHtml(data.path)}</strong> (${data.written_bytes || 0} bytes)</div>
      <div class="row" style="margin-top:8px;gap:8px">
        <button type="button" class="btn secondary" style="padding:4px 10px;font-size:12px" data-drawer-view="${escapeHtml(fname)}">View File</button>
        <a class="btn" style="padding:4px 10px;font-size:12px;text-decoration:none" href="/files/${encodeURIComponent(fname)}" download>Download File</a>
      </div>`;
  }
  if (toolName === "create_task" && (data?.id || data?.title)) {
    const created = data.created_at ? new Date(data.created_at).toLocaleString() : "-";
    return `
      <div><strong>Task Name:</strong> ${escapeHtml(data.title || "")}</div>
      <div><strong>Task ID:</strong> ${escapeHtml(data.id || "")}</div>
      <div><strong>Status:</strong> <span class="badge warn" style="text-transform:capitalize">${escapeHtml(data.status || "pending")}</span></div>
      <div><strong>Created:</strong> ${escapeHtml(created)}</div>
      <div style="margin-top:8px"><button type="button" class="btn secondary" style="padding:4px 10px;font-size:12px" data-goto-tasks="1">View Task</button></div>`;
  }
  if (toolName === "search_files" && Array.isArray(data?.matches)) {
    return data.matches.length === 0 ? "No matching files." : data.matches.map((m) => `<div>• ${escapeHtml(m)}</div>`).join("");
  }
  if (Array.isArray(data)) {
    return data.length === 0 ? "No items found." : data.slice(0, 10).map((item) => `<div>• ${escapeHtml(item.title || item.content || JSON.stringify(item))}</div>`).join("");
  }
  return escapeHtml(typeof data === "object" ? JSON.stringify(data, null, 2) : String(data));
}

function buildDynamicFields(tool) {
  const props = tool?.parameters?.properties || tool?.inputSchema?.properties || {};
  const required = tool?.parameters?.required || tool?.inputSchema?.required || [];
  const defaults = DEFAULT_ARGS[tool.name] || {};
  const keys = Object.keys(props).length > 0 ? Object.keys(props) : Object.keys(defaults);
  if (keys.length === 0) {
    return `<div style="font-size:13px;color:var(--muted)">This tool requires no parameters.</div>`;
  }
  return keys.map((k) => {
    const spec = props[k] || {};
    const isReq = required.includes(k);
    const val = drawerArgs[k] !== undefined ? drawerArgs[k] : (defaults[k] !== undefined ? defaults[k] : "");
    const isLong = k === "content" || k === "description";
    return `
      <div style="margin-bottom:12px">
        <label style="display:block;font-size:12px;font-weight:600;margin-bottom:4px;color:var(--text)">
          ${escapeHtml(k)} ${isReq ? '<span style="color:#DC2626">*</span>' : ""}
        </label>
        ${isLong
          ? `<textarea class="mcp-param-field" data-param="${escapeHtml(k)}" rows="3" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid var(--border);font-family:inherit;font-size:13px" placeholder="${escapeHtml(spec.description || k)}">${escapeHtml(String(val))}</textarea>`
          : `<input class="mcp-param-field" data-param="${escapeHtml(k)}" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid var(--border);font-size:13px" value="${escapeHtml(String(val))}" placeholder="${escapeHtml(spec.description || k)}" />`}
      </div>`;
  }).join("");
}

export function renderTools(main, state, refreshAll) {
  const tools = state.tools || [];
  const connectedCount = tools.filter((t) => t.connected).length;
  const active = drawerToolName ? tools.find((t) => t.name === drawerToolName) : null;

  main.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:12px">
      <div>
        <h2 style="margin:0;font-size:24px;font-weight:700;color:#1E3A8A">MCP Tools</h2>
        <div style="font-size:13px;color:var(--muted)">Discover and execute your AI assistant's capabilities.</div>
      </div>
      <div class="row" style="gap:8px">
        <span class="badge" style="background:var(--card);border:1px solid var(--border);color:var(--text)">Total: ${tools.length}</span>
        <span class="badge ok">Connected: ${connectedCount}</span>
        <button id="mcp-refresh-btn" class="btn secondary" style="padding:6px 12px;font-size:12px">Refresh Status</button>
      </div>
    </div>

    <div class="row" style="justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px">
      <div style="position:relative;min-width:220px;max-width:340px;flex:1">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2" style="position:absolute;left:11px;top:50%;transform:translateY(-50%);pointer-events:none"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input id="mcp-search" style="width:100%;padding:8px 12px 8px 34px;border-radius:10px;border:1px solid var(--border);font-size:13px" placeholder="Search tools..." value="${escapeHtml(toolQuery)}" />
      </div>
      <select id="mcp-cat-select" aria-label="Filter tools by category" style="padding:8px 12px;font-size:13px;border-radius:10px;border:1px solid var(--border);background:var(--card);color:var(--text);min-width:170px">
        <option value="all" ${categoryFilter === "all" ? "selected" : ""}>All Tools</option>
        <option value="utilities" ${categoryFilter === "utilities" ? "selected" : ""}>Utilities</option>
        <option value="files" ${categoryFilter === "files" ? "selected" : ""}>File Operations</option>
        <option value="tasks" ${categoryFilter === "tasks" ? "selected" : ""}>Task Management</option>
        <option value="memory" ${categoryFilter === "memory" ? "selected" : ""}>Memory</option>
      </select>
    </div>

    ${CATEGORIES.filter((c) => categoryFilter === "all" || categoryFilter === c.key).map((cat) => {
      const catTools = cat.tools
        .map((name) => tools.find((t) => t.name === name))
        .filter((t) => t && (!toolQuery || (DISPLAY_NAMES[t.name] || t.name).toLowerCase().includes(toolQuery.toLowerCase()) || String(t.description || "").toLowerCase().includes(toolQuery.toLowerCase())));
      if (catTools.length === 0) return "";
      const gridClass = catTools.length === 4 ? "cols-4" : catTools.length === 2 ? "cols-2" : catTools.length === 1 ? "cols-1" : "";
      return `
        <div style="margin-bottom:18px">
          <div class="row" style="gap:8px;margin-bottom:10px">
            <h3 style="margin:0;font-size:16px;font-weight:700;color:#1E3A8A">${escapeHtml(cat.title)}</h3>
            <span class="badge" style="background:var(--card);border:1px solid var(--border);color:var(--muted)">${catTools.length}</span>
          </div>
          <div class="tool-lib-grid ${gridClass}">
            ${catTools.map((t) => `
              <div class="tool-lib-card">
                <div>
                  <div class="row" style="justify-content:space-between;margin-bottom:10px">
                    <span style="width:36px;height:36px;border-radius:10px;background:#EFF6FF;display:inline-flex;align-items:center;justify-content:center">${toolIcon(t.name)}</span>
                    <span class="badge ${t.connected ? "ok" : "err"}">${t.connected ? "Connected" : "Disconnected"}</span>
                  </div>
                  <div style="font-weight:600;font-size:15px;color:var(--text);margin-bottom:4px">${escapeHtml(DISPLAY_NAMES[t.name] || t.name)}</div>
                  <div style="font-size:13px;color:var(--muted);line-height:1.4">${escapeHtml(t.description || "")}</div>
                </div>
                <button type="button" class="btn secondary" style="width:100%;display:inline-flex;align-items:center;justify-content:center;gap:6px" data-open-tool="${escapeHtml(t.name)}">
                  Open Tool <span aria-hidden="true">→</span>
                </button>
              </div>
            `).join("")}
          </div>
        </div>`;
    }).join("")}

    ${active ? `
      <div id="tool-drawer-backdrop" class="tool-drawer-backdrop" role="dialog" aria-modal="true">
        <div class="tool-drawer">
          <div class="row" style="justify-content:space-between;border-bottom:1px solid var(--border);padding-bottom:12px">
            <div style="display:flex;align-items:center;gap:10px">
              <span style="width:36px;height:36px;border-radius:10px;background:#EFF6FF;display:inline-flex;align-items:center;justify-content:center">${toolIcon(active.name)}</span>
              <div>
                <h3 style="margin:0;font-size:18px;font-weight:700;color:var(--text)">${escapeHtml(DISPLAY_NAMES[active.name] || active.name)}</h3>
                <span class="badge ${active.connected ? "ok" : "err"}" style="margin-top:4px">${active.connected ? "Connected" : "Disconnected"}</span>
              </div>
            </div>
            <button id="close-tool-drawer" type="button" class="icon-btn" aria-label="Close drawer" style="background:transparent;border-color:var(--border);color:var(--muted)">✕</button>
          </div>

          <p style="margin:0;font-size:13px;color:var(--muted)">${escapeHtml(active.description || "")}</p>

          <div>
            <div class="row" style="justify-content:space-between;margin-bottom:10px">
              <strong style="font-size:13px;color:var(--text)">Parameters</strong>
              <button id="mcp-toggle-json" type="button" class="btn secondary" style="padding:4px 10px;font-size:12px">${advancedJsonMode ? "Form Mode" : "Advanced JSON"}</button>
            </div>
            ${advancedJsonMode ? `
              <textarea id="mcp-json-input" rows="5" style="width:100%;padding:10px;border-radius:8px;border:1px solid var(--border);font-family:monospace;font-size:12px">${escapeHtml(JSON.stringify(DEFAULT_ARGS[active.name] || {}, null, 2))}</textarea>
            ` : buildDynamicFields(active)}
          </div>

          <div class="row" style="gap:8px">
            <button id="mcp-exec-btn" type="button" class="btn" ${isRunning ? "disabled" : ""}>${isRunning ? "Executing..." : "Execute Tool"}</button>
            <button id="mcp-reset-btn" type="button" class="btn secondary">Reset</button>
          </div>

          ${lastResult ? `
            <div class="card" style="margin-bottom:0;padding:14px;background:var(--bg)">
              <div class="row" style="justify-content:space-between;margin-bottom:10px;border-bottom:1px solid var(--border);padding-bottom:8px">
                <div class="row" style="gap:8px">
                  <span class="badge ${lastResult.ok ? "ok" : "err"}">${lastResult.ok ? "Success" : "Failed"}</span>
                  <span style="font-size:12px;color:var(--muted)">${lastResult.durationMs} ms</span>
                </div>
                <div class="row" style="gap:6px">
                  <button id="mcp-copy-res" type="button" class="btn secondary" style="padding:3px 8px;font-size:11px">Copy Result</button>
                  <button id="mcp-clear-res" type="button" class="btn secondary" style="padding:3px 8px;font-size:11px">Clear Result</button>
                </div>
              </div>
              <div style="font-size:13px">${lastResult.ok ? formatToolResult(active.name, lastResult.raw) : `<span style="color:#DC2626">${escapeHtml(lastResult.error || "Execution failed.")}</span>`}</div>
              <details style="margin-top:10px;font-size:12px;color:var(--muted)">
                <summary style="cursor:pointer">Advanced Details</summary>
                <pre style="margin:6px 0 0 0;white-space:pre-wrap;font-size:11px">${escapeHtml(JSON.stringify(lastResult.raw ?? lastResult.error, null, 2))}</pre>
              </details>
            </div>` : ""}
        </div>
      </div>` : ""}
  `;

  document.getElementById("mcp-refresh-btn").onclick = () => refreshAll();
  document.getElementById("mcp-search").oninput = (e) => {
    toolQuery = e.target.value;
    renderTools(main, state, refreshAll);
  };
  document.getElementById("mcp-cat-select")?.addEventListener("change", (e) => {
    categoryFilter = e.target.value;
    renderTools(main, state, refreshAll);
  });
  main.querySelectorAll("[data-open-tool]").forEach((btn) => {
    btn.onclick = () => {
      drawerToolName = btn.dataset.openTool;
      drawerArgs = { ...(DEFAULT_ARGS[drawerToolName] || {}) };
      lastResult = null;
      renderTools(main, state, refreshAll);
    };
  });
  const closeDrawer = () => {
    drawerToolName = null;
    lastResult = null;
    renderTools(main, state, refreshAll);
  };
  document.getElementById("close-tool-drawer")?.addEventListener("click", closeDrawer);
  document.getElementById("tool-drawer-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "tool-drawer-backdrop") closeDrawer();
  });
  if (active) {
    const onEsc = (e) => {
      if (e.key === "Escape") {
        document.removeEventListener("keydown", onEsc);
        closeDrawer();
      }
    };
    document.addEventListener("keydown", onEsc);
  }
  document.getElementById("mcp-toggle-json")?.addEventListener("click", () => {
    advancedJsonMode = !advancedJsonMode;
    renderTools(main, state, refreshAll);
  });
  document.getElementById("mcp-reset-btn")?.addEventListener("click", () => {
    drawerArgs = { ...(DEFAULT_ARGS[active?.name] || {}) };
    lastResult = null;
    renderTools(main, state, refreshAll);
  });
  document.getElementById("mcp-clear-res")?.addEventListener("click", () => {
    lastResult = null;
    renderTools(main, state, refreshAll);
  });
  document.getElementById("mcp-copy-res")?.addEventListener("click", () => {
    if (lastResult && navigator.clipboard) {
      navigator.clipboard.writeText(JSON.stringify(lastResult.raw ?? lastResult.error, null, 2));
    }
  });
  main.querySelectorAll("[data-goto-tasks]").forEach((btn) => {
    btn.onclick = () => {
      drawerToolName = null;
      document.querySelector('[data-page="Tasks"]')?.click();
    };
  });
  main.querySelectorAll("[data-drawer-view]").forEach((btn) => {
    btn.onclick = async () => {
      try {
        const data = await apiRequest(`/files/${encodeURIComponent(btn.dataset.drawerView)}/view`);
        alert(`${data.filename} (${data.size_bytes} bytes)\n\n${data.content}`);
      } catch (err) {
        alert(`Failed to view file: ${err.message}`);
      }
    };
  });
  document.getElementById("mcp-exec-btn")?.addEventListener("click", async () => {
    if (isRunning || !active) return;
    let args = {};
    if (advancedJsonMode) {
      try {
        args = JSON.parse(document.getElementById("mcp-json-input").value || "{}");
      } catch {
        lastResult = { ok: false, durationMs: 0, error: "Invalid JSON parameters." };
        renderTools(main, state, refreshAll);
        return;
      }
    } else {
      drawerArgs = {};
      main.querySelectorAll(".mcp-param-field").forEach((el) => {
        if (el.value.trim() !== "") {
          args[el.dataset.param] = el.value.trim();
          drawerArgs[el.dataset.param] = el.value.trim();
        }
      });
    }
    isRunning = true;
    renderTools(main, state, refreshAll);
    const t0 = performance.now();
    try {
      const res = await apiRequest(`/tools/${encodeURIComponent(active.name)}/test`, {
        method: "POST",
        body: JSON.stringify({ arguments: args }),
      });
      if (res.status === "failed" || res.error || res.isError) {
        lastResult = { ok: false, durationMs: Math.round(performance.now() - t0), error: res.error || "Tool execution failed.", raw: res };
      } else {
        lastResult = { ok: true, durationMs: Math.round(performance.now() - t0), raw: res.result ?? res };
      }
    } catch (err) {
      lastResult = { ok: false, durationMs: Math.round(performance.now() - t0), error: err.message };
    } finally {
      isRunning = false;
      renderTools(main, state, refreshAll);
    }
  });
}
