/* Vistazo · Viajes + fondos 3D (almanaque antiguo / ciudades).
   Requiere el puente window.VISTAZO que define index.html (sb, user, addReminders). */
(function () {
"use strict";
var V = window.VISTAZO;
if (!V) return;

/* ===== Utilidades ===== */
var KEY = "vistazo.trips.v1", VKEY = "vistazo.view";
var ST = [["sonado", "Soñado"], ["planeado", "Planeado"], ["reservado", "Reservado"], ["hecho", "Hecho"]], STL = {};
ST.forEach(function (s) { STL[s[0]] = s[1]; });
var UU = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, OK = /^\d{4}-\d{2}-\d{2}$/;
var PRESET = {
  maleta: ["Pasaporte o DNI", "Cargador y cable", "Adaptador de enchufe", "Medicinas personales", "Neceser", "Ropa interior y calcetines", "Calzado cómodo", "Gafas de sol"],
  reservas: ["Vuelos o transporte", "Alojamiento", "Seguro de viaje", "Traslado desde el aeropuerto", "Entradas y actividades", "Dinero o tarjeta para el destino"]
};
var TABS = [["datos", "Datos"], ["maleta", "Maleta"], ["reservas", "Reservas"], ["itinerario", "Itinerario"], ["gastos", "Gastos"]];
var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var pad = function (n) { return ("0" + n).slice(-2); };
var iso = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
var dt = function (s) { var p = s.split("-"); return new Date(+p[0], p[1] - 1, +p[2]); };
var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
var uid = function () { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); };
var today = iso(new Date());
var diff = function (s, from) { return Math.round((dt(s) - dt(from || today)) / 864e5); };
var nf = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
var CHK = '<span class="ckf"></span><svg viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="M3.5 8.5l3 3 6-7"/></svg>';
var PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
function nudge(el) { el.classList.remove("nudge"); void el.offsetWidth; el.classList.add("nudge"); el.focus(); }
function mark(el, key, val) { $$("button", el).forEach(function (b) { b.setAttribute("aria-pressed", b.dataset[key] === val); }); }

/* ===== Modelo y almacenamiento ===== */
function norm(t) {
  t.id = UU.test(t.id || "") ? t.id : uid();
  t.dest = String(t.dest || "Sin destino").slice(0, 200);
  t.start = OK.test(t.start || "") ? t.start : "";
  t.end = OK.test(t.end || "") ? t.end : "";
  if (t.start && t.end && t.end < t.start) t.end = t.start;
  t.status = STL[t.status] ? t.status : "sonado";
  t.budget = (t.budget != null && t.budget !== "" && isFinite(+t.budget) && +t.budget >= 0) ? +t.budget : null;
  t.notes = String(t.notes || "").slice(0, 4000);
  t.items = Array.isArray(t.items) ? t.items : [];
  t.exp = Array.isArray(t.exp) ? t.exp : [];
  t.reminded = !!t.reminded;
  return t;
}
function mkTrip(o) { o.id = uid(); return norm(o); }
function load() {
  try {
    var r = JSON.parse(localStorage.getItem(KEY));
    if (r && Array.isArray(r.items)) { r.items.forEach(norm); return { items: r.items, sigs: r.sigs || {}, filter: r.filter || "all" }; }
  } catch (e) {}
  return { items: [], sigs: {}, filter: "all" };
}
var S = load(), UI = { open: null, tab: "datos" };
var get = function (id) { return S.items.filter(function (t) { return t.id === id; })[0]; };
function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function sig(t) { return JSON.stringify([t.dest, t.start, t.end, t.status, t.budget, t.notes, t.items, t.exp, t.reminded]); }

/* ===== Sincronización con Supabase (tabla trips) ===== */
var STAT = { local: "Modo local", saving: "Guardando…", ok: "Sincronizado", off: "Sin conexión: cambios en local", err: "Error al sincronizar" };
var pushT, busy = false, again = false, hadUser = false, lastPull = 0;
function stat(k) { var el = $("#tsync"); if (!el) return; el.dataset.s = k; $("span", el).textContent = STAT[k]; }
function row(t) { return { id: t.id, user_id: V.user.id, dest: t.dest, start_date: t.start || null, end_date: t.end || null, status: t.status, budget: t.budget == null ? null : t.budget, notes: t.notes || "", items: t.items, expenses: t.exp, reminded: !!t.reminded }; }
function from(r) { return norm({ id: r.id, dest: r.dest, start: r.start_date || "", end: r.end_date || "", status: r.status, budget: r.budget == null ? null : Number(r.budget), notes: r.notes || "", items: r.items, exp: r.expenses, reminded: r.reminded }); }
function persist() { saveLocal(); queue(); }
function queue() { if (!V.sb || !V.user) return; stat(navigator.onLine ? "saving" : "off"); clearTimeout(pushT); pushT = setTimeout(push, 700); }
async function push() {
  var sb = V.sb;
  if (!sb || !V.user) return false;
  if (busy) { again = true; return false; }
  busy = true;
  var sg = S.sigs, up = [], del = [], ok = true;
  S.items.forEach(function (t) { if (sg[t.id] !== sig(t)) up.push(t); });
  Object.keys(sg).forEach(function (id) { if (!get(id)) del.push(id); });
  var rows = up.map(row), ss = up.map(sig);
  try {
    if (rows.length) { var a = await sb.from("trips").upsert(rows); if (a.error) throw a.error; up.forEach(function (t, i) { sg[t.id] = ss[i]; }); }
    if (del.length) { var b = await sb.from("trips").delete().in("id", del); if (b.error) throw b.error; del.forEach(function (id) { delete sg[id]; }); }
    saveLocal(); stat("ok");
  } catch (e) { ok = false; stat(navigator.onLine ? "err" : "off"); }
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
  var r = await sb.from("trips").select("*").order("created_at");
  if (r.error) { stat(navigator.onLine ? "err" : "off"); return; }
  var remote = r.data.map(from), have = {};
  remote.forEach(function (x) { have[x.id] = 1; });
  var keep = first ? S.items.filter(function (x) { return !have[x.id]; }) : [];
  S.sigs = {}; remote.forEach(function (x) { S.sigs[x.id] = sig(x); });
  S.items = remote.concat(keep);
  lastPull = Date.now(); saveLocal(); renderTrips();
  if (keep.length) await push(); else stat("ok");
}
function onUser() {
  if (V.user) { hadUser = true; sync(); }
  else { if (hadUser) { S.items = []; S.sigs = {}; UI.open = null; saveLocal(); renderTrips(); } hadUser = false; stat("local"); }
}

/* ===== Lógica de viaje ===== */
function countdown(t) {
  if (t.status === "hecho") return { n: "✓", u: "completado" };
  if (!t.start) return { n: "—", u: "sin fecha" };
  var d = diff(t.start), e = t.end ? diff(t.end) : d;
  if (d > 0) { if (d > 99) return { n: Math.round(d / 30.4), u: "meses" }; return { n: d, u: d === 1 ? "día" : "días" }; }
  if (e >= 0) return { n: "¡Ya!", u: "en curso" };
  return { n: -e, u: "días atrás" };
}
function cdText(t) {
  var d = diff(t.start), e = t.end ? diff(t.end) : d;
  if (d > 99) return "en " + Math.round(d / 30.4) + " meses";
  if (d > 1) return "en " + d + " días";
  if (d === 1) return "mañana";
  return e >= 0 ? "¡en curso!" : "ya pasó";
}
function fd(s) {
  var o = dt(s), y = o.getFullYear() !== new Date().getFullYear();
  return o.toLocaleDateString("es-ES", y ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" }).replace(/\./g, "");
}
function range(t) {
  if (!t.start && !t.end) return "Sin fecha";
  var s = (t.start ? fd(t.start) : "?") + (t.end && t.end !== t.start ? " → " + fd(t.end) : "");
  if (t.start && t.end) { var n = diff(t.end, t.start) + 1; s += " · " + n + (n === 1 ? " día" : " días"); }
  return s;
}
var inG = function (t, g) { return t.items.filter(function (x) { return x.g === g; }); };
var spent = function (t) { return t.exp.reduce(function (a, x) { return a + (+x.amt || 0); }, 0); };

/* Recordatorios automáticos a partir de la fecha de salida */
function plan(t) {
  if (!t.start || t.status === "hecho") return [];
  var d0 = diff(t.start), dest = t.dest, out = [];
  if (d0 < 0) return [];
  var rules = [
    { n: 60, min: 14, p: "media", t: "Reservar vuelos o transporte a " + dest, booked: 1 },
    { n: 45, min: 10, p: "media", t: "Reservar alojamiento en " + dest, booked: 1 },
    { n: 30, min: 7, p: "media", t: "Revisar pasaporte y documentos para " + dest },
    { n: 7, min: 3, p: "baja", t: "Contratar seguro de viaje a " + dest },
    { n: 2, min: 0, p: "media", t: "Hacer la maleta para " + dest, subs: 1 },
    { n: 1, min: 0, p: "alta", t: "Check-in online del viaje a " + dest }
  ];
  rules.forEach(function (r) {
    if (r.booked && t.status === "reservado") return;
    var d = d0 - r.n, date;
    if (d >= 0) date = plus(d0 - r.n);
    else if (d0 >= r.min && r.min > 0) date = today;
    else return;
    var subs = r.subs ? inG(t, "maleta").filter(function (x) { return !x.done; }).slice(0, 8).map(function (x) { return x.t; }) : [];
    out.push({ title: r.t, date: date, time: "", prio: r.p, cat: "Personal", subs: subs });
  });
  return out;
}
function plus(n) { var d = new Date(); d.setDate(d.getDate() + n); return iso(d); }
function remind(t) {
  var list = plan(t);
  if (list.length) V.addReminders(list);
  t.reminded = true;
  return list.length;
}

/* ===== Render ===== */
function mb(label, pct, over) { return '<div class="mb' + (over ? " over" : "") + '"><span class="mono">' + esc(label) + '</span><i><b style="width:' + Math.max(0, Math.min(100, pct)).toFixed(0) + '%"></b></i></div>'; }
function barsHTML(t) {
  var h = "", pk = inG(t, "maleta"), rs = inG(t, "reservas"), sp = spent(t);
  var dn = function (l) { return l.filter(function (x) { return x.done; }).length; };
  if (pk.length) h += mb("Maleta " + dn(pk) + "/" + pk.length, dn(pk) / pk.length * 100);
  if (rs.length) h += mb("Reservas " + dn(rs) + "/" + rs.length, dn(rs) / rs.length * 100);
  if (t.budget > 0) h += mb("Gastado " + nf.format(sp) + " de " + nf.format(t.budget), sp / t.budget * 100, sp > t.budget);
  return h ? '<div class="tc-bars">' + h + "</div>" : "";
}
function topHTML(t) {
  var c = countdown(t), open = UI.open === t.id;
  return '<button class="tc-head" type="button" data-act="open" aria-expanded="' + open + '"><span class="tc-ico">' + PIN + '</span>' +
    '<span><b class="tc-dest">' + esc(t.dest) + '</b><span class="tc-meta mono">' + esc(range(t)) + '</span></span>' +
    '<span class="tc-right"><span class="tc-chip" data-s="' + t.status + '">' + STL[t.status] + '</span><span class="tc-cd"><b class="tc-n">' + esc(c.n) + '</b><small class="mono">' + esc(c.u) + "</small></span></span></button>" + barsHTML(t);
}
function itemLi(x, act) {
  return '<li class="ti' + (x.done ? " done" : "") + '" data-iid="' + esc(x.id) + '"><button class="chk sm" type="button" data-act="titem" role="checkbox" aria-checked="' + !!x.done + '" aria-label="Marcar">' + CHK + "</button><span>" + esc(x.t) + '</span><button class="del" type="button" data-act="ditem" aria-label="Quitar">×</button></li>';
}
function tabDatos(t) {
  var opts = ST.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === t.status ? " selected" : "") + ">" + s[1] + "</option>"; }).join("");
  var n = plan(t).length;
  return '<div class="tgrid">' +
    '<label class="tl">Destino<input class="field" data-f="dest" maxlength="200" value="' + esc(t.dest) + '"></label>' +
    '<label class="tl">Salida<input class="field mono" type="date" data-f="start" value="' + esc(t.start) + '"></label>' +
    '<label class="tl">Vuelta<input class="field mono" type="date" data-f="end" value="' + esc(t.end) + '"></label>' +
    '<label class="tl">Estado<select class="field" data-f="status">' + opts + "</select></label>" +
    '<label class="tl">Presupuesto (€)<input class="field mono" type="number" min="0" step="10" inputmode="decimal" data-f="budget" value="' + (t.budget == null ? "" : t.budget) + '"></label></div>' +
    '<label class="tl">Notas<textarea class="field" data-f="notes" maxlength="4000" placeholder="Qué quieres ver, con quién vas, ideas…">' + esc(t.notes) + "</textarea></label>" +
    '<div class="tact">' +
    (t.reminded ? '<span class="tnote">Recordatorios del viaje creados.</span>' : (t.start ? '<button class="ghost mono" type="button" data-act="remind">Crear recordatorios del viaje' + (n ? " (" + n + ")" : "") + "</button>" : '<span class="tnote">Añade una fecha de salida para crear los recordatorios automáticos.</span>')) +
    (t.status !== "hecho" ? '<button class="ghost mono" type="button" data-act="done">Marcar como hecho</button>' : "") +
    '<button class="ghost mono" type="button" data-act="deltrip">Eliminar viaje</button></div>';
}
function tabList(t, g) {
  var l = inG(t, g), ph = g === "maleta" ? "Añadir a la maleta" : "Añadir reserva pendiente";
  return (l.length ? '<ul class="tlist">' + l.map(itemLi).join("") + "</ul>" : '<p class="tnote">Todavía no hay nada aquí.</p>') +
    '<div class="tadd-row"><input class="field tadd" maxlength="200" placeholder="' + ph + '" autocomplete="off" aria-label="' + ph + '"><button class="ghost mono" type="button" data-act="add">Añadir</button></div>' +
    '<div class="tact"><button class="ghost mono" type="button" data-act="preset">+ Básicos recomendados</button></div>';
}
function tabIti(t) {
  var l = inG(t, "itinerario"), n = t.start && t.end ? diff(t.end, t.start) + 1 : 0, max = Math.max(n, 5, l.reduce(function (a, x) { return Math.max(a, x.day || 1); }, 1));
  var days = {}; l.forEach(function (x) { (days[x.day || 1] = days[x.day || 1] || []).push(x); });
  var body = Object.keys(days).map(Number).sort(function (a, b) { return a - b; }).map(function (d) {
    var sub = t.start ? " · " + fd(plusFrom(t.start, d - 1)) : "";
    return '<h4 class="tday">Día ' + d + esc(sub) + '</h4><ul class="tlist">' + days[d].map(itemLi).join("") + "</ul>";
  }).join("") || '<p class="tnote">Planifica qué hacer cada día.</p>';
  var opts = ""; for (var i = 1; i <= Math.min(max, 60); i++) opts += '<option value="' + i + '">Día ' + i + "</option>";
  return body + '<div class="tadd-row"><select class="field tday-sel" aria-label="Día">' + opts + '</select><input class="field tadd" maxlength="200" placeholder="Plan del día" autocomplete="off" aria-label="Plan del día"><button class="ghost mono" type="button" data-act="add">Añadir</button></div>';
}
function plusFrom(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return iso(d); }
function tabGastos(t) {
  var sp = spent(t), rest = t.budget != null ? t.budget - sp : null;
  var l = t.exp.map(function (x) { return '<li class="ti" data-iid="' + esc(x.id) + '"><span>' + esc(x.t) + "</span><b>" + nf.format(+x.amt || 0) + '</b><button class="del" type="button" data-act="dexp" aria-label="Quitar">×</button></li>'; }).join("");
  return (l ? '<ul class="tlist">' + l + "</ul>" : '<p class="tnote">Apunta aquí lo que vayas gastando.</p>') +
    '<div class="tadd-row"><input class="field tadd" maxlength="200" placeholder="Concepto" autocomplete="off" aria-label="Concepto"><input class="field mono tamt" type="text" inputmode="decimal" autocomplete="off" placeholder="€" aria-label="Importe"><button class="ghost mono" type="button" data-act="add">Añadir</button></div>' +
    '<div class="ttot"><div>Total gastado <b class="mono">' + nf.format(sp) + "</b></div>" + (rest != null ? "<span>" + (rest >= 0 ? "Quedan " : "Te pasas ") + nf.format(Math.abs(rest)) + "</span>" : "") + "</div>";
}
function detailHTML(t) {
  var cnt = { maleta: inG(t, "maleta").length, reservas: inG(t, "reservas").length, itinerario: inG(t, "itinerario").length, gastos: t.exp.length };
  var tabs = '<div class="ttabs" role="tablist">' + TABS.map(function (x) { return '<button type="button" role="tab" data-act="tab" data-tab="' + x[0] + '" aria-selected="' + (UI.tab === x[0]) + '">' + x[1] + (cnt[x[0]] ? "<em>" + cnt[x[0]] + "</em>" : "") + "</button>"; }).join("") + "</div>";
  var body = UI.tab === "maleta" ? tabList(t, "maleta") : UI.tab === "reservas" ? tabList(t, "reservas") : UI.tab === "itinerario" ? tabIti(t) : UI.tab === "gastos" ? tabGastos(t) : tabDatos(t);
  return tabs + body;
}
function cardHTML(t, i, anim) {
  var open = UI.open === t.id;
  return '<article class="tcard' + (anim ? " enter" : "") + '" data-id="' + t.id + '" data-st="' + t.status + '" style="--i:' + (i || 0) + '"><div class="tc-top">' + topHTML(t) + '</div><div class="tc-detail"' + (open ? "" : " hidden") + ">" + (open ? detailHTML(t) : "") + "</div></article>";
}
function renderCard(id, focus, fresh) {
  var t = get(id), old = $('.tcard[data-id="' + id + '"]');
  if (!t || !old) return;
  var tmp = document.createElement("div"); tmp.innerHTML = cardHTML(t);
  var n = tmp.firstElementChild;
  if (fresh && !reduce.matches) $(".tc-detail", n).classList.add("in");
  old.replaceWith(n);
  if (focus) { var f = $(focus, n); if (f) f.focus(); }
}
function patchTop(id) { var t = get(id), c = $('.tcard[data-id="' + id + '"]'); if (t && c) { c.dataset.st = t.status; $(".tc-top", c).innerHTML = topHTML(t); } }
function vis(t) {
  var f = S.filter, past = t.start && diff(t.end || t.start) < 0;
  if (f === "prox") return t.status !== "hecho" && !past && !!t.start;
  if (f === "sono") return t.status === "sonado";
  if (f === "hecho") return t.status === "hecho" || (!!past && t.status !== "sonado");
  return true;
}
function rank(t) { return t.status === "hecho" ? 2 : t.start ? 0 : 1; }
function cmp(a, b) { return rank(a) - rank(b) || (a.start || "9").localeCompare(b.start || "9") || a.dest.localeCompare(b.dest); }
function renderSummary() {
  var up = S.items.filter(function (t) { return t.status !== "hecho" && t.start && diff(t.end || t.start) >= 0; }).sort(cmp)[0];
  var n = S.items.length, dream = S.items.filter(function (t) { return t.status === "sonado"; }).length, bud = S.items.reduce(function (a, t) { return a + (t.status !== "hecho" && t.budget ? t.budget : 0); }, 0), p = [];
  if (!n) { $("#tsum-p").textContent = "Aún no hay viajes. Apunta aquí los destinos que tienes en mente."; return; }
  if (up) p.push("Próxima salida: " + up.dest + " " + cdText(up));
  p.push(n + (n === 1 ? " viaje" : " viajes") + (dream ? " · " + dream + (dream === 1 ? " soñado" : " soñados") : ""));
  if (bud) p.push("presupuesto pendiente " + nf.format(bud));
  $("#tsum-p").textContent = p.join(" · ") + ".";
}
function renderTrips() {
  renderSummary();
  var list = S.items.filter(vis).sort(cmp);
  $("#tlist").innerHTML = list.map(function (t, i) { return cardHTML(t, i, true); }).join("") || '<p class="empty">' + (S.items.length ? "Nada coincide con este filtro." : "Todavía no hay viajes. Añade el primero arriba.") + "</p>";
}

