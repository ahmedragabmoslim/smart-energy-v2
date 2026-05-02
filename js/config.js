export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBnKcWDDZX7l9xL0m2Qn7oJzPv2mNUlNT4",
  authDomain: "smart-energy-iot-f1ab4.firebaseapp.com",
  databaseURL: "https://smart-energy-iot-f1ab4-default-rtdb.firebaseio.com",
  projectId: "smart-energy-iot-f1ab4",
  storageBucket: "smart-energy-iot-f1ab4.firebasestorage.app",
  messagingSenderId: "535178078926",
  appId: "1:535178078926:web:3485eb41e040a1dc05fe9f"
};

export const SHIFTS = {
  morning: { name: "Morning", hours: [6, 14], color: "#fb923c", bg: "#422006" },
  evening: { name: "Evening", hours: [14, 22], color: "#60a5fa", bg: "#172554" },
  night:   { name: "Night",   hours: [22, 6],  color: "#818cf8", bg: "#1e1b4b" }
};

export const REFRESH_MS = {
  sensors: 2000,
  alerts: 5000
};