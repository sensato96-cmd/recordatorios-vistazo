/* Vistazo · Diario: ideas y notas por tema, escritas en viñetas.
   Tabla diary_entries en Supabase; funciona también sin conexión (localStorage). */
(function () {
"use strict";
var V = window.VISTAZO, T = window.VIAJES;
if (!V || !T) return;

var KEY = "vistazo.diario.v1";
var TOPICS = ["Ideas", "Trabajo", "Estudios", "Coche", "Casa", "Compras", "Personal"];
var UU = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, OK = /^\d{4}-\d{2}-\d{2}$/;
var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var pad = function (n) { return ("0" + n).slice(-2); };
var iso = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
var dt = function (s) { var p = s.split("-"); return new Date(+p[0], p[1] - 1, +p[2]); };
var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
var uid = function () { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); };
var today = function () { return iso(new Date()); };
var PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';

function mark(el, key, val) { $$("button", el).forEach(function (b) { b.setAttribute("aria-pressed", b.dataset[key] === val); }); }
function nudge(el) { el.classList.remove("nudge"); void el.offsetWidth; el.classList.add("nudge"); el.focus(); }
function dlab(s) { return dt(s).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, ""); }
/* Cada línea es una viñeta; se quitan los marcadores "- ", "* ", "•" y "1. " */
function lines(txt) {
  return String(txt || "").split(/\r?\n/).map(function (l) { return l.replace(/^\s*(?:[-*]\s+|[•·]\s*|\d+[.)]\s+)/, "").replace(/\s+/g, " ").trim(); }).filter(Boolean).slice(0, 100);
}

/* ===== Modelo ===== */
function normB(x) { x = x || {}; return { id: String(x.id || uid()).slice(0, 64), t: String(x.t || "").trim().slice(0, 400) }; }
function norm(e) {
  e.id = UU.test(e.id || "") ? e.id : uid();
  e.title = String(e.title || "").trim().slice(0, 200) || "Sin título";
  e.topic = String(e.topic || "").trim().slice(0, 60);
  e.date = OK.test(e.date || "") ? e.date : today();
  e.notes = String(e.notes || "").slice(0, 8000);
  e.pin = !!e.pin;
  e.c = (isFinite(+e.c) && +e.c > 0) ? +e.c : Date.now();
  e.bullets = (Array.isArray(e.bullets) ? e.bullets : []).map(normB).filter(function (b) { return b.t; }).slice(0, 300);
  return e;
}
function load() {
  try { var r = JSON.parse(localStorage.getItem(KEY)); if (r && Array.isArray(r.items)) { r.items.forEach(norm); return { items: r.items, sigs: r.sigs || {}, topic: r.topic || "" }; } } catch (e) {}
  return { items: [], sigs: {}, topic: "" };
}
var S = load(), UI = { open: null, tab: "b", q: "" };
var get = function (id) { return S.items.filter(function (e) { return e.id === id; })[0]; };
function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function sig(e) { return JSON.stringify([e.title, e.topic, e.date, e.notes, e.pin, e.bullets]); }

