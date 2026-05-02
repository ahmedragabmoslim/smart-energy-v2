import * as admin from "firebase-admin";
import * as functions from "firebase-functions";
import express, { Request, Response } from "express";
import cors from "cors";

admin.initializeApp();
const db = admin.database();

const app = express();
app.use(cors({ origin: true }));
app.use(express.json());

app.get("/machines", async (_req: Request, res: Response) => {
  try {
    const snapshot = await db.ref("machines").get();
    res.json(snapshot.val() || {});
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch machines", details: String(error) });
  }
});

app.post("/machines", async (req: Request, res: Response) => {
  try {
    const payload = req.body || {};
    const created = await db.ref("machines").push(payload);
    res.status(201).json({ id: created.key, ...payload });
  } catch (error) {
    res.status(500).json({ error: "Failed to create machine", details: String(error) });
  }
});

app.get("/readings", async (req: Request, res: Response) => {
  try {
    const { machine, shift, status, startDate, endDate } = req.query;
    const snapshot = await db.ref("readings").get();
    const source = snapshot.val() || {};
    const rows = Object.entries(source).map(([machineId, node]: [string, any]) => ({ machineId, ...(node.latest || {}) }));
    const filtered = rows.filter((row) => {
      if (machine && row.machineId !== machine) return false;
      if (shift && row.shift !== shift) return false;
      if (status === "anomaly" && !row.is_anomaly) return false;
      if (status === "normal" && row.is_anomaly) return false;
      if (startDate && row.timestamp < new Date(String(startDate)).getTime()) return false;
      if (endDate && row.timestamp > new Date(String(endDate)).getTime()) return false;
      return true;
    });
    res.json(filtered);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch readings", details: String(error) });
  }
});

app.post("/readings", async (req: Request, res: Response) => {
  try {
    const payload = req.body || {};
    const machineId = payload.machine_id;
    if (!machineId) return res.status(400).json({ error: "machine_id is required" });
    const timestamp = payload.timestamp || Date.now();
    await db.ref(`readings/${machineId}/latest`).set({ ...payload, timestamp });
    await db.ref(`readings/${machineId}/history/${timestamp}`).set({ ...payload, timestamp });
    res.status(201).json({ machineId, timestamp });
  } catch (error) {
    res.status(500).json({ error: "Failed to store reading", details: String(error) });
  }
});

app.get("/alerts", async (req: Request, res: Response) => {
  try {
    const { level, status, machine, shift } = req.query;
    const snapshot = await db.ref("alerts").get();
    const rows = Object.entries(snapshot.val() || {}).map(([id, alert]: [string, any]) => ({ id, ...alert }));
    const filtered = rows.filter((row) => {
      if (level && row.level !== level) return false;
      if (status && row.status !== status) return false;
      if (machine && row.machine_id !== machine) return false;
      if (shift && row.shift !== shift) return false;
      return true;
    });
    res.json(filtered);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch alerts", details: String(error) });
  }
});

app.post("/alerts", async (req: Request, res: Response) => {
  try {
    const payload = req.body || {};
    const created = await db.ref("alerts").push({ ...payload, status: payload.status || "unresolved", timestamp: payload.timestamp || Date.now() });
    res.status(201).json({ id: created.key, ...payload });
  } catch (error) {
    res.status(500).json({ error: "Failed to create alert", details: String(error) });
  }
});

app.patch("/alerts/:id", async (req: Request, res: Response) => {
  try {
    await db.ref(`alerts/${req.params.id}`).update({
      status: "resolved",
      resolved_at: Date.now(),
      ...req.body
    });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: "Failed to resolve alert", details: String(error) });
  }
});

app.get("/reports/daily", async (_req: Request, res: Response) => {
  try {
    const snapshot = await db.ref("readings").get();
    const rows = Object.values(snapshot.val() || {}).map((node: any) => node.latest).filter(Boolean);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayRows = rows.filter((row: any) => row.timestamp >= today.getTime());
    const report = {
      readings: todayRows.length,
      energy_kwh: todayRows.reduce((sum: number, r: any) => sum + (r.power_w || 0) / 1000, 0),
      anomalies: todayRows.filter((r: any) => r.is_anomaly).length
    };
    res.json(report);
  } catch (error) {
    res.status(500).json({ error: "Failed to build daily report", details: String(error) });
  }
});

app.get("/reports/custom", async (req: Request, res: Response) => {
  try {
    const start = new Date(String(req.query.startDate)).getTime();
    const end = new Date(String(req.query.endDate)).getTime();
    const snapshot = await db.ref("readings").get();
    const rows = Object.values(snapshot.val() || {}).map((node: any) => node.latest).filter(Boolean);
    const filtered = rows.filter((row: any) => row.timestamp >= start && row.timestamp <= end);
    res.json({
      readings: filtered.length,
      energy_kwh: filtered.reduce((sum: number, r: any) => sum + (r.power_w || 0) / 1000, 0),
      anomalies: filtered.filter((r: any) => r.is_anomaly).length
    });
  } catch (error) {
    res.status(500).json({ error: "Failed to build custom report", details: String(error) });
  }
});

app.post("/predict", async (req: Request, res: Response) => {
  try {
    const { power_w = 0, current_a = 0, temperature_c = 0 } = req.body || {};
    const score = Math.min(1, (power_w / 200) * 0.45 + (temperature_c / 50) * 0.35 + (current_a / 5) * 0.2);
    const isAnomaly = score > 0.7;
    res.json({
      is_anomaly: isAnomaly,
      anomaly_score: Number(score.toFixed(4)),
      model: "baseline-isolation-forest-lstm-proxy"
    });
  } catch (error) {
    res.status(500).json({ error: "Prediction failed", details: String(error) });
  }
});

export const api = functions.https.onRequest(app);
