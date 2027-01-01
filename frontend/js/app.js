import { apiRequest, connectWebSocket, escapeHtml } from "./api.js";
import { renderChat } from "./chat.js";
import { renderTasks } from "./tasks.js";
import { renderMemory } from "./memory.js";
import { renderWorkflow } from "./workflow.js";
import { renderTools } from "./tools.js";
import { renderSettings } from "./settings.js";

const state = {
  page: "Dashboard",
  theme: "light",
  user: null,
  health: null,
  loadingHealth: true,
  loadingTools: true,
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
};

let isRefreshing = false;

async function refreshAll() {
  if (isRefreshing) return;
  isRefreshing = true;
  try {
    const tasks = [
      apiRequest("/auth/me").then((u) => {
        state.user = u.user || null;
        if (state.user) {
          const name = state.user.full_name || "User";
          const initials = name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
          const avEl = document.getElementById("profile-avatar");
          const nmEl = document.getElementById("profile-name");
          const emEl = document.getElementById("profile-email");
          if (avEl) avEl.textContent = initials || "U";
          if (nmEl) nmEl.textContent = name;
          if (emEl) emEl.textContent = state.user.email || "";
        }
        render();
      }).catch(() => {}),
      apiRequest("/health").then((h) => { state.health = h; state.loadingHealth = false; render(); }).catch(() => { state.loadingHealth = false; render(); }),
      apiRequest("/agents").then((a) => { state.agents = a.agents || []; render(); }).catch(() => {}),
      apiRequest("/tasks").then((t) => { state.tasks = t.tasks || []; render(); }).catch(() => {}),
      apiRequest("/approvals").then((ap) => { state.approvals = ap.approvals || []; render(); }).catch(() => {}),
      apiRequest("/memory").then((m) => { state.memories = m.memories || []; render(); }).catch(() => {}),
      apiRequest("/tools").then((tl) => { state.tools = tl.tools || []; state.externalTools = tl.external_integrations || []; state.loadingTools = false; render(); }).catch(() => { state.loadingTools = false; render(); }),
      apiRequest("/logs").then((lg) => { state.logs = lg.logs || []; render(); }).catch(() => {}),
      apiRequest("/settings").then((st) => { state.settings = st || {}; render(); }).catch(() => {}),
      apiRequest("/models").then((md) => { state.modelsInfo = md || {}; render(); }).catch(() => {}),
    ];
    await Promise.allSettled(tasks);
  } finally {
    isRefreshing = false;
  }
}