/* ===== Sincronización (tabla diary_entries) ===== */
var STAT = { local: "Modo local", saving: "Guardando…", ok: "Sincronizado", off: "Sin conexión: cambios en local", err: "Error al sincronizar" };
var pushT, busy = false, again = false, hadUser = false, lastPull = 0;
function stat(k) { var el = $("#drsync"); if (!el) return; el.dataset.s = k; $("span", el).textContent = STAT[k]; }
function row(e) { return { id: e.id, user_id: V.user.id, title: e.title, topic: e.topic, entry_date: e.date, bullets: e.bullets, notes: e.notes || "", pinned: !!e.pin, updated_at: new Date().toISOString() }; }
function from(r) { return norm({ id: r.id, title: r.title, topic: r.topic, date: r.entry_date, bullets: r.bullets, notes: r.notes, pin: r.pinned, c: Date.parse(r.created_at) }); }
function persist() { saveLocal(); queue(); }
function queue() { if (!V.sb || !V.user) return; stat(navigator.onLine ? "saving" : "off"); clearTimeout(pushT); pushT = setTimeout(push, 700); }
async function push() {
  var sb = V.sb;
  if (!sb || !V.user) return false;
  if (busy) { again = true; return false; }
  busy = true;
  var sg = S.sigs, up = [], del = [], ok = true;
  S.items.forEach(function (e) { if (sg[e.id] !== sig(e)) up.push(e); });
  Object.keys(sg).forEach(function (id) { if (!get(id)) del.push(id); });
  var rows = up.map(row), ss = up.map(sig);
  try {
    if (rows.length) { var a = await sb.from("diary_entries").upsert(rows); if (a.error) throw a.error; up.forEach(function (e, i) { sg[e.id] = ss[i]; }); }
    if (del.length) { var b = await sb.from("diary_entries").delete().in("id", del); if (b.error) throw b.error; del.forEach(function (id) { delete sg[id]; }); }
    saveLocal(); stat("ok");
  } catch (err) { ok = false; stat(navigator.onLine ? "err" : "off"); }
  busy = false;
  if (again) { again = false; queue(); }
  return ok;
}
async function sync() {
  var sb = V.sb;
  if (!sb || !V.user) return;
  stat("saving");
  var first = !Object.keys(S.sigs).length;
  if (!first && !(await push())) return;
  var r = await sb.from("diary_entries").select("*").order("created_at");
  if (r.error) { stat(navigator.onLine ? "err" : "off"); return; }
  var remote = r.data.map(from), have = {};
  remote.forEach(function (x) { have[x.id] = 1; });
  var keep = first ? S.items.filter(function (x) { return !have[x.id]; }) : [];
  S.sigs = {}; remote.forEach(function (x) { S.sigs[x.id] = sig(x); });
  S.items = remote.concat(keep);
  lastPull = Date.now(); saveLocal(); render();
  if (keep.length) await push(); else stat("ok");
}
function onUser() {
  if (V.user) { hadUser = true; sync(); }
  else { if (hadUser) { S.items = []; S.sigs = {}; UI.open = null; saveLocal(); render(); } hadUser = false; stat("local"); }
}

