function toCsvValue(value) {
  const safe = value === null || value === undefined ? "" : String(value);
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportToCsv(fileName, rows) {
  if (!rows || !rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvBody = [
    headers.join(","),
    ...rows.map((row) => headers.map((key) => toCsvValue(row[key])).join(","))
  ].join("\n");

  const blob = new Blob([csvBody], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
