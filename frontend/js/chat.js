import { escapeHtml } from "./api.js";
import { voice } from "./voice.js";

let activeController = null;
let activeReader = null;
let timerInterval = null;
let lastInputWasVoice = false;

const SUGGESTIONS = [
  { title: "Generate Test Cases", desc: "Create structured QA test scenarios", prompt: "Generate 5 login page test cases", color: "#2563EB", bg: "rgba(37,99,235,0.12)", cardBg: "#EFF6FF", border: "#DBEAFE", icon: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>' },
  { title: "Plan My Day", desc: "Organize tasks and learning goals", prompt: "Help me plan my day for learning Python and FastAPI", color: "#9333EA", bg: "rgba(147,51,234,0.12)", cardBg: "#FAF5FF", border: "#F3E8FF", icon: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>' },
  { title: "Remember Something", desc: "Save a personal preference to memory", prompt: "Remember that my preferred programming language is Python", color: "#059669", bg: "rgba(5,150,105,0.12)", cardBg: "#ECFDF5", border: "#D1FAE5", icon: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>' },
  { title: "Create a Document", desc: "Write and verify a workspace file", prompt: "Create a file named notes.txt containing Hello DoDo AI", color: "#EA580C", bg: "rgba(234,88,12,0.12)", cardBg: "#FFF7ED", border: "#FFEDD5", icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>' },
  { title: "Calculate Anything", desc: "Run accurate math & expressions", prompt: "Calculate (1250 * 0.18) + 450", color: "#0891B2", bg: "rgba(8,145,178,0.12)", cardBg: "#ECFEFF", border: "#CFFAFE", icon: '<rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="16" y2="10"/>' },
  { title: "Execute a Goal", desc: "Run multi-agent autonomous workflow", prompt: "Create a 3-step Python study plan and save it to study_plan.md", color: "#6366F1", bg: "rgba(99,102,241,0.12)", cardBg: "#EEF2FF", border: "#E0E7FF", icon: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
];

function renderMarkdown(raw) {
  let html = escapeHtml(raw || "");
  html = html.replace(/```([\s\S]*?)```/g, '<pre style="background:var(--panel-alt);padding:10px;border-radius:6px;overflow-x:auto"><code>$1</code></pre>');
  html = html.replace(/`([^`]+)`/g, '<code style="background:var(--panel-alt);padding:2px 4px;border-radius:4px">$1</code>');
  html = html.replace(/^### (.*)$/gm, '<h4 style="margin:8px 0 4px">$1</h4>');
  html = html.replace(/^## (.*)$/gm, '<h3 style="margin:10px 0 6px">$1</h3>');
  html = html.replace(/^# (.*)$/gm, '<h2 style="margin:12px 0 6px">$1</h2>');
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/^- (.*)$/gm, '<div style="margin-left:12px">• $1</div>');
  return html;
}

export function renderChat(main, state, render, refreshAll) {
  const isOnline = state.health?.ollama_online !== false;
  const statusText = voice.listening ? "Listening..." : voice.speaking ? "Speaking..." : (state.loadingChat ? (state.chatStatus || "Thinking...") : (isOnline ? "Online" : "Offline"));
  const statusColor = voice.listening || state.loadingChat ? "#2563EB" : isOnline ? "#059669" : "#DC2626";
  const userName = state.user?.full_name ? state.user.full_name.trim().split(/\s+/)[0] : "there";
  const agentCount = Array.isArray(state.agents) ? state.agents.length : 0;
  const toolCount = Array.isArray(state.tools) ? state.tools.length : 0;
  const activeModel = state.settings?.ollama_model || "qwen2.5:3b";

  main.innerHTML = `
    <div class="chat-container">
      <div class="chat-header-bar">
        <span id="chat-status" class="chat-status-pill">
          <span class="chat-status-dot" style="background:${statusColor}"></span>
          ${escapeHtml(statusText)}
        </span>
        <div class="row" style="gap:8px">
          <select id="voice-lang" title="Voice & Response Language" style="padding:5px 8px;font-size:12px;border-radius:8px;border:1px solid var(--border);background:var(--card);color:var(--text)">
            <option value="auto" ${voice.lang === "auto" ? "selected" : ""}>Auto-Detect</option>
            <option value="en-IN" ${voice.lang === "en-IN" ? "selected" : ""}>English (en-IN)</option>
            <option value="ta-IN" ${voice.lang === "ta-IN" ? "selected" : ""}>Tamil (ta-IN)</option>
            <option value="tanglish" ${voice.lang === "tanglish" ? "selected" : ""}>Tanglish</option>
            <option value="hi-IN" ${voice.lang === "hi-IN" ? "selected" : ""}>Hindi (hi-IN)</option>
          </select>
          <button id="mute-btn" class="icon-btn" title="${voice.muted ? "Unmute TTS" : "Mute TTS"}" style="background:var(--card);color:var(--text);border-color:var(--border);border-radius:8px">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/>${voice.muted ? '<line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>' : '<path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>'}</svg>
          </button>
          ${voice.speaking ? `<button id="stop-speak-btn" class="btn danger" style="padding:5px 10px;font-size:12px;border-radius:8px">Stop Voice</button>` : ""}
          <button id="clear-btn" class="btn" title="New Chat (keeps Redis memory)" style="padding:6px 12px;font-size:12px;border-radius:8px;display:inline-flex;align-items:center;gap:6px">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>New Chat
          </button>
        </div>
      </div>
      ${voice.error ? `<p style="color:var(--danger);margin:0 0 8px 0;font-size:12px">${escapeHtml(voice.error)}</p>` : ""}

      <div class="chat-box" id="chat-box">
        ${state.messages.length === 0 ? `
          <div style="max-width:820px;margin:2px auto;text-align:center">
            <div style="width:40px;height:40px;margin:0 auto 6px;border-radius:12px;background:linear-gradient(135deg,#14234B,#3730A3);color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 14px -4px rgba(20,35,75,0.28)">
              <svg width="22" height="22" viewBox="0 0 40 40" fill="none">
                <circle cx="20" cy="20" r="14" stroke="#93C5FD" stroke-width="1.5" stroke-dasharray="3 3"/>
                <circle cx="20" cy="20" r="7" fill="rgba(37,99,235,0.4)" stroke="#FFFFFF" stroke-width="1.8"/>
                <circle cx="20" cy="20" r="2.5" fill="#FFFFFF"/>
              </svg>
            </div>
            <h3 style="margin:0 0 2px 0;font-size:22px;font-weight:700;color:var(--text)">How can I help you, ${escapeHtml(userName)}?</h3>
            <p style="margin:0 0 2px 0;color:var(--muted);font-size:13px">Think it. Plan it. Let DoDo execute it.</p>
            <div style="font-size:11px;color:var(--muted);margin-bottom:10px">${agentCount} AI Agents • ${toolCount} MCP Tools</div>
            <div class="chat-suggest-grid">
              ${SUGGESTIONS.map((s) => `
                <button type="button" class="chat-suggest-card" data-quick="${escapeHtml(s.prompt)}" style="background:${s.cardBg};border-color:${s.border};border-radius:12px">
                  <div style="display:flex;align-items:center;justify-content:space-between">
                    <span style="width:30px;height:30px;border-radius:8px;background:${s.bg};display:inline-flex;align-items:center;justify-content:center"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="${s.color}" stroke-width="2">${s.icon}</svg></span>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${s.color}" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                  </div>
                  <div>
                    <div class="chat-suggest-title" style="font-weight:600;font-size:13px;color:#0F172A">${escapeHtml(s.title)}</div>
                    <div class="chat-suggest-desc" style="font-size:12px;color:#64748B;margin-top:2px">${escapeHtml(s.desc)}</div>
                  </div>
                </button>`).join("")}
            </div>
          </div>` : state.messages.map((m, idx) => `
          <div class="msg ${m.role}">
            <div class="row" style="justify-content:space-between;margin-bottom:6px">
              <strong style="display:inline-flex;align-items:center;gap:6px;font-size:13px">${m.role === "user" ? "You" : '<span style="width:20px;height:20px;border-radius:6px;background:linear-gradient(135deg,#14234B,#3730A3);display:inline-flex;align-items:center;justify-content:center"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2"><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/></svg></span>DoDo AI'}</strong>
              ${m.role === "assistant" && m.content ? `
                <div class="row" style="gap:4px">
                  <button class="btn secondary" style="padding:2px 8px;font-size:11px;border-radius:6px" data-copy="${idx}" title="Copy">Copy</button>
                  <button class="btn secondary" style="padding:2px 8px;font-size:11px;border-radius:6px" data-speak="${idx}" title="Read Aloud">Speak</button>
                  <button class="btn secondary" style="padding:2px 8px;font-size:11px;border-radius:6px" data-regen="${idx}" title="Regenerate">Retry</button>
                </div>` : ""}
            </div>
            <div style="line-height:1.5">${m.role === "assistant" ? renderMarkdown(m.content) : escapeHtml(m.content)}</div>
            ${(m.files || []).map((f) => `
              <div style="margin-top:8px;padding:8px 10px;background:var(--panel-alt);border-radius:8px;font-size:12px">
                <div><strong>${escapeHtml(f.filename)}</strong> (${f.size_bytes} B) <span class="badge ok">Verified</span></div>
                <div class="row" style="margin-top:6px">
                  <button class="btn secondary" style="padding:3px 8px;font-size:11px" data-chat-view="${escapeHtml(f.filename)}">View File</button>
                  <a class="btn" style="padding:3px 8px;font-size:11px;text-decoration:none" href="/files/${encodeURIComponent(f.filename)}" download>Download File</a>
                </div>
              </div>`).join("")}
            ${m.meta ? `<details style="margin-top:8px;font-size:12px;color:var(--muted)"><summary>Execution details</summary><div>${escapeHtml(m.meta)}</div></details>` : ""}
          </div>`).join("")}
      </div>

      <form id="chat-form" class="chat-composer">
        <textarea id="chat-input" rows="1" style="width:100%;resize:none;border:none;outline:none;background:transparent;padding:2px 0;font-family:inherit;font-size:14px;line-height:1.4;max-height:140px;color:var(--text)" placeholder="Message DoDo AI (Enter to send, Shift+Enter for new line)...">${escapeHtml(state.draftInput || "")}</textarea>
        <div class="row" style="justify-content:space-between;align-items:center">
          <span style="font-size:11px;color:var(--muted);font-weight:500">Model: ${escapeHtml(activeModel)}</span>
          <div class="row" style="gap:6px">
            <button id="mic-btn" type="button" class="icon-btn" title="${voice.listening ? "Stop Listening" : "Voice Input"}" style="background:${voice.listening ? "var(--danger)" : "var(--panel-alt)"};color:${voice.listening ? "#fff" : "var(--text)"};border-color:var(--border);border-radius:8px">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
            </button>
            ${state.loadingChat ? `<button id="stop-btn" type="button" class="btn danger" style="padding:6px 12px;font-size:12px;border-radius:8px">Stop</button>` : `
            <button class="btn" type="submit" title="Send" style="padding:6px 12px;border-radius:8px">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>`}
          </div>
        </div>
      </form>
    </div>`;

  const box = document.getElementById("chat-box");
  if (box) box.scrollTop = box.scrollHeight;

  main.querySelectorAll("[data-quick]").forEach((btn) => {
    btn.onclick = () => {
      state.draftInput = btn.dataset.quick;
      const inp = document.getElementById("chat-input");
      if (inp) {
        inp.value = btn.dataset.quick;
        inp.focus();
      }
    };
  });

  main.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.onclick = () => {
      const m = state.messages[Number(btn.dataset.copy)];
      if (m && navigator.clipboard) {
        navigator.clipboard.writeText(m.content);
        btn.textContent = "Copied";
        setTimeout(() => { btn.textContent = "Copy"; }, 1200);
      }
    };
  });

  main.querySelectorAll("[data-speak]").forEach((btn) => {
    btn.onclick = () => {
      const m = state.messages[Number(btn.dataset.speak)];
      if (m) voice.speak(m.content, render);
    };
  });

  main.querySelectorAll("[data-regen]").forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.regen);
      const prevUser = state.messages[idx - 1];
      if (prevUser && prevUser.role === "user") {
        state.draftInput = prevUser.content;
        const inp = document.getElementById("chat-input");
        if (inp) inp.value = prevUser.content;
        document.getElementById("chat-form").requestSubmit();
      }
    };
  });

  main.querySelectorAll("[data-chat-view]").forEach((btn) => {
    btn.onclick = async () => {
      try {
        const res = await fetch(`/files/${encodeURIComponent(btn.dataset.chatView)}/view`);
        if (!res.ok) throw new Error(await res.text());
        const data = await res.json();
        alert(`${data.filename} (${data.size_bytes} bytes)\n\n${data.content}`);
      } catch (err) {
        alert(`Failed to view file: ${err.message}`);
      }
    };
  });

  const stopBtn = document.getElementById("stop-btn");
  if (stopBtn) {
    stopBtn.onclick = () => {
      if (activeReader) {
        try { activeReader.cancel(); } catch {}
        activeReader = null;
      }
      if (activeController) {
        activeController.abort();
        activeController = null;
      }
      state.loadingChat = false;
      state.chatStatus = "Stopped by user";
      if (timerInterval) clearInterval(timerInterval);
      render();
    };
  }

  document.getElementById("voice-lang").onchange = (e) => {
    voice.lang = e.target.value;
    render();
  };
  const stopSpeakBtn = document.getElementById("stop-speak-btn");
  if (stopSpeakBtn) {
    stopSpeakBtn.onclick = () => voice.stopSpeaking(render);
  }
  document.getElementById("mic-btn").onclick = () => {
    voice.toggleListening(
      (text) => {
        lastInputWasVoice = true;
        state.draftInput = text;
        const inp = document.getElementById("chat-input");
        if (inp) {
          inp.value = text;
          inp.focus();
        }
      },
      render
    );
  };
  document.getElementById("mute-btn").onclick = () => {
    voice.muted = !voice.muted;
    render();
  };
  document.getElementById("clear-btn").onclick = () => {
    state.messages = [];
    state.chatStatus = "";
    render();
  };

  const inpEl = document.getElementById("chat-input");
  inpEl.oninput = (e) => {
    state.draftInput = e.target.value;
  };
  inpEl.onkeydown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      document.getElementById("chat-form").requestSubmit();
    }
  };

  document.getElementById("chat-form").onsubmit = async (e) => {
    e.preventDefault();
    const msg = inpEl.value.trim();
    if (!msg || state.loadingChat) return;
    state.draftInput = "";

    state.messages.push({ role: "user", content: msg });
    const assistantMsg = { role: "assistant", content: "", meta: "" };
    state.messages.push(assistantMsg);
    state.loadingChat = true;
    const startMs = Date.now();
    state.chatStatus = "Processing (0.0s)...";
    render();

    timerInterval = setInterval(() => {
      const el = document.getElementById("chat-status");
      if (el) el.textContent = `Processing (${((Date.now() - startMs) / 1000).toFixed(1)}s)...`;
    }, 200);

    activeController = new AbortController();
    try {
      const res = await fetch("/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msg, language: voice.lang }),
        signal: activeController.signal,
      });
      const reader = res.body.getReader();
      activeReader = reader;
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop();
        for (const line of lines) {
          if (!line.trim()) continue;
          const evt = JSON.parse(line);
          if (evt.type === "status") {
            state.chatStatus = evt.message;
          } else if (evt.type === "token") {
            assistantMsg.content += evt.content;
            const msgs = document.querySelectorAll("#chat-box .msg.assistant");
            const lastMsg = msgs[msgs.length - 1];
            if (lastMsg) {
              const bodyDiv = lastMsg.querySelector("div:nth-child(2)");
              if (bodyDiv) bodyDiv.innerHTML = renderMarkdown(assistantMsg.content);
              const boxEl = document.getElementById("chat-box");
              if (boxEl && (boxEl.scrollHeight - boxEl.scrollTop - boxEl.clientHeight < 80)) {
                boxEl.scrollTop = boxEl.scrollHeight;
              }
            } else {
              render();
            }
          } else if (evt.type === "done") {
            assistantMsg.files = evt.generated_files || [];
            assistantMsg.meta = `Status: ${evt.status} • Routing: ${evt.routing_mode || "local_only"} • Time: ${evt.elapsed_s}s • Models: ${JSON.stringify(evt.models_used || {})}`;
            state.chatStatus = `Completed in ${evt.elapsed_s}s`;
            if (lastInputWasVoice || !voice.muted) {
              voice.speak(assistantMsg.content, render);
            }
            lastInputWasVoice = false;
          } else if (evt.type === "error") {
            assistantMsg.content = `Error: ${evt.error}`;
          }
        }
      }
    } catch (err) {
      if (err.name !== "AbortError") {
        assistantMsg.content = `Error: ${err.message}`;
      }
    } finally {
      if (timerInterval) clearInterval(timerInterval);
      state.loadingChat = false;
      activeController = null;
      refreshAll();
    }
  };
}
