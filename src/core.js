// Pure booking logic (no DOM, no network) so it can be tested on its own.
export const AREAS = [
  { k: "sky", n: "Sky Bar", f: "Terrazza + Lounge · top floor", c: "#a78bfa" },
  { k: "middle", n: "Middle Floor", f: "Restaurant", c: "#34d399" },
  { k: "long", n: "Long Bar", f: "Bar", c: "#f472b6" },
  { k: "arthurs", n: "Arthurs Bar", f: "Bar", c: "#60a5fa" },
  { k: "whiskey", n: "Whiskey Bar", f: "Ground floor", c: "#fbbf24" },
];
export const area = k => AREAS.find(a => a.k === k) || AREAS[1];
const DAY_START = 5 * 60; // times before 05:00 belong to the previous night
export const isTime = t => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
export const isDate = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
export const mins = t => { const [h, m] = t.split(":").map(Number); const x = h * 60 + m; return x < DAY_START ? x + 1440 : x; };
const pad = n => String(n).padStart(2, "0");
export const fmt = x => pad(Math.floor(x / 60) % 24) + ":" + pad(x % 60);
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const serviceDate = (now = new Date()) => { const d = new Date(now); if (d.getHours() < 5) d.setDate(d.getDate() - 1); return ymd(d); };
export const shiftDate = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return ymd(d); };
export const nowMins = (now = new Date()) => mins(pad(now.getHours()) + ":" + pad(now.getMinutes()));
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join("");

const str = (v, max) => String(v ?? "").trim().slice(0, max);
/** Returns a safe booking, or null if it cannot be one. */
export function cleanBooking(b) {
  if (!b || typeof b !== "object") return null;
  const n = str(b.n, 80), c = Number(b.c);
  if (!n || !Number.isInteger(c) || c < 1 || c > 2000 || !isDate(b.date) || !isTime(b.s)) return null;
  const e = b.e === "close" || isTime(b.e) ? b.e : "";
  const id = typeof b.id === "string" && /^[A-Za-z0-9_-]{1,60}$/.test(b.id) && !(b.id in {}) && !/^__.*__$/.test(b.id) ? b.id : newId();
  return { id, date: b.date, n, c, s: b.s, e, a: area(b.a).k, t: str(b.t, 80), note: str(b.note, 2000), done: b.done === true };
}
export function formError({ n, c, s, e }) {
  if (!String(n).trim()) return "Add a name";
  if (!/^\d+$/.test(String(c).trim()) || +c < 1 || +c > 2000) return "Covers must be a whole number from 1 to 2000";
  if (!isTime(s)) return "Add an arrival time";
  if (e && e !== "close" && mins(e) <= mins(s)) return "The end time must be after the arrival time";
  return "";
}
/** Adds start/end minutes and sorts by arrival. */
export function layout(list) {
  const out = list.map(b => {
    const sm = mins(b.s);
    let em = b.e === "close" ? Math.max(26 * 60, sm + 60) : b.e ? mins(b.e) : sm + 105;
    if (em <= sm) em = sm + 15;
    return { ...b, sm, em };
  }).sort((p, q) => p.sm - q.sm || p.n.localeCompare(q.n));
  const from = Math.floor(Math.min(12 * 60, ...out.map(b => b.sm)) / 60) * 60;
  // "till close" is drawn to the right-hand edge, so it does not widen the chart
  const to = Math.ceil(Math.max(23 * 60, ...out.map(b => b.e === "close" ? b.sm + 60 : b.em)) / 60) * 60;
  out.forEach(b => { if (b.e === "close") b.em = to; });
  return { items: out, from, to };
}
export function lanes(items) {
  const ends = [];
  return items.map(b => { let l = ends.findIndex(e => e <= b.sm); if (l < 0) l = ends.length; ends[l] = b.em; return { ...b, lane: l }; });
}
export const TEAM_RE = /^[a-z0-9]{24,40}$/;
export const newTeamCode = () => newId() + newId();
export function parseTeam(text) {
  const s = String(text || "").trim();
  const m = s.match(/team=([a-z0-9]+)/);
  const code = m ? m[1] : s;
  return TEAM_RE.test(code) ? code : "";
}
/** Reads a backup/import file. */
export function parseImport(text) {
  const d = JSON.parse(text);
  const raw = Array.isArray(d.bookings) ? d.bookings : [];
  const bookings = raw.map(cleanBooking).filter(Boolean);
  const notes = Object.entries(d.notes || {}).filter(([k, v]) => isDate(k) && Array.isArray(v))
    .map(([date, v]) => ({ date, flags: cleanFlags(v) }));
  return { bookings, notes, skipped: raw.length - bookings.length };
}
export const cleanFlags = v => (Array.isArray(v) ? v : []).map(x => str(x, 300)).filter(Boolean).slice(0, 30);
/** A newer file updates bookings but keeps ticks, and comments the file does not have. */
export function keepExisting(parsed, current) {
  const old = new Map(current.bookings.map(b => [b.id, b]));
  return { ...parsed, bookings: parsed.bookings.map(b => {
    const o = old.get(b.id);
    return o ? { ...b, done: b.done || o.done === true, note: b.note || String(o.note || "") } : b;
  }), notes: parsed.notes.filter(n => n.flags.length) };
}
