import { escapeHtml } from "./api.js";

export function renderAgents(main, state) {
  main.innerHTML = `
    <h2>Specialized Agents</h2>
    <div class="grid-cards">
      ${state.agents.map((a) => `
        <div class="card">
          <h3>${escapeHtml(a.name)}</h3>
          <p style="font-size:13px">${escapeHtml(a.responsibility)}</p>
          <span class="badge ok">${escapeHtml(a.status)}</span>
        </div>`).join("")}
    </div>`;
}
