const chartRegistry = new Map();

function upsertChart(canvasId, config) {
  const ctx = document.getElementById(canvasId);
  if (!ctx) return null;
  const existing = chartRegistry.get(canvasId);
  if (existing) {
    existing.data = config.data;
    existing.options = config.options;
    existing.update("none");
    return existing;
  }
  const chart = new Chart(ctx, config);
  chartRegistry.set(canvasId, chart);
  return chart;
}

export function renderLineChart(canvasId, labels, values, label, color = "#38bdf8") {
  return upsertChart(canvasId, {
    type: "line",
    data: {
      labels,
      datasets: [{ label, data: values, borderColor: color, backgroundColor: "transparent", tension: 0.35 }]
    },
    options: { responsive: true, plugins: { legend: { labels: { color: "#e2e8f0" } } }, scales: { x: { ticks: { color: "#64748b" } }, y: { ticks: { color: "#64748b" } } } }
  });
}

export function renderDonut(canvasId, labels, values) {
  return upsertChart(canvasId, {
    type: "doughnut",
    data: { labels, datasets: [{ data: values, backgroundColor: ["#34d399", "#f87171", "#fbbf24", "#38bdf8"] }] },
    options: { responsive: true, plugins: { legend: { labels: { color: "#e2e8f0" } } } }
  });
}

export function renderSparkline(canvasId, points, color = "#38bdf8") {
  return upsertChart(canvasId, {
    type: "line",
    data: { labels: points.map((_, idx) => idx + 1), datasets: [{ data: points, borderColor: color, pointRadius: 0, tension: 0.3 }] },
    options: { responsive: true, plugins: { legend: { display: false } }, scales: { x: { display: false }, y: { display: false } } }
  });
}
