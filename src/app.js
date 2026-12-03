import { AREAS, area, fmt, serviceDate, shiftDate, nowMins, newId, cleanBooking, cleanFlags, formError, layout, lanes,
  newTeamCode, parseTeam, parseImport, isDate, keepExisting } from "./core.js";
import { localStore } from "./local.js";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const config = window.CLANCY_FIREBASE && window.CLANCY_FIREBASE.apiKey ? window.CLANCY_FIREBASE : null;

let storage;
try { storage = window.localStorage; storage.getItem("x"); } catch { storage = { getItem: () => null, setItem() { throw new Error(); }, removeItem() {} }; }
const getPref = k => { try { return storage.getItem(k) || ""; } catch { return ""; } };
const setPref = (k, v) => { try { v ? storage.setItem(k, v) : storage.removeItem(k); return true; } catch { return false; } };

let date = serviceDate(), followToday = true, data = { bookings: [], flags: [], status: "loading" };
let store = null, unwatch = null, team = "", view = getPref("clancys-view") || (innerWidth < 700 ? "list" : "floors");

/* ---------- messages ---------- */
function toast(text, action, run) {
  const el = $("toast");
  const host = $("sheet").open ? $("sheet") : document.body;
  if (el.parentNode !== host) host.append(el);
  el.innerHTML = `<span>${esc(text)}</span>` + (action ? `<button type="button">${esc(action)}</button>` : "");
  el.classList.add("on");
  if (action) el.querySelector("button").onclick = () => { el.classList.remove("on"); run(); };
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), action ? 7000 : 3500);
}

/* ---------- data ---------- */
function watch() {
  unwatch?.(); data = { bookings: [], flags: [], status: "loading" }; render();
  if (!store) return;
  const d = date;
  unwatch = store.watch(d, next => { if (d === date) { data = next; render(); } });
}
const go = d => { if (!isDate(d)) return; date = d; followToday = d === serviceDate(); watch(); };
const save = p => p.catch(() => toast("That booking no longer exists"));

/* ---------- screen ---------- */
const STATUS = { loading: ["", "Loading…"], local: ["warn", "This phone only"], synced: ["ok", "Team: up to date"],
  sending: ["warn", "Team: sending…"], offline: ["warn", "Team: offline"], error: ["bad", "Team: not connected"] };
const until = b => b.e === "close" ? "till close" : b.e ? "till " + b.e : "no end time";

