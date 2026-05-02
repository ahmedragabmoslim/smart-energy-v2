import { REFRESH_MS, SHIFTS } from "./config.js";
import { listen } from "./firebase.js";
import { renderShiftBadge, getCurrentShift, startLiveClock } from "./shifts.js";
import { renderLineChart, renderDonut, renderSparkline } from "./charts.js";
import { exportToCsv } from "./export.js";
import { renderMachines, saveMachine } from "./machines.js";
import { renderAlertsTable, resolveAlertById } from "./alerts.js";
import { renderAiCards, renderAnomalyTimeline } from "./ai.js";

const state = { machines: {}, technicians: {}, readings: {}, alerts: {} };

const pageTitle = document.getElementById("pageTitle");
const nav = document.getElementById("sidebarNav");
const pages = document.querySelectorAll(".page");
const shiftFilter = document.getElementById("machineShiftFilter");
const machinesGrid = document.getElementById("machinesGrid");
const sensorsGrid = document.getElementById("sensorsGrid");
const readingsTableBody = document.querySelector("#readingsTable tbody");
const alertsTableBody = document.querySelector("#alertsTable tbody");
const aiCards = document.getElementById("aiCards");
const anomalyTimeline = document.getElementById("anomalyTimeline");
const recentAlertsList = document.getElementById("recentAlertsList");
const sensorStatusList = document.getElementById("sensorStatusList");
const kpiCards = document.getElementById("kpiCards");
const reportSummary = document.getElementById("reportsSummary");
const shiftComparison = document.getElementById("shiftComparison");
const machineModal = document.getElementById("machineModal");

function setupBaseUi() {
  const user = localStorage.getItem("smartenergy_user") || "Operator";
  document.getElementById("currentUser").textContent = `User: ${user}`;
  document.getElementById("logoutBtn").addEventListener("click", () => {
    localStorage.removeItem("smartenergy_user");
    window.location.href = "./index.html";
  });

  const currentShift = getCurrentShift();
  renderShiftBadge(document.getElementById("topShiftBadge"), currentShift);
  renderShiftBadge(document.getElementById("sidebarShiftBadge"), currentShift);
  startLiveClock([document.getElementById("topClock"), document.getElementById("sidebarClock")]);
}

function setupNavigation() {
  nav.addEventListener("click", (event) => {
    const btn = event.target.closest(".nav-link");
    if (!btn) return;
    const page = btn.dataset.page;
    document.querySelectorAll(".nav-link").forEach((n) => n.classList.remove("active"));
    btn.classList.add("active");
    pages.forEach((section) => section.classList.remove("active"));
    document.getElementById(`page-${page}`).classList.add("active");
    pageTitle.textContent = btn.textContent;
  });
}

function updateKpis() {
  const readings = Object.values(state.readings).map((r) => r.latest).filter(Boolean);
  const totalPower = readings.reduce((sum, r) => sum + (r.power_w || 0), 0);
  const avgTemp = readings.length ? readings.reduce((sum, r) => sum + (r.temperature_c || 0), 0) / readings.length : 0;
  const anomalies = readings.filter((r) => r.is_anomaly).length;
  const activeMachines = Object.values(state.machines).filter((m) => m.status === "running").length;
  const aiAccuracy = readings.length ? (((readings.length - anomalies) / readings.length) * 100).toFixed(1) : "0.0";

  const data = [
    { label: "Total Power", value: `${totalPower.toFixed(1)} W` },
    { label: "Active Machines", value: activeMachines },
    { label: "Anomalies Today", value: anomalies },
    { label: "Avg Temperature", value: `${avgTemp.toFixed(1)} °C` },
    { label: "AI Accuracy", value: `${aiAccuracy}%` }
  ];
  kpiCards.innerHTML = data.map((kpi) => `<article class="kpi-card"><div class="muted-text">${kpi.label}</div><div class="kpi-value">${kpi.value}</div></article>`).join("");
}

function populateShiftSelects() {
  const options = [`<option value="all">All Shifts</option>`, ...Object.keys(SHIFTS).map((k) => `<option value="${k}">${SHIFTS[k].name}</option>`)];
  ["machineShiftFilter", "readingsShiftFilter", "alertsShiftFilter", "machineShift"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = options.join("");
  });
}