/* ===== Render ===== */
function cmp(a, b) { return (b.pin - a.pin) || b.date.localeCompare(a.date) || (b.c - a.c); }
function vis(e) {
  if (S.topic && e.topic !== S.topic) return false;
  var q = UI.q.trim().toLowerCase();
  if (!q) return true;
  return (e.title + " " + e.topic + " " + e.notes + " " + e.bullets.map(function (b) { return b.t; }).join(" ")).toLowerCase().indexOf(q) !== -1;
}
function topHTML(e) {
  var open = UI.open === e.id, n = e.bullets.length, meta = [e.topic || "Sin tema", dlab(e.date)].join(" · ");
  var prev = (!open && n) ? '<ul class="dr-prev">' + e.bullets.slice(0, 3).map(function (b) { return "<li>" + esc(b.t) + "</li>"; }).join("") + (n > 3 ? '<li class="more mono">+' + (n - 3) + " más</li>" : "") + "</ul>" : "";
  return '<button class="tc-head" type="button" data-act="open" aria-expanded="' + open + '"><span class="tc-ico">' + PEN + "</span>" +
    '<span><b class="tc-dest">' + esc(e.title) + '</b><span class="tc-meta mono">' + esc(meta) + "</span></span>" +
    '<span class="tc-right">' + (e.pin ? '<span class="tc-chip pj-chip" data-s="en_curso">Fijada</span>' : "") + '<span class="tc-cd"><b class="pj-cost">' + n + '</b><small class="mono">' + (n === 1 ? "viñeta" : "viñetas") + "</small></span></span></button>" + prev;
}
function bLi(b) {
  return '<li class="ti dr-b" data-iid="' + esc(b.id) + '"><i class="dr-dot" aria-hidden="true"></i><span class="dr-t" data-act="edit" tabindex="0" title="Toca para editar">' + esc(b.t) + '</span><button class="del" type="button" data-act="ditem" aria-label="Quitar viñeta">×</button></li>';
}
function tabB(e) {
  return (e.bullets.length ? '<ul class="tlist dr-list">' + e.bullets.map(bLi).join("") + "</ul>" : '<p class="tnote">Escribe tus ideas abajo: cada línea es una viñeta.</p>') +
    '<div class="tadd-row"><input class="field dr-add" maxlength="400" placeholder="Nueva viñeta (Enter para añadir; puedes pegar varias líneas)" autocomplete="off" aria-label="Nueva viñeta"><button class="ghost mono" type="button" data-act="add">Añadir</button></div>';
}
function tabD(e) {
  return '<div class="tgrid">' +
    '<label class="tl">Título<input class="field" data-f="title" maxlength="200" value="' + esc(e.title) + '"></label>' +
    '<label class="tl">Tema<input class="field" data-f="topic" list="dr-topics" maxlength="60" value="' + esc(e.topic) + '"></label>' +
    '<label class="tl">Fecha<input class="field mono" type="date" data-f="date" value="' + esc(e.date) + '"></label></div>' +
    '<label class="tl">Notas libres<textarea class="field" data-f="notes" maxlength="8000" placeholder="Texto largo, enlaces, referencias…">' + esc(e.notes) + "</textarea></label>" +
    '<div class="tact"><button class="ghost mono" type="button" data-act="pin">' + (e.pin ? "Quitar de fijadas" : "Fijar arriba") + "</button>" +
    (e.bullets.length ? '<button class="ghost mono" type="button" data-act="remind">Pasar viñetas a recordatorio</button>' : "") +
    '<button class="ghost mono" type="button" data-act="del">Eliminar entrada</button></div>';
}
function detailHTML(e) {
  var tabs = '<div class="ttabs" role="tablist">' + [["b", "Viñetas"], ["d", "Datos y notas"]].map(function (x) {
    return '<button type="button" role="tab" data-act="tab" data-tab="' + x[0] + '" aria-selected="' + (UI.tab === x[0]) + '">' + x[1] + (x[0] === "b" && e.bullets.length ? "<em>" + e.bullets.length + "</em>" : "") + "</button>";
  }).join("") + "</div>";
  return tabs + (UI.tab === "d" ? tabD(e) : tabB(e));
}
function cardHTML(e, i, anim) {
  var open = UI.open === e.id;
  return '<article class="tcard' + (anim ? " enter" : "") + '" data-id="' + e.id + '" data-st="diario" style="--i:' + (i || 0) + '"><div class="tc-top">' + topHTML(e) + '</div><div class="tc-detail"' + (open ? "" : " hidden") + ">" + (open ? detailHTML(e) : "") + "</div></article>";
}
function renderCard(id, focus, fresh) {
  var e = get(id), old = $('#diaryv .tcard[data-id="' + id + '"]');
  if (!e || !old) return;
  var tmp = document.createElement("div"); tmp.innerHTML = cardHTML(e);
  var n = tmp.firstElementChild;
  if (fresh && !reduce.matches) $(".tc-detail", n).classList.add("in");
  old.replaceWith(n);
  if (focus) { var f = $(focus, n); if (f) f.focus(); }
}
function patchTop(id) { var e = get(id), c = $('#diaryv .tcard[data-id="' + id + '"]'); if (e && c) $(".tc-top", c).innerHTML = topHTML(e); }
function renderTopics() {
  var el = $("#drtopics"), m = {}, ks;
  S.items.forEach(function (e) { if (e.topic) m[e.topic] = (m[e.topic] || 0) + 1; });
  ks = Object.keys(m).sort(function (a, b) { return a.localeCompare(b, "es"); });
  if (S.topic && !m[S.topic]) S.topic = "";
  el.hidden = !ks.length;
  el.innerHTML = '<button type="button" data-t="" aria-pressed="' + !S.topic + '">Todos</button>' + ks.map(function (k) { return '<button type="button" data-t="' + esc(k) + '" aria-pressed="' + (S.topic === k) + '">' + esc(k) + " <em>" + m[k] + "</em></button>"; }).join("");
  var all = TOPICS.slice(); ks.forEach(function (k) { if (all.indexOf(k) === -1) all.push(k); });
  $("#dr-topics").innerHTML = all.map(function (k) { return '<option value="' + esc(k) + '">'; }).join("");
}
function renderSummary() {
  var n = S.items.length, nb = S.items.reduce(function (a, e) { return a + e.bullets.length; }, 0);
  if (!n) { $("#drsum-p").textContent = "Aún no hay entradas. Apunta aquí lo que se te ocurra, en viñetas y por tema."; return; }
  var last = S.items.slice().sort(cmp).sort(function (a, b) { return b.c - a.c; })[0];
  $("#drsum-p").textContent = n + (n === 1 ? " entrada" : " entradas") + " · " + nb + (nb === 1 ? " viñeta" : " viñetas") + ". Última: " + dlab(last.date) + ".";
}
function render() {
  renderSummary(); renderTopics();
  var list = S.items.filter(vis).sort(cmp);
  $("#drlist").innerHTML = list.map(function (e, i) { return cardHTML(e, i, true); }).join("") || '<p class="empty">' + (S.items.length ? "Nada coincide con este filtro." : "Todavía no hay entradas. Escribe la primera arriba.") + "</p>";
}

