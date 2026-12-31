import { apiRequest, escapeHtml } from "./api.js";

let taskView = "list";
let statusFilter = "all";
let searchQuery = "";
let currentPage = 1;
const PAGE_SIZE = 10;
let showNewModal = false;
let isSubmitting = false;

const STATUS_META = [
  { key: "pending", label: "Pending", color: "#B45309", bg: "#FFFBEB", border: "#FDE68A" },
  { key: "running", label: "Running", color: "#2563EB", bg: "#EFF6FF", border: "#BFDBFE" },
  { key: "awaiting_approval", label: "Awaiting Approval", color: "#9333EA", bg: "#FAF5FF", border: "#E9D5FF" },
  { key: "completed", label: "Completed", color: "#059669", bg: "#ECFDF5", border: "#A7F3D0" },
  { key: "failed", label: "Failed", color: "#DC2626", bg: "#FEF2F2", border: "#FECACA" },
  { key: "cancelled", label: "Cancelled", color: "#64748B", bg: "#F1F5F9", border: "#CBD5E1" },
];

function formatStatusBadge(status) {
  const m = STATUS_META.find((s) => s.key === status) || STATUS_META[0];
  return `<span class="badge" style="white-space:nowrap;text-transform:capitalize;background:${m.bg};color:${m.color};border:1px solid ${m.border}">${escapeHtml(m.label)}</span>`;
}

