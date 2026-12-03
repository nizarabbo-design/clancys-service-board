import test from "node:test"; import assert from "node:assert/strict";
import * as c from "../src/core.js";
import { localStore } from "../src/local.js";
const mem = (init) => { let v = init ?? null; return { getItem: () => v, setItem: (_, x) => { v = x; } }; };
const bk = (o = {}) => ({ id: "x1", date: "2026-12-03", n: "A", c: 2, s: "19:00", e: "", a: "middle", t: "", note: "", done: false, ...o });
const list = (store, date = "2026-12-03") => { let out; store.watch(date, d => out = d)(); return out; };

test("damaged saved data does not crash", () => {
  for (const raw of ["", "junk", "null", "[]", "5", '{"bookings":null}', '{"bookings":{"a":null,"b":5}}', '{"notes":{"2026-12-03":"no"}}'])
    assert.deepEqual(list(localStore(mem(raw), () => {})).bookings, [], raw);
});
test("odd IDs from a file are still saved", async () => {
  for (const id of ["__proto__", "constructor", "toString", "../x", ""]) {
    const s = localStore(mem(), () => {});
    const r = c.parseImport(JSON.stringify({ bookings: [bk({ id })] }));
    await s.importAll(r);
    assert.equal(list(s).bookings.length, 1, "lost booking with id " + JSON.stringify(id));
  }
});
test("full phone storage warns and keeps the booking on screen", async () => {
  let warned = "";
  const s = localStore({ getItem: () => null, setItem() { throw new Error("full"); } }, m => warned = m);
  await s.put(bk()); assert.ok(warned); assert.equal(list(s).bookings.length, 1);
});
test("changing a deleted booking is refused", async () => {
  const s = localStore(mem(), () => {});
  await assert.rejects(s.patch("nope", { done: true })); await assert.rejects(s.patch("constructor", { done: true }));
});
test("every cleaned booking has exactly the fields the database rules expect", () => {
  assert.deepEqual(Object.keys(c.cleanBooking(bk({ extra: 1 }))).sort(), ["a", "c", "date", "done", "e", "id", "n", "note", "s", "t"]);
});
test("loading a newer file keeps ticks and typed comments", () => {
  const now = { bookings: [bk({ id: "a", done: true, note: "nut allergy" })] };
  const [r] = c.keepExisting({ bookings: [bk({ id: "a", c: 9 })], notes: [] }, now).bookings;
  assert.deepEqual([r.c, r.done, r.note], [9, true, "nut allergy"]);
  assert.equal(c.keepExisting({ bookings: [bk({ id: "a", note: "new" })], notes: [] }, now).bookings[0].note, "new");
});