function bindListeners() {
  listen("machines", (data) => {
    state.machines = data || {};
    refreshViews();
  });
  listen("technicians", (data) => {
    state.technicians = data || {};
    refreshViews();
  });
  listen("readings", (data) => {
    state.readings = data || {};
    refreshViews();
  });
  listen("alerts", (data) => {
    state.alerts = data || {};
    refreshViews();
  });
}

function refreshOverview() {
  const readingEntries = Object.entries(state.readings || {}).map(([id, node]) => ({ id, latest: node.latest || {} }));
  const labels = readingEntries.map((e) => state.machines[e.id]?.name || e.id);
  const powers = readingEntries.map((e) => e.latest.power_w || 0);
  renderLineChart("livePowerChart", labels, powers, "Live Power (W)");

  const normalCount = readingEntries.filter((r) => !r.latest.is_anomaly).length;
  const anomalyCount = readingEntries.filter((r) => r.latest.is_anomaly).length;
  renderDonut("anomalyDonutChart", ["Normal", "Anomaly"], [normalCount, anomalyCount]);

  recentAlertsList.innerHTML = Object.entries(state.alerts || {})
    .sort((a, b) => (b[1].timestamp || 0) - (a[1].timestamp || 0))
    .slice(0, 5)
    .map(([, alert]) => `<li class="list-item"><span>${alert.message}</span><span>${alert.level}</span></li>`)
    .join("") || "<li class='list-item'>No alerts</li>";

  sensorStatusList.innerHTML = readingEntries
    .map((entry) => {
      const ok = !entry.latest.is_anomaly;
      const machineName = state.machines[entry.id]?.name || entry.id;
      return `<li class="list-item"><span><span class="dot ${ok ? "dot-green" : "dot-red"}"></span>${machineName}</span><span>${ok ? "healthy" : "anomaly"}</span></li>`;
    })
    .join("");
}

function refreshMachines() {
  renderMachines(machinesGrid, state.machines, state.technicians, shiftFilter.value || "all");
}

function refreshSensors() {
  const entries = Object.entries(state.machines || {});
  sensorsGrid.innerHTML = entries
    .map(([id, machine]) => {
      const latest = state.readings?.[id]?.latest || {};
      return `
      <article class="machine-card">
        <h3>${machine.name}</h3>
        <p>Power: ${latest.power_w || 0} W</p>
        <p>Current: ${latest.current_a || 0} A</p>
        <p>Temp: ${latest.temperature_c || 0} C</p>
        <p>Humidity: ${latest.humidity_pct || 0}%</p>
        <canvas id="spark-${id}"></canvas>
      </article>`;
    })
    .join("");

  entries.forEach(([id]) => {
    const history = Object.values(state.readings?.[id]?.history || {})
      .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
      .slice(-10)
      .map((x) => x.power_w || 0);
    renderSparkline(`spark-${id}`, history.length ? history : [0]);
  });
}

function refreshReadings() {
  const machineFilter = document.getElementById("readingsMachineFilter").value;
  const shiftFilterValue = document.getElementById("readingsShiftFilter").value;
  const statusFilter = document.getElementById("readingsStatusFilter").value;
  const startDate = document.getElementById("readingsStartDate").value;
  const endDate = document.getElementById("readingsEndDate").value;

  const rows = Object.entries(state.readings || {}).map(([machineId, node]) => {
    const machine = state.machines[machineId] || {};
    const latest = node.latest || {};
    return {
      machineId,
      timestamp: latest.timestamp || 0,
      Machine: machine.name || machineId,
      Type: machine.type || "-",
      Power: latest.power_w || 0,
      Current: latest.current_a || 0,
      Temp: latest.temperature_c || 0,
      Humidity: latest.humidity_pct || 0,
      Shift: latest.shift || machine.shift || "-",
      Technician: state.technicians[machine.technician_id]?.name || machine.technician_id || "-",
      Status: latest.is_anomaly ? "anomaly" : "normal",
      Time: new Date(latest.timestamp || Date.now()).toLocaleString()
    };
  }).filter((row) => {
    if (machineFilter !== "all" && row.machineId !== machineFilter) return false;
    if (shiftFilterValue !== "all" && row.Shift !== shiftFilterValue) return false;
    if (statusFilter !== "all" && row.Status !== statusFilter) return false;
    if (startDate && row.timestamp < new Date(startDate).getTime()) return false;
    if (endDate && row.timestamp > new Date(endDate).getTime() + 86400000) return false;
    return true;
  });

  readingsTableBody.innerHTML = rows
    .map((row) => `<tr>${[row.Machine, row.Type, row.Power, row.Current, row.Temp, row.Humidity, row.Shift, row.Technician, row.Status, row.Time].map((val) => `<td>${val}</td>`).join("")}</tr>`)
    .join("");

  const labels = rows.map((r) => r.Machine);
  renderLineChart("powerChart", labels, rows.map((r) => Number(r.Power)), "Power (W)");
  renderLineChart("currentChart", labels, rows.map((r) => Number(r.Current)), "Current (A)", "#34d399");
  renderLineChart("tempChart", labels, rows.map((r) => Number(r.Temp)), "Temperature (C)", "#fbbf24");
  renderLineChart("humidityChart", labels, rows.map((r) => Number(r.Humidity)), "Humidity (%)", "#818cf8");
}