function taskIcon(title, status) {
  const lower = String(title || "").toLowerCase();
  if (status === "awaiting_approval" || lower.includes("approv")) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9333EA" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>`;
  }
  if (lower.includes("calculate") || /\d+\s*[\+\-\*/]\s*\d+/.test(lower)) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0891B2" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="16" y2="10"/></svg>`;
  }
  if (lower.includes("read") || lower.includes("view") || lower.includes("open")) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`;
  }
  if (lower.includes("remember") || lower.includes("memory")) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>`;
  }
  if (lower.includes("plan") || lower.includes("study") || lower.includes("schedule")) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6366F1" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
  }
  if (lower.includes("file") || lower.includes("create") || /\.(txt|md|csv|json)/.test(lower)) {
    return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#EA580C" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
  }
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>`;
}

function friendlyError(err) {
  const s = String(err || "").trim();
  if (!s) return "Task execution failed.";
  if (s.includes("FILE_NOT_FOUND") || s.toLowerCase().includes("no such file")) return "The requested file was not found in the workspace.";
  if (s.toLowerCase().includes("permission") || s.toLowerCase().includes("denied")) return "Permission denied while executing this task.";
  if (s.toLowerCase().includes("timeout") || s.toLowerCase().includes("timed out")) return "The operation timed out. Please try again.";
  return s.split("\n")[0].slice(0, 140);
}

function formatDuration(t) {
  const ms = t.duration_ms ?? t.execution_duration_ms ?? t.result?.duration_ms;
  if (ms != null && !Number.isNaN(Number(ms))) return `${(Number(ms) / 1000).toFixed(2)}s`;
  const sec = t.result?.duration_s ?? t.duration;
  if (sec != null && !Number.isNaN(Number(sec))) return `${Number(sec).toFixed(2)}s`;
  if (t.started_at && (t.completed_at || t.updated_at)) {
    const diff = new Date(t.completed_at || t.updated_at) - new Date(t.started_at);
    if (!Number.isNaN(diff) && diff >= 0) return `${(diff / 1000).toFixed(2)}s`;
  }
  return "-";
}

export function renderTasks(main, state, refreshAll) {
  const allTasks = state.tasks || [];
  const counts = {};
  for (const m of STATUS_META) counts[m.key] = allTasks.filter((t) => t.status === m.key).length;

  const filtered = allTasks.filter((t) => {
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (searchQuery && !String(t.title || "").toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;
  const startIdx = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(startIdx, startIdx + PAGE_SIZE);
  const pendingApprovals = (state.approvals || []).filter((a) => a.status === "pending");

  main.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px">
      <div>
        <h2 style="margin:0;font-size:24px;font-weight:700;color:#1E3A8A">My Tasks</h2>
        <div style="font-size:13px;color:var(--muted)">Manage, run, and verify autonomous multi-agent tasks.</div>
      </div>
      <div class="row" style="gap:8px">
        <button id="toggle-task-view" class="btn secondary">${taskView === "list" ? "Board View" : "List View"}</button>
        <button id="open-new-task" class="btn">+ New Task</button>
      </div>
    </div>

    <div class="tasks-summary-grid">
      ${STATUS_META.map((m) => `
        <button type="button" class="tasks-summary-card ${statusFilter === m.key ? "active" : ""}" data-filter="${statusFilter === m.key ? "all" : m.key}" style="background:${m.bg};border-color:${m.border}">
          <div style="font-size:22px;font-weight:700;color:${m.color};line-height:1.1">${counts[m.key]}</div>
          <div style="font-size:12px;font-weight:600;color:${m.color}">${escapeHtml(m.label)}</div>
        </button>`).join("")}
    </div>

    <div class="row" style="justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:10px">
      <div class="row" style="gap:6px;flex-wrap:wrap">
        <button class="btn ${statusFilter === "all" ? "" : "secondary"}" style="padding:5px 12px;font-size:12px" data-filter="all">All (${allTasks.length})</button>
        ${statusFilter !== "all" ? `<span style="font-size:12px;color:var(--muted)">Filtered by: <strong>${escapeHtml(statusFilter.replace(/_/g, " "))}</strong></span>` : ""}
      </div>
      <input id="task-search" style="min-width:220px;max-width:300px;flex:1" placeholder="Search tasks..." value="${escapeHtml(searchQuery)}" />
    </div>

    ${taskView === "list" ? `
      ${visible.length === 0 ? `
        <div class="card" style="text-align:center;padding:32px">
          <p style="margin:0;color:var(--muted)">No tasks match the current filter.</p>
        </div>` : `
        <div style="display:flex;flex-direction:column;gap:10px">
          ${visible.map((t) => {
            const approval = pendingApprovals.find((a) => a.task_id === t.id || a.id === t.approval_id);
            const approvalId = approval?.id || t.approval_id || (t.status === "awaiting_approval" ? t.id : null);
            const createdStr = t.created_at ? new Date(t.created_at).toLocaleString() : "-";
            const durStr = formatDuration(t);
            const files = t.result?.generated_files || t.result?.files || [];
            const resultText = t.result?.text || t.result?.output || "";
            return `
              <div class="card" style="margin-bottom:0;padding:14px 16px">
                <div class="row" style="justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
                  <div style="display:flex;align-items:flex-start;gap:12px;flex:1;min-width:220px">
                    <span style="width:36px;height:36px;border-radius:10px;background:var(--bg);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">${taskIcon(t.title, t.status)}</span>
                    <div>
                      <div style="font-weight:600;font-size:14px;color:var(--text)">${escapeHtml(t.title)}</div>
                      <div style="font-size:12px;color:var(--muted);margin-top:2px">Created: ${escapeHtml(createdStr)} • Duration: ${escapeHtml(durStr)}</div>
                    </div>
                  </div>
                  <div class="row" style="gap:8px;align-items:center">
                    ${formatStatusBadge(t.status)}
                    ${t.status === "pending" ? `<button class="btn" style="padding:5px 10px;font-size:12px" data-start="${t.id}">Run</button>` : ""}
                    ${(t.status === "pending" || t.status === "running") ? `<button class="btn secondary" style="padding:5px 10px;font-size:12px" data-cancel="${t.id}">Cancel</button>` : ""}
                    ${t.status === "failed" ? `<button class="btn secondary" style="padding:5px 10px;font-size:12px" data-retry="${t.id}">Retry</button>` : ""}
                    ${approvalId ? `
                      <button class="btn" style="padding:5px 10px;font-size:12px;background:#059669" data-approve="${approvalId}">Approve</button>
                      <button class="btn danger" style="padding:5px 10px;font-size:12px" data-reject="${approvalId}">Reject</button>` : ""}
                  </div>
                </div>
                ${t.error ? `
                  <div style="margin-top:8px;padding:8px 10px;border-radius:8px;background:#FEF2F2;color:#DC2626;font-size:12px">
                    <div>${escapeHtml(friendlyError(t.error))}</div>
                    <details style="margin-top:4px;color:#991B1B">
                      <summary style="cursor:pointer;font-size:11px">Technical Details</summary>
                      <pre style="margin:4px 0 0 0;white-space:pre-wrap;font-size:11px">${escapeHtml(t.error)}</pre>
                    </details>
                  </div>` : ""}
                ${files.length > 0 ? `
                  <div class="row" style="margin-top:8px;gap:8px;flex-wrap:wrap">
                    ${files.map((f) => `
                      <span style="font-size:12px;color:var(--muted)">${escapeHtml(f.filename)} (${f.size_bytes} B)</span>
                      <button class="btn secondary" style="padding:3px 8px;font-size:11px" data-view-file="${escapeHtml(f.filename)}">View File</button>
                      <a class="btn" style="padding:3px 8px;font-size:11px;text-decoration:none" href="/files/${encodeURIComponent(f.filename)}" download>Download</a>
                    `).join("")}
                  </div>` : ""}
                ${resultText ? `
                  <details style="margin-top:8px;font-size:12px;color:var(--muted)">
                    <summary style="cursor:pointer;font-weight:500;color:#2563EB">View Result</summary>
                    <pre style="margin:6px 0 8px 0;white-space:pre-wrap;background:var(--bg);padding:10px;border-radius:8px;color:var(--text)">${escapeHtml(resultText)}</pre>
                    <button type="button" class="btn secondary" style="padding:4px 10px;font-size:11px" data-download-text="${t.id}">Download Result (.txt)</button>
                  </details>` : ""}
              </div>`;
          }).join("")}
        </div>
        ${totalPages > 1 ? `
          <div class="row" style="justify-content:center;gap:10px;margin-top:16px">
            <button id="prev-page" class="btn secondary" style="padding:6px 12px;font-size:12px" ${currentPage <= 1 ? "disabled" : ""}>Previous</button>
            <span style="font-size:12px;color:var(--muted)">Page ${currentPage} of ${totalPages}</span>
            <button id="next-page" class="btn secondary" style="padding:6px 12px;font-size:12px" ${currentPage >= totalPages ? "disabled" : ""}>Next</button>
          </div>` : ""}
      `}
    ` : `
      <div class="tasks-board-grid">
        ${STATUS_META.map((m) => {
          const colTasks = filtered.filter((t) => t.status === m.key);
          return `
            <div class="tasks-board-col" style="background:${m.bg};border-color:${m.border}">
              <div class="row" style="justify-content:space-between">
                <strong style="font-size:13px;color:${m.color}">${escapeHtml(m.label)}</strong>
                <span class="badge" style="background:#fff;color:${m.color}">${colTasks.length}</span>
              </div>
              ${colTasks.length === 0 ? `
                <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px 8px;color:${m.color};opacity:0.75;text-align:center">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" style="margin-bottom:6px"><circle cx="12" cy="12" r="9"/><line x1="9" y1="12" x2="15" y2="12"/></svg>
                  <span style="font-size:12px">No ${escapeHtml(m.label.toLowerCase())} tasks</span>
                </div>` : colTasks.map((t) => `
                <div class="card" style="margin-bottom:0;padding:10px 12px;border-radius:10px">
                  <div style="font-size:13px;font-weight:600;color:var(--text);margin-bottom:4px">${escapeHtml(t.title)}</div>
                  <div style="font-size:11px;color:var(--muted)">${t.created_at ? new Date(t.created_at).toLocaleDateString() : ""}</div>
                </div>`).join("")}
            </div>`;
        }).join("")}
      </div>
    `}

    ${showNewModal ? `
      <div id="new-task-backdrop" class="tasks-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="new-task-title">
        <div class="tasks-modal">
          <div class="row" style="justify-content:space-between;margin-bottom:12px">
            <h3 id="new-task-title" style="margin:0;font-size:18px;font-weight:700;color:#1E3A8A">Create New Task</h3>
            <button id="close-new-task-x" type="button" class="icon-btn" aria-label="Close modal" style="background:transparent;border-color:var(--border);color:var(--muted)">✕</button>
          </div>
          <textarea id="new-task-input" rows="3" style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--border);font-family:inherit;font-size:14px;resize:vertical;margin-bottom:6px" placeholder="Describe your task (e.g., Calculate 50 * 5 and save it as calculation.txt)..."></textarea>
          <div id="new-task-error" style="color:#DC2626;font-size:12px;min-height:18px;margin-bottom:10px"></div>
          <div class="row" style="justify-content:flex-end;gap:8px">
            <button id="close-new-task" type="button" class="btn secondary">Cancel</button>
            <button id="create-task-btn" type="button" class="btn secondary">Create Task</button>
            <button id="create-run-btn" type="button" class="btn">Create & Run</button>
          </div>
        </div>
      </div>` : ""}
  `;

  document.getElementById("open-new-task").onclick = () => {
    showNewModal = true;
    renderTasks(main, state, refreshAll);
    setTimeout(() => document.getElementById("new-task-input")?.focus(), 20);
  };

  const closeModal = () => {
    showNewModal = false;
    isSubmitting = false;
    renderTasks(main, state, refreshAll);
  };
  document.getElementById("close-new-task")?.addEventListener("click", closeModal);
  document.getElementById("close-new-task-x")?.addEventListener("click", closeModal);
  document.getElementById("new-task-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "new-task-backdrop") closeModal();
  });
  if (showNewModal) {
    const onEsc = (e) => {
      if (e.key === "Escape") {
        document.removeEventListener("keydown", onEsc);
        closeModal();
      }
    };
    document.addEventListener("keydown", onEsc);
  }

  const submitTask = async (andRun) => {
    if (isSubmitting) return;
    const inp = document.getElementById("new-task-input");
    const errEl = document.getElementById("new-task-error");
    const val = inp ? inp.value.trim() : "";
    if (!val) {
      if (errEl) errEl.textContent = "Please enter a task description.";
      inp?.focus();
      return;
    }
    isSubmitting = true;
    try {
      const res = await apiRequest("/tasks", { method: "POST", body: JSON.stringify({ title: val }) });
      if (andRun) await apiRequest(`/tasks/${res.task.id}/start`, { method: "POST" });
      showNewModal = false;
      isSubmitting = false;
      refreshAll();
    } catch (err) {
      isSubmitting = false;
      if (errEl) errEl.textContent = err.message || "Failed to create task.";
    }
  };
  document.getElementById("create-task-btn")?.addEventListener("click", () => submitTask(false));
  document.getElementById("create-run-btn")?.addEventListener("click", () => submitTask(true));

  document.getElementById("toggle-task-view").onclick = () => {
    taskView = taskView === "list" ? "board" : "list";
    renderTasks(main, state, refreshAll);
  };
  document.getElementById("task-search").oninput = (e) => {
    searchQuery = e.target.value;
    currentPage = 1;
    renderTasks(main, state, refreshAll);
  };
  document.getElementById("prev-page")?.addEventListener("click", () => {
    if (currentPage > 1) { currentPage--; renderTasks(main, state, refreshAll); }
  });
  document.getElementById("next-page")?.addEventListener("click", () => {
    if (currentPage < totalPages) { currentPage++; renderTasks(main, state, refreshAll); }
  });
  main.querySelectorAll("[data-filter]").forEach((btn) => {
    btn.onclick = () => {
      statusFilter = btn.dataset.filter;
      currentPage = 1;
      renderTasks(main, state, refreshAll);
    };
  });
  main.querySelectorAll("[data-start]").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      try { await apiRequest(`/tasks/${btn.dataset.start}/start`, { method: "POST" }); refreshAll(); }
      catch (err) { btn.disabled = false; alert(err.message); }
    };
  });
  main.querySelectorAll("[data-retry]").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      await apiRequest(`/tasks/${btn.dataset.retry}/retry`, { method: "POST" });
      refreshAll();
    };
  });
  main.querySelectorAll("[data-cancel]").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      await apiRequest(`/tasks/${btn.dataset.cancel}/cancel`, { method: "POST" });
      refreshAll();
    };
  });
  main.querySelectorAll("[data-approve]").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      await apiRequest(`/approvals/${btn.dataset.approve}`, { method: "POST", body: JSON.stringify({ approved: true }) });
      refreshAll();
    };
  });
  main.querySelectorAll("[data-reject]").forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      await apiRequest(`/approvals/${btn.dataset.reject}`, { method: "POST", body: JSON.stringify({ approved: false }) });
      refreshAll();
    };
  });
  main.querySelectorAll("[data-download-text]").forEach((btn) => {
    btn.onclick = () => {
      const task = allTasks.find((x) => x.id === btn.dataset.downloadText);
      const text = task?.result?.text || task?.result?.output || "";
      if (!text) return;
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `task_${task.id}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    };
  });
  main.querySelectorAll("[data-view-file]").forEach((btn) => {
    btn.onclick = async () => {
      try {
        const data = await apiRequest(`/files/${encodeURIComponent(btn.dataset.viewFile)}/view`);
        alert(`${data.filename} (${data.size_bytes} bytes)\n\n${data.content}`);
      } catch (err) {
        alert(`Failed to view file: ${err.message}`);
      }
    };
  });
}