/* ===== Interfaz ===== */
var sec = document.createElement("section");
sec.id = "diaryv"; sec.className = "vsec"; sec.setAttribute("aria-label", "Diario");
sec.innerHTML = '<div class="vl"><aside class="vside">' +
  '<section class="glance" aria-labelledby="drsum-h"><h2 id="drsum-h">Diario</h2><p class="gs" id="drsum-p"></p></section>' +
  '<section class="compose" aria-label="Nueva entrada"><input class="ntitle" id="drtitle" placeholder="¿Qué se te ha ocurrido?" autocomplete="off" maxlength="200" aria-label="Título de la entrada">' +
  '<div class="ctl"><input class="field" id="drtopic" list="dr-topics" placeholder="Tema (ej. Coche, Ideas)" autocomplete="off" maxlength="60" aria-label="Tema" style="flex:1;min-width:150px"></div>' +
  '<textarea class="field" id="drtext" rows="4" maxlength="12000" placeholder="Viñetas: una idea por línea" aria-label="Viñetas" style="width:100%;resize:vertical"></textarea>' +
  '<div class="ctl"><button class="btn" id="dradd" type="button" style="margin-left:auto">Añadir entrada</button></div>' +
  '<p class="vstat mono tmsg" id="drmsg" role="status" aria-live="polite" hidden><i></i><span></span></p></section>' +
  '<datalist id="dr-topics"></datalist>' +
  '</aside><div class="vmain"><div class="tbar"><input class="field" id="drq" type="search" placeholder="Buscar en el diario" autocomplete="off" aria-label="Buscar en el diario" style="flex:1;min-width:140px">' +
  '<span class="tbar-r"><span class="sync mono" id="drsync" data-s="local" role="status"><i></i><span>Modo local</span></span></span></div>' +
  '<div class="seg" id="drtopics" role="group" aria-label="Filtrar por tema" hidden></div>' +
  '<main id="drlist"></main></div></div>';
var anchor = $("#projv") || $("#calv") || $("#trips");
anchor.after(sec);

var css = document.createElement("style");
css.textContent = '#app[data-v="diary"]>#diaryv{display:block}' +
  '#diaryv .dr-prev{list-style:none;margin:0;padding:0 16px 12px 58px;display:grid;gap:2px;color:var(--ink2);font-size:.9rem}' +
  '#diaryv .dr-prev li{position:relative;padding-left:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
  '#diaryv .dr-prev li::before{content:"";position:absolute;left:0;top:.62em;width:5px;height:5px;border-radius:50%;background:currentColor;opacity:.55}' +
  '#diaryv .dr-prev .more::before{display:none}' +
  '#diaryv .dr-b{gap:10px}' +
  '#diaryv .dr-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--acc);margin:0 4px}' +
  '#diaryv .dr-t{flex:1;min-width:0;overflow-wrap:anywhere;cursor:text;border-radius:4px;outline:none}' +
  '#diaryv .dr-t[contenteditable="true"]{background:rgba(127,127,127,.15);padding:0 4px;box-shadow:0 0 0 1px var(--line)}' +
  '#diaryv #drtopics{flex-wrap:wrap}#diaryv #drtopics em{font-style:normal;opacity:.6;margin-left:4px}';
