import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase, ref, set } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyBnKcWDDZX7l9xL0m2Qn7oJzPv2mNUlNT4",
  authDomain: "smart-energy-iot-f1ab4.firebaseapp.com",
  databaseURL: "https://smart-energy-iot-f1ab4-default-rtdb.firebaseio.com",
  projectId: "smart-energy-iot-f1ab4",
  storageBucket: "smart-energy-iot-f1ab4.firebasestorage.app",
  messagingSenderId: "535178078926",
  appId: "1:535178078926:web:3485eb41e040a1dc05fe9f"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);

const MACHINES = ["machine_1", "machine_2", "machine_3"];

function getCurrentShift() {
  const h = new Date().getHours();
  if (h >= 6 && h < 14) return "morning";
  if (h >= 14 && h < 22) return "evening";
  return "night";
}

function randomReading(machineId, injectAnomaly = false) {
  const base = { machine_1: 120, machine_2: 110, machine_3: 100 };
  const power = injectAnomaly
    ? 170 + Math.random() * 30
    : base[machineId] + (Math.random() - 0.5) * 20;
  const current = power / 220;
  const temp = injectAnomaly
    ? 36 + Math.random() * 6
    : 25 + Math.random() * 8;

  return {
    power_w: Math.round(power * 10) / 10,
    current_a: Math.round(current * 100) / 100,
    temperature_c: Math.round(temp * 10) / 10,
    humidity_pct: Math.round((40 + Math.random() * 30) * 10) / 10,
    timestamp: Date.now(),
    is_anomaly: power > 170 || temp > 38,
    anomaly_score: power > 170 ? 0.85 : power > 140 ? 0.45 : 0.1,
    shift: getCurrentShift()
  };
}

let tick = 0;

async function sendReadings() {
  for (const machineId of MACHINES) {
    const injectAnomaly = tick % 30 === 0 && machineId === "machine_1";
    const reading = randomReading(machineId, injectAnomaly);

    await set(ref(db, `readings/${machineId}/latest`), reading);

    if (reading.is_anomaly) {
      const alertId = `alert_${Date.now()}`;
      await set(ref(db, `alerts/${alertId}`), {
        machine_id: machineId,
        type: reading.temperature_c > 38 ? "thermal" : "power_spike",
        message: `Anomaly: Power=${reading.power_w}W Temp=${reading.temperature_c}C`,
        level: reading.anomaly_score > 0.7 ? "critical" : "warning",
        status: "unresolved",
        technician_id: "tech_1",
        timestamp: Date.now()
      });
    }

    console.log(`${machineId} → ${reading.power_w}W | ${reading.temperature_c}°C | ${reading.is_anomaly ? "🔴 ANOMALY" : "🟢 normal"}`);
  }
  tick++;
}

console.log("🚀 Simulator started — sending every 2 seconds");
setInterval(sendReadings, 2000);
sendReadings();