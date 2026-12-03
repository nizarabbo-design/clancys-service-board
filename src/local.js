// This-phone-only storage. Same interface as the team store in team.js.
import { cleanBooking, cleanFlags } from "./core.js";
const KEY = "clancys-v1";
export function localStore(storage, onError) {
  let memory = null; // used if the browser refuses to save
  const subs = new Set();
  const read = () => {
    if (memory) return memory;
    let d = {};
    try { d = JSON.parse(storage.getItem(KEY) || "{}") || {}; } catch { d = {}; }
    return { bookings: d.bookings || {}, notes: d.notes || {} };
  };
  const write = d => {
    try { storage.setItem(KEY, JSON.stringify(d)); memory = null; }
    catch { memory = d; onError("This phone would not save. Changes will be lost when the app closes."); }
    subs.forEach(f => f());
  };
  return {
    kind: "local",
    watch(date, cb) {
      const emit = () => { const d = read(); cb({
        bookings: Object.values(d.bookings).map(cleanBooking).filter(b => b && b.date === date),
        flags: cleanFlags(d.notes[date]), status: "local" }); };
      subs.add(emit); emit();
      return () => subs.delete(emit);
    },
    refresh() { subs.forEach(f => f()); },
    async put(b) { const d = read(); d.bookings[b.id] = b; write(d); },
    async patch(id, fields) { const d = read(); if (!Object.prototype.hasOwnProperty.call(d.bookings, id)) throw new Error("gone"); Object.assign(d.bookings[id], fields); write(d); },
    async remove(id) { const d = read(); delete d.bookings[id]; write(d); },
    async setFlags(date, flags) { const d = read(); d.notes[date] = flags; write(d); },
    async importAll({ bookings, notes }) { const d = read(); bookings.forEach(b => d.bookings[b.id] = b); notes.forEach(n => d.notes[n.date] = n.flags); write(d); },
    async exportAll() { const d = read(); return { bookings: Object.values(d.bookings), notes: d.notes }; },
  };
}