const shown = {};
let scrolledFor = "";
const put = (id, html) => { if (shown[id] !== html) { shown[id] = html; $(id).innerHTML = html; } };
function render() {
  const today = date === serviceDate(), now = today ? nowMins() : -1;
  const d = new Date(date + "T12:00:00");
  $("title").textContent = (today ? "Today · " : "") + d.toLocaleDateString("en-IE", today ? { weekday: "short", day: "numeric", month: "short" } : { weekday: "long", day: "numeric", month: "long" });
  if (document.activeElement !== $("dpick")) $("dpick").value = date;
  $("clock").textContent = new Date().toLocaleTimeString("en-IE", { hour: "2-digit", minute: "2-digit", hour12: false });
  $("todayb").classList.toggle("is", today);
  const [cls, label] = STATUS[data.status];
  $("sync").className = "sync " + cls; $("sync").querySelector("span").textContent = label;

  const { items, from, to } = layout(data.bookings);
  const has = items.length > 0, loading = data.status === "loading";
  $("empty").hidden = has || loading;
  ["kpis", "nextbox", "tabs"].forEach(i => $(i).hidden = !has);
  $("floors").hidden = !has || view !== "floors";
  $("list").hidden = !has || view !== "list";
  document.querySelectorAll(".tab").forEach(t => { const on = t.dataset.v === view; t.classList.toggle("on", on); t.setAttribute("aria-pressed", on); });
  const covers = xs => xs.reduce((s, b) => s + b.c, 0);
  const used = AREAS.filter(a => items.some(b => b.a === a.k));

  put("kpis", `<div class="kpi"><b>${items.length}</b><span>Bookings</span></div><div class="kpi"><b>${covers(items)}</b><span>Covers</span></div>` +
    used.map(a => `<div class="kpi"><b>${covers(items.filter(b => b.a === a.k))}</b><span><i style="background:${a.c}"></i>${a.n}</span></div>`).join(""));

  const up = today ? items.filter(b => !b.done && b.sm >= now - 15) : items;
  $("nexth").textContent = !today ? "First arrivals" : up.length ? "Next arrivals" : "No more arrivals to check in";
  put("next", up.slice(0, 6).map(b => {
    const a = area(b.a), w = b.sm - now;
    const tag = !today ? a.n : w < 0 ? `${-w} min ago` : w === 0 ? "Due now" : w < 60 ? `In ${w} min` : `In ${Math.floor(w / 60)} h ${w % 60} min`;
    return `<button type="button" class="ncard" style="--c:${a.c}" data-id="${esc(b.id)}"><span class="in">${tag}</span><span class="t">${b.s} · ${b.c} pax</span><span class="n">${esc(b.n)}</span><span class="m">${a.n}${b.t ? " · Table " + esc(b.t) : ""}</span></button>`;
  }).join(""));

  const span = to - from, hours = span / 60, scroller = $("scroller"), left = scroller.scrollLeft;
  $("inner").style.minWidth = 150 + hours * 100 + "px";
  put("inner", `<div class="ruler">${Array.from({ length: hours }, (_, i) => `<div>${fmt(from + i * 60)}</div>`).join("")}</div>` +
    used.map(a => {
      const xs = lanes(items.filter(b => b.a === a.k));
      const height = (Math.max(...xs.map(b => b.lane)) + 1) * 52 + 12;
      return `<div class="floor" style="--c:${a.c}"><div class="flabel"><b>${a.n}</b><span>${a.f}</span><em>${covers(xs)} <small>covers</small></em></div><div class="lanes" style="min-height:${height}px;--h:${100 / hours}%">` +
        xs.map(b => `<button type="button" class="blk ${b.c >= 20 ? "big" : ""} ${b.e ? "" : "open"} ${b.done ? "done" : ""}" data-id="${esc(b.id)}" style="left:calc(${(b.sm - from) / span * 100}% + 2px);width:calc(${(Math.min(b.em, to) - b.sm) / span * 100}% - 4px);top:${8 + b.lane * 52}px"><b>${b.c} · ${esc(b.n)}</b><span>${b.s}${b.t ? " · T " + esc(b.t) : ""}</span></button>`).join("") +
        (now >= from && now <= to ? `<div class="now" style="left:${(now - from) / span * 100}%"></div>` : "") + `</div></div>`;
    }).join(""));
  scroller.scrollLeft = left;
  // once per day shown, open the chart at "now" (or the first booking)
  if (has && !$("floors").hidden && scrolledFor !== date) {
    scrolledFor = date;
    const start = now >= from && now <= to ? now : items[0].sm;
    scroller.scrollLeft = Math.max(0, (start - from - 30) / span * ($("inner").offsetWidth - (innerWidth <= 600 ? 96 : 150)));
  }

  const groups = new Map();
  items.forEach(b => groups.set(b.s, [...(groups.get(b.s) || []), b]));
  put("list", [...groups].map(([t, xs]) => `<div class="slot"><div class="tm">${t}</div><div class="cards">` + xs.map(b => {
    const a = area(b.a);
    return `<button type="button" class="card ${b.c >= 20 ? "big" : ""} ${b.done ? "done" : ""}" style="--c:${a.c}" data-id="${esc(b.id)}"><span class="p">${b.c}<small>PAX</small></span><span class="body"><span class="nm">${esc(b.n)}</span><span class="mt">${a.n}${b.t ? " · Table " + esc(b.t) : ""} · ${until(b)}</span>${b.note ? `<span class="has">Has comments</span>` : ""}</span><span class="ck">${b.done ? "✓" : ""}</span></button>`;
  }).join("") + `</div></div>`).join(""));

  put("flags", data.flags.length ? data.flags.map(f => `<div class="flag">${esc(f)}</div>`).join("") : `<div class="flag muted">Nothing flagged for this day.</div>`);
}