document.head.appendChild(css);

var msgT;
function msg(k, txt) { var el = $("#drmsg"); clearTimeout(msgT); el.hidden = !k; if (!k) return; el.dataset.s = k; $("span", el).textContent = txt; if (k === "ok") msgT = setTimeout(function () { msg(); }, 6000); }

function addEntry() {
  var t = $("#drtitle").value.trim(), ls = lines($("#drtext").value), topic = $("#drtopic").value.trim();
  if (!t && !ls.length) { nudge($("#drtitle")); msg("err", "Escribe un título o alguna viñeta."); return; }
  var e = norm({ title: t || ("Notas del " + dlab(today())), topic: topic, date: today(), bullets: ls.map(function (x) { return { id: uid(), t: x }; }), notes: "", pin: false });
  S.items.unshift(e);
  if (S.topic && S.topic !== e.topic) S.topic = "";
  UI.q = ""; $("#drq").value = ""; UI.open = e.id; UI.tab = "b";
  $("#drtitle").value = ""; $("#drtext").value = "";
  persist(); render();
  if (!ls.length) renderCard(e.id, ".dr-add");
  msg("ok", "Entrada añadida.");
}
$("#dradd").addEventListener("click", addEntry);
$("#drtitle").addEventListener("keydown", function (ev) { if (ev.key === "Enter") { ev.preventDefault(); $("#drtext").focus(); } });
$("#drtext").addEventListener("keydown", function (ev) { if (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); addEntry(); } });
$("#drq").addEventListener("input", function () {
  UI.q = this.value;
  var list = S.items.filter(vis).sort(cmp);
  $("#drlist").innerHTML = list.map(function (e, i) { return cardHTML(e, i, false); }).join("") || '<p class="empty">Nada coincide con esta búsqueda.</p>';
});
$("#drtopics").addEventListener("click", function (ev) { var b = ev.target.closest("button"); if (!b) return; S.topic = b.dataset.t; saveLocal(); render(); });

