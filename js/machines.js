import { createNode, updateNode } from "./firebase.js";

export function renderMachines(container, machines, technicians, shiftFilter = "all") {
  if (!container) return;
  const entries = Object.entries(machines || {}).filter(([, machine]) => {
    if (shiftFilter === "all") return true;
    return machine.shift === shiftFilter;
  });
  container.innerHTML = entries
    .map(([id, machine]) => {
      const techName = technicians?.[machine.technician_id]?.name || machine.technician_id || "Unassigned";
      const latestPower = machine.latest_power || 0;
      const maxPower = machine.max_power || 1;
      const percent = Math.min(100, (latestPower / maxPower) * 100);
      return `
        <article class="machine-card">
          <h3>${machine.name || id}</h3>
          <p class="muted-text">${machine.type || "unknown"} · ${machine.location || "n/a"}</p>
          <p>Shift: <strong>${machine.shift || "n/a"}</strong></p>
          <p>Technician: <strong>${techName}</strong></p>
          <p>Status: <strong class="status-${machine.status || "offline"}">${machine.status || "offline"}</strong></p>
          <div class="progress"><span style="width:${percent}%"></span></div>
          <div class="toolbar">
            <button class="btn-secondary edit-machine-btn" data-machine-id="${id}">Edit</button>
          </div>
        </article>
      `;
    })
    .join("");
}

export async function saveMachine(formData) {
  const machineId = formData.machineId?.trim();
  const payload = {
    name: formData.name,
    type: formData.type,
    location: formData.location,
    shift: formData.shift,
    technician_id: formData.technician_id,
    max_power: Number(formData.max_power),
    max_temp: Number(formData.max_temp),
    status: "running",
    last_maintenance: new Date().toISOString().slice(0, 10)
  };
  if (machineId) {
    await updateNode(`machines/${machineId}`, payload);
    return machineId;
  }
  const ref = await createNode("machines", payload);
  return ref.key;
}
