import { SHIFTS } from "./config.js";

export function getCurrentShift(date = new Date()) {
  const hour = date.getHours();
  if (hour >= SHIFTS.morning.hours[0] && hour < SHIFTS.morning.hours[1]) return "morning";
  if (hour >= SHIFTS.evening.hours[0] && hour < SHIFTS.evening.hours[1]) return "evening";
  return "night";
}

export function getShiftMeta(shiftKey) {
  return SHIFTS[shiftKey] || SHIFTS.morning;
}

export function renderShiftBadge(element, shiftKey) {
  if (!element) return;
  const meta = getShiftMeta(shiftKey);
  element.textContent = meta.name;
  element.style.color = meta.color;
  element.style.background = meta.bg;
  element.style.borderColor = meta.color;
}

export function startLiveClock(elements) {
  const tick = () => {
    const now = new Date();
    const clockText = now.toLocaleString();
    elements.forEach((node) => {
      if (node) node.textContent = clockText;
    });
  };
  tick();
  return setInterval(tick, 1000);
}