/* ===== Eventos ===== */
function addItem(t, g, txt, day) {
  txt = String(txt || "").trim().slice(0, 200);
  if (!txt) return false;
  t.items.push({ id: uid(), g: g, t: txt, done: false, day: g === "itinerario" ? (+day || 1) : 0 });
  return true;
}
function doAdd(card, t) {
  var inp = $(".tadd", card), ok = false;
  if (UI.tab === "gastos") {
    var a = parseFloat(String($(".tamt", card).value).replace(",", "."));
    if (!isFinite(a) || a < 0) { nudge($(".tamt", card)); return; }
    t.exp.push({ id: uid(), t: String(inp.value).trim().slice(0, 200) || "Gasto", amt: Math.round(a * 100) / 100 }); ok = true;
  } else if (UI.tab === "itinerario") ok = addItem(t, "itinerario", inp.value, $(".tday-sel", card).value);
  else ok = addItem(t, UI.tab, inp.value);
  if (!ok) { nudge(inp); return; }
  persist(); renderCard(t.id, ".tadd");
}
function remindNow(t) {
  var n = remind(t);
  persist();
  msg(n ? "ok" : "err", n ? "Creados " + n + " recordatorios para «" + t.dest + "». Los verás en Recordatorios." : "No hay recordatorios que crear: la salida ya está demasiado cerca o ya pasó.");
}
function build() {
  var vw = document.createElement("div");
  vw.className = "vwrap"; vw.id = "vwrap";
  vw.innerHTML = '<div class="seg" id="vseg" role="group" aria-label="Sección"><button type="button" data-v="rec" aria-pressed="true">Recordatorios</button><button type="button" data-v="trips" aria-pressed="false">Viajes</button></div>';
  $("#app > header").after(vw);
  var tr = document.createElement("section");
  tr.id = "trips"; tr.setAttribute("aria-label", "Viajes");
  tr.innerHTML =
    '<section class="glance tsum" aria-labelledby="tsum-h"><h2 id="tsum-h">Tus viajes</h2><p class="gs" id="tsum-p"></p></section>' +
    '<section class="compose tcomp" aria-label="Nuevo viaje"><input class="ntitle" id="tdest" placeholder="¿A dónde quieres ir? (ciudad o país)" autocomplete="off" maxlength="200" aria-label="Destino">' +
    '<div class="ctl"><input class="field mono" id="tstart" type="date" aria-label="Salida"><input class="field mono" id="tend" type="date" aria-label="Vuelta">' +
    '<div class="seg" id="tst" role="group" aria-label="Estado"><button type="button" data-s="sonado" aria-pressed="true">Soñado</button><button type="button" data-s="planeado">Planeado</button><button type="button" data-s="reservado">Reservado</button></div>' +
    '<input class="field mono" id="tbud" type="number" min="0" step="10" inputmode="decimal" placeholder="Presupuesto €" aria-label="Presupuesto en euros" style="width:140px"></div>' +
    '<div class="ctl"><label class="tauto"><input type="checkbox" id="tauto" checked> Crear recordatorios automáticos</label>' +
    '<button class="mic" id="tmic" type="button" aria-pressed="false" style="margin-left:auto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6"/></svg><span id="tmiclab">Dictar viaje</span></button>' +
    '<button class="btn" id="tadd" type="button" style="margin-left:0">Añadir viaje</button></div>' +
    '<p class="vstat mono tmsg" id="tmsg" role="status" aria-live="polite" hidden><i></i><span></span></p></section>' +
    '<div class="tbar"><div class="seg" id="tflt" role="group" aria-label="Filtrar viajes"><button type="button" data-f="all">Todos</button><button type="button" data-f="prox">Próximos</button><button type="button" data-f="sono">Soñados</button><button type="button" data-f="hecho">Hechos</button></div>' +
    '<span class="sync mono" id="tsync" data-s="local" role="status"><i></i><span>Modo local</span></span></div>' +
    '<main id="tlist"></main>';
  $("#none").after(tr);

  var auto = true, stSel = "sonado";
  $("#tauto").addEventListener("change", function () { auto = this.checked; });
  $("#tst").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { stSel = b.dataset.s; mark(this, "s", stSel); } });
  $("#tflt").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; S.filter = b.dataset.f; mark(this, "f", S.filter); saveLocal(); renderTrips(); });
  mark($("#tflt"), "f", S.filter);
  function addTrip() {
    var d = $("#tdest").value.trim();
    if (!d) { nudge($("#tdest")); return; }
    var s = $("#tstart").value, e = $("#tend").value, b = parseFloat($("#tbud").value);
    if (s && e && e < s) e = s;
    var t = mkTrip({ dest: d, start: s, end: e, status: stSel, budget: isFinite(b) && b >= 0 ? b : null, items: [], exp: [] });
    S.items.push(t); S.filter = "all"; mark($("#tflt"), "f", "all");
    var n = (auto && t.start) ? remind(t) : 0;
    UI.open = t.id; UI.tab = "datos";
    persist();
    $("#tdest").value = ""; $("#tstart").value = ""; $("#tend").value = ""; $("#tbud").value = "";
    renderTrips();
    msg("ok", "Añadido «" + t.dest + "»" + (n ? " y " + n + " recordatorios." : "."));
    var c = $('.tcard[data-id="' + t.id + '"]'); if (c) c.scrollIntoView({ block: "nearest", behavior: reduce.matches ? "auto" : "smooth" });
    $("#tdest").focus();
  }
  $("#tadd").addEventListener("click", addTrip);
  $("#tdest").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addTrip(); } else if (e.key === "Escape") { e.target.value = ""; e.target.blur(); } });
  V.autoRemind = function () { return auto; };

  tr.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b || !tr.contains(b)) return;
    var card = b.closest(".tcard"), t = card && get(card.dataset.id), act = b.dataset.act;
    if (!t) return;
    var li = b.closest(".ti"), iid = li && li.dataset.iid;
    if (act === "open") {
      var prev = UI.open; UI.open = prev === t.id ? null : t.id; UI.tab = "datos";
      if (prev && prev !== t.id) renderCard(prev);
      renderCard(t.id, null, UI.open === t.id);
    } else if (act === "tab") { UI.tab = b.dataset.tab; renderCard(t.id); }
    else if (act === "titem") {
      var it = t.items.filter(function (x) { return x.id === iid; })[0]; if (!it) return;
      it.done = !it.done; li.classList.toggle("done", it.done); b.setAttribute("aria-checked", it.done);
      persist(); patchTop(t.id);
    } else if (act === "ditem") { t.items = t.items.filter(function (x) { return x.id !== iid; }); persist(); renderCard(t.id); }
    else if (act === "dexp") { t.exp = t.exp.filter(function (x) { return x.id !== iid; }); persist(); renderCard(t.id); }
    else if (act === "add") doAdd(card, t);
    else if (act === "preset") {
      var have = inG(t, UI.tab).map(function (x) { return x.t.toLowerCase(); });
      (PRESET[UI.tab] || []).forEach(function (p) { if (have.indexOf(p.toLowerCase()) < 0) addItem(t, UI.tab, p); });
      persist(); renderCard(t.id);
    } else if (act === "remind") { remindNow(t); renderCard(t.id); }
    else if (act === "done") { t.status = "hecho"; persist(); renderCard(t.id); renderSummary(); }
    else if (act === "deltrip") {
      if (!b.dataset.arm) { b.dataset.arm = "1"; b.textContent = "¿Seguro? Pulsa de nuevo"; setTimeout(function () { if (b.isConnected) { delete b.dataset.arm; b.textContent = "Eliminar viaje"; } }, 3500); return; }
      card.classList.add("leaving");
      setTimeout(function () { S.items = S.items.filter(function (x) { return x.id !== t.id; }); if (UI.open === t.id) UI.open = null; persist(); renderTrips(); }, reduce.matches ? 0 : 150);
    }
  });
  tr.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" || !e.target.matches(".tadd,.tamt")) return;
    var card = e.target.closest(".tcard"), t = card && get(card.dataset.id);
    if (t) { e.preventDefault(); doAdd(card, t); }
  });
  tr.addEventListener("change", function (e) {
    var f = e.target.dataset && e.target.dataset.f;
    if (!f) return;
    var card = e.target.closest(".tcard"), t = card && get(card.dataset.id);
    if (!t) return;
    var v = e.target.value;
    if (f === "dest") { v = v.trim().slice(0, 200); if (!v) { e.target.value = t.dest; return; } t.dest = v; }
    else if (f === "start" || f === "end") {
      t[f] = OK.test(v) ? v : "";
      if (t.start && t.end && t.end < t.start) { if (f === "start") t.end = t.start; else t.start = t.end; $('[data-f="start"]', card).value = t.start; $('[data-f="end"]', card).value = t.end; }
    } else if (f === "status") t.status = STL[v] ? v : t.status;
    else if (f === "budget") { var n = parseFloat(String(v).replace(",", ".")); t.budget = isFinite(n) && n >= 0 ? n : null; }
    else if (f === "notes") t.notes = v.slice(0, 4000);
    persist(); renderSummary();
    if (f === "start" || f === "end") renderCard(t.id); else patchTop(t.id);
  });

  $("#tmic").addEventListener("click", function () {
    if (vBusy) return;
    if (vOn) { if (vMR && vMR.state === "recording") vMR.stop(); else if (vRec) vRec.stop(); return; }
    if (!V.sb || !V.user) { msg("err", "Inicia sesión (botón Entrar) para dictar viajes con IA."); return; }
    if (useRec()) vStartRec(); else vStart();
  });
}

