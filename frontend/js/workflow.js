import { escapeHtml } from "./api.js";

let currentPage = 1;
const PAGE_SIZE = 10;
let wfSearch = "";
let wfStatus = "all";
let wfSort = "newest";

const READABLE_AGENT = {
  supervisor: "Supervisor Agent",
  planner: "Planner Agent",
  research: "Research Agent",
  executor: "Execution Agent",
  execution: "Execution Agent",
  memory_agent: "Memory Agent",
  memory: "Memory Agent",
  tool_agent: "Tool Agent",
  verifier: "Verification Agent",
  verification: "Verification Agent",
};

const AGENT_META = {
  supervisor: { role: "Orchestrates multi-agent flow", color: "#6366F1", bg: "#EEF2FF", border: "#E0E7FF", icon: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><line x1="12" y1="7.5" x2="6.2" y2="16.8"/><line x1="12" y1="7.5" x2="17.8" y2="16.8"/><line x1="7.5" y1="19" x2="16.5" y2="19"/>' },
  planner: { role: "Decomposes goals into steps", color: "#2563EB", bg: "#EFF6FF", border: "#DBEAFE", icon: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>' },
  research: { role: "Gathers context & information", color: "#0891B2", bg: "#ECFEFF", border: "#CFFAFE", icon: '<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>' },
  execution: { role: "Executes assigned tasks", color: "#EA580C", bg: "#FFF7ED", border: "#FFEDD5", icon: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
  memory: { role: "Stores and retrieves long-term memories", color: "#9333EA", bg: "#FAF5FF", border: "#F3E8FF", icon: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>' },
  tool_agent: { role: "Invokes MCP server tools", color: "#DB2777", bg: "#FDF2F8", border: "#FCE7F3", icon: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>' },
  verifier: { role: "Validates outputs & files", color: "#059669", bg: "#ECFDF5", border: "#D1FAE5", icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>' },
};
AGENT_META.executor = AGENT_META.execution;
AGENT_META.memory_agent = AGENT_META.memory;
AGENT_META.verification = AGENT_META.verifier;

function statusBadge(status) {
  const s = String(status || "idle").toLowerCase();
  const map = {
    running: "background:#EFF6FF;color:#2563EB",
    completed: "background:#ECFDF5;color:#059669",
    success: "background:#ECFDF5;color:#059669",
    failed: "background:#FEF2F2;color:#DC2626",
    error: "background:#FEF2F2;color:#DC2626",
  };
  return `<span class="badge" style="text-transform:capitalize;${map[s] || "background:#F1F5F9;color:#64748B"}">${escapeHtml(s)}</span>`;
}

function extractTaskName(l) {
  const raw = l.task_title ?? l.user_request ?? l.task ?? l.details ?? l.message;
  if (!raw) return "Task details not recorded";
  if (typeof raw === "string") {
    const s = raw.trim();
    if (!s || s.startsWith("{") || s.startsWith("[")) return "Task details not recorded";
    return s;
  }
  if (typeof raw === "object") {
    const candidate = raw.title || raw.task || raw.user_request || raw.filename || raw.message || raw.query;
    return (typeof candidate === "string" && candidate.trim()) ? candidate.trim() : "Task details not recorded";
  }
  return "Task details not recorded";
}

export function renderWorkflow(main, state) {
  const agents = state.agents || [];
  const activeCount = agents.filter((a) => a.status === "running").length;
  const idleCount = agents.length - activeCount;
  const logs = state.logs || [];

  const groupedMap = new Map();
  for (const l of logs) {
    const gid = l.task_id || l.execution_id || l.workflow_id || l.id || `${l.timestamp || ""}_${l.action || ""}`;
    if (!groupedMap.has(gid)) {
      groupedMap.set(gid, {
        id: gid,
        title: extractTaskName(l),
        status: l.status || "completed",
        timestamp: l.timestamp || "",
        duration_ms: 0,
        events: [],
        agents: new Set(),
      });
    }
    const g = groupedMap.get(gid);
    g.events.push(l);
    if (l.agent) g.agents.add(READABLE_AGENT[l.agent] || l.agent);
    const d = l.duration_ms ?? l.details?.duration_ms;
    if (d != null && !Number.isNaN(Number(d))) g.duration_ms += Number(d);
    if (l.timestamp && (!g.timestamp || l.timestamp > g.timestamp)) g.timestamp = l.timestamp;
    if (l.status === "failed" || l.status === "running") g.status = l.status;
  }

  let groups = Array.from(groupedMap.values()).filter((g) => {
    if (wfStatus !== "all" && String(g.status).toLowerCase() !== wfStatus) return false;
    if (wfSearch) {
      const q = wfSearch.toLowerCase();
      if (!g.title.toLowerCase().includes(q) && !String(g.id).toLowerCase().includes(q)) return false;
    }
    return true;
  });
  groups.sort((a, b) => wfSort === "oldest" ? String(a.timestamp).localeCompare(String(b.timestamp)) : String(b.timestamp).localeCompare(String(a.timestamp)));

  const totalPages = Math.max(1, Math.ceil(groups.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;
  const visibleGroups = groups.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const isRunning = (id) => agents.some((a) => a.id === id && a.status === "running");

  const diagramNodes = [
    { kind: "Routing", label: "Intent Routing", color: "#475569", bg: "#F1F5F9", active: false, icon: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/>' },
    { kind: "Agent", id: "supervisor", label: "Supervisor", ...AGENT_META.supervisor, active: isRunning("supervisor") },
    { kind: "Agent", id: "planner", label: "Planner", ...AGENT_META.planner, active: isRunning("planner") },
    { kind: "Agent", id: "research", label: "Research", ...AGENT_META.research, active: isRunning("research") },
    { kind: "Agent", id: "execution", label: "Execution", ...AGENT_META.execution, active: isRunning("execution") },
    { kind: "Agent", id: "memory", label: "Memory", ...AGENT_META.memory, active: isRunning("memory") },
    { kind: "Agent", id: "tool_agent", label: "Tool Agent", ...AGENT_META.tool_agent, active: isRunning("tool_agent") },
    { kind: "Tools", label: "MCP Tools", color: "#9333EA", bg: "#FAF5FF", active: false, icon: '<path d="M12 2v6"/><path d="M6 8h12"/><path d="M8 8v5a4 4 0 0 0 8 0V8"/><path d="M12 17v5"/>' },
    { kind: "Agent", id: "verifier", label: "Verification", ...AGENT_META.verifier, active: isRunning("verifier") },
  ];

  main.innerHTML = `
    <div style="margin-bottom:16px">
      <h2 style="margin:0;font-size:24px;font-weight:700;color:#1E3A8A">Agent Workflow</h2>
      <div style="font-size:13px;color:var(--muted)">LangGraph multi-agent orchestration, live agent states, and execution history.</div>
    </div>

    <div class="wf-summary-grid">
      <div class="card" style="margin-bottom:0;padding:14px 16px;background:#EFF6FF;border-color:#BFDBFE">
        <div style="font-size:24px;font-weight:700;color:#1E3A8A">${agents.length}</div>
        <div style="font-size:12px;font-weight:600;color:#2563EB">Total Agents</div>
      </div>
      <div class="card" style="margin-bottom:0;padding:14px 16px;background:#ECFDF5;border-color:#A7F3D0">
        <div style="font-size:24px;font-weight:700;color:#059669">${activeCount}</div>
        <div style="font-size:12px;font-weight:600;color:#059669">Active Agents</div>
      </div>
      <div class="card" style="margin-bottom:0;padding:14px 16px;background:#F1F5F9;border-color:#CBD5E1">
        <div style="font-size:24px;font-weight:700;color:#475569">${idleCount}</div>
        <div style="font-size:12px;font-weight:600;color:#64748B">Idle Agents</div>
      </div>
    </div>

    <div class="card" style="padding:16px;margin-bottom:16px">
      <div class="row" style="justify-content:space-between;margin-bottom:10px">
        <h3 style="margin:0;font-size:16px;font-weight:700;color:#1E3A8A">LangGraph Orchestration Flow</h3>
        <span style="font-size:12px;color:var(--muted)">${activeCount > 0 ? `${activeCount} agent(s) running` : "Standby"}</span>
      </div>
      <div class="wf-diagram" style="flex-direction:column;gap:0">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px">
          ${diagramNodes.slice(0, 3).map((n, i) => `
            <div class="wf-node ${n.active ? "active" : ""}" style="background:${n.bg}">
              <span style="font-size:10px;font-weight:600;text-transform:uppercase;color:${n.color};opacity:0.85">${escapeHtml(n.kind)}</span>
              <span style="width:30px;height:30px;border-radius:8px;background:#fff;display:inline-flex;align-items:center;justify-content:center">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${n.color}" stroke-width="2">${n.icon}</svg>
              </span>
              <strong style="font-size:12px;color:#0F172A">${escapeHtml(n.label)}</strong>
            </div>
            ${i < 2 ? '<span class="wf-arrow" aria-hidden="true">→</span>' : ""}
          `).join("")}
        </div>
        <svg width="100%" height="28" viewBox="0 0 600 28" preserveAspectRatio="none" fill="none" stroke="var(--muted)" stroke-width="1.8" aria-hidden="true" style="max-width:640px">
          <line x1="300" y1="0" x2="300" y2="12"/>
          <line x1="75" y1="12" x2="525" y2="12"/>
          <line x1="75" y1="12" x2="75" y2="26"/>
          <line x1="225" y1="12" x2="225" y2="26"/>
          <line x1="375" y1="12" x2="375" y2="26"/>
          <line x1="525" y1="12" x2="525" y2="26"/>
        </svg>
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px">
          ${diagramNodes.slice(3, 7).map((n) => `
            <div class="wf-node ${n.active ? "active" : ""}" style="background:${n.bg}">
              <span style="font-size:10px;font-weight:600;text-transform:uppercase;color:${n.color};opacity:0.85">${escapeHtml(n.kind)}</span>
              <span style="width:30px;height:30px;border-radius:8px;background:#fff;display:inline-flex;align-items:center;justify-content:center">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${n.color}" stroke-width="2">${n.icon}</svg>
              </span>
              <strong style="font-size:12px;color:#0F172A">${escapeHtml(n.label)}</strong>
            </div>
          `).join("")}
          <span class="wf-arrow" aria-hidden="true">↔</span>
          ${[diagramNodes[7]].map((n) => `
            <div class="wf-node ${n.active ? "active" : ""}" style="background:${n.bg}">
              <span style="font-size:10px;font-weight:600;text-transform:uppercase;color:${n.color};opacity:0.85">${escapeHtml(n.kind)}</span>
              <span style="width:30px;height:30px;border-radius:8px;background:#fff;display:inline-flex;align-items:center;justify-content:center">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${n.color}" stroke-width="2">${n.icon}</svg>
              </span>
              <strong style="font-size:12px;color:#0F172A">${escapeHtml(n.label)}</strong>
            </div>
          `).join("")}
          <span class="wf-arrow" aria-hidden="true">→</span>
          ${[diagramNodes[8]].map((n) => `
            <div class="wf-node ${n.active ? "active" : ""}" style="background:${n.bg}">
              <span style="font-size:10px;font-weight:600;text-transform:uppercase;color:${n.color};opacity:0.85">${escapeHtml(n.kind)}</span>
              <span style="width:30px;height:30px;border-radius:8px;background:#fff;display:inline-flex;align-items:center;justify-content:center">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${n.color}" stroke-width="2">${n.icon}</svg>
              </span>
              <strong style="font-size:12px;color:#0F172A">${escapeHtml(n.label)}</strong>
            </div>
          `).join("")}
        </div>
        <div style="font-size:11px;color:var(--muted);margin-top:8px">Conditional routing: only agents required for the task execute.</div>
      </div>
    </div>

    <h3 style="margin:0 0 10px 0;font-size:16px;font-weight:700;color:#1E3A8A">Agent Team</h3>
    <div class="wf-team-grid">
      ${agents.map((a) => {
        const meta = AGENT_META[a.id] || AGENT_META.supervisor;
        return `
          <div class="card" style="margin-bottom:0;padding:14px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;background:${meta.bg};border-color:${meta.border}">
            <div class="row" style="justify-content:space-between">
              <span style="width:34px;height:34px;border-radius:10px;background:#fff;display:inline-flex;align-items:center;justify-content:center">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="${meta.color}" stroke-width="2">${meta.icon}</svg>
              </span>
              ${statusBadge(a.status)}
            </div>
            <div>
              <div style="font-weight:600;font-size:14px;color:#0F172A">${escapeHtml(a.name)}</div>
              <div style="font-size:12px;color:#64748B;margin-top:2px">${escapeHtml(meta.role)}</div>
            </div>
          </div>`;
      }).join("")}
    </div>

    <div class="card" style="margin-bottom:0;padding:16px">
      <div class="row" style="justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:10px">
        <h3 style="margin:0;font-size:16px;font-weight:700;color:#1E3A8A">Execution History</h3>
        <div class="row" style="gap:8px;flex-wrap:wrap">
          <input id="wf-search" style="padding:6px 10px;font-size:12px;border-radius:8px;border:1px solid var(--border);min-width:180px" placeholder="Search task or ID..." value="${escapeHtml(wfSearch)}" />
          <select id="wf-status" style="padding:6px 10px;font-size:12px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text)">
            <option value="all" ${wfStatus === "all" ? "selected" : ""}>All Statuses</option>
            <option value="running" ${wfStatus === "running" ? "selected" : ""}>Running</option>
            <option value="completed" ${wfStatus === "completed" ? "selected" : ""}>Completed</option>
            <option value="failed" ${wfStatus === "failed" ? "selected" : ""}>Failed</option>
            <option value="cancelled" ${wfStatus === "cancelled" ? "selected" : ""}>Cancelled</option>
            <option value="awaiting_approval" ${wfStatus === "awaiting_approval" ? "selected" : ""}>Awaiting Approval</option>
          </select>
          <select id="wf-sort" style="padding:6px 10px;font-size:12px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text)">
            <option value="newest" ${wfSort === "newest" ? "selected" : ""}>Newest First</option>
            <option value="oldest" ${wfSort === "oldest" ? "selected" : ""}>Oldest First</option>
          </select>
        </div>
      </div>
      ${logs.length === 0 ? `<p style="color:var(--muted);margin:0;font-size:13px">No execution events recorded yet.</p>` : visibleGroups.length === 0 ? `<p style="color:var(--muted);margin:0;font-size:13px">No execution runs match the current filter.</p>` : `
        <div style="display:flex;flex-direction:column;gap:10px">
          ${visibleGroups.map((g, idx) => {
            const ts = g.timestamp ? new Date(g.timestamp).toLocaleString() : "Not recorded";
            const dur = g.duration_ms > 0 ? `${(g.duration_ms / 1000).toFixed(2)}s` : "Not recorded";
            const isLatest = currentPage === 1 && idx === 0 && wfSort === "newest";
            return `
              <details class="card" style="margin-bottom:0;padding:12px 14px;border-radius:12px;background:var(--bg)">
                <summary style="cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;list-style:none">
                  <div style="min-width:200px;flex:1">
                    <div class="row" style="gap:8px;margin-bottom:2px">
                      <strong style="font-size:14px;color:var(--text)">${escapeHtml(g.title)}</strong>
                      ${isLatest ? '<span class="badge" style="background:#EFF6FF;color:#2563EB;font-size:10px">Latest</span>' : ""}
                    </div>
                    <div style="font-size:11px;color:var(--muted)">ID: ${escapeHtml(String(g.id).slice(0, 12))} • ${escapeHtml(ts)} • Duration: ${escapeHtml(dur)} • ${g.agents.size} agent(s), ${g.events.length} event(s)</div>
                  </div>
                  <div class="row" style="gap:8px">
                    ${statusBadge(g.status)}
                    <span style="font-size:12px;color:var(--muted)">▾</span>
                  </div>
                </summary>
                <div style="margin-top:10px;border-top:1px solid var(--border);padding-top:10px;display:flex;flex-direction:column;gap:6px">
                  ${g.events.slice().reverse().map((ev) => {
                    const evDur = (ev.duration_ms ?? ev.details?.duration_ms) != null ? `${(Number(ev.duration_ms ?? ev.details?.duration_ms) / 1000).toFixed(2)}s` : "-";
                    const evTs = ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : "-";
                    return `
                      <div class="row" style="justify-content:space-between;font-size:12px;padding:6px 8px;background:var(--card);border-radius:8px;border:1px solid var(--border)">
                        <span><strong>${escapeHtml(READABLE_AGENT[ev.agent] || ev.agent || "System")}</strong> — ${escapeHtml(String(ev.action || "").replace(/_/g, " "))}</span>
                        <span class="row" style="gap:8px;color:var(--muted)">
                          <span>${escapeHtml(evDur)}</span>
                          <span>${escapeHtml(evTs)}</span>
                          ${statusBadge(ev.status || "completed")}
                        </span>
                      </div>`;
                  }).join("")}
                </div>
              </details>`;
          }).join("")}
        </div>
        ${totalPages > 1 ? `
          <div class="row" style="justify-content:center;gap:10px;margin-top:14px">
            <button id="wf-prev-page" class="btn secondary" style="padding:5px 12px;font-size:12px" ${currentPage <= 1 ? "disabled" : ""}>Previous</button>
            <span style="font-size:12px;color:var(--muted)">Page ${currentPage} of ${totalPages}</span>
            <button id="wf-next-page" class="btn secondary" style="padding:5px 12px;font-size:12px" ${currentPage >= totalPages ? "disabled" : ""}>Next</button>
          </div>` : ""}
      `}
    </div>
  `;

  document.getElementById("wf-search")?.addEventListener("input", (e) => { wfSearch = e.target.value; currentPage = 1; renderWorkflow(main, state); });
  document.getElementById("wf-status")?.addEventListener("change", (e) => { wfStatus = e.target.value; currentPage = 1; renderWorkflow(main, state); });
  document.getElementById("wf-sort")?.addEventListener("change", (e) => { wfSort = e.target.value; currentPage = 1; renderWorkflow(main, state); });

  document.getElementById("wf-prev-page")?.addEventListener("click", () => {
    if (currentPage > 1) { currentPage--; renderWorkflow(main, state); }
  });
  document.getElementById("wf-next-page")?.addEventListener("click", () => {
    if (currentPage < totalPages) { currentPage++; renderWorkflow(main, state); }
  });
}