function refreshAlerts() {
  const filters = {
    level: document.getElementById("alertsLevelFilter").value,
    status: document.getElementById("alertsStatusFilter").value,
    machine: document.getElementById("alertsMachineFilter").value,
    shift: document.getElementById("alertsShiftFilter").value
  };
  renderAlertsTable(alertsTableBody, state.alerts, state.machines, state.technicians, filters);
  document.getElementById("alertCountBadge").textContent = Object.values(state.alerts || {}).filter((a) => a.status !== "resolved").length;
}

function refreshAi() {
  renderAiCards(aiCards, state.machines, state.readings);
  renderAnomalyTimeline(anomalyTimeline, state.readings, state.machines);
}

function refreshReports() {
  const readings = Object.values(state.readings || {}).map((x) => x.latest).filter(Boolean);
  const totalEnergyKwh = readings.reduce((sum, r) => sum + (r.power_w || 0) / 1000, 0).toFixed(2);
  const anomalies = readings.filter((r) => r.is_anomaly).length;
  const summary = [
    { label: "Readings", value: readings.length },
    { label: "Energy (kWh)", value: totalEnergyKwh },
    { label: "Anomalies", value: anomalies },
    { label: "Alerts", value: Object.keys(state.alerts || {}).length }
  ];
  reportSummary.innerHTML = summary.map((item) => `<article class="kpi-card"><div class="muted-text">${item.label}</div><div class="kpi-value">${item.value}</div></article>`).join("");

  const shiftStats = Object.keys(SHIFTS)
    .map((shift) => {
      const shiftReadings = readings.filter((r) => r.shift === shift);
      const avgPower = shiftReadings.length ? (shiftReadings.reduce((sum, r) => sum + (r.power_w || 0), 0) / shiftReadings.length).toFixed(1) : "0.0";
      return `<div class="list-item"><span>${SHIFTS[shift].name}</span><span>Avg Power ${avgPower} W</span></div>`;
    })
    .join("");
  shiftComparison.innerHTML = shiftStats;
}

function refreshViews() {
  setupFilters();
  updateKpis();
  refreshOverview();
  refreshMachines();
  refreshSensors();
  refreshReadings();
  refreshAlerts();
  refreshAi();
  refreshReports();
}

function setupFilters() {
  const machineOptions = ["<option value='all'>All Machines</option>"]
    .concat(Object.entries(state.machines).map(([id, m]) => `<option value="${id}">${m.name || id}</option>`))
    .join("");
  ["readingsMachineFilter", "alertsMachineFilter"].forEach((id) => {
    const node = document.getElementById(id);
    node.innerHTML = machineOptions;
  });

  document.getElementById("alertsLevelFilter").innerHTML = "<option value='all'>All Levels</option><option value='info'>Info</option><option value='warning'>Warning</option><option value='critical'>Critical</option>";
  document.getElementById("alertsStatusFilter").innerHTML = "<option value='all'>All Status</option><option value='unresolved'>Unresolved</option><option value='resolved'>Resolved</option>";
}

