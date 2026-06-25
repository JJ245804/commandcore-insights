const STORAGE_KEY = "commandcore_insights_v1";

const state = {
  profile: {},
  prospects: []
};

const statusesClosed = ["Won", "Lost"];

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      state.profile = parsed.profile || {};
      state.prospects = parsed.prospects || [];
    } catch (error) {
      alert("Saved data could not be loaded.");
    }
  }
}

function formatCurrency(value) {
  const number = Number(value || 0);
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0
  }).format(number);
}

function daysBetween(dateString, today = new Date()) {
  if (!dateString) return null;
  const date = new Date(dateString + "T00:00:00");
  const diff = today.setHours(0, 0, 0, 0) - date.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

function isOverdue(prospect) {
  if (!prospect.nextFollowUp || statusesClosed.includes(prospect.status)) return false;
  return daysBetween(prospect.nextFollowUp) > 0;
}

function isCold(prospect) {
  if (!prospect.lastContacted || statusesClosed.includes(prospect.status)) return false;
  return daysBetween(prospect.lastContacted) >= 14;
}

function isHighValue(prospect) {
  return Number(prospect.estimatedValue || 0) >= 5000;
}

function isRevenueRisk(prospect) {
  return isHighValue(prospect) && (isOverdue(prospect) || isCold(prospect)) && !statusesClosed.includes(prospect.status);
}

function getFlags(prospect) {
  const flags = [];
  if (isOverdue(prospect)) flags.push({ label: "Overdue", type: "danger" });
  if (isCold(prospect)) flags.push({ label: "Cold", type: "warning" });
  if (isHighValue(prospect)) flags.push({ label: "High value", type: "good" });
  if (isRevenueRisk(prospect)) flags.push({ label: "Revenue risk", type: "danger" });
  return flags;
}

function getPriorityProspects() {
  return [...state.prospects]
    .filter(p => !statusesClosed.includes(p.status))
    .map(p => {
      let score = 0;
      if (isRevenueRisk(p)) score += 5;
      if (isOverdue(p)) score += 3;
      if (isCold(p)) score += 2;
      if (isHighValue(p)) score += 2;
      score += Math.min(Number(p.estimatedValue || 0) / 5000, 4);
      return { ...p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
}

function renderProfile() {
  document.getElementById("agencyName").value = state.profile.agencyName || "";
  document.getElementById("agencyNiche").value = state.profile.agencyNiche || "";
  document.getElementById("targetClient").value = state.profile.targetClient || "";
  document.getElementById("averageFee").value = state.profile.averageFee || "";
  document.getElementById("monthlyTarget").value = state.profile.monthlyTarget || "";
  document.getElementById("mainProblem").value = state.profile.mainProblem || "";
}

function renderDashboard() {
  const totalProspects = state.prospects.length;
  const overdue = state.prospects.filter(isOverdue);
  const cold = state.prospects.filter(isCold);
  const pipelineValue = state.prospects
    .filter(p => p.status !== "Lost")
    .reduce((sum, p) => sum + Number(p.estimatedValue || 0), 0);
  const riskValue = state.prospects
    .filter(isRevenueRisk)
    .reduce((sum, p) => sum + Number(p.estimatedValue || 0), 0);
  const wonValue = state.prospects
    .filter(p => p.status === "Won")
    .reduce((sum, p) => sum + Number(p.estimatedValue || 0), 0);

  document.getElementById("totalProspects").textContent = totalProspects;
  document.getElementById("overdueCount").textContent = overdue.length;
  document.getElementById("coldCount").textContent = cold.length;
  document.getElementById("pipelineValue").textContent = formatCurrency(pipelineValue);
  document.getElementById("revenueAtRisk").textContent = formatCurrency(riskValue);
  document.getElementById("wonValue").textContent = formatCurrency(wonValue);

  const actions = document.getElementById("priorityActions");
  actions.innerHTML = "";

  const priorities = getPriorityProspects();
  if (priorities.length === 0) {
    actions.innerHTML = "<li>No urgent revenue leaks found. Add more prospects or update pipeline data.</li>";
    return;
  }

  priorities.forEach(p => {
    const li = document.createElement("li");
    li.textContent = `${p.companyName}: ${p.status} · ${formatCurrency(p.estimatedValue)} · ${getFlags(p).map(f => f.label).join(", ") || "Review"}`;
    actions.appendChild(li);
  });
}

function renderProspects() {
  const tbody = document.getElementById("prospectTable");
  tbody.innerHTML = "";

  if (state.prospects.length === 0) {
    const row = document.createElement("tr");
    row.innerHTML = `<td colspan="7">No prospects yet. Add one above.</td>`;
    tbody.appendChild(row);
    return;
  }

  state.prospects.forEach(prospect => {
    const row = document.createElement("tr");
    const flags = getFlags(prospect)
      .map(flag => `<span class="badge ${flag.type}">${flag.label}</span>`)
      .join("");

    row.innerHTML = `
      <td><strong>${escapeHtml(prospect.companyName)}</strong><br><small>${escapeHtml(prospect.industry || "")}</small></td>
      <td>${escapeHtml(prospect.status)}</td>
      <td>${formatCurrency(prospect.estimatedValue)}</td>
      <td>${prospect.lastContacted || "-"}</td>
      <td>${prospect.nextFollowUp || "-"}</td>
      <td>${flags || "<span class='badge'>No flags</span>"}</td>
      <td>
        <div class="row-actions">
          <button onclick="editProspect('${prospect.id}')">Edit</button>
          <button class="secondary" onclick="deleteProspect('${prospect.id}')">Delete</button>
        </div>
      </td>
    `;

    tbody.appendChild(row);
  });
}

function renderInsights() {
  const container = document.getElementById("insightsList");
  const overdue = state.prospects.filter(isOverdue);
  const cold = state.prospects.filter(isCold);
  const risk = state.prospects.filter(isRevenueRisk);
  const priorities = getPriorityProspects();
  const riskValue = risk.reduce((sum, p) => sum + Number(p.estimatedValue || 0), 0);

  const statusCounts = {};
  state.prospects.forEach(p => {
    statusCounts[p.status] = (statusCounts[p.status] || 0) + 1;
  });

  const weakestStage = Object.entries(statusCounts)
    .filter(([status]) => !statusesClosed.includes(status))
    .sort((a, b) => b[1] - a[1])[0];

  const insights = [
    {
      title: "Revenue at Risk",
      body: `${risk.length} high-value opportunities are at risk, worth approximately ${formatCurrency(riskValue)}.`
    },
    {
      title: "Overdue Follow-Ups",
      body: `${overdue.length} prospects need follow-up now. Missed follow-ups are the fastest visible revenue leak.`
    },
    {
      title: "Cold Opportunities",
      body: `${cold.length} opportunities have not been contacted for 14+ days. These should be revived or removed.`
    },
    {
      title: "Weakest Pipeline Stage",
      body: weakestStage ? `Most open prospects are currently in "${weakestStage[0]}" (${weakestStage[1]} prospects). Review this stage first.` : "No active pipeline stage found yet."
    },
    {
      title: "Top Priority Prospect",
      body: priorities[0] ? `${priorities[0].companyName} is the highest-priority prospect right now, with estimated value ${formatCurrency(priorities[0].estimatedValue)}.` : "No priority prospect found yet."
    }
  ];

  container.innerHTML = insights.map(insight => `
    <div class="insight">
      <h3>${insight.title}</h3>
      <p>${insight.body}</p>
    </div>
  `).join("");
}

function renderAll() {
  renderProfile();
  renderDashboard();
  renderProspects();
  renderInsights();
}

function handleProfileSubmit(event) {
  event.preventDefault();
  state.profile = {
    agencyName: document.getElementById("agencyName").value.trim(),
    agencyNiche: document.getElementById("agencyNiche").value.trim(),
    targetClient: document.getElementById("targetClient").value.trim(),
    averageFee: document.getElementById("averageFee").value,
    monthlyTarget: document.getElementById("monthlyTarget").value,
    mainProblem: document.getElementById("mainProblem").value.trim()
  };
  saveState();
  renderAll();
  alert("Business profile saved.");
}

function handleProspectSubmit(event) {
  event.preventDefault();

  const editingId = document.getElementById("editingId").value;
  const prospect = {
    id: editingId || crypto.randomUUID(),
    companyName: document.getElementById("companyName").value.trim(),
    industry: document.getElementById("industry").value.trim(),
    contactPerson: document.getElementById("contactPerson").value.trim(),
    estimatedValue: document.getElementById("estimatedValue").value || 0,
    status: document.getElementById("status").value,
    lastContacted: document.getElementById("lastContacted").value,
    nextFollowUp: document.getElementById("nextFollowUp").value,
    notes: document.getElementById("notes").value.trim(),
    createdAt: new Date().toISOString()
  };

  if (!prospect.companyName) {
    alert("Company name is required.");
    return;
  }

  if (editingId) {
    const index = state.prospects.findIndex(p => p.id === editingId);
    if (index !== -1) state.prospects[index] = prospect;
  } else {
    state.prospects.push(prospect);
  }

  saveState();
  clearProspectForm();
  renderAll();
}

function clearProspectForm() {
  document.getElementById("editingId").value = "";
  document.getElementById("companyName").value = "";
  document.getElementById("industry").value = "";
  document.getElementById("contactPerson").value = "";
  document.getElementById("estimatedValue").value = "";
  document.getElementById("status").value = "Not contacted";
  document.getElementById("lastContacted").value = "";
  document.getElementById("nextFollowUp").value = "";
  document.getElementById("notes").value = "";
  document.getElementById("saveProspectBtn").textContent = "Add Prospect";
}

function editProspect(id) {
  const prospect = state.prospects.find(p => p.id === id);
  if (!prospect) return;

  document.getElementById("editingId").value = prospect.id;
  document.getElementById("companyName").value = prospect.companyName;
  document.getElementById("industry").value = prospect.industry;
  document.getElementById("contactPerson").value = prospect.contactPerson;
  document.getElementById("estimatedValue").value = prospect.estimatedValue;
  document.getElementById("status").value = prospect.status;
  document.getElementById("lastContacted").value = prospect.lastContacted;
  document.getElementById("nextFollowUp").value = prospect.nextFollowUp;
  document.getElementById("notes").value = prospect.notes;
  document.getElementById("saveProspectBtn").textContent = "Save Changes";

  showSection("prospects");
}

function deleteProspect(id) {
  if (!confirm("Delete this prospect?")) return;
  state.prospects = state.prospects.filter(p => p.id !== id);
  saveState();
  renderAll();
}

function generateWeeklyReport() {
  const agency = state.profile.agencyName || "the agency";
  const overdue = state.prospects.filter(isOverdue);
  const cold = state.prospects.filter(isCold);
  const risk = state.prospects.filter(isRevenueRisk);
  const priorities = getPriorityProspects();
  const riskValue = risk.reduce((sum, p) => sum + Number(p.estimatedValue || 0), 0);

  const lines = [];
  lines.push(`COMMANDCORE INSIGHTS — WEEKLY ACTION REPORT`);
  lines.push(`Agency: ${agency}`);
  lines.push(`Date: ${new Date().toLocaleDateString("en-GB")}`);
  lines.push("");
  lines.push(`1. MAIN REVENUE ISSUE`);
  lines.push(risk.length > 0
    ? `The main issue is revenue leakage from overdue or cold high-value opportunities. ${risk.length} opportunities are at risk, worth approximately ${formatCurrency(riskValue)}.`
    : `No major high-value revenue leak was detected from the current data.`);
  lines.push("");
  lines.push(`2. PIPELINE SUMMARY`);
  lines.push(`Total prospects: ${state.prospects.length}`);
  lines.push(`Overdue follow-ups: ${overdue.length}`);
  lines.push(`Cold opportunities: ${cold.length}`);
  lines.push(`Revenue at risk: ${formatCurrency(riskValue)}`);
  lines.push("");
  lines.push(`3. TOP PRIORITY PROSPECTS`);
  if (priorities.length === 0) {
    lines.push(`No high-priority prospects found. Add more data or update prospect statuses.`);
  } else {
    priorities.forEach((p, index) => {
      lines.push(`${index + 1}. ${p.companyName} — ${p.status} — ${formatCurrency(p.estimatedValue)} — ${getFlags(p).map(f => f.label).join(", ") || "Review"}`);
    });
  }
  lines.push("");
  lines.push(`4. NEXT 7-DAY ACTION PLAN`);
  if (priorities.length === 0) {
    lines.push(`1. Add or update at least 20 target employer prospects.`);
    lines.push(`2. Set next follow-up dates for every active prospect.`);
    lines.push(`3. Identify the highest-value target client segment.`);
  } else {
    priorities.forEach((p, index) => {
      lines.push(`${index + 1}. Follow up with ${p.companyName} and move the opportunity to the next clear stage.`);
    });
  }
  lines.push("");
  lines.push(`5. OWNER NOTE`);
  lines.push(`The fastest improvement is to remove uncertainty from the pipeline: every active prospect should have a clear next action and follow-up date.`);

  document.getElementById("weeklyReport").value = lines.join("\n");
}

function generateAiPrompt() {
  const promptData = {
    businessProfile: state.profile,
    prospects: state.prospects.map(p => ({
      companyName: p.companyName,
      industry: p.industry,
      contactPerson: p.contactPerson,
      estimatedValue: p.estimatedValue,
      status: p.status,
      lastContacted: p.lastContacted,
      nextFollowUp: p.nextFollowUp,
      notes: p.notes,
      flags: getFlags(p).map(f => f.label)
    }))
  };

  const prompt = `You are a revenue intelligence assistant for a specialist recruitment agency.

Analyse the business profile and sales pipeline data below.

Your task:
1. Identify missed revenue opportunities.
2. Find overdue follow-ups.
3. Identify weak pipeline stages.
4. Rank the highest-value opportunities.
5. Give a simple 7-day action plan for the agency owner.
6. Suggest what should be improved in the pipeline process.

Data:
${JSON.stringify(promptData, null, 2)}

Answer in this format:
- Executive summary
- Biggest revenue leak
- Top 5 priority prospects
- Overdue follow-ups
- Weakest pipeline area
- 7-day action plan
- Suggested process improvements`;

  document.getElementById("aiPrompt").value = prompt;
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "commandcore-insights-backup.json";
  link.click();
  URL.revokeObjectURL(url);
}

function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const imported = JSON.parse(e.target.result);
      state.profile = imported.profile || {};
      state.prospects = imported.prospects || [];
      saveState();
      renderAll();
      alert("Backup imported.");
    } catch (error) {
      alert("Invalid backup file.");
    }
  };
  reader.readAsText(file);
}

function showSection(id) {
  document.querySelectorAll(".page").forEach(page => page.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(btn => btn.classList.remove("active"));

  document.getElementById(id).classList.add("active");
  const button = document.querySelector(`[data-section="${id}"]`);
  if (button) button.classList.add("active");
}

function escapeHtml(text) {
  return String(text || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

document.addEventListener("DOMContentLoaded", () => {
  loadState();
  renderAll();

  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => showSection(btn.dataset.section));
  });

  document.getElementById("profileForm").addEventListener("submit", handleProfileSubmit);
  document.getElementById("prospectForm").addEventListener("submit", handleProspectSubmit);
  document.getElementById("clearFormBtn").addEventListener("click", clearProspectForm);
  document.getElementById("generateReportBtn").addEventListener("click", generateWeeklyReport);
  document.getElementById("generatePromptBtn").addEventListener("click", generateAiPrompt);
  document.getElementById("exportBtn").addEventListener("click", exportBackup);
  document.getElementById("importFile").addEventListener("change", importBackup);
});