function renderDashboard(main) {
  const ollamaOk = state.health?.ollama?.connected;
  const redisOk = state.health?.redis?.connected;
  const mcpOk = state.tools.some((t) => t.server === "local_mcp" && t.connected);
  const runningAgents = state.agents.filter((a) => a.status === "running").length;
  const pendingTasks = state.tasks.filter((t) => t.status === "pending").length;
  const runningTasks = state.tasks.filter((t) => t.status === "running").length;
  const completedTasks = state.tasks.filter((t) => t.status === "completed").length;
  const failedTasks = state.tasks.filter((t) => t.status === "failed").length;
  const pendingApprovals = state.approvals.filter((a) => a.status === "pending").length;

  const topMeta = document.getElementById("topbar-meta");
  if (topMeta) {
    const modelName = state.settings?.ollama_model || "qwen2.5:3b";
    topMeta.textContent = `${ollamaOk ? "Local AI Online" : "Local AI Offline"} • ${modelName}`;
  }

  const ollamaBadge = state.loadingHealth ? `<span class="badge warn">Checking...</span>` : `<span class="badge ${ollamaOk ? "ok" : "err"}">${ollamaOk ? "Connected" : "Disconnected"}</span>`;
  const redisBadge = state.loadingHealth ? `<span class="badge warn">Checking...</span>` : `<span class="badge ${redisOk ? "ok" : "err"}">${redisOk ? "Connected" : "Disconnected"}</span>`;
  const mcpBadge = state.loadingTools ? `<span class="badge warn">Checking...</span>` : `<span class="badge ${mcpOk ? "ok" : "err"}">${mcpOk ? "Connected" : "Disconnected"}</span>`;

  const firstName = state.user?.full_name ? state.user.full_name.split(/\s+/)[0] : "";
  const hr = new Date().getHours();
  const timeGreeting = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
  const greetingText = firstName ? `${timeGreeting}, ${firstName}!` : `${timeGreeting}!`;

  const modelName = state.settings?.ollama_model || "qwen2.5:3b";
  const agentMeta = {
    supervisor: { color: "#6366F1", bg: "rgba(99,102,241,0.12)", path: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><line x1="12" y1="7.5" x2="6.2" y2="16.8"/><line x1="12" y1="7.5" x2="17.8" y2="16.8"/><line x1="7.5" y1="19" x2="16.5" y2="19"/>' },
    planner: { color: "#2563EB", bg: "rgba(37,99,235,0.12)", path: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>' },
    research: { color: "#06B6D4", bg: "rgba(6,182,212,0.12)", path: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>' },
    execution: { color: "#EA580C", bg: "rgba(234,88,12,0.12)", path: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
    memory: { color: "#9333EA", bg: "rgba(147,51,234,0.12)", path: '<path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-1.04"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-1.04"/>' },
    tool_agent: { color: "#DB2777", bg: "rgba(219,39,119,0.12)", path: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>' },
    verifier: { color: "#059669", bg: "rgba(5,150,105,0.12)", path: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>' },
  };
  const inferenceMode = state.settings?.llm_routing_mode || "Local Only";

  main.innerHTML = `
    <div class="dash-welcome">
      <div class="dash-welcome-content">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;color:#93C5FD;margin-bottom:6px">YOUR INTELLIGENT WORKSPACE</div>
        <h2 style="margin:0 0 4px 0;font-size:28px;font-weight:700;color:#ffffff;letter-spacing:-0.02em">${escapeHtml(greetingText)}</h2>
        <p style="margin:0 0 16px 0;color:#CBD5E1;font-size:14px">Big ideas. Intelligent execution.</p>
        <form id="dash-ask-form" class="row" style="margin-bottom:14px;max-width:640px">
          <input id="dash-ask-input" style="flex:1;background:#ffffff;color:#0F172A;border:none;border-radius:10px;padding:11px 14px;font-size:14px" placeholder="Ask DoDo anything..." />
          <button class="btn" type="submit" title="Send" style="border-radius:10px;padding:11px 14px;background:#2563EB"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></button>
        </form>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <button class="dash-quick-btn" data-nav="Tasks"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#60A5FA" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>Create Task</button>
          <button class="dash-quick-btn" data-nav="AI Assistant"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>Voice Assistant</button>
          <button class="dash-quick-btn" data-nav="Memory"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#C084FC" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>Save Memory</button>
        </div>
      </div>
      <div class="dash-welcome-core" aria-hidden="true">
        <svg width="112" height="112" viewBox="0 0 120 120" fill="none">
          <circle cx="60" cy="60" r="52" stroke="rgba(147,197,253,0.22)" stroke-width="1.5" stroke-dasharray="4 4"/>
          <circle cx="60" cy="60" r="36" stroke="rgba(129,140,248,0.4)" stroke-width="1.5"/>
          <circle cx="60" cy="60" r="18" fill="rgba(37,99,235,0.35)" stroke="#93C5FD" stroke-width="2"/>
          <circle cx="60" cy="60" r="6" fill="#FFFFFF"/>
          <circle cx="60" cy="8" r="3.5" fill="#60A5FA"/>
          <circle cx="105" cy="86" r="3.5" fill="#818CF8"/>
          <circle cx="15" cy="86" r="3.5" fill="#34D399"/>
        </svg>
      </div>
    </div>

    <div class="dash-stats-grid">
      <button type="button" class="card dash-stat-card" data-nav="Tasks">
        <div style="width:40px;height:40px;border-radius:10px;background:var(--warn-bg);display:flex;align-items:center;justify-content:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--warn)" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></div>
        <div class="metric" style="font-size:28px;line-height:1">${pendingTasks}</div>
        <div style="font-size:12px;color:var(--muted);font-weight:500">Pending</div>
      </button>
      <button type="button" class="card dash-stat-card" data-nav="Tasks">
        <div style="width:40px;height:40px;border-radius:10px;background:rgba(37,99,235,0.12);display:flex;align-items:center;justify-content:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg></div>
        <div class="metric" style="font-size:28px;line-height:1">${runningTasks}</div>
        <div style="font-size:12px;color:var(--muted);font-weight:500">Running</div>
      </button>
      <button type="button" class="card dash-stat-card" data-nav="Tasks">
        <div style="width:40px;height:40px;border-radius:10px;background:var(--success-bg);display:flex;align-items:center;justify-content:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--success)" stroke-width="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg></div>
        <div class="metric" style="font-size:28px;line-height:1;color:var(--success)">${completedTasks}</div>
        <div style="font-size:12px;color:var(--muted);font-weight:500">Completed</div>
      </button>
      <button type="button" class="card dash-stat-card" data-nav="Tasks">
        <div style="width:40px;height:40px;border-radius:10px;background:var(--danger-bg);display:flex;align-items:center;justify-content:center"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg></div>
        <div class="metric" style="font-size:28px;line-height:1;color:var(--danger)">${failedTasks}</div>
        <div style="font-size:12px;color:var(--muted);font-weight:500">Failed</div>
      </button>
    </div>

    <div class="dash-grid-2">
      <div class="card" style="margin-bottom:0">
        <h3 style="margin:0 0 2px 0;font-size:18px;font-weight:700;color:var(--text)">Agent Team</h3>
        <div style="font-size:12px;color:var(--muted);margin-bottom:12px">${state.agents.length} registered • ${runningAgents} running</div>
        ${state.agents.map((a) => {
          const meta = agentMeta[a.id] || agentMeta.supervisor;
          const dotColor = a.status === "running" ? "#2563EB" : a.status === "failed" ? "#DC2626" : "#94A3B8";
          return `<div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;font-size:13px"><span style="display:inline-flex;align-items:center;gap:10px;font-weight:500"><span style="width:30px;height:30px;border-radius:8px;background:${meta.bg};display:inline-flex;align-items:center;justify-content:center"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${meta.color}" stroke-width="2">${meta.path}</svg></span>${escapeHtml(a.name)}</span><span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted);text-transform:capitalize"><span style="width:8px;height:8px;border-radius:999px;background:${dotColor};display:inline-block"></span>${escapeHtml(a.status)}</span></div>`;
        }).join("")}
      </div>

      <div style="display:flex;flex-direction:column;gap:16px">
        <div class="card" style="margin-bottom:0">
          <h3 style="margin:0 0 12px 0;font-size:18px;font-weight:700;color:var(--text)">System Health</h3>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;font-size:13px"><span style="display:inline-flex;align-items:center;gap:10px;font-weight:500"><span style="width:30px;height:30px;border-radius:8px;background:rgba(71,85,105,0.12);display:inline-flex;align-items:center;justify-content:center"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#475569" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/></svg></span>Ollama</span>${ollamaBadge}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;font-size:13px"><span style="display:inline-flex;align-items:center;gap:10px;font-weight:500"><span style="width:30px;height:30px;border-radius:8px;background:rgba(220,38,38,0.12);display:inline-flex;align-items:center;justify-content:center"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#DC2626" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg></span>Redis</span>${redisBadge}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;font-size:13px"><span style="display:inline-flex;align-items:center;gap:10px;font-weight:500"><span style="width:30px;height:30px;border-radius:8px;background:rgba(147,51,234,0.12);display:inline-flex;align-items:center;justify-content:center"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#9333EA" stroke-width="2"><path d="M12 2v6"/><path d="M6 8h12"/><path d="M8 8v5a4 4 0 0 0 8 0V8"/><path d="M12 17v5"/></svg></span>MCP Server</span>${mcpBadge}</div>
          <div style="border-top:1px solid var(--border);margin-top:8px;padding-top:10px;display:flex;justify-content:space-between;font-size:13px"><span style="color:var(--muted)">Active Model</span><strong>${escapeHtml(modelName)}</strong></div>
          <div style="padding-top:4px;display:flex;justify-content:space-between;font-size:12px"><span style="color:var(--muted)">Inference Mode</span><span style="color:var(--text);font-weight:500">${escapeHtml(inferenceMode)}</span></div>
        </div>
        ${(failedTasks > 0 || pendingApprovals > 0) ? `
          <div class="card" style="margin-bottom:0;flex:1;display:flex;flex-direction:column;justify-content:space-between">
            <div>
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
                <span style="width:34px;height:34px;border-radius:10px;background:var(--warn-bg);display:inline-flex;align-items:center;justify-content:center"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--warn)" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg></span>
                <h3 style="margin:0;font-size:16px;font-weight:700;color:var(--text)">Needs Attention</h3>
              </div>
              ${failedTasks > 0 ? `<div style="font-size:28px;font-weight:700;color:var(--danger);line-height:1.1;margin-bottom:4px">${failedTasks} Failed Task(s)</div>` : ""}
              ${pendingApprovals > 0 ? `<div style="font-size:13px;color:var(--warn);font-weight:500;margin-bottom:6px">${pendingApprovals} Pending Approval(s)</div>` : ""}
              <p style="margin:0 0 12px 0;font-size:12px;color:var(--muted)">Review failed executions or pending approvals in Tasks.</p>
            </div>
            <button class="btn secondary" style="width:100%" data-nav="Tasks">Review Tasks</button>
          </div>` : ""}
      </div>
    </div>

    <div class="card" style="margin-bottom:0">
      <div class="row" style="justify-content:space-between;margin-bottom:12px">
        <h3 style="margin:0;font-size:18px;font-weight:700;color:var(--text)">Recent Activity</h3>
        <button class="btn secondary" style="padding:4px 10px;font-size:12px" data-nav="Agent Workflow">View All</button>
      </div>
      ${state.logs.length === 0 ? "<p style=\"color:var(--muted);margin:0\">No activity recorded yet.</p>" : state.logs.slice(0, 5).map((l) => {
        const localTime = l.timestamp ? new Date(l.timestamp).toLocaleString() : "";
        const friendlyAction = l.action === "execute_chat" ? "Assistant response completed" : String(l.action || "").replace(/_/g, " ");
        return `
        <div style="padding:8px 0;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:10px">
          <div style="display:flex;align-items:center;gap:10px">
            <span style="width:28px;height:28px;border-radius:8px;background:rgba(37,99,235,0.1);display:inline-flex;align-items:center;justify-content:center"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg></span>
            <div>
              <div style="font-weight:500">${escapeHtml(friendlyAction)}</div>
              <div style="font-size:11px;color:var(--muted)">${escapeHtml(l.agent)} • ${escapeHtml(localTime)}</div>
            </div>
          </div>
          <span class="badge ${l.status === "success" ? "ok" : "err"}">${escapeHtml(l.status)}</span>
        </div>`;
      }).join("")}
    </div>`;

  document.getElementById("dash-ask-form").onsubmit = (e) => {
    e.preventDefault();
    const val = document.getElementById("dash-ask-input").value.trim();
    if (!val) return;
    state.draftInput = val;
    state.page = "AI Assistant";
    render();
  };
  main.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.onclick = () => {
      state.page = btn.dataset.nav;
      render();
    };
  });
}

function render() {
  const appEl = document.getElementById("app");
  appEl.className = `app-shell ${state.theme === "dark" ? "theme-dark" : ""}`;
  const topTitle = document.getElementById("topbar-title");
  if (topTitle) topTitle.textContent = state.page;
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.page === state.page);
  });

  const main = document.getElementById("main-content");
  if (state.page === "Dashboard") renderDashboard(main);
  else if (state.page === "AI Assistant") renderChat(main, state, render, refreshAll);
  else if (state.page === "Tasks") renderTasks(main, state, refreshAll);
  else if (state.page === "Agent Workflow") renderWorkflow(main, state);
  else if (state.page === "Memory") renderMemory(main, state, render, refreshAll);
  else if (state.page === "MCP Tools") renderTools(main, state);
  else if (state.page === "Settings") renderSettings(main, state, render);
}

document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.onclick = () => {
    state.page = btn.dataset.page;
    if (window.innerWidth <= 767) {
      document.getElementById("sidebar").classList.add("collapsed");
    }
    render();
  };
});

if (window.innerWidth <= 767) {
  document.getElementById("sidebar").classList.add("collapsed");
}

document.getElementById("sidebar-toggle").onclick = () => {
  document.getElementById("sidebar").classList.toggle("collapsed");
};

async function handleLogout() {
  if (!confirm("Are you sure you want to log out?")) return;
  await fetch("/auth/logout", { method: "POST" });
  window.location.href = "/";
}

const logoutBtn = document.getElementById("logout-btn");
if (logoutBtn) logoutBtn.onclick = handleLogout;

const sidebarLogoutBtn = document.getElementById("sidebar-logout-btn");
if (sidebarLogoutBtn) sidebarLogoutBtn.onclick = handleLogout;

const profileBtn = document.getElementById("profile-btn");
const profileMenu = document.getElementById("profile-menu");
if (profileBtn && profileMenu) {
  profileBtn.onclick = (e) => {
    e.stopPropagation();
    profileMenu.style.display = profileMenu.style.display === "none" ? "block" : "none";
  };
  document.addEventListener("click", () => { profileMenu.style.display = "none"; });
}
const pmSettings = document.getElementById("pm-settings");
if (pmSettings) pmSettings.onclick = () => { state.page = "Settings"; render(); };
const pmLogout = document.getElementById("pm-logout");
if (pmLogout) pmLogout.onclick = handleLogout;

let _pollTimer = null;
let _pollingNow = false;

function syncRunningPoll() {
  const hasRunning = (state.tasks || []).some((t) => t.status === "running" || t.status === "starting");
  if (hasRunning && !_pollTimer) {
    _pollTimer = setInterval(async () => {
      if (_pollingNow) return;
      _pollingNow = true;
      try { await refreshAll(); } finally { _pollingNow = false; }
    }, 2000);
  } else if (!hasRunning && _pollTimer) {
    clearInterval(_pollTimer);
    _pollTimer = null;
  }
}

connectWebSocket((evt) => {
  state.wsEvents.unshift(evt);
  state.wsEvents = state.wsEvents.slice(0, 30);
  if (evt.event === "agent_status" && evt.data?.agent_id) {
    const target = state.agents.find((a) => a.id === evt.data.agent_id);
    if (target) {
      target.status = evt.data.status || "idle";
      target.task_id = evt.data.task_id || null;
      render();
      return;
    }
  }
  refreshAll().then(syncRunningPoll);
});

refreshAll().then(syncRunningPoll);