/* ===== Dictado de viajes (Web Speech o grabación → Edge Function gemini-proxy, modo "viaje") ===== */
var SR = window.SpeechRecognition || window.webkitSpeechRecognition, vRec = null, vMR = null, vStream = null, vChunks = [], vOn = false, vBusy = false, vForce = false, vHeard = "", vLimit, vMsgT;
var IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
var V_ERR = { "not-allowed": "Permiso de micrófono denegado. Actívalo en los ajustes del navegador.", "service-not-allowed": "Permiso de micrófono denegado. Actívalo en los ajustes del navegador.", "audio-capture": "No se detecta ningún micrófono.", "network": "El reconocimiento de voz necesita conexión a internet.", "language-not-supported": "El navegador no admite dictado en español." };
function useRec() { return !SR || IOS || vForce; }
function msg(k, txt) {
  var el = $("#tmsg"); if (!el) return;
  clearTimeout(vMsgT); el.hidden = !k;
  if (!k) return;
  el.dataset.s = k; $("span", el).textContent = txt;
  if (k === "ok") vMsgT = setTimeout(function () { msg(); }, 8000);
}
function micUI(on) { $("#tmic").setAttribute("aria-pressed", on); $("#tmiclab").textContent = on ? "Detener" : "Dictar viaje"; }
async function ask(inp) {
  var now = new Date(), body = inp.audio ? { audio: inp.audio } : { text: inp.text };
  body.modo = "viaje";
  body.ahora = { fecha: iso(now), dia: now.toLocaleDateString("es-ES", { weekday: "long" }), hora: pad(now.getHours()) + ":" + pad(now.getMinutes()), tz: (Intl.DateTimeFormat().resolvedOptions().timeZone) || "" };
  var r = await V.sb.functions.invoke("gemini-proxy", { body: body });
  if (r.error) {
    var m = r.error.message || "Error al llamar a la IA.";
    try { if (r.error.context && r.error.context.json) { var j = await r.error.context.json(); if (j && j.error) m = j.error; } } catch (e) {}
    throw new Error(m);
  }
  var out = r.data && r.data.viajes;
  return Array.isArray(out) ? out : [];
}
function clean(v) {
  var d = String(v && v.destino || "").trim().slice(0, 200); if (!d) return null;
  var s = String(v.fecha_inicio || "").trim(), e = String(v.fecha_fin || "").trim();
  if (!OK.test(s) || iso(dt(s)) !== s) s = "";
  if (!OK.test(e) || iso(dt(e)) !== e) e = "";
  if (s && e && e < s) e = s;
  var b = Number(v.presupuesto);
  var items = (Array.isArray(v.equipaje) ? v.equipaje : []).map(function (x) { return String(x || "").trim().slice(0, 200); }).filter(Boolean).map(function (x) { return { id: uid(), g: "maleta", t: x, done: false, day: 0 }; });
  return mkTrip({ dest: d, start: s, end: e, status: STL[v.estado] && v.estado !== "hecho" ? v.estado : "sonado", budget: b > 0 ? b : null, notes: String(v.notas || "").slice(0, 4000), items: items, exp: [] });
}
async function vProcess(inp, label) {
  var tag = label ? "«" + label + "» · " : "";
  vBusy = true; $("#tmic").disabled = true; msg("busy", tag + "Procesando con IA…");
  try {
    var made = (await ask(inp)).map(clean).filter(Boolean);
    if (!made.length) { msg("err", tag + "No he detectado ningún viaje."); return; }
    var auto = V.autoRemind ? V.autoRemind() : true, n = 0;
    made.forEach(function (t) { S.items.push(t); if (auto && t.start) n += remind(t); });
    S.filter = "all"; mark($("#tflt"), "f", "all"); persist(); renderTrips();
    msg("ok", (made.length === 1 ? "Añadido: " : "Añadidos " + made.length + ": ") + made.map(function (x) { return "«" + x.dest + "»"; }).join(", ") + (n ? " · " + n + " recordatorios creados." : ""));
  } catch (e) {
    msg("err", "No se pudo procesar el dictado: " + (e && e.message ? e.message : "error desconocido") + (label ? " · Dictado: «" + label + "»" : ""));
  } finally { vBusy = false; $("#tmic").disabled = false; }
}
function vStart() {
  var rec = new SR(), err = "";
  rec.lang = "es-ES"; rec.interimResults = false; rec.maxAlternatives = 1; rec.continuous = false; vHeard = "";
  rec.onstart = function () { vOn = true; micUI(true); msg("listen", "Escuchando… pulsa Detener al terminar."); };
  rec.onresult = function (e) {
    for (var i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) { var s = e.results[i][0].transcript.trim(); if (s) vHeard += (vHeard ? " " : "") + s; }
    if (vHeard) msg("listen", "«" + vHeard + "»");
  };
  rec.onerror = function (e) { err = e.error || "error"; };
  rec.onend = function () {
    vOn = false; vRec = null; micUI(false);
    if (err === "network" || err === "service-not-allowed" || err === "language-not-supported") { vForce = true; msg("err", (V_ERR[err] || "Error de voz") + " Pulsa de nuevo: usaré la grabación de audio."); return; }
    if (err && err !== "no-speech" && err !== "aborted") { msg("err", V_ERR[err] || ("Error de voz: " + err)); return; }
    if (!vHeard) { msg("err", "No he oído nada. Inténtalo de nuevo."); return; }
    vProcess({ text: vHeard }, vHeard);
  };
  vRec = rec;
  try { rec.start(); } catch (x) { vRec = null; msg("err", "No se pudo iniciar el micrófono."); }
}
function b64(buf) { var b = new Uint8Array(buf), s = ""; for (var i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); }
async function toWav(blob) {
  var AC = window.AudioContext || window.webkitAudioContext, ctx = new AC(), buf = await blob.arrayBuffer();
  var dec = await new Promise(function (res, rej) { var p = ctx.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
  try { ctx.close(); } catch (e) {}
  var rate = 16000, len = Math.max(1, Math.ceil(dec.duration * rate)), OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, off = new OAC(1, len, rate);
  var src = off.createBufferSource(); src.buffer = dec; src.connect(off.destination); src.start(0);
  var out = await new Promise(function (res, rej) { var p = off.startRendering(res); if (p && p.then) p.then(res, rej); });
  var pcm = out.getChannelData(0), n = pcm.length, dv = new DataView(new ArrayBuffer(44 + n * 2));
  function w(o, s) { for (var i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }
  w(0, "RIFF"); dv.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, "data"); dv.setUint32(40, n * 2, true);
  for (var i = 0; i < n; i++) { var s = Math.max(-1, Math.min(1, pcm[i])); dv.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true); }
  return b64(dv.buffer);
}
async function vProcessAudio(blob) {
  vBusy = true; $("#tmic").disabled = true; msg("busy", "Preparando audio…");
  var data;
  try { data = await toWav(blob); }
  catch (e) { vBusy = false; $("#tmic").disabled = false; msg("err", "No se pudo procesar el audio grabado en este dispositivo."); return; }
  vBusy = false; $("#tmic").disabled = false;
  vProcess({ audio: { mime: "audio/wav", data: data } }, "");
}
async function vStartRec() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) { msg("err", "Este navegador no permite grabar audio."); return; }
  try { vStream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch (e) { msg("err", "Permiso de micrófono denegado o sin micrófono. Actívalo en los ajustes del navegador o del sistema."); return; }
  vChunks = [];
  try { vMR = new MediaRecorder(vStream); } catch (e) { vStream.getTracks().forEach(function (t) { t.stop(); }); msg("err", "No se pudo iniciar la grabación."); return; }
  vMR.ondataavailable = function (e) { if (e.data && e.data.size) vChunks.push(e.data); };
  vMR.onstop = function () {
    clearTimeout(vLimit); vStream.getTracks().forEach(function (t) { t.stop(); }); vOn = false; micUI(false);
    var blob = new Blob(vChunks, { type: (vMR && vMR.mimeType) || "audio/mp4" }); vMR = null;
    if (!blob.size) { msg("err", "No he oído nada. Inténtalo de nuevo."); return; }
    vProcessAudio(blob);
  };
  vMR.start(); vOn = true; micUI(true); msg("listen", "Grabando… pulsa Detener al terminar (máx. 30 s).");
  vLimit = setTimeout(function () { if (vMR && vMR.state === "recording") vMR.stop(); }, 30000);
}

