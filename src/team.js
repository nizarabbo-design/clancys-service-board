// Shared team storage on Firebase. One document per booking, so two people
// changing different bookings never overwrite each other.
import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, query, where,
  onSnapshot, setDoc, updateDoc, deleteDoc, writeBatch, getDocs } from "firebase/firestore";
import { cleanBooking, cleanFlags } from "./core.js";

export async function teamStore(config, team, onError) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth); // invisible: nobody types anything
  const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const bookings = collection(db, "boards", team, "bookings");
  const notes = collection(db, "boards", team, "notes");
  // Writes are not awaited by the screen: offline they stay queued and send later.
  const send = p => { p.catch(e => onError(e.code === "not-found" ? "That booking was deleted on another phone" : "The team board refused that change")); };
  const strip = ({ id, ...rest }) => rest;
  return {
    kind: "team",
    watch(date, cb) {
      let list = null, flags = [], listMeta = null, failed = false;
      const emit = () => { if (list === null && !failed) return; cb({ bookings: list || [], flags,
        status: failed ? "error" : listMeta.fromCache ? "offline" : listMeta.hasPendingWrites ? "sending" : "synced" }); };
      const fail = () => { failed = true; emit(); onError("Can't read the team board. Check the Firebase setup."); };
      const a = onSnapshot(query(bookings, where("date", "==", date)), { includeMetadataChanges: true }, s => {
        failed = false; listMeta = s.metadata;
        list = s.docs.map(d => cleanBooking({ ...d.data(), id: d.id })).filter(Boolean); emit(); }, fail);
      const b = onSnapshot(doc(notes, date), s => { flags = cleanFlags(s.data()?.flags); emit(); }, fail);
      return () => { a(); b(); };
    },
    refresh() {},
    async put(b) { send(setDoc(doc(bookings, b.id), strip(b))); },
    async patch(id, fields) { send(updateDoc(doc(bookings, id), fields)); },
    async remove(id) { send(deleteDoc(doc(bookings, id))); },
    async setFlags(date, flags) { send(setDoc(doc(notes, date), { flags })); },
    async importAll({ bookings: bs, notes: ns }) {
      const ops = [...bs.map(b => [doc(bookings, b.id), strip(b)]), ...ns.map(n => [doc(notes, n.date), { flags: n.flags }])];
      for (let i = 0; i < ops.length; i += 400) { const w = writeBatch(db); ops.slice(i, i + 400).forEach(([r, v]) => w.set(r, v)); send(w.commit()); }
    },
    async exportAll() {
      const [bs, ns] = await Promise.all([getDocs(bookings), getDocs(notes)]);
      return { bookings: bs.docs.map(d => ({ ...d.data(), id: d.id })), notes: Object.fromEntries(ns.docs.map(d => [d.id, d.data().flags])) };
    },
  };
}
