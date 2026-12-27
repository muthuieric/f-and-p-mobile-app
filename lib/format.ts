const pad = (n: number) => String(n).padStart(2, "0");

/** "14:05" today, otherwise "27/12 14:05". */
export function formatTime(iso: string | null) {
  const d = new Date(iso ?? "");
  if (Number.isNaN(d.getTime())) return "";
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === new Date().toDateString() ? time : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${time}`;
}
