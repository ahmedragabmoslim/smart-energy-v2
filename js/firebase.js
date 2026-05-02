import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getDatabase,
  onValue,
  push,
  ref,
  set,
  update
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { FIREBASE_CONFIG } from "./config.js";

const app = initializeApp(FIREBASE_CONFIG);
const db = getDatabase(app);

export const refs = {
  machines: ref(db, "machines"),
  technicians: ref(db, "technicians"),
  alerts: ref(db, "alerts"),
  readings: ref(db, "readings")
};

export function listen(path, callback) {
  const target = ref(db, path);
  return onValue(
    target,
    (snapshot) => callback(snapshot.val() || {}),
    (error) => console.error(`Listen failed for ${path}`, error)
  );
}

export function createNode(path, payload) {
  return push(ref(db, path), payload);
}

export function setNode(path, payload) {
  return set(ref(db, path), payload);
}

export function updateNode(path, payload) {
  return update(ref(db, path), payload);
}

export async function resolveAlert(alertId) {
  try {
    await updateNode(`alerts/${alertId}`, { status: "resolved", resolved_at: Date.now() });
    return true;
  } catch (error) {
    console.error("resolveAlert failed", error);
    return false;
  }
}
