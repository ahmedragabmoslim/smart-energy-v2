export function classifyAnomaly(reading, machine) {
  if (!reading) return { type: "Normal", action: "Continue monitoring" };
  const maxPower = machine?.max_power || 180;
  const maxTemp = machine?.max_temp || 38;
  if (reading.power_w > maxPower * 1.05) return { type: "Power Spike", action: "Inspect motor load and mains stability" };
  if (reading.temperature_c > maxTemp) return { type: "Thermal", action: "Check cooling and airflow; reduce load" };
  if (reading.current_a > 3.5) return { type: "Current Overload", action: "Inspect wiring and current draw profile" };
  return { type: "Normal", action: "No immediate action required" };
}

export function renderAiCards(container, machines, readings) {
  if (!container) return;
  container.innerHTML = Object.entries(machines || {})
    .map(([id, machine]) => {
      const latest = readings?.[id]?.latest || {};
      const score = latest.anomaly_score ?? 0;
      const classification = classifyAnomaly(latest, machine);
      const pct = Math.round(Math.max(0, Math.min(1, score)) * 100);
      return `
        <article class="machine-card">
          <h3>${machine.name || id}</h3>
          <p>Score: <strong>${score.toFixed ? score.toFixed(2) : score}</strong></p>
          <div class="progress"><span style="width:${pct}%;background:${pct > 70 ? "#f87171" : "#fbbf24"}"></span></div>
          <p>Type: <strong>${classification.type}</strong></p>
          <p class="muted-text">${classification.action}</p>
        </article>
      `;
    })
    .join("");
}

export function renderAnomalyTimeline(container, readings, machines) {
  if (!container) return;
  const items = Object.entries(readings || {})
    .map(([machineId, node]) => ({ machineId, latest: node?.latest || {} }))
    .filter((item) => item.latest.is_anomaly)
    .sort((a, b) => (b.latest.timestamp || 0) - (a.latest.timestamp || 0))
    .slice(0, 20);

  container.innerHTML = items.length
    ? items
        .map((item) => {
          const machineName = machines?.[item.machineId]?.name || item.machineId;
          return `<li class="list-item"><span>${machineName}</span><span>${new Date(item.latest.timestamp).toLocaleString()}</span></li>`;
        })
        .join("")
    : "<li class='list-item'>No anomaly events yet</li>";
}