function addBullets(card, e) {
  var inp = $(".dr-add", card), ls = lines(inp.value);
  if (!ls.length) { nudge(inp); return; }
  ls.forEach(function (t) { e.bullets.push({ id: uid(), t: t.slice(0, 400) }); });
  persist(); renderCard(e.id, ".dr-add"); renderSummary();
}
function startEdit(sp) {
  if (sp.isContentEditable) return;
  sp.dataset.old = sp.textContent; sp.setAttribute("contenteditable", "true"); sp.focus();
  try { var r = document.createRange(); r.selectNodeContents(sp); r.collapse(false); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (x) {}
}
function endEdit(sp) {
  if (sp.getAttribute("contenteditable") !== "true") return;
  sp.removeAttribute("contenteditable");
  var card = sp.closest(".tcard"), li = sp.closest("li"), e = card && get(card.dataset.id);
  var b = e && e.bullets.filter(function (x) { return x.id === li.dataset.iid; })[0];
  if (!e || !b) return;
  var v = sp.textContent.replace(/\s+/g, " ").trim().slice(0, 400);
  if (!v) { e.bullets = e.bullets.filter(function (x) { return x !== b; }); persist(); renderCard(e.id); renderSummary(); return; }
  if (v !== b.t) { b.t = v; persist(); }
  sp.textContent = b.t;
}

var list = $("#drlist");
list.addEventListener("click", function (ev) {
  var b = ev.target.closest("[data-act]"); if (!b) return;
  var card = b.closest(".tcard"); if (!card) return;
  var e = get(card.dataset.id); if (!e) return;
  var act = b.dataset.act;
  if (act === "open") {
    var prev = UI.open; UI.open = prev === e.id ? null : e.id; UI.tab = "b";
    if (prev && prev !== e.id) renderCard(prev);
    renderCard(e.id, null, UI.open === e.id);
  } else if (act === "tab") { UI.tab = b.dataset.tab; renderCard(e.id); }
  else if (act === "edit") startEdit(b);
  else if (act === "ditem") { var li = b.closest("li"); e.bullets = e.bullets.filter(function (x) { return x.id !== li.dataset.iid; }); persist(); renderCard(e.id); renderSummary(); }
  else if (act === "add") addBullets(card, e);
  else if (act === "pin") { e.pin = !e.pin; persist(); render(); }
  else if (act === "remind") {
    var n = V.addReminders([{ title: "Diario: " + e.title, date: "", prio: "media", cat: "Personal", subs: e.bullets.slice(0, 12).map(function (x) { return x.t; }) }]);
    msg(n ? "ok" : "err", n ? "Recordatorio creado en “En mente”." : "No se pudo crear el recordatorio.");
  } else if (act === "del") {
    if (!b.dataset.arm) { b.dataset.arm = "1"; b.textContent = "¿Seguro? Pulsa de nuevo"; setTimeout(function () { if (b.isConnected) { delete b.dataset.arm; b.textContent = "Eliminar entrada"; } }, 3500); return; }
    card.classList.add("leaving");
    setTimeout(function () { S.items = S.items.filter(function (x) { return x.id !== e.id; }); if (UI.open === e.id) UI.open = null; persist(); render(); }, reduce.matches ? 0 : 150);
  }
});
list.addEventListener("keydown", function (ev) {
  var t = ev.target;
  if (t.classList.contains("dr-add") && ev.key === "Enter") { ev.preventDefault(); var card = t.closest(".tcard"), e = card && get(card.dataset.id); if (e) addBullets(card, e); return; }
  if (t.classList.contains("dr-t")) {
    var editing = t.getAttribute("contenteditable") === "true";
    if (ev.key === "Enter") { ev.preventDefault(); if (editing) t.blur(); else startEdit(t); }
    else if (ev.key === "Escape" && editing) { t.textContent = t.dataset.old || t.textContent; t.blur(); }
  }
});
list.addEventListener("focusout", function (ev) { if (ev.target.classList && ev.target.classList.contains("dr-t")) endEdit(ev.target); });
list.addEventListener("paste", function (ev) {
  var t = ev.target; if (!t.classList || !t.classList.contains("dr-add")) return;
  var txt = (ev.clipboardData && ev.clipboardData.getData("text")) || "";
  if (!/\n/.test(txt.trim())) return;
  ev.preventDefault(); t.value = txt;
  var card = t.closest(".tcard"), e = card && get(card.dataset.id); if (e) addBullets(card, e);
});
list.addEventListener("input", function (ev) {
  var f = ev.target.dataset && ev.target.dataset.f; if (!f) return;
  var card = ev.target.closest(".tcard"), e = card && get(card.dataset.id); if (!e) return;
  if (f === "title" || f === "topic" || f === "notes") { e[f] = ev.target.value; persist(); if (f === "title") patchTop(e.id); }
});
list.addEventListener("change", function (ev) {
  var f = ev.target.dataset && ev.target.dataset.f; if (!f) return;
  var card = ev.target.closest(".tcard"), e = card && get(card.dataset.id); if (!e) return;
  e[f] = ev.target.value; norm(e); persist(); render();
});

/* ===== Inicio ===== */
document.addEventListener("vistazo:user", onUser);
document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && V.user && Date.now() - lastPull > 20000) sync(); });
window.addEventListener("online", function () { if (V.user) sync(); });
T.registerView("diary", { h1: "Diario", title: "Diario · Vistazo", stage: "rec", hash: "diario", onShow: render }, "Diario");
render(); stat("local");
if (V.user) onUser();
})();
