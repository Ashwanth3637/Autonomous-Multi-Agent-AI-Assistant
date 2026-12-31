import React, { useEffect, useState } from "react";
import { api } from "./services/api";
import { useSpeech } from "./hooks/useSpeech";

const PAGES = [
  "Dashboard",
  "AI Assistant",
  "Agents",
  "Task Planner",
  "Workflow",
  "Memory",
  "MCP Tools",
  "Activity Logs",
  "Settings",
];

export default function App() {
  const [page, setPage] = useState("Dashboard");
  const [theme, setTheme] = useState("dark");
  const [health, setHealth] = useState(null);
  const [agents, setAgents] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [memories, setMemories] = useState([]);
  const [tools, setTools] = useState([]);
  const [externalTools, setExternalTools] = useState([]);
  const [logs, setLogs] = useState([]);
  const [settings, setSettings] = useState({});
  const [modelsInfo, setModelsInfo] = useState({});
  const [wsEvents, setWsEvents] = useState([]);

  // Chat state
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loadingChat, setLoadingChat] = useState(false);

  // Task & Memory inputs
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [memoryQuery, setMemoryQuery] = useState("");
  const [newMemoryText, setNewMemoryText] = useState("");

  const speech = useSpeech((transcript) => {
    setInput(transcript);
  });

  const refreshAll = async () => {
    try {
      const [h, a, t, ap, m, tl, lg, st, md] = await Promise.all([
        api.getHealth().catch(() => null),
        api.getAgents().catch(() => ({ agents: [] })),
        api.getTasks().catch(() => ({ tasks: [] })),
        api.getApprovals().catch(() => ({ approvals: [] })),
        api.getMemories().catch(() => ({ memories: [] })),
        api.getTools().catch(() => ({ tools: [], external_integrations: [] })),
        api.getLogs().catch(() => ({ logs: [] })),
        api.getSettings().catch(() => ({})),
        api.getModels().catch(() => ({})),
      ]);
      setHealth(h);
      setAgents(a.agents || []);
      setTasks(t.tasks || []);
      setApprovals(ap.approvals || []);
      setMemories(m.memories || []);
      setTools(tl.tools || []);
      setExternalTools(tl.external_integrations || []);
      setLogs(lg.logs || []);
      setSettings(st || {});
      setModelsInfo(md || {});
    } catch {}
  };

  useEffect(() => {
    refreshAll();
    const ws = api.connectWS((evt) => {
      setWsEvents((prev) => [evt, ...prev].slice(0, 30));
      refreshAll();
    });
    return () => ws.close();
  }, []);

  const sendChat = async (e) => {
    if (e) e.preventDefault();
    if (!input.trim() || loadingChat) return;
    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMsg }]);
    setLoadingChat(true);
    try {
      const res = await api.chat({ message: userMsg });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.response,
          meta: `Status: ${res.status} | Models: ${JSON.stringify(res.models_used || {})}`,
        },
      ]);
      speech.speak(res.response);
      refreshAll();
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", content: `Error: ${err.message}` }]);
    } finally {
      setLoadingChat(false);
    }
  };

  return (
    <div className={`app-shell ${theme === "light" ? "theme-light" : ""}`}>
      <aside className="sidebar">
        <div className="brand">Autonomous AI</div>
        {PAGES.map((p) => (
          <button key={p} className={`nav-btn ${page === p ? "active" : ""}`} onClick={() => setPage(p)}>
            {p}
          </button>
        ))}
      </aside>

      <main className="main-content">
        {page === "Dashboard" && (
          <div>
            <h2>Dashboard</h2>
            <div className="grid-cards">
              <div className="card">
                <h3>Ollama Status</h3>
                <span className={`badge ${health?.ollama?.connected ? "ok" : "err"}`}>
                  {health?.ollama?.connected ? "Connected" : "Disconnected"}
                </span>
              </div>
              <div className="card">
                <h3>Redis Status</h3>
                <span className={`badge ${health?.redis?.connected ? "ok" : "err"}`}>
                  {health?.redis?.connected ? "Connected" : "Disconnected"}
                </span>
              </div>
              <div className="card">
                <h3>Active Agents</h3>
                <div className="metric">{agents.length}</div>
              </div>
              <div className="card">
                <h3>Tasks</h3>
                <div className="metric">{tasks.length}</div>
              </div>
              <div className="card">
                <h3>Pending Approvals</h3>
                <div className="metric">{approvals.filter((a) => a.status === "pending").length}</div>
              </div>
              <div className="card">
                <h3>MCP Tools</h3>
                <div className="metric">{tools.length}</div>
              </div>
            </div>
            <div className="card">
              <h3>Recent Activity</h3>
              {logs.length === 0 ? (
                <p>No activity recorded yet.</p>
              ) : (
                logs.slice(0, 8).map((l, i) => (
                  <div key={i} style={{ marginBottom: 6 }}>
                    <strong>{l.agent}</strong> — {l.action} ({l.status})
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {page === "AI Assistant" && (
          <div>
            <h2>AI Assistant</h2>
            <div className="card">
              <div className="row" style={{ marginBottom: 10 }}>
                <button
                  type="button"
                  className={`btn ${speech.listening ? "danger" : "secondary"}`}
                  onClick={speech.listening ? speech.stopListening : speech.startListening}
                >
                  {speech.listening ? "Stop Listening" : "Microphone"}
                </button>
                <button type="button" className="btn secondary" onClick={() => speech.setMuted(!speech.muted)}>
                  {speech.muted ? "Unmute TTS" : "Mute TTS"}
                </button>
                <button type="button" className="btn secondary" onClick={() => setMessages([])}>
                  Clear Chat
                </button>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>
                  Note: Browser speech recognition may use a browser-managed cloud service.
                </span>
              </div>
              {speech.error && <p style={{ color: "var(--danger)" }}>{speech.error}</p>}

              <div className="chat-box">
                {messages.length === 0 && <p style={{ color: "var(--muted)" }}>Send a goal to start the multi-agent workflow.</p>}
                {messages.map((m, idx) => (
                  <div key={idx} className={`msg ${m.role}`}>
                    <strong>{m.role === "user" ? "You" : "Assistant"}:</strong>
                    <div style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{m.content}</div>
                    {m.meta && <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 6 }}>{m.meta}</div>}
                  </div>
                ))}
              </div>

              <form onSubmit={sendChat} className="row">
                <input
                  style={{ flex: 1 }}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Enter your goal (e.g., Calculate 25 * 48 and save it)..."
                />
                <button className="btn" type="submit" disabled={loadingChat}>
                  {loadingChat ? "Running..." : "Send"}
                </button>
              </form>
            </div>
          </div>
        )}

        {page === "Agents" && (
          <div>
            <h2>Specialized Agents</h2>
            <div className="grid-cards">
              {agents.map((a) => (
                <div key={a.id} className="card">
                  <h3>{a.name}</h3>
                  <p style={{ fontSize: 13 }}>{a.responsibility}</p>
                  <span className="badge ok">{a.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {page === "Task Planner" && (
          <div>
            <h2>Task Planner</h2>
            <div className="card row">
              <input
                style={{ flex: 1 }}
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="New task title..."
              />
              <button
                className="btn"
                onClick={async () => {
                  if (!newTaskTitle.trim()) return;
                  await api.createTask({ title: newTaskTitle.trim() });
                  setNewTaskTitle("");
                  refreshAll();
                }}
              >
                Create Task
              </button>
            </div>
            <div className="kanban">
              {["pending", "running", "awaiting_approval", "completed", "failed"].map((col) => (
                <div key={col} className="kanban-col">
                  <h4 style={{ textTransform: "capitalize" }}>{col.replace("_", " ")}</h4>
                  {tasks
                    .filter((t) => t.status === col)
                    .map((t) => (
                      <div key={t.id} className="card" style={{ padding: 10 }}>
                        <div style={{ fontWeight: 600 }}>{t.title}</div>
                        <div className="row" style={{ marginTop: 8 }}>
                          <button className="btn secondary" onClick={() => api.retryTask(t.id).then(refreshAll)}>
                            Retry
                          </button>
                          <button className="btn danger" onClick={() => api.cancelTask(t.id).then(refreshAll)}>
                            Cancel
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              ))}
            </div>
          </div>
        )}

        {page === "Workflow" && (
          <div>
            <h2>LangGraph Agent Workflow</h2>
            <div className="card">
              <svg width="100%" height="260" viewBox="0 0 920 260">
                {[
                  { x: 20, y: 100, label: "Intent" },
                  { x: 140, y: 100, label: "Memory" },
                  { x: 260, y: 100, label: "Supervisor" },
                  { x: 380, y: 100, label: "Planner" },
                  { x: 500, y: 40, label: "Research" },
                  { x: 500, y: 160, label: "Executor" },
                  { x: 640, y: 100, label: "MCP Tools" },
                  { x: 770, y: 100, label: "Verifier" },
                ].map((n, i) => (
                  <g key={i}>
                    <rect x={n.x} y={n.y} width="105" height="44" rx="8" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
                    <text x={n.x + 52} y={n.y + 27} textAnchor="middle" fill="#f8fafc" fontSize="13">
                      {n.label}
                    </text>
                  </g>
                ))}
              </svg>
              <h4>Live WebSocket Events</h4>
              {wsEvents.length === 0 ? <p>Waiting for workflow events...</p> : wsEvents.map((e, i) => <div key={i}>{e.type}</div>)}
            </div>
          </div>
        )}

        {page === "Memory" && (
          <div>
            <h2>Long-Term Memory (Redis)</h2>
            <div className="card row">
              <input
                style={{ flex: 1 }}
                value={memoryQuery}
                onChange={(e) => setMemoryQuery(e.target.value)}
                placeholder="Search memories..."
              />
              <button
                className="btn secondary"
                onClick={async () => {
                  const res = await api.getMemories(memoryQuery);
                  setMemories(res.memories || []);
                }}
              >
                Search
              </button>
            </div>
            <div className="card row">
              <input
                style={{ flex: 1 }}
                value={newMemoryText}
                onChange={(e) => setNewMemoryText(e.target.value)}
                placeholder="Add new memory..."
              />
              <button
                className="btn"
                onClick={async () => {
                  if (!newMemoryText.trim()) return;
                  await api.createMemory({ content: newMemoryText.trim(), category: "preference" });
                  setNewMemoryText("");
                  refreshAll();
                }}
              >
                Save Memory
              </button>
            </div>
            {memories.map((m) => (
              <div key={m.id} className="card row" style={{ justifyContent: "space-between" }}>
                <div>
                  <span className="badge ok">{m.category}</span> <strong>{m.content}</strong>
                </div>
                <button className="btn danger" onClick={() => api.deleteMemory(m.id).then(refreshAll)}>
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}

        {page === "MCP Tools" && (
          <div>
            <h2>MCP Tools</h2>
            <div className="grid-cards">
              {tools.map((t, i) => (
                <div key={i} className="card">
                  <h3>{t.name}</h3>
                  <p style={{ fontSize: 13 }}>{t.description}</p>
                  <span className={`badge ${t.connected ? "ok" : "err"}`}>
                    {t.connected ? "Connected" : "Disconnected"}
                  </span>
                </div>
              ))}
            </div>
            <h3>External Integrations</h3>
            <div className="grid-cards">
              {externalTools.map((t, i) => (
                <div key={i} className="card">
                  <h3>{t.name}</h3>
                  <p style={{ fontSize: 13 }}>{t.description}</p>
                  <span className="badge warn">Not Configured</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {page === "Activity Logs" && (
          <div>
            <h2>Activity Logs</h2>
            <div className="card">
              {logs.length === 0 ? (
                <p>No logs yet.</p>
              ) : (
                logs.map((l, i) => (
                  <div key={i} style={{ borderBottom: "1px solid var(--border)", padding: "8px 0" }}>
                    <strong>{l.agent}</strong> — {l.action} [{l.status}] <span style={{ color: "var(--muted)" }}>{l.timestamp}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {page === "Settings" && (
          <div>
            <h2>Settings</h2>
            <div className="card">
              <div className="row" style={{ marginBottom: 12 }}>
                <label>Theme:</label>
                <button className="btn secondary" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
                  Switch to {theme === "dark" ? "Light" : "Dark"} Theme
                </button>
              </div>
              <div className="row" style={{ marginBottom: 12 }}>
                <label>LLM Routing Mode:</label>
                <select
                  value={settings.routing_mode || "local_only"}
                  onChange={async (e) => {
                    const updated = await api.updateSettings({ routing_mode: e.target.value });
                    setSettings(updated);
                  }}
                >
                  <option value="local_only">Local Only (Ollama)</option>
                  <option value="cloud_only">Cloud Only</option>
                  <option value="automatic">Automatic</option>
                </select>
              </div>
              <div>
                <strong>Available Ollama Models:</strong> {(modelsInfo.ollama_models || []).join(", ") || "None detected"}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
