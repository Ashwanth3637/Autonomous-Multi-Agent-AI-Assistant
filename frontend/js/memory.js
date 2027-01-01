import { apiRequest, escapeHtml } from "./api.js";

let memFilter = "all";
let memQuery = "";
let currentPage = 1;
const PAGE_SIZE = 10;
let modalMode = null; // null | "add" | "edit" | "history"
let editTarget = null;

function parseMemoryParts(m) {
  const s = String(m.content || "").trim();
  const match = s.match(/^(?:my\s+)?(favou?rite\s+[a-z\s]{1,35}?|preferred\s+[a-z\s]{1,35}?|name|nickname|timezone|language|email)\s+(?:is|=|:)\s+(.+)$/i);
  if (match) {
    const name = match[1].trim().replace(/\b\w/g, (c) => c.toUpperCase());
    return { name, value: match[2].trim().replace(/\.$/, "") };
  }
  const key = m.preference_key ? m.preference_key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "Memory";
  return { name: key, value: s };
}

export function renderMemory(main, state, render, refreshAll) {
  const redisOk = state.health?.redis?.connected;
  const allMemories = state.memories || [];

  const prefCount = allMemories.filter((m) => String(m.category || "").toLowerCase() === "preference").length;
  const factCount = allMemories.filter((m) => {
    const c = String(m.category || "general").toLowerCase();
    return c === "fact" || c === "general";
  }).length;
  const taskCount = allMemories.filter((m) => String(m.category || "").toLowerCase() === "task_summary").length;

  const filtered = allMemories
    .filter((m) => {
      const cat = String(m.category || "general").toLowerCase();
      if (memFilter === "preference" && cat !== "preference") return false;
      if (memFilter === "fact" && cat !== "fact" && cat !== "general") return false;
      if (memFilter === "task_summary" && cat !== "task_summary") return false;
      if (memQuery && !String(m.content || "").toLowerCase().includes(memQuery.toLowerCase())) return false;
      return true;
    })
    .sort((a, b) => String(b.updated_at || b.created_at || "").localeCompare(String(a.updated_at || a.created_at || "")));

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  if (currentPage > totalPages) currentPage = totalPages;
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const emptyMsg = memFilter === "preference"
    ? "No preferences saved yet."
    : memFilter === "fact"
      ? "No personal facts recorded yet."
      : memFilter === "task_summary"
        ? "No task history summaries yet."
        : "No memories found.";

  main.innerHTML = `
    <div class="row" style="justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px">
      <div>
        <h2 style="margin:0;font-size:24px;font-weight:700;color:#1E3A8A">Memory Library</h2>
        <div style="font-size:13px;color:var(--muted)">Structured personal preferences, facts, and task outcomes.</div>
      </div>
      <div class="row" style="gap:10px">
        <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:var(--muted)">
          <span style="width:8px;height:8px;border-radius:999px;background:${redisOk ? "#059669" : "#DC2626"};display:inline-block"></span>
          Redis ${redisOk ? "Connected" : "Disconnected"}
        </span>
        <button id="open-add-mem" class="btn">+ Add Memory</button>
      </div>
    </div>

    <div class="mem-cat-grid">
      <button type="button" class="mem-cat-card ${memFilter === "preference" ? "active" : ""}" data-mem-filter="${memFilter === "preference" ? "all" : "preference"}" style="background:#EFF6FF;border-color:#DBEAFE">
        <span style="width:36px;height:36px;border-radius:10px;background:#fff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
        </span>
        <div>
          <div style="font-size:20px;font-weight:700;color:#1E3A8A;line-height:1.1">${prefCount}</div>
          <div style="font-size:12px;font-weight:600;color:#2563EB">Preferences</div>
        </div>
      </button>
      <button type="button" class="mem-cat-card ${memFilter === "fact" ? "active" : ""}" data-mem-filter="${memFilter === "fact" ? "all" : "fact"}" style="background:#ECFDF5;border-color:#D1FAE5">
        <span style="width:36px;height:36px;border-radius:10px;background:#fff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        </span>
        <div>
          <div style="font-size:20px;font-weight:700;color:#065F46;line-height:1.1">${factCount}</div>
          <div style="font-size:12px;font-weight:600;color:#059669">Personal Facts</div>
        </div>
      </button>
      <button type="button" class="mem-cat-card ${memFilter === "task_summary" ? "active" : ""}" data-mem-filter="${memFilter === "task_summary" ? "all" : "task_summary"}" style="background:#EEF2FF;border-color:#E0E7FF">
        <span style="width:36px;height:36px;border-radius:10px;background:#fff;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#6366F1" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        </span>
        <div>
          <div style="font-size:20px;font-weight:700;color:#3730A3;line-height:1.1">${taskCount}</div>
          <div style="font-size:12px;font-weight:600;color:#6366F1">Task History</div>
        </div>
      </button>
    </div>

    <div class="row" style="justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:10px">
      <div class="row" style="gap:6px;flex:1;min-width:220px;max-width:340px">
        <input id="mem-search" style="padding:8px 12px;font-size:13px;flex:1;border-radius:10px;border:1px solid var(--border)" placeholder="Search memories..." value="${escapeHtml(memQuery)}" />
        <button id="mem-search-btn" class="btn secondary" style="padding:8px 12px;font-size:12px">Search</button>
      </div>
      <select id="mem-cat-select" aria-label="Filter memories by category" style="padding:8px 12px;font-size:13px;border-radius:10px;border:1px solid var(--border);background:var(--card);color:var(--text);min-width:170px">
        <option value="all" ${memFilter === "all" ? "selected" : ""}>All Memories</option>
        <option value="preference" ${memFilter === "preference" ? "selected" : ""}>Preferences</option>
        <option value="fact" ${memFilter === "fact" ? "selected" : ""}>Personal Facts</option>
        <option value="task_summary" ${memFilter === "task_summary" ? "selected" : ""}>Task History</option>
      </select>
    </div>

    ${visible.length === 0 ? `
      <div class="card" style="text-align:center;padding:32px">
        <p style="color:var(--muted);margin:0">${escapeHtml(emptyMsg)}</p>
      </div>` : `
      <div class="card" style="margin-bottom:0;padding:0;overflow:hidden">
        <div class="wf-table-wrap">
          <table class="wf-table">
            <thead>
              <tr>
                <th>Memory Name</th>
                <th>Current Value</th>
                <th>Category</th>
                <th>Last Updated</th>
                <th style="text-align:right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${visible.map((m) => {
                const { name, value } = parseMemoryParts(m);
                const timeStr = m.updated_at || m.created_at ? new Date(m.updated_at || m.created_at).toLocaleString() : "-";
                const catLabel = String(m.category || "general").replace(/_/g, " ");
                const hasHist = Array.isArray(m.history) && m.history.length > 0;
                return `
                  <tr>
                    <td><strong>${escapeHtml(name)}</strong></td>
                    <td style="max-width:300px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${escapeHtml(value)}">${escapeHtml(value)}</td>
                    <td><span class="badge" style="text-transform:capitalize;background:var(--bg);color:var(--muted)">${escapeHtml(catLabel)}</span></td>
                    <td style="color:var(--muted);white-space:nowrap;font-size:12px">${escapeHtml(timeStr)}</td>
                    <td style="text-align:right;white-space:nowrap">
                      ${hasHist ? `<button type="button" class="btn secondary" style="padding:4px 8px;font-size:11px;margin-right:4px" data-hist-mem="${m.id}">History (${m.history.length})</button>` : ""}
                      <button type="button" class="btn secondary" style="padding:4px 8px;font-size:11px;margin-right:4px" data-edit-mem="${m.id}">Edit</button>
                      <button type="button" class="btn danger" style="padding:4px 8px;font-size:11px" data-del-mem="${m.id}">Delete</button>
                    </td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
      ${totalPages > 1 ? `
        <div class="row" style="justify-content:center;gap:10px;margin-top:14px">
          <button id="mem-prev-page" class="btn secondary" style="padding:5px 12px;font-size:12px" ${currentPage <= 1 ? "disabled" : ""}>Previous</button>
          <span style="font-size:12px;color:var(--muted)">Page ${currentPage} of ${totalPages}</span>
          <button id="mem-next-page" class="btn secondary" style="padding:5px 12px;font-size:12px" ${currentPage >= totalPages ? "disabled" : ""}>Next</button>
        </div>` : ""}
    `}

    ${modalMode === "history" && editTarget ? `
      <div id="mem-modal-backdrop" class="tasks-modal-backdrop" role="dialog" aria-modal="true">
        <div class="tasks-modal">
          <div class="row" style="justify-content:space-between;margin-bottom:12px">
            <h3 style="margin:0;font-size:18px;font-weight:700;color:#1E3A8A">Update History</h3>
            <button id="close-mem-modal-x" type="button" class="icon-btn" style="background:transparent;border-color:var(--border);color:var(--muted)">✕</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:260px;overflow-y:auto;margin-bottom:12px">
            ${(editTarget.history || []).slice().reverse().map((h) => `
              <div style="padding:8px 10px;border-radius:8px;background:var(--bg);border:1px solid var(--border);font-size:13px">
                <div>${escapeHtml(h.content || "")}</div>
                <div style="font-size:11px;color:var(--muted);margin-top:2px">Replaced: ${h.replaced_at ? new Date(h.replaced_at).toLocaleString() : "-"}</div>
              </div>`).join("")}
          </div>
          <div class="row" style="justify-content:flex-end">
            <button id="close-mem-modal" type="button" class="btn secondary">Close</button>
          </div>
        </div>
      </div>` : modalMode ? `
      <div id="mem-modal-backdrop" class="tasks-modal-backdrop" role="dialog" aria-modal="true">
        <div class="tasks-modal">
          <div class="row" style="justify-content:space-between;margin-bottom:12px">
            <h3 style="margin:0;font-size:18px;font-weight:700;color:#1E3A8A">${modalMode === "edit" ? "Edit Memory" : "Add Memory"}</h3>
            <button id="close-mem-modal-x" type="button" class="icon-btn" style="background:transparent;border-color:var(--border);color:var(--muted)">✕</button>
          </div>
          <textarea id="mem-modal-input" rows="3" style="width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--border);font-family:inherit;font-size:14px;margin-bottom:10px" placeholder="e.g., My favourite programming language is Python">${escapeHtml(editTarget?.content || "")}</textarea>
          ${modalMode === "add" ? `
            <select id="mem-modal-cat" style="width:100%;padding:8px 10px;border-radius:10px;border:1px solid var(--border);margin-bottom:12px">
              <option value="preference">Preference</option>
              <option value="fact">Personal Fact</option>
            </select>` : ""}
          <div class="row" style="justify-content:flex-end;gap:8px">
            <button id="close-mem-modal" type="button" class="btn secondary">Cancel</button>
            <button id="save-mem-modal" type="button" class="btn">${modalMode === "edit" ? "Save Changes" : "Save Memory"}</button>
          </div>
        </div>
      </div>` : ""}
  `;

  main.querySelector("#open-add-mem")?.addEventListener("click", () => {
    modalMode = "add";
    editTarget = null;
    renderMemory(main, state, render, refreshAll);
    setTimeout(() => document.getElementById("mem-modal-input")?.focus(), 20);
  });

  const closeModal = () => {
    modalMode = null;
    editTarget = null;
    renderMemory(main, state, render, refreshAll);
  };
  document.getElementById("close-mem-modal")?.addEventListener("click", closeModal);
  document.getElementById("close-mem-modal-x")?.addEventListener("click", closeModal);
  document.getElementById("mem-modal-backdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "mem-modal-backdrop") closeModal();
  });

  document.getElementById("save-mem-modal")?.addEventListener("click", async () => {
    const val = document.getElementById("mem-modal-input").value.trim();
    if (!val) return;
    try {
      if (modalMode === "edit" && editTarget) {
        await apiRequest(`/memory/${editTarget.id}`, { method: "PUT", body: JSON.stringify({ content: val }) });
      } else {
        const cat = document.getElementById("mem-modal-cat")?.value || "preference";
        await apiRequest("/memory", { method: "POST", body: JSON.stringify({ content: val, category: cat }) });
      }
      modalMode = null;
      editTarget = null;
      refreshAll();
    } catch (err) {
      alert(err.message);
    }
  });

  document.getElementById("mem-cat-select")?.addEventListener("change", (e) => {
    memFilter = e.target.value;
    memLimit = 8;
    openMenuId = null;
    renderMemory(main, state, render, refreshAll);
  });

  document.getElementById("mem-search-btn").onclick = () => {
    memQuery = document.getElementById("mem-search").value;
    memLimit = 8;
    renderMemory(main, state, render, refreshAll);
  };
  document.getElementById("mem-search").onkeydown = (e) => {
    if (e.key === "Enter") {
      memQuery = e.target.value;
      memLimit = 8;
      renderMemory(main, state, render, refreshAll);
    }
  };

  document.getElementById("mem-prev-page")?.addEventListener("click", () => {
    if (currentPage > 1) { currentPage--; renderMemory(main, state, render, refreshAll); }
  });
  document.getElementById("mem-next-page")?.addEventListener("click", () => {
    if (currentPage < totalPages) { currentPage++; renderMemory(main, state, render, refreshAll); }
  });

  main.querySelectorAll("[data-hist-mem]").forEach((btn) => {
    btn.onclick = () => {
      editTarget = allMemories.find((x) => x.id === btn.dataset.histMem) || null;
      modalMode = "history";
      renderMemory(main, state, render, refreshAll);
    };
  });

  main.querySelectorAll("[data-edit-mem]").forEach((btn) => {
    btn.onclick = () => {
      editTarget = allMemories.find((x) => x.id === btn.dataset.editMem) || null;
      modalMode = "edit";
      openMenuId = null;
      renderMemory(main, state, render, refreshAll);
    };
  });

  main.querySelectorAll("[data-del-mem]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("Delete this memory? It will no longer be retrieved.")) return;
      openMenuId = null;
      await apiRequest(`/memory/${btn.dataset.delMem}`, { method: "DELETE" });
      refreshAll();
    };
  });
}