function setupActions() {
  shiftFilter.addEventListener("change", refreshMachines);
  document.getElementById("applyReadingsFilter").addEventListener("click", refreshReadings);
  ["alertsLevelFilter", "alertsStatusFilter", "alertsMachineFilter", "alertsShiftFilter"].forEach((id) => {
    document.getElementById(id).addEventListener("change", refreshAlerts);
  });
  document.getElementById("exportReadingsCsv").addEventListener("click", () => {
    const rows = Array.from(readingsTableBody.querySelectorAll("tr")).map((tr) => {
      const cols = tr.querySelectorAll("td");
      return {
        Machine: cols[0]?.textContent || "",
        Type: cols[1]?.textContent || "",
        Power: cols[2]?.textContent || "",
        Current: cols[3]?.textContent || "",
        Temp: cols[4]?.textContent || "",
        Humidity: cols[5]?.textContent || "",
        Shift: cols[6]?.textContent || "",
        Technician: cols[7]?.textContent || "",
        Status: cols[8]?.textContent || "",
        Time: cols[9]?.textContent || ""
      };
    });
    exportToCsv(`readings-${Date.now()}.csv`, rows);
  });
  document.getElementById("exportReportsCsv").addEventListener("click", () => {
    const rows = Object.entries(state.readings).map(([machineId, node]) => ({
      machineId,
      power_w: node.latest?.power_w || 0,
      current_a: node.latest?.current_a || 0,
      temperature_c: node.latest?.temperature_c || 0,
      humidity_pct: node.latest?.humidity_pct || 0,
      shift: node.latest?.shift || "-"
    }));
    exportToCsv(`report-${Date.now()}.csv`, rows);
  });

  alertsTableBody.addEventListener("click", async (event) => {
    const btn = event.target.closest(".resolve-alert-btn");
    if (!btn) return;
    await resolveAlertById(btn.dataset.alertId);
  });

  document.getElementById("addMachineBtn").addEventListener("click", () => {
    machineModal.classList.remove("hidden");
    document.getElementById("machineForm").reset();
    document.getElementById("machineId").value = "";
    document.getElementById("machineModalTitle").textContent = "Add Machine";
  });
  document.getElementById("closeMachineModal").addEventListener("click", () => machineModal.classList.add("hidden"));

  document.getElementById("machineForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = {
      machineId: document.getElementById("machineId").value,
      name: document.getElementById("machineName").value.trim(),
      type: document.getElementById("machineType").value.trim(),
      location: document.getElementById("machineLocation").value.trim(),
      shift: document.getElementById("machineShift").value,
      technician_id: document.getElementById("machineTechnician").value.trim(),
      max_power: document.getElementById("machineMaxPower").value,
      max_temp: document.getElementById("machineMaxTemp").value
    };
    try {
      await saveMachine(data);
      machineModal.classList.add("hidden");
    } catch (error) {
      console.error("saveMachine error", error);
      alert("Failed to save machine");
    }
  });

  machinesGrid.addEventListener("click", (event) => {
    const btn = event.target.closest(".edit-machine-btn");
    if (!btn) return;
    const machine = state.machines[btn.dataset.machineId];
    if (!machine) return;
    machineModal.classList.remove("hidden");
    document.getElementById("machineModalTitle").textContent = "Edit Machine";
    document.getElementById("machineId").value = btn.dataset.machineId;
    document.getElementById("machineName").value = machine.name || "";
    document.getElementById("machineType").value = machine.type || "";
    document.getElementById("machineLocation").value = machine.location || "";
    document.getElementById("machineShift").value = machine.shift || "morning";
    document.getElementById("machineTechnician").value = machine.technician_id || "";
    document.getElementById("machineMaxPower").value = machine.max_power || "";
    document.getElementById("machineMaxTemp").value = machine.max_temp || "";
  });
}

function startTimers() {
  setInterval(refreshSensors, REFRESH_MS.sensors);
  setInterval(refreshAlerts, REFRESH_MS.alerts);
}

function init() {
  setupBaseUi();
  populateShiftSelects();
  setupNavigation();
  setupActions();
  bindListeners();
  setupFilters();
  startTimers();
}

init();
