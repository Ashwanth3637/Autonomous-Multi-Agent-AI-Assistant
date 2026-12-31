const API_BASE = "http://127.0.0.1:8000";
const WS_URL = "ws://127.0.0.1:8000/ws";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(errText || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  getHealth: () => request("/health"),
  chat: (payload) => request("/chat", { method: "POST", body: JSON.stringify(payload) }),
  getAgents: () => request("/agents"),
  getTasks: () => request("/tasks"),
  createTask: (payload) => request("/tasks", { method: "POST", body: JSON.stringify(payload) }),
  cancelTask: (id) => request(`/tasks/${id}/cancel`, { method: "POST" }),
  retryTask: (id) => request(`/tasks/${id}/retry`, { method: "POST" }),
  getApprovals: () => request("/approvals"),
  decideApproval: (id, approved) =>
    request(`/approvals/${id}`, { method: "POST", body: JSON.stringify({ approved }) }),
  getMemories: (q = "") => request(`/memory${q ? `?q=${encodeURIComponent(q)}` : ""}`),
  createMemory: (payload) => request("/memory", { method: "POST", body: JSON.stringify(payload) }),
  updateMemory: (id, payload) => request(`/memory/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  deleteMemory: (id) => request(`/memory/${id}`, { method: "DELETE" }),
  getTools: () => request("/tools"),
  getLogs: () => request("/logs"),
  getModels: () => request("/models"),
  getSettings: () => request("/settings"),
  updateSettings: (payload) => request("/settings", { method: "PUT", body: JSON.stringify(payload) }),
  connectWS: (onMessage) => {
    const ws = new WebSocket(WS_URL);
    ws.onmessage = (event) => {
      try {
        onMessage(JSON.parse(event.data));
      } catch {}
    };
    return ws;
  },
};