/* ===== Escenas 3D ===== */
var MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
var DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
var REFRANES = ["Al que madruga, Dios le ayuda.", "Más vale tarde que nunca.", "Camino largo, paso corto.", "No hay mal que cien años dure.", "A buen entendedor, pocas palabras bastan.", "Lo cortés no quita lo valiente.", "Poquito a poco se anda lejos.", "Cada día trae su afán.", "Quien algo quiere, algo le cuesta.", "El que la sigue, la consigue.", "Hoy por ti, mañana por mí.", "Después de la tormenta viene la calma."];
function almHTML() {
  var d = new Date(), y = d.getFullYear(), m = d.getMonth(), first = new Date(y, m, 1), off = (first.getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate();
  var doy = Math.floor((d - new Date(y, 0, 0)) / 864e5), g = "";
  ["L", "M", "X", "J", "V", "S", "D"].forEach(function (x) { g += "<b>" + x + "</b>"; });
  for (var i = 0; i < off; i++) g += "<span></span>";
  for (var k = 1; k <= n; k++) { var wd = (off + k - 1) % 7; g += '<span class="' + (k === d.getDate() ? "now" : wd === 6 ? "sun" : "") + '">' + k + "</span>"; }
  return '<div class="alm" id="alm" data-day="' + iso(d) + '"><div class="al-back"></div><div class="al-pg" style="--i:0"></div><div class="al-pg" style="--i:1"></div><div class="al-pg" style="--i:2"></div><div class="al-pg" style="--i:3"></div><div class="al-top"></div>' +
    '<div class="al-sheet"><div class="al-frame"><div class="al-kick">Almanaque · Año ' + y + '</div><div class="al-month">' + MES[m] + '</div><div class="al-day">' + d.getDate() + '</div><div class="al-wd">' + DIA[d.getDay()] + '</div><div class="al-orn">✦ ✦ ✦</div><div class="al-grid">' + g + '</div><div class="al-prov">' + REFRANES[doy % REFRANES.length] + "</div></div></div>" +
    '<div class="al-seal">A</div><div class="al-leaf l1"></div><div class="al-leaf l2"></div></div>';
}
function svg(inner) { return '<svg viewBox="0 0 400 260" aria-hidden="true" focusable="false">' + inner + '<rect x="0" y="250" width="400" height="10"/></svg>'; }
function bld(list) { return list.map(function (b) { return '<rect x="' + b[0] + '" y="' + (250 - b[2]) + '" width="' + b[1] + '" height="' + b[2] + '"/>'; }).join(""); }
var CITIES = [
  { id: "tokio", n: "TOKIO", sx: -30, by: 10, sw: 50, z: -1000, o: 0.3, d: "-2s", fn: function () {
    return svg('<path d="M20 250L150 112Q168 96 186 112L316 250Z"/><path fill="var(--bg)" opacity=".45" d="M150 112Q168 96 186 112L196 124 178 120 168 131 158 119 142 128Z"/>' +
      '<path d="M300 40L303 78 311 130 326 190 342 250 322 250 312 222Q300 208 288 222L278 250 258 250 274 190 289 130 297 78Z"/><rect x="286" y="134" width="28" height="6"/><rect x="294" y="82" width="12" height="4"/><rect x="299" y="6" width="2" height="34"/>' +
      bld([[0, 30, 40], [30, 24, 64], [54, 36, 50], [350, 26, 70], [376, 24, 46]])); } },
  { id: "nueva-york", n: "NUEVA YORK", sx: 30, by: 10, sw: 50, z: -950, o: 0.32, d: "-6s", fn: function () {
    return svg(bld([[0, 30, 90], [30, 26, 120], [56, 36, 100], [96, 30, 140], [126, 28, 104], [300, 34, 110], [334, 28, 150], [362, 38, 96], [160, 80, 70]]) +
      '<rect x="172" y="140" width="56" height="110"/><rect x="180" y="112" width="40" height="28"/><rect x="188" y="92" width="24" height="20"/><rect x="194" y="72" width="12" height="20"/><rect x="198" y="34" width="4" height="38"/><path d="M96 110l15-30 15 30z"/>'); } },
  { id: "roma", n: "ROMA", sx: -46, by: 20, sw: 40, z: -560, o: 0.42, d: "-4s", fn: function () {
    var a = ""; for (var r = 0; r < 3; r++) for (var i = 0; i < 14; i++) { var x = 50 + i * 22, y = 160 + r * 28; a += '<path d="M' + x + " " + (y + 14) + "V" + (y + 6) + "A5 5 0 0 1 " + (x + 10) + " " + (y + 6) + "V" + (y + 14) + 'Z" fill="#000"/>'; }
    return svg('<mask id="mk-rm"><rect width="400" height="260" fill="#fff"/>' + a + '</mask><path mask="url(#mk-rm)" d="M34 250V176Q34 152 70 148H330Q366 152 366 176V250Z"/>' +
      '<rect x="11" y="214" width="3" height="36"/><ellipse cx="12" cy="212" rx="18" ry="7"/><rect x="386" y="220" width="3" height="30"/><ellipse cx="387" cy="218" rx="14" ry="6"/>'); } },
  { id: "londres", n: "LONDRES", sx: 46, by: 20, sw: 40, z: -520, o: 0.42, d: "-9s", fn: function () {
    var sp = "", cb = ""; for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6, cx = 84 + Math.cos(a) * 64, cy = 170 + Math.sin(a) * 64; sp += '<line x1="84" y1="170" x2="' + cx.toFixed(1) + '" y2="' + cy.toFixed(1) + '"/>'; cb += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="3.5" fill="currentColor" stroke="none"/>'; }
    return svg('<mask id="mk-ld"><rect width="400" height="260" fill="#fff"/><circle cx="260" cy="150" r="10" fill="#000"/></mask>' +
      '<g mask="url(#mk-ld)"><rect x="244" y="120" width="32" height="130"/><rect x="240" y="116" width="40" height="34"/><rect x="244" y="98" width="32" height="18"/><path d="M244 98L260 52 276 98Z"/></g>' +
      '<rect x="284" y="208" width="104" height="42"/><path d="M296 208l6-22 6 22zM326 208l6-18 6 18zM356 208l6-22 6 22z"/>' +
      '<g fill="none" stroke="currentColor" stroke-width="3"><circle cx="84" cy="170" r="64"/>' + sp + '<path d="M84 170L56 250M84 170L112 250"/></g>' + cb); } },
  { id: "paris", n: "PARÍS", sx: -18, by: 30, sw: 36, z: -260, o: 0.6, d: "-3s", fn: function () {
    return svg('<path d="M200 8L203 36 206 70 212 112 222 150 236 196 256 250 236 250 224 222Q200 196 176 222L164 250 144 250 164 196 178 150 188 112 194 70 197 36Z"/><rect x="160" y="198" width="80" height="5"/><rect x="176" y="152" width="48" height="5"/><rect x="191" y="46" width="18" height="4"/>' +
      bld([[0, 46, 54], [46, 34, 72], [80, 50, 60], [300, 40, 64], [340, 30, 80], [370, 30, 56]]) + '<path d="M0 196l23-14 23 14zM300 186l20-12 20 12z"/>'); } },
  { id: "barcelona", n: "BARCELONA", sx: 22, by: 30, sw: 36, z: -200, o: 0.6, d: "-7s", fn: function () {
    var t = ""; [[130, 16, 130], [150, 16, 150], [170, 16, 170], [190, 20, 200], [214, 16, 170], [234, 16, 150], [254, 16, 130]].forEach(function (b) { var cx = b[0] + b[1] / 2; t += '<rect x="' + b[0] + '" y="' + (250 - b[2]) + '" width="' + b[1] + '" height="' + b[2] + '"/><path d="M' + b[0] + " " + (250 - b[2]) + "L" + cx + " " + (250 - b[2] - 26) + "L" + (b[0] + b[1]) + " " + (250 - b[2]) + 'Z"/><circle cx="' + cx + '" cy="' + (250 - b[2] - 30) + '" r="3.5" stroke="none"/>'; });
    return svg(t + '<rect x="110" y="180" width="180" height="70"/><rect x="330" y="120" width="26" height="130" rx="13"/>'); } }
];
function cityHTML() {
  var clouds = [["8%", "14%", "30vw", "-300px", "36s"], ["58%", "8%", "36vw", "-560px", "46s"], ["30%", "26%", "26vw", "-120px", "30s"]].map(function (c) { return '<i class="cloud" style="--x:' + c[0] + ";--y:" + c[1] + ";--w:" + c[2] + ";--z:" + c[3] + ";--d:" + c[4] + '"></i>'; }).join("");
  var arc = '<svg class="arc" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden="true"><path id="fp" d="M40 430C220 130 520 60 720 240S930 330 980 150"/>' +
    (reduce.matches ? "" : '<path class="jet" d="M-9 -4L9 0-9 4-5 0z" stroke="none"><animateMotion dur="26s" repeatCount="indefinite" rotate="auto"><mpath href="#fp"/></animateMotion></path>') + "</svg>";
  return '<div class="floor"></div>' + clouds + CITIES.map(function (c) { return '<div class="cp" data-c="' + c.id + '" style="--o:' + c.o + ";--d:" + c.d + '">' + c.fn() + '<span class="cl mono">' + c.n + "</span></div>"; }).join("") + arc;
}
function dustHTML(n) {
  var h = ""; for (var i = 0; i < n; i++) {
    var r = function (a, b) { return a + Math.random() * (b - a); };
    h += '<i class="dust" style="--x:' + r(2, 98).toFixed(1) + "%;--y:" + r(4, 96).toFixed(1) + "%;--s:" + r(2, 5).toFixed(1) + "px;--z:" + Math.round(r(-200, 360)) + "px;--dx:" + r(-30, 30).toFixed(0) + "px;--dy:" + r(-50, 40).toFixed(0) + "px;--d:" + r(9, 22).toFixed(1) + 's"></i>';
  }
  return h;
}
var P = { x: 0, y: 0, tx: 0, ty: 0 }, raf = 0, sc;
function loop() {
  P.x += (P.tx - P.x) * 0.06; P.y += (P.ty - P.y) * 0.06;
  sc.style.setProperty("--px", P.x.toFixed(3)); sc.style.setProperty("--py", P.y.toFixed(3));
  raf = (Math.abs(P.tx - P.x) > 0.001 || Math.abs(P.ty - P.y) > 0.001) ? requestAnimationFrame(loop) : 0;
}
function fit() {
  var W = innerWidth, H = innerHeight, Pz = 1200, mob = W < 700, k = mob ? 1.7 : 1;
  sc.style.setProperty("--aw", Math.round(Math.min(W * (mob ? 0.74 : 0.5), H * 0.74 / 1.32, 560)) + "px");
  $$(".cp", sc).forEach(function (el, i) {
    var c = CITIES[i], s = (Pz - c.z) / Pz, pw = c.sw * k * W / 100 * s, ph = pw * 0.65, x = c.sx * W / 100 * s, y = c.by * H / 100 * s - ph / 2;
    el.style.width = pw.toFixed(0) + "px";
    el.style.transform = "translate3d(calc(-50% + " + x.toFixed(0) + "px),calc(-50% + " + y.toFixed(0) + "px)," + c.z + "px)";
  });
}
function buildScene() {
  sc = document.createElement("div"); sc.id = "scene"; sc.setAttribute("aria-hidden", "true");
  sc.innerHTML = '<div class="stage st-alm" data-st="rec">' + almHTML() + dustHTML(24) + '</div><div class="stage st-city" data-st="trips">' + cityHTML() + dustHTML(14) + '</div><div class="sveil"></div>';
  var bg = $(".bgfx"); if (bg) bg.after(sc); else document.body.insertBefore(sc, document.body.firstChild);
  var l = document.createElement("link"); l.rel = "stylesheet"; l.href = "https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1&display=swap"; document.head.appendChild(l);
  document.body.classList.add("has3d");
  fit();
  var rt; window.addEventListener("resize", function () { cancelAnimationFrame(rt); rt = requestAnimationFrame(fit); });
  if (reduce.matches) return;
  window.addEventListener("pointermove", function (e) { if (e.pointerType === "touch") return; P.tx = e.clientX / innerWidth * 2 - 1; P.ty = e.clientY / innerHeight * 2 - 1; if (!raf) raf = requestAnimationFrame(loop); }, { passive: true });
  window.addEventListener("deviceorientation", function (e) {
    if (e.gamma == null) return;
    P.tx = Math.max(-1, Math.min(1, e.gamma / 30)); P.ty = Math.max(-1, Math.min(1, (e.beta - 45) / 30)); if (!raf) raf = requestAnimationFrame(loop);
  }, { passive: true });
  window.addEventListener("scroll", function () { var m = Math.max(1, document.documentElement.scrollHeight - innerHeight); sc.style.setProperty("--sy", Math.min(1, scrollY / m).toFixed(3)); }, { passive: true });
}
function showStage(name, instant) {
  $$(".stage", sc).forEach(function (s) {
    var on = s.dataset.st === name; clearTimeout(s._t);
    if (on) { s.style.display = "block"; void s.offsetWidth; s.classList.add("on"); }
    else { s.classList.remove("on"); s._t = setTimeout(function () { s.style.display = "none"; }, instant || reduce.matches ? 0 : 700); }
  });
}
function refreshAlm() {
  var a = $("#alm"); if (!a || a.dataset.day === iso(new Date())) return;
  today = iso(new Date());
  var tmp = document.createElement("div"); tmp.innerHTML = almHTML(); a.replaceWith(tmp.firstElementChild);
  renderTrips();
}

/* ===== Cambio de sección ===== */
var VIEW = "rec";
function setView(v, instant, fromUser) {
  var trips = v === "trips";
  VIEW = trips ? "trips" : "rec";
  $("#app").classList.toggle("v-trips", trips);
  document.body.setAttribute("data-view", VIEW);
  mark($("#vseg"), "v", VIEW);
  var h = $("#app h1"); if (h) h.textContent = trips ? "Viajes" : "Recordatorios";
  document.title = trips ? "Viajes · Vistazo" : "Recordatorios: vistazo de hoy";
  showStage(trips ? "trips" : "rec", instant);
  try { localStorage.setItem(VKEY, VIEW); } catch (e) {}
  try { history.replaceState(null, "", trips ? "#viajes" : location.pathname + location.search); } catch (e) {}
  if (fromUser) window.scrollTo(0, 0);
}

/* ===== Inicio ===== */
build();
buildScene();
$("#vseg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) setView(b.dataset.v, false, true); });
window.addEventListener("hashchange", function () { setView(location.hash === "#viajes" ? "trips" : "rec", false, true); });
document.addEventListener("vistazo:user", onUser);
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState !== "visible") return;
  refreshAlm();
  if (V.user && Date.now() - lastPull > 20000) sync();
});
window.addEventListener("online", function () { if (V.user) sync(); });
var saved = ""; try { saved = localStorage.getItem(VKEY) || ""; } catch (e) {}
renderTrips();
setView(location.hash === "#viajes" ? "trips" : (saved === "trips" ? "trips" : "rec"), true);
stat("local");
if (V.user) onUser();
})();
