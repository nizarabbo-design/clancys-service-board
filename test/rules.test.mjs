// Runs the real firestore.rules in the Firebase emulator (needs Java):
//   npx firebase-tools emulators:exec --only firestore --project demo-clancys "node --test test/rules.test.mjs"
import test, { before, after } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, collectionGroup } from "firebase/firestore";

let env, me, anon;
const T = "boards/abcdefghijklmnopqrstuvwx";
const ok = { date: "2026-12-03", n: "A", c: 2, s: "19:00", e: "", a: "middle", t: "", note: "", done: false };
before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-clancys", firestore: { rules: readFileSync("firestore.rules", "utf8") } });
  me = env.authenticatedContext("phone").firestore(); anon = env.unauthenticatedContext().firestore();
});
after(() => env.cleanup());

test("a team phone can add, read, change and delete", async () => {
  const r = doc(me, T + "/bookings/b1");
  await assertSucceeds(setDoc(r, ok)); await assertSucceeds(getDoc(r)); await assertSucceeds(updateDoc(r, { done: true }));
  await assertSucceeds(getDocs(collection(me, T + "/bookings")));
  await assertSucceeds(setDoc(doc(me, T + "/notes/2026-12-03"), { flags: ["Busy"] })); await assertSucceeds(deleteDoc(r));
});
test("nothing without the app's sign-in", async () => {
  await assertFails(getDocs(collection(anon, T + "/bookings"))); await assertFails(setDoc(doc(anon, T + "/bookings/b2"), ok));
});
test("boards cannot be listed or searched, short codes are refused", async () => {
  await assertFails(getDocs(collection(me, "boards"))); await assertFails(getDocs(collectionGroup(me, "bookings")));
  await assertFails(setDoc(doc(me, "boards/short/bookings/b"), ok));
});
test("bad bookings are refused", async () => {
  const { done, ...missing } = ok;
  for (const bad of [{ ...ok, extra: 1 }, missing, { ...ok, n: "" }, { ...ok, n: "x".repeat(81) }, { ...ok, c: 0 }, { ...ok, c: "2" }, { ...ok, done: "no" }, { ...ok, note: "x".repeat(2001) }])
    await assertFails(setDoc(doc(me, T + "/bookings/bad"), bad));
  await assertFails(setDoc(doc(me, T + "/notes/2026-12-03"), { flags: "x" }));
  await assertFails(setDoc(doc(me, "other/x"), { a: 1 }));
});