/* ---------- pop-up sheet ---------- */
const sheet = $("sheet"), sbox = $("sbox");
const closeSheet = () => { if (sheet.open) sheet.close(); };
function openSheet(html, color = "var(--line)") {
  sbox.innerHTML = html; sbox.style.setProperty("--c", color);
  if (!sheet.open) sheet.showModal();
  sbox.scrollTop = 0;
  sbox.querySelectorAll("[data-close]").forEach(x => x.onclick = closeSheet);
}
function details(id) {
  const b = data.bookings.find(x => x.id === id); if (!b) return;
  const a = area(b.a);
  openSheet(`<div class="area">${a.n}</div><h4>${esc(b.n)}</h4><div class="grid"><div><b>${b.s}</b><span>Arrives</span></div><div><b>${b.c}</b><span>Covers</span></div><div><b>${b.e === "close" ? "Close" : b.e || "?"}</b><span>Until</span></div></div>
    <div class="note">${b.t ? `<b>Table ${esc(b.t)}</b>` : "No table set"}</div>
    <h5>Comments</h5><div class="comments${b.note ? "" : " none"}">${b.note ? esc(b.note) : "No comments"}</div>
    <div class="btns"><button type="button" class="btn pri" id="ck">${b.done ? "Unmark" : "Mark checked ✓"}</button></div>
    <div class="btns"><button type="button" class="btn sec" id="ed">Edit</button><button type="button" class="btn sec" data-close>Close</button></div>`, a.c);
  $("ck").onclick = () => { closeSheet(); save(store.patch(id, { done: !b.done })); };
  $("ed").onclick = () => form(b);
}
function form(ex) {
  const b = ex || { n: "", c: 2, s: "19:00", e: "", a: "middle", t: "", note: "", date };
  const close = b.e === "close";
  openSheet(`<h4>${ex ? "Edit booking" : "New booking"}</h4><form class="f" id="bf" novalidate>
    <label>Name<input name="n" value="${esc(b.n)}" maxlength="80" autocomplete="off"></label>
    <div class="two"><label>Covers<input name="c" inputmode="numeric" value="${b.c}" maxlength="4"></label><label>Date<input name="date" type="date" value="${b.date}"></label></div>
    <div class="two"><label>Arrives<input name="s" type="time" value="${b.s}"></label><label>Until<input name="e" type="time" value="${close ? "" : b.e}" ${close ? "disabled" : ""}></label></div>
    <label class="chk"><input name="close" type="checkbox" ${close ? "checked" : ""}> Stays till close</label>
    <label>Area<select name="a">${AREAS.map(a => `<option value="${a.k}" ${a.k === b.a ? "selected" : ""}>${a.n}</option>`).join("")}</select></label>
    <label>Table(s)<input name="t" value="${esc(b.t)}" maxlength="80" placeholder="e.g. 62 or 3, 4, 5" autocomplete="off"></label>
    <label>Comments<textarea name="note" maxlength="2000">${esc(b.note)}</textarea></label>
    <p class="err" id="err" role="alert"></p>
    <div class="btns"><button type="submit" class="btn pri">Save</button><button type="button" class="btn sec" data-close>Cancel</button></div>
    ${ex ? `<div class="btns"><button type="button" class="btn dng" id="del">Delete booking</button></div>` : ""}</form>`);
  const f = $("bf");
  f.elements.close.onchange = ev => { f.elements.e.disabled = ev.target.checked; if (ev.target.checked) f.elements.e.value = ""; };
  f.onsubmit = ev => {
    ev.preventDefault();
    const v = Object.fromEntries(["n", "c", "date", "s", "e", "a", "t", "note"].map(k => [k, f.elements[k].value]));
    if (f.elements.close.checked) v.e = "close";
    const problem = formError(v) || (isDate(v.date) ? "" : "Add a date");
    if (problem) { $("err").textContent = problem; return; }
    const rec = cleanBooking({ ...v, c: Number(v.c), id: ex ? ex.id : newId(), done: ex ? ex.done : false });
    closeSheet();
    if (ex) {
      // send only what changed, so a tick made on another phone is not undone
      const changed = Object.fromEntries(Object.entries(rec).filter(([k, val]) => k !== "id" && val !== ex[k]));
      if (Object.keys(changed).length) save(store.patch(ex.id, changed));
    } else save(store.put(rec));
    if (rec.date !== date) { go(rec.date); toast("Saved. Showing that day."); }
  };
  if (ex) $("del").onclick = () => {
    closeSheet();
    const old = data.bookings.find(x => x.id === ex.id) || ex, from = store;
    save(from.remove(ex.id));
    toast("Booking deleted", "Undo", () => save(from.put(old)));
  };
}
function flagForm() {
  const forDate = date;
  openSheet(`<h4>Watch out for</h4><div class="f"><label>One note per line<textarea id="fl">${esc(data.flags.join("\n"))}</textarea></label></div>
    <div class="btns"><button type="button" class="btn pri" id="sv">Save</button><button type="button" class="btn sec" data-close>Cancel</button></div>`);
  $("sv").onclick = () => { const v = cleanFlags($("fl").value.split("\n")); closeSheet(); save(store.setFlags(forDate, v)); };
}

