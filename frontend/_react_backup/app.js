const API_BASE = "http://127.0.0.1:8000";
const WS_URL = "ws://127.0.0.1:8000/ws";

const state = {
  page: "Dashboard",
  theme: "dark",
  health: null,
  agents: [],
  tasks: [],
  approvals: [],
  memories: [],
  tools: [],
  externalTools: [],
  logs: [],
  settings: {},
  modelsInfo: {},
  wsEvents: [],
  messages: [],
  loadingChat: false,
  listening: false,
  muted: false,
  speechError: "",
};

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;

async function apiRequest(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) throw new Error((await res.text()) || `HTTP ${res.status}`);
  return res.json();
}

function speakText(text) {
  if (state.muted || !("speechSynthesis" in window) || !text) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  window.speechSynthesis.speak(u);
}

async function refreshAll() {
  try {
    const [h, a, t, ap, m, tl, lg, st, md] = await Promise.all([
      apiRequest("/health").catch(() => null),
      apiRequest("/agents").catch(() => ({ agents: [] })),
      apiRequest("/tasks").catch(() => ({ tasks: [] })),
      apiRequest("/approvals").catch(() => ({ approvals: [] })),
      apiRequest("/memory").catch(() => ({ memories: [] })),
      apiRequest("/tools").catch(() => ({ tools: [], external_integrations: [] })),
      apiRequest("/logs").catch(() => ({ logs: [] })),
      apiRequest("/settings").catch(() => ({})),
      apiRequest("/models").catch(() => ({})),
    ]);
    state.health = h;
    state.agents = a.agents || [];
    state.tasks = t.tasks || [];
    state.approvals = ap.approvals || [];
    state.memories = m.memories || [];
    state.tools = tl.tools || [];
    state.externalTools = tl.external_integrations || [];
    state.logs = lg.logs || [];
    state.settings = st || {};
    state.modelsInfo = md || {};
    render();
  } catch {}
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function render() {
  const appEl = document.getElementById("app");
  appEl.className = `app-shell ${state.theme === "light" ? "theme-light" : ""}`;

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.page === state.page);
  });

  const main = document.getElementById("main-content");
  if (state.page === "Dashboard") {
    const ollamaOk = state.health?.ollama?.connected;
    const redisOk = state.health?.redis?.connected;
    const pendingApprovals = state.approvals.filter((a) => a.status === "pending").length;
    main.innerHTML = `
      <h2>Dashboard</h2>
      <div class="grid-cards">
        <div class="card"><h3>Ollama Status</h3><span class="badge ${ollamaOk ? "ok" : "err"}">${ollamaOk ? "Connected" : "Disconnected"}</span></div>
        <div class="card"><h3>Redis Status</h3><span class="badge ${redisOk ? "ok" : "err"}">${redisOk ? "Connected" : "Disconnected"}</span></div>
        <div class="card"><h3>Active Agents</h3><div class="metric">${state.agents.length}</div></div>
        <div class="card"><h3>Tasks</h3><div class="metric">${state.tasks.length}</div></div>
        <div class="card"><h3>Pending Approvals</h3><div class="metric">${pendingApprovals}</div></div>
        <div class="card"><h3>MCP Tools</h3><div class="metric">${state.tools.length}</div></div>
      </div>
      <div class="card">
        <h3>Recent Activity</h3>
        ${state.logs.length === 0 ? "<p>No activity recorded yet.</p>" : state.logs.slice(0, 8).map((l) => `<div style="margin-bottom:6px"><strong>${escapeHtml(l.agent)}</strong> — ${escapeHtml(l.action)} (${escapeHtml(l.status)})</div>`).join("")}
      </div>`;
  } else if (state.page === "AI Assistant") {
    main.innerHTML = `
      <h2>AI Assistant</h2>
      <div class="card">
        <div class="row" style="margin-bottom:10px">
          <button id="mic-btn" class="btn ${state.listening ? "danger" : "secondary"}">${state.listening ? "Stop Listening" : "Microphone"}</button>
          <button id="mute-btn" class="btn secondary">${state.muted ? "Unmute TTS" : "Mute TTS"}</button>
          <button id="clear-btn" class="btn secondary">Clear Chat</button>
          <span style="font-size:12px;color:var(--muted)">Note: Browser speech recognition may use a browser-managed cloud service.</span>
        </div>
        ${state.speechError ? `<p style="color:var(--danger)">${escapeHtml(state.speechError)}</p>` : ""}
        <div class="chat-box" id="chat-box">
          ${state.messages.length === 0 ? `<p style="color:var(--muted)">Send a goal to start the multi-agent workflow.</p>` : state.messages.map((m) => `
            <div class="msg ${m.role}">
              <strong>${m.role === "user" ? "You" : "Assistant"}:</strong>
              <div style="white-space:pre-wrap;margin-top:4px">${escapeHtml(m.content)}</div>
              ${m.meta ? `<div style="font-size:11px;color:var(--muted);margin-top:6px">${escapeHtml(m.meta)}</div>` : ""}
            </div>`).join("")}
        </div>
        <form id="chat-form" class="row">
          <input id="chat-input" style="flex:1" placeholder="Enter your goal (e.g., Calculate 25 * 48 and save it)..." />
          <button class="btn" type="submit" ${state.loadingChat ? "disabled" : ""}>${state.loadingChat ? "Running..." : "Send"}</button>
        </form>
      </div>`;

    document.getElementById("mic-btn").onclick = () => {
      if (!SpeechRecognition) {
        state.speechError = "Speech recognition is not supported in this browser. Use text input.";
        render();
        return;
      }
      if (state.listening && recognition) {
        recognition.stop();
        state.listening = false;
        render();
        return;
      }
      recognition = new SpeechRecognition();
      recognition.lang = "en-US";
      recognition.onstart = () => { state.listening = true; state.speechError = ""; render(); };
      recognition.onend = () => { state.listening = false; render(); };
      recognition.onerror = (e) => { state.listening = false; state.speechError = `Speech error: ${e.error}`; render(); };
      recognition.onresult = (e) => {
        const text = e.results[0][0].transcript;
        const inp = document.getElementById("chat-input");
        if (inp) inp.value = text;
      };
      recognition.start();
    };
    document.getElementById("mute-btn").onclick = () => { state.muted = !state.muted; render(); };
    document.getElementById("clear-btn").onclick = () => { state.messages = []; render(); };
    document.getElementById("chat-form").onsubmit = async (e) => {
      e.preventDefault();
      const inp = document.getElementById("chat-input");
      const msg = inp.value.trim();
      if (!msg || state.loadingChat) return;
      state.messages.push({ role: "user", content: msg });
      state.loadingChat = true;
      render();
      try {
        const res = await apiRequest("/chat", { method: "POST", body: JSON.stringify({ message: msg }) });
        state.messages.push({
          role: "assistant",
          content: res.response,
          meta: `Status: ${res.status} | Models: ${JSON.stringify(res.models_used || {})}`,
        });
        speakText(res.response);
      } catch (err) {
        state.messages.push({ role: "assistant", content: `Error: ${err.message}` });
      } finally {
        state.loadingChat = false;
        refreshAll();
      }
    };
  } else if (state.page === "Agents") {
    main.innerHTML = `<h2>Specialized Agents</h2><div class="grid-cards">${state.agents.map((a) => `
      <div class="card"><h3>${escapeHtml(a.name)}</h3><p style="font-size:13px">${escapeHtml(a.responsibility)}</p><span class="badge ok">${escapeHtml(a.status)}</span></div>`).join("")}</div>`;
  } else if (state.page === "Task Planner") {
    const cols = ["pending", "running", "awaiting_approval", "completed", "failed"];
    main.innerHTML = `
      <h2>Task Planner</h2>
      <div class="card row">
        <input id="new-task-input" style="flex:1" placeholder="New task title..." />
        <button id="create-task-btn" class="btn">Create Task</button>
      </div>
      <div class="kanban">${cols.map((col) => `
        <div class="kanban-col">
          <h4 style="text-transform:capitalize">${col.replace("_", " ")}</h4>
          ${state.tasks.filter((t) => t.status === col).map((t) => `
            <div class="card" style="padding:10px">
              <div style="font-weight:600">${escapeHtml(t.title)}</div>
              <div class="row" style="margin-top:8px">
                <button class="btn secondary" onclick="window.retryTask('${t.id}')">Retry</button>
                <button class="btn danger" onclick="window.cancelTask('${t.id}')">Cancel</button>
              </div>
            </div>`).join("")}
        </div>`).join("")}</div>`;
    document.getElementById("create-task-btn").onclick = async () => {
      const val = document.getElementById("new-task-input").value.trim();
      if (!val) return;
      await apiRequest("/tasks", { method: "POST", body: JSON.stringify({ title: val }) });
      refreshAll();
    };
  } else if (state.page === "Workflow") {
    const nodes = [
      { x: 20, y: 100, label: "Intent" },
      { x: 140, y: 100, label: "Memory" },
      { x: 260, y: 100, label: "Supervisor" },
      { x: 380, y: 100, label: "Planner" },
      { x: 500, y: 40, label: "Research" },
      { x: 500, y: 160, label: "Executor" },
      { x: 640, y: 100, label: "MCP Tools" },
      { x: 770, y: 100, label: "Verifier" },
    ];
    main.innerHTML = `
      <h2>LangGraph Agent Workflow</h2>
      <div class="card">
        <svg width="100%" height="260" viewBox="0 0 920 260">
          ${nodes.map((n) => `<g><rect x="${n.x}" y="${n.y}" width="105" height="44" rx="8" fill="#1e293b" stroke="#38bdf8" stroke-width="2"></rect><text x="${n.x + 52}" y="${n.y + 27}" text-anchor="middle" fill="#f8fafc" font-size="13">${n.label}</text></g>`).join("")}
        </svg>
        <h4>Live WebSocket Events</h4>
        ${state.wsEvents.length === 0 ? "<p>Waiting for workflow events...</p>" : state.wsEvents.map((e) => `<div>${escapeHtml(e.type)}</div>`).join("")}
      </div>`;
  } else if (state.page === "Memory") {
    main.innerHTML = `
      <h2>Long-Term Memory (Redis)</h2>
      <div class="card row">
        <input id="mem-search" style="flex:1" placeholder="Search memories..." />
        <button id="mem-search-btn" class="btn secondary">Search</button>
      </div>
      <div class="card row">
        <input id="mem-new" style="flex:1" placeholder="Add new memory..." />
        <button id="mem-save-btn" class="btn">Save Memory</button>
      </div>
      ${state.memories.map((m) => `
        <div class="card row" style="justify-content:space-between">
          <div><span class="badge ok">${escapeHtml(m.category)}</span> <strong>${escapeHtml(m.content)}</strong></div>
          <button class="btn danger" onclick="window.deleteMemory('${m.id}')">Delete</button>
        </div>`).join("")}`;
    document.getElementById("mem-search-btn").onclick = async () => {
      const q = document.getElementById("mem-search").value.trim();
      const res = await apiRequest(`/memory${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      state.memories = res.memories || [];
      render();
    };
    document.getElementById("mem-save-btn").onclick = async () => {
      const val = document.getElementById("mem-new").value.trim();
      if (!val) return;
      await apiRequest("/memory", { method: "POST", body: JSON.stringify({ content: val, category: "preference" }) });
      refreshAll();
    };
  } else if (state.page === "MCP Tools") {
    main.innerHTML = `
      <h2>MCP Tools</h2>
      <div class="grid-cards">${state.tools.map((t) => `<div class="card"><h3>${escapeHtml(t.name)}</h3><p style="font-size:13px">${escapeHtml(t.description)}</p><span class="badge ${t.connected ? "ok" : "err"}">${t.connected ? "Connected" : "Disconnected"}</span></div>`).join("")}</div>
      <h3>External Integrations</h3>
      <div class="grid-cards">${state.externalTools.map((t) => `<div class="card"><h3>${escapeHtml(t.name)}</h3><p style="font-size:13px">${escapeHtml(t.description)}</p><span class="badge warn">Not Configured</span></div>`).join("")}</div>`;
  } else if (state.page === "Activity Logs") {
    main.innerHTML = `<h2>Activity Logs</h2><div class="card">${state.logs.length === 0 ? "<p>No logs yet.</p>" : state.logs.map((l) => `<div style="border-bottom:1px solid var(--border);padding:8px 0"><strong>${escapeHtml(l.agent)}</strong> — ${escapeHtml(l.action)} [${escapeHtml(l.status)}] <span style="color:var(--muted)">${escapeHtml(l.timestamp)}</span></div>`).join("")}</div>`;
  } else if (state.page === "Settings") {
    main.innerHTML = `
      <h2>Settings</h2>
      <div class="card">
        <div class="row" style="margin-bottom:12px">
          <label>Theme:</label>
          <button id="theme-btn" class="btn secondary">Switch to ${state.theme === "dark" ? "Light" : "Dark"} Theme</button>
        </div>
        <div class="row" style="margin-bottom:12px">
          <label>LLM Routing Mode:</label>
          <select id="routing-select">
            <option value="local_only" ${state.settings.routing_mode === "local_only" ? "selected" : ""}>Local Only (Ollama)</option>
            <option value="cloud_only" ${state.settings.routing_mode === "cloud_only" ? "selected" : ""}>Cloud Only</option>
            <option value="automatic" ${state.settings.routing_mode === "automatic" ? "selected" : ""}>Automatic</option>
          </select>
        </div>
        <div><strong>Available Ollama Models:</strong> ${(state.modelsInfo.ollama_models || []).join(", ") || "None detected"}</div>
      </div>`;
    document.getElementById("theme-btn").onclick = () => { state.theme = state.theme === "dark" ? "light" : "dark"; render(); };
    document.getElementById("routing-select").onchange = async (e) => {
      state.settings = await apiRequest("/settings", { method: "PUT", body: JSON.stringify({ routing_mode: e.target.value }) });
      render();
    };
  }
}

window.retryTask = async (id) => { await apiRequest(`/tasks/${id}/retry`, { method: "POST" }); refreshAll(); };
window.cancelTask = async (id) => { await apiRequest(`/tasks/${id}/cancel`, { method: "POST" }); refreshAll(); };
window.deleteMemory = async (id) => { await apiRequest(`/memory/${id}`, { method: "DELETE" }); refreshAll(); };

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.onclick = () => { state.page = btn.dataset.page; render(); };
});

try {
  const ws = new WebSocket(WS_URL);
  ws.onmessage = (evt) => {
    try {
      state.wsEvents.unshift(JSON.parse(evt.data));
      state.wsEvents = state.wsEvents.slice(0, 30);
      refreshAll();
    } catch {}
  };
} catch {}

refreshAll();
