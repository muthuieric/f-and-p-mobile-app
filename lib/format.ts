const pad = (n: number) => String(n).padStart(2, "0");

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Nairobi has no summer time, so a fixed shift is exact whatever the phone is set to. */
const nairobi = (iso: string) => new Date(Date.parse(iso) + 3 * 3_600_000);

/** "Today, 12:00 to 16:00", for the time agreed with the customer. */
export function formatWindow(from?: string | null, to?: string | null, now = new Date()) {
  if (!from || !to) return null;
  const [a, b, today] = [nairobi(from), nairobi(to), nairobi(now.toISOString())];
  const hour = (d: Date) => `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  const day = a.toISOString().slice(0, 10) === today.toISOString().slice(0, 10) ? "Today" : `${DAYS[a.getUTCDay()]} ${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]}`;
  return `${day}, ${hour(a)} to ${hour(b)}`;
}

/** "8 to 14 Jun", from the Monday as YYYY-MM-DD. */
export function weekLabel(monday: string) {
  const start = new Date(`${monday}T00:00:00Z`);
  const end = new Date(start.getTime() + 6 * 86_400_000);
  const same = start.getUTCMonth() === end.getUTCMonth();
  return `${start.getUTCDate()}${same ? "" : ` ${MONTHS[start.getUTCMonth()]}`} to ${end.getUTCDate()} ${MONTHS[end.getUTCMonth()]}`;
}

/** "14:05" today, otherwise "27/12 14:05". */
export function formatTime(iso: string | null) {
  const d = new Date(iso ?? "");
  if (Number.isNaN(d.getTime())) return "";
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return d.toDateString() === new Date().toDateString() ? time : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${time}`;
}
