import { resolveAlert } from "./firebase.js";

export function renderAlertsTable(tableBody, alerts, machines, technicians, filters) {
  if (!tableBody) return;
  const rows = Object.entries(alerts || {}).filter(([, alert]) => {
    if (filters.level !== "all" && alert.level !== filters.level) return false;
    if (filters.status !== "all" && alert.status !== filters.status) return false;
    if (filters.machine !== "all" && alert.machine_id !== filters.machine) return false;
    if (filters.shift !== "all" && alert.shift !== filters.shift) return false;
    return true;
  });

  tableBody.innerHTML = rows
    .sort((a, b) => (b[1].timestamp || 0) - (a[1].timestamp || 0))
    .map(([id, alert]) => {
      const machineName = machines?.[alert.machine_id]?.name || alert.machine_id || "Unknown";
      const techName = technicians?.[alert.technician_id]?.name || alert.technician_id || "Unassigned";
      return `
        <tr>
          <td>${machineName}</td>
          <td>${alert.message || "-"}</td>
          <td>${alert.level || "-"}</td>
          <td>${alert.status || "-"}</td>
          <td>${techName}</td>
          <td>${new Date(alert.timestamp || Date.now()).toLocaleString()}</td>
          <td>${alert.status === "resolved" ? "Resolved" : `<button data-alert-id="${id}" class="btn-primary resolve-alert-btn">Resolve</button>`}</td>
        </tr>
      `;
    })
    .join("");
}

export async function resolveAlertById(alertId) {
  return resolveAlert(alertId);
}