/* ---------- settings: team link and backup ---------- */
const teamLink = () => location.origin + location.pathname + "#team=" + team;
function settings() {
  const teamHtml = !config
    ? `<p class="note">Team sharing is not set up yet. Bookings are saved on this phone only. The setup guide explains how to switch it on.</p>`
    : team
      ? `<p class="note">Anyone with this link can see and change the bookings. Send it only to your team.</p>
         <div class="f"><label>Team link<input id="tl" readonly value="${esc(teamLink())}"></label></div>
         <div class="btns"><button type="button" class="btn pri" id="copy">Copy link</button><button type="button" class="btn sec" id="leave">Leave team</button></div>
         <div class="btns"><button type="button" class="btn sec" id="up">Copy this phone's old bookings to the team</button></div>`
      : `<p class="note">Got a team link? Paste it here. Starting the first board? Tap “Start team board”.</p>
         <div class="f"><label>Team link<input id="tj" autocomplete="off" autocapitalize="none" spellcheck="false"></label></div>
         <div class="btns"><button type="button" class="btn pri" id="join">Join</button><button type="button" class="btn sec" id="start">Start team board</button></div>`;
  openSheet(`<h4>Settings</h4><h5>Team</h5>${teamHtml}<h5>Backup</h5>
    <div class="btns"><button type="button" class="btn sec" id="exp">Save a backup</button><button type="button" class="btn sec" id="imp">Load a file</button></div>
    <input type="file" id="file" accept=".json,application/json" hidden>
    <div class="btns"><button type="button" class="btn sec" data-close>Close</button></div>`);
  if ($("join")) {
    $("join").onclick = () => { const c = parseTeam($("tj").value); if (!c) return toast("That is not a team link"); useTeam(c); };
    $("start").onclick = () => useTeam(newTeamCode());
  }
  if ($("copy")) {
    $("copy").onclick = async () => { try { await navigator.clipboard.writeText(teamLink()); toast("Link copied"); } catch { $("tl").select(); toast("Press and hold the link to copy it"); } };
    $("leave").onclick = () => useTeam("");
    $("up").onclick = async () => {
      if (!store) return toast("Not connected to the team yet");
      const old = await localStore(storage, toast).exportAll();
      const parsed = parseImport(JSON.stringify(old));
      if (!parsed.bookings.length && !parsed.notes.length) return toast("There are no old bookings on this phone");
      await store.importAll(keepExisting(parsed, await store.exportAll())); closeSheet(); toast(`Copied ${parsed.bookings.length} bookings to the team`);
    };
  }
  $("exp").onclick = async () => {
    if (!store) return toast("Not connected to the team yet");
    try {
      const blob = new Blob([JSON.stringify(await store.exportAll(), null, 2)], { type: "application/json" });
      const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `clancys-backup-${serviceDate()}.json`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch { toast("Couldn't make the backup"); }
  };
  $("imp").onclick = () => store ? $("file").click() : toast("Not connected to the team yet");
  $("file").onchange = async ev => {
    const file = ev.target.files[0]; if (!file) return;
    let parsed;
    try { parsed = parseImport(await file.text()); } catch { return toast("That file can't be read"); }
    const { bookings, notes, skipped } = parsed;
    if (!bookings.length && !notes.length) return toast("No bookings found in that file");
    const days = [...new Set(bookings.map(b => b.date))].sort();
    openSheet(`<h4>Load this file?</h4><p class="note">${bookings.length} bookings for ${days.length} day(s)${days.length ? ": " + days.join(", ") : ""}.${skipped ? ` ${skipped} could not be read and will be left out.` : ""} Bookings already on the board with the same ID are replaced.</p>
      <div class="btns"><button type="button" class="btn pri" id="ok">Load</button><button type="button" class="btn sec" data-close>Cancel</button></div>`);
    $("ok").onclick = async () => { closeSheet(); await store.importAll(keepExisting(parsed, await store.exportAll())); if (days.length && !days.includes(date)) go(days[0]); toast("Loaded"); };
  };
}
function useTeam(code) {
  if (!setPref("clancys-team", code)) return toast("This phone would not save the team link");
  location.hash = ""; location.reload();
}

/* ---------- start ---------- */
async function start() {
  const linked = location.hash.includes("team=") ? parseTeam(location.hash) : "";
  team = getPref("clancys-team");
  if (location.hash.includes("team=")) {
    if (!linked) toast("That team link is not complete");
    else if (linked !== team && (!team || confirm("Switch this phone to a different team board?"))) { team = linked; setPref("clancys-team", team); }
    history.replaceState(null, "", location.pathname + location.search);
  }
  render();
  window.clancysStarted = true; $("boot").hidden = true;
  if (team && config) {
    try {
      store = await (await import("./team.js")).teamStore(config, team, toast);
    } catch {
      // never fall back to phone-only silently: edits would not reach the team
      data.status = "error"; render();
      toast("Can't connect to the team board", "Retry", () => location.reload());
      return;
    }
  } else store = localStore(storage, toast);
  watch();
}

$("prev").onclick = () => go(shiftDate(date, -1));
$("nextd").onclick = () => go(shiftDate(date, 1));
$("todayb").onclick = () => go(serviceDate());
$("dpick").onchange = e => go(e.target.value);
const ready = fn => () => store ? fn() : toast("Still connecting…");
$("add").onclick = ready(() => form(null));
$("editflags").onclick = ready(() => data.status === "loading" ? toast("Still loading…") : flagForm());
$("menu").onclick = settings;
document.querySelectorAll(".tab").forEach(t => t.onclick = () => { view = t.dataset.v; setPref("clancys-view", view); render(); });
document.querySelector("main").addEventListener("click", e => { const el = e.target.closest("[data-id]"); if (el) details(el.dataset.id); });
// "close" arrives a moment late: do nothing if another pop-up has opened since
sheet.addEventListener("close", () => { if (sheet.open) return; sbox.innerHTML = ""; document.body.append($("toast")); });
sheet.addEventListener("click", e => { if (e.target === sheet && !$("bf")) closeSheet(); });
function tick() { if (followToday && date !== serviceDate()) { date = serviceDate(); watch(); } else render(); }
setInterval(tick, 20000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
addEventListener("storage", () => store?.refresh());
addEventListener("hashchange", () => { if (location.hash.includes("team=")) location.reload(); });
if ("serviceWorker" in navigator) {
  const had = !!navigator.serviceWorker.controller;
  let waiting = false, reloaded = false;
  // switch to a new version, but never while someone is filling something in
  const apply = () => { if (waiting && !reloaded && !sheet.open) { reloaded = true; location.reload(); } };
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) { waiting = true; apply(); } });
  sheet.addEventListener("close", () => setTimeout(apply, 4000));
  navigator.serviceWorker.register("sw.js").then(reg => {
    const check = () => { if (!document.hidden && navigator.onLine) reg.update().catch(() => {}); };
    document.addEventListener("visibilitychange", check);
    setInterval(check, 15 * 60 * 1000);
  }).catch(() => {});
}
// ask the phone not to clear saved bookings when it is short of space
navigator.storage?.persist?.().catch(() => {});
start();
