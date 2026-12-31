import { apiRequest, escapeHtml } from "./api.js";

const INTEGRATION_META = {
  email_mcp: { label: "Email", icon: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>' },
  calendar_mcp: { label: "Calendar", icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>' },
  github_mcp: { label: "GitHub", icon: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"/>' },
  web_search_mcp: { label: "Web Search", icon: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>' },
};

let settingsFeedback = null;

export function renderSettings(main, state, render) {
  const installed = state.modelsInfo?.ollama_models || [];
  const has15b = installed.some((m) => m.startsWith("qwen2.5:1.5b"));
  const has3b = installed.some((m) => m.startsWith("qwen2.5:3b"));
  const isLocalOnly = (state.settings?.routing_mode || "local_only") === "local_only";

  main.innerHTML = `
    <div style="margin-bottom:16px">
      <h2 style="margin:0;font-size:24px;font-weight:700;color:#1E3A8A">Settings</h2>
      <div style="font-size:13px;color:var(--muted)">Personalize your DoDo AI experience.</div>
    </div>

    ${settingsFeedback ? `
      <div class="card" style="padding:10px 14px;margin-bottom:14px;border-radius:12px;border-color:${settingsFeedback.ok ? "#A7F3D0" : "#FECACA"};background:${settingsFeedback.ok ? "#ECFDF5" : "#FEF2F2"};color:${settingsFeedback.ok ? "#059669" : "#DC2626"};font-size:13px">
        ${escapeHtml(settingsFeedback.msg)}
      </div>` : ""}

    <div class="card" style="padding:16px 18px;margin-bottom:16px;border-radius:12px">
      <div class="row" style="gap:8px;margin-bottom:4px">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/></svg>
        <h3 style="margin:0;font-size:15px;font-weight:700;color:var(--text)">Appearance</h3>
      </div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:12px">Choose your preferred interface colour theme.</div>
      <div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:10px">
        <span style="font-size:13px;color:var(--text);font-weight:500">Interface Theme</span>
        <div style="display:inline-flex;background:var(--bg);padding:3px;border-radius:10px;border:1px solid var(--border)">
          <button id="theme-light-btn" type="button" class="btn ${state.theme === "light" ? "" : "secondary"}" style="padding:5px 14px;font-size:12px;border:none;display:inline-flex;align-items:center;gap:6px">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/></svg>Light
          </button>
          <button id="theme-dark-btn" type="button" class="btn ${state.theme === "dark" ? "" : "secondary"}" style="padding:5px 14px;font-size:12px;border:none;display:inline-flex;align-items:center;gap:6px">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>Dark
          </button>
        </div>
      </div>
    </div>

    <div class="card" style="padding:16px 18px;margin-bottom:16px;border-radius:12px">
      <div class="row" style="gap:8px;margin-bottom:4px">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/></svg>
        <h3 style="margin:0;font-size:15px;font-weight:700;color:var(--text)">AI Model Configuration</h3>
      </div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:12px">Configure local Ollama routing and CPU performance mode.</div>
      <div class="row" style="justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px">
        <label for="routing-select" style="font-size:13px;color:var(--text);font-weight:500">LLM Routing Mode</label>
        <select id="routing-select" style="width:260px;padding:7px 10px;border-radius:8px;border:1px solid var(--border)">
          <option value="local_only" ${state.settings.routing_mode === "local_only" ? "selected" : ""}>Local Only (Ollama)</option>
          <option value="cloud_only" ${state.settings.routing_mode === "cloud_only" ? "selected" : ""}>Cloud Only</option>
          <option value="automatic" ${state.settings.routing_mode === "automatic" ? "selected" : ""}>Automatic</option>
        </select>
      </div>
      <div class="row" style="justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:8px">
        <label for="perf-select" style="font-size:13px;color:var(--text);font-weight:500">CPU Performance Mode</label>
        <select id="perf-select" style="width:260px;padding:7px 10px;border-radius:8px;border:1px solid var(--border)">
          <option value="fast" ${state.settings.performance_mode === "fast" ? "selected" : ""} ${!has15b ? "disabled" : ""}>Fast Mode (qwen2.5:1.5b)${!has15b ? " — Not Installed" : ""}</option>
          <option value="advanced" ${state.settings.performance_mode === "advanced" || !has15b ? "selected" : ""}>Advanced Mode (qwen2.5:3b)${!has3b ? " — Not Installed" : ""}</option>
          <option value="automatic" ${state.settings.performance_mode === "automatic" ? "selected" : ""}>Automatic (Complexity-based)</option>
        </select>
      </div>
      <div style="border-top:1px solid var(--border);padding-top:10px">
        <div style="font-size:12px;font-weight:600;color:var(--muted);margin-bottom:8px">Installed Ollama Models</div>
        <div class="row" style="justify-content:space-between;padding:6px 0;font-size:13px">
          <div><strong>qwen2.5:3b</strong> <span style="color:var(--muted)">— Advanced reasoning & multi-agent tasks</span></div>
          <span class="badge ${has3b ? "ok" : "warn"}">${has3b ? "Installed" : "Not Installed"}</span>
        </div>
        <div class="row" style="justify-content:space-between;padding:6px 0;font-size:13px">
          <div><strong>qwen2.5:1.5b</strong> <span style="color:var(--muted)">— Fast lightweight CPU responses</span></div>
          <span class="badge ${has15b ? "ok" : "warn"}">${has15b ? "Installed" : "Not Installed"}</span>
        </div>
      </div>
    </div>

    <details class="card" style="padding:16px 18px;margin-bottom:16px;border-radius:12px" ${!isLocalOnly ? "open" : ""}>
      <summary style="cursor:pointer;font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:space-between;list-style:none">
        <span style="display:inline-flex;align-items:center;gap:8px">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>
          Cloud LLM Configuration (Optional)
        </span>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
      </summary>
      <div style="margin-top:12px">
        <div style="margin-bottom:10px">
          <label style="font-size:12px;color:var(--muted);display:block;margin-bottom:4px">API Endpoint</label>
          <input id="cloud-endpoint" autocomplete="off" style="width:100%" placeholder="e.g., https://api.openai.com/v1/chat/completions" value="${escapeHtml(state.settings.cloud_endpoint || "")}" />
        </div>
        <div class="row" style="margin-bottom:10px;flex-wrap:wrap;gap:10px">
          <div style="flex:1;min-width:200px">
            <label style="font-size:12px;color:var(--muted);display:block;margin-bottom:4px">Model Name</label>
            <input id="cloud-model" autocomplete="off" style="width:100%" placeholder="e.g., gpt-4o-mini" value="${escapeHtml(state.settings.cloud_model || "")}" />
          </div>
          <div style="flex:1;min-width:200px">
            <label style="font-size:12px;color:var(--muted);display:block;margin-bottom:4px">API Key</label>
            <input id="cloud-key" type="password" autocomplete="new-password" style="width:100%" placeholder="Stored on backend only" />
          </div>
        </div>
        <div class="row" style="gap:8px">
          <button id="save-cloud-btn" type="button" class="btn">Save Cloud Config</button>
          <span class="badge ${state.settings.cloud_configured ? "ok" : "warn"}">${state.settings.cloud_configured ? "Configured" : "Not Configured"}</span>
        </div>
      </div>
    </details>

    <details class="card" style="padding:16px 18px;margin-bottom:0;border-radius:12px">
      <summary style="cursor:pointer;font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:space-between;list-style:none">
        <span style="display:inline-flex;align-items:center;gap:8px">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2"><path d="M12 2v6"/><path d="M6 8h12"/><path d="M8 8v5a4 4 0 0 0 8 0V8"/><path d="M12 17v5"/></svg>
          External Integrations (Optional)
        </span>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
      </summary>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-top:12px">
        ${(state.externalTools || []).map((t) => {
          const meta = INTEGRATION_META[t.name] || { label: t.name, icon: "" };
          return `
            <div class="card" style="margin:0;padding:12px;border-radius:10px">
              <div class="row" style="justify-content:space-between;margin-bottom:6px">
                <div class="row" style="gap:6px">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2">${meta.icon}</svg>
                  <strong style="font-size:14px">${escapeHtml(meta.label)}</strong>
                </div>
                <span class="badge ${t.connected ? "ok" : "warn"}">${t.connected ? "Connected" : "Not Configured"}</span>
              </div>
              <div style="font-size:12px;color:var(--muted)">${escapeHtml(t.description)}</div>
            </div>`;
        }).join("")}
      </div>
    </details>`;

  document.getElementById("theme-light-btn").onclick = () => { state.theme = "light"; render(); };
  document.getElementById("theme-dark-btn").onclick = () => { state.theme = "dark"; render(); };

  const saveSetting = async (payload, okMsg) => {
    try {
      state.settings = await apiRequest("/settings", { method: "PUT", body: JSON.stringify(payload) });
      settingsFeedback = { ok: true, msg: okMsg };
    } catch (err) {
      settingsFeedback = { ok: false, msg: err.message || "Failed to save settings." };
    }
    render();
  };

  document.getElementById("routing-select").onchange = (e) => saveSetting({ routing_mode: e.target.value }, "Routing mode updated.");
  document.getElementById("perf-select").onchange = (e) => saveSetting({ performance_mode: e.target.value }, "Performance mode updated.");
  document.getElementById("save-cloud-btn").onclick = () => {
    const endpoint = document.getElementById("cloud-endpoint").value.trim();
    const model = document.getElementById("cloud-model").value.trim();
    const key = document.getElementById("cloud-key").value.trim();
    const payload = { cloud_endpoint: endpoint, cloud_model: model };
    if (key) payload.cloud_api_key = key;
    saveSetting(payload, "Cloud configuration saved.");
  };
}
