const K = "fake-db", subs = new Set();
const all = () => JSON.parse(localStorage.getItem(K) || "{}");
const save = d => { localStorage.setItem(K, JSON.stringify(d)); subs.forEach(f => f()); };
addEventListener("storage", e => { if (e.key === K) subs.forEach(f => f()); });
export const initializeFirestore = () => ({}), persistentLocalCache = () => ({}), persistentMultipleTabManager = () => ({});
export const collection = (_, ...p) => ({ path: p.join("/") });
export const doc = (c, id) => ({ path: c.path + "/" + id, id });
export const where = (f, _, v) => ({ f, v });
export const query = (c, w) => ({ ...c, w });
const rows = r => Object.entries(all()).filter(([k, v]) => k.startsWith(r.path + "/") && (!r.w || v[r.w.f] === r.w.v)).map(([k, v]) => ({ id: k.split("/").pop(), data: () => v }));
export function onSnapshot(r, ...a) {
  const cb = a.find(x => typeof x === "function");
  const f = () => r.id ? cb({ data: () => all()[r.path] }) : cb({ docs: rows(r), metadata: { fromCache: false, hasPendingWrites: false } });
  subs.add(f); setTimeout(f, 20); return () => subs.delete(f);
}
export const setDoc = async (r, v) => { const d = all(); d[r.path] = v; save(d); };
export const updateDoc = async (r, v) => { const d = all(); if (!d[r.path]) throw Object.assign(new Error(), { code: "not-found" }); Object.assign(d[r.path], v); save(d); };
export const deleteDoc = async r => { const d = all(); delete d[r.path]; save(d); };
export const writeBatch = () => { const ops = []; return { set: (r, v) => ops.push([r, v]), commit: async () => { const d = all(); ops.forEach(([r, v]) => d[r.path] = v); save(d); } }; };
export const getDocs = async r => ({ docs: rows(r) });
