/* Vistazo · Proyectos de coches: lo que quieres hacerle a cada coche (piezas, tareas, coste, fecha objetivo).
   Tabla car_projects en Supabase; funciona también sin conexión (localStorage). */
(function () {
"use strict";
var V = window.VISTAZO, T = window.VIAJES;
if (!V || !T) return;

var KEY = "vistazo.proj.v1";
var STS = [["idea", "Idea"], ["pendiente", "Pendiente"], ["en_curso", "En curso"], ["hecho", "Hecho"]], STL = {};
STS.forEach(function (s) { STL[s[0]] = s[1]; });
var PRL = { alta: "Alta", media: "Media", baja: "Baja" };
var SUG = ["Cambio de aceite y filtros", "Pastillas y discos de freno", "Neumáticos nuevos", "Cambio de distribución", "Kit de embrague", "Suspensión (amortiguadores y muelles)", "Escape deportivo", "Llantas nuevas", "Pasar la ITV", "Pulido y encerado", "Tapicería", "Equipo de sonido", "Faros LED", "Reprogramación de la centralita", "Lunas tintadas", "Revisión del aire acondicionado"];
var PARTS = ["Aceite 5W-30", "Filtro de aceite", "Filtro de aire", "Filtro de habitáculo", "Pastillas delanteras", "Discos delanteros", "Líquido de frenos", "Bujías", "Batería", "Escobillas", "Correa de accesorios", "Mano de obra del taller"];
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
var diff = function (s) { return Math.round((dt(s) - dt(today())) / 864e5); };
var nf = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 0, maximumFractionDigits: 2 });
var CHK = '<span class="ckf"></span><svg viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="M3.5 8.5l3 3 6-7"/></svg>';
var WRENCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/></svg>';
function mark(el, key, val) { $$("button", el).forEach(function (b) { b.setAttribute("aria-pressed", b.dataset[key] === val); }); }
function nudge(el) { el.classList.remove("nudge"); void el.offsetWidth; el.classList.add("nudge"); el.focus(); }
function money(v) { var n = parseFloat(String(v).replace(",", ".")); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; }

/* ===== Modelo ===== */
function normItem(x) { x = x || {}; return { id: String(x.id || uid()).slice(0, 64), t: String(x.t || "").slice(0, 200), done: !!x.done, price: (x.price != null && isFinite(+x.price) && +x.price >= 0) ? +x.price : null }; }
function norm(p) {
  p.id = UU.test(p.id || "") ? p.id : uid();
  p.car = String(p.car || "").trim().slice(0, 100);
  p.title = String(p.title || "Sin título").slice(0, 200);
  p.status = STL[p.status] ? p.status : "idea";
  p.prio = PRL[p.prio] ? p.prio : "media";
  p.budget = (p.budget != null && p.budget !== "" && isFinite(+p.budget) && +p.budget >= 0) ? +p.budget : null;
  p.due = OK.test(p.due || "") ? p.due : "";
  p.notes = String(p.notes || "").slice(0, 4000);
  p.items = (Array.isArray(p.items) ? p.items : []).map(normItem);
  return p;
}
function load() {
  try { var r = JSON.parse(localStorage.getItem(KEY)); if (r && Array.isArray(r.items)) { r.items.forEach(norm); return { items: r.items, sigs: r.sigs || {}, rem: r.rem || {}, filter: r.filter || "all", car: r.car || "" }; } } catch (e) {}
  return { items: [], sigs: {}, rem: {}, filter: "all", car: "" };
}
var S = load(), UI = { open: null, tab: "items" };
var get = function (id) { return S.items.filter(function (p) { return p.id === id; })[0]; };
function saveLocal() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function sig(p) { return JSON.stringify([p.car, p.title, p.status, p.prio, p.budget, p.due, p.notes, p.items]); }
var total = function (p) { return p.items.reduce(function (a, x) { return a + (x.price || 0); }, 0); };
var doneCost = function (p) { return p.items.filter(function (x) { return x.done; }).reduce(function (a, x) { return a + (x.price || 0); }, 0); };

/* ===== Sincronización (tabla car_projects) ===== */
var STAT = { local: "Modo local", saving: "Guardando…", ok: "Sincronizado", off: "Sin conexión: cambios en local", err: "Error al sincronizar" };
var pushT, busy = false, again = false, hadUser = false, lastPull = 0;
function stat(k) { var el = $("#pjsync"); if (!el) return; el.dataset.s = k; $("span", el).textContent = STAT[k]; }
function row(p) { return { id: p.id, user_id: V.user.id, car: p.car, title: p.title, status: p.status, prio: p.prio, budget: p.budget == null ? null : p.budget, due: p.due || null, notes: p.notes || "", items: p.items }; }
function from(r) { return norm({ id: r.id, car: r.car, title: r.title, status: r.status, prio: r.prio, budget: r.budget == null ? null : Number(r.budget), due: r.due || "", notes: r.notes || "", items: r.items }); }
function persist() { saveLocal(); queue(); }
function queue() { if (!V.sb || !V.user) return; stat(navigator.onLine ? "saving" : "off"); clearTimeout(pushT); pushT = setTimeout(push, 700); }
async function push() {
  var sb = V.sb;
  if (!sb || !V.user) return false;
  if (busy) { again = true; return false; }
  busy = true;
  var sg = S.sigs, up = [], del = [], ok = true;
  S.items.forEach(function (p) { if (sg[p.id] !== sig(p)) up.push(p); });
  Object.keys(sg).forEach(function (id) { if (!get(id)) del.push(id); });
  var rows = up.map(row), ss = up.map(sig);
  try {
    if (rows.length) { var a = await sb.from("car_projects").upsert(rows); if (a.error) throw a.error; up.forEach(function (p, i) { sg[p.id] = ss[i]; }); }
    if (del.length) { var b = await sb.from("car_projects").delete().in("id", del); if (b.error) throw b.error; del.forEach(function (id) { delete sg[id]; }); }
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
  var r = await sb.from("car_projects").select("*").order("created_at");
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
  else { if (hadUser) { S.items = []; S.sigs = {}; S.rem = {}; UI.open = null; saveLocal(); render(); } hadUser = false; stat("local"); }
}

/* ===== Render ===== */
var rank = { en_curso: 0, pendiente: 1, idea: 2, hecho: 3 }, prr = { alta: 0, media: 1, baja: 2 };
function cmp(a, b) { return rank[a.status] - rank[b.status] || prr[a.prio] - prr[b.prio] || (a.due || "9").localeCompare(b.due || "9") || a.title.localeCompare(b.title); }
function vis(p) {
  if (S.car && p.car !== S.car) return false;
  var f = S.filter;
  if (f === "ideas") return p.status === "idea" || p.status === "pendiente";
  if (f === "curso") return p.status === "en_curso";
  if (f === "hecho") return p.status === "hecho";
  return true;
}
function dueTxt(p) {
  if (!p.due) return "";
  var d = diff(p.due), o = dt(p.due).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(/\./g, "");
  return "objetivo " + o + (p.status === "hecho" ? "" : d < 0 ? " (pasado)" : d === 0 ? " (hoy)" : d === 1 ? " (mañana)" : " (en " + d + " días)");
}
function mb(label, pct, over) { return '<div class="mb' + (over ? " over" : "") + '"><span class="mono">' + esc(label) + '</span><i><b style="width:' + Math.max(0, Math.min(100, pct)).toFixed(0) + '%"></b></i></div>'; }
function barsHTML(p) {
  var h = "", n = p.items.length, dn = p.items.filter(function (x) { return x.done; }).length, tot = total(p), dc = doneCost(p);
  if (n) h += mb("Hecho " + dn + "/" + n, dn / n * 100);
  if (tot > 0) h += mb("Comprado " + nf.format(dc) + " de " + nf.format(tot), dc / tot * 100);
  if (p.budget > 0) h += mb("Presupuesto " + nf.format(tot) + " de " + nf.format(p.budget), tot / p.budget * 100, tot > p.budget);
  return h ? '<div class="tc-bars">' + h + "</div>" : "";
}
function topHTML(p) {
  var open = UI.open === p.id, tot = total(p), meta = [p.car || "Sin coche", dueTxt(p)].filter(Boolean).join(" · ");
  return '<button class="tc-head" type="button" data-act="open" aria-expanded="' + open + '"><span class="tc-ico">' + WRENCH + '</span>' +
    '<span><b class="tc-dest">' + esc(p.title) + '</b><span class="tc-meta mono">' + esc(meta) + "</span></span>" +
    '<span class="tc-right"><span class="tc-chip pj-chip" data-s="' + p.status + '">' + STL[p.status] + '</span><span class="tc-cd"><b class="pj-cost">' + (tot ? nf.format(tot) : "—") + '</b><small class="mono">' + (tot ? "estimado" : "sin coste") + "</small></span></span></button>" + barsHTML(p);
}
function itemLi(x) {
  return '<li class="ti' + (x.done ? " done" : "") + '" data-iid="' + esc(x.id) + '"><button class="chk sm" type="button" data-act="titem" role="checkbox" aria-checked="' + !!x.done + '" aria-label="Marcar">' + CHK + "</button><span>" + esc(x.t) + "</span>" + (x.price != null ? "<b>" + nf.format(x.price) + "</b>" : "") + '<button class="del" type="button" data-act="ditem" aria-label="Quitar">×</button></li>';
}
function tabItems(p) {
  var tot = total(p), dc = doneCost(p);
  return (p.items.length ? '<ul class="tlist">' + p.items.map(itemLi).join("") + "</ul>" : '<p class="tnote">Añade las piezas y tareas de este proyecto, con su precio si lo sabes.</p>') +
    '<div class="tadd-row"><input class="field pj-add" list="pj-parts" maxlength="200" placeholder="Pieza o tarea" autocomplete="off" aria-label="Pieza o tarea"><input class="field mono pj-price" type="text" inputmode="decimal" autocomplete="off" placeholder="€" aria-label="Precio" style="flex:0 0 96px"><button class="ghost mono" type="button" data-act="add">Añadir</button></div>' +
    '<div class="ttot"><div>Total estimado <b class="mono">' + nf.format(tot) + "</b></div><span>Comprado " + nf.format(dc) + " · falta " + nf.format(tot - dc) + "</span></div>";
}
function tabDatos(p) {
  var st = STS.map(function (s) { return '<option value="' + s[0] + '"' + (s[0] === p.status ? " selected" : "") + ">" + s[1] + "</option>"; }).join("");
  var pr = Object.keys(PRL).map(function (k) { return '<option value="' + k + '"' + (k === p.prio ? " selected" : "") + ">" + PRL[k] + "</option>"; }).join("");
  return '<div class="tgrid">' +
    '<label class="tl">Proyecto<input class="field" data-f="title" maxlength="200" value="' + esc(p.title) + '"></label>' +
    '<label class="tl">Coche<input class="field" data-f="car" list="pj-cars" maxlength="100" value="' + esc(p.car) + '"></label>' +
    '<label class="tl">Estado<select class="field" data-f="status">' + st + "</select></label>" +
    '<label class="tl">Prioridad<select class="field" data-f="prio">' + pr + "</select></label>" +
    '<label class="tl">Presupuesto (€)<input class="field mono" type="text" inputmode="decimal" data-f="budget" value="' + (p.budget == null ? "" : String(p.budget).replace(".", ",")) + '"></label>' +
    '<label class="tl">Fecha objetivo<input class="field mono" type="date" data-f="due" value="' + esc(p.due) + '"></label></div>' +
    '<label class="tl">Notas<textarea class="field" data-f="notes" maxlength="4000" placeholder="Referencias, enlaces, talleres, medidas…">' + esc(p.notes) + "</textarea></label>" +
    '<div class="tact">' +
    (p.due && p.status !== "hecho" ? (S.rem[p.id] ? '<span class="tnote">Recordatorio creado para la fecha objetivo.</span>' : '<button class="ghost mono" type="button" data-act="remind">Crear recordatorio de la fecha</button>') : "") +
    (p.status !== "hecho" ? '<button class="ghost mono" type="button" data-act="done">Marcar como hecho</button>' : "") +
    '<button class="ghost mono" type="button" data-act="del">Eliminar proyecto</button></div>';
}
function detailHTML(p) {
  var tabs = '<div class="ttabs" role="tablist">' + [["items", "Piezas y tareas"], ["datos", "Datos y notas"]].map(function (x) { return '<button type="button" role="tab" data-act="tab" data-tab="' + x[0] + '" aria-selected="' + (UI.tab === x[0]) + '">' + x[1] + (x[0] === "items" && p.items.length ? "<em>" + p.items.length + "</em>" : "") + "</button>"; }).join("") + "</div>";
  return tabs + (UI.tab === "datos" ? tabDatos(p) : tabItems(p));
}
function cardHTML(p, i, anim) {
  var open = UI.open === p.id;
  return '<article class="tcard' + (anim ? " enter" : "") + '" data-id="' + p.id + '" data-st="' + p.status + '" style="--i:' + (i || 0) + '"><div class="tc-top">' + topHTML(p) + '</div><div class="tc-detail"' + (open ? "" : " hidden") + ">" + (open ? detailHTML(p) : "") + "</div></article>";
}
function renderCard(id, focus, fresh) {
  var p = get(id), old = $('#projv .tcard[data-id="' + id + '"]');
  if (!p || !old) return;
  var tmp = document.createElement("div"); tmp.innerHTML = cardHTML(p);
  var n = tmp.firstElementChild;
  if (fresh && !reduce.matches) $(".tc-detail", n).classList.add("in");
  old.replaceWith(n);
  if (focus) { var f = $(focus, n); if (f) f.focus(); }
}
function patchTop(id) { var p = get(id), c = $('#projv .tcard[data-id="' + id + '"]'); if (p && c) { c.dataset.st = p.status; $(".tc-top", c).innerHTML = topHTML(p); } }
function cars() { var m = {}; S.items.forEach(function (p) { if (p.car) m[p.car] = (m[p.car] || 0) + 1; }); return Object.keys(m).sort(); }
function renderSummary() {
  var n = S.items.length, cur = S.items.filter(function (p) { return p.status === "en_curso"; }).length, idea = S.items.filter(function (p) { return p.status === "idea" || p.status === "pendiente"; }).length;
  var pend = S.items.filter(function (p) { return p.status !== "hecho"; }).reduce(function (a, p) { return a + Math.max(0, total(p) - doneCost(p)); }, 0), cs = cars().length;
  if (!n) { $("#pjsum-p").textContent = "Aún no hay proyectos. Apunta aquí todo lo que quieres hacerles a tus coches."; return; }
  var parts = [n + (n === 1 ? " proyecto" : " proyectos") + (cs ? " en " + cs + (cs === 1 ? " coche" : " coches") : "")];
  if (cur) parts.push(cur + " en curso");
  if (idea) parts.push(idea + (idea === 1 ? " idea o pendiente" : " ideas o pendientes"));
  if (pend) parts.push("faltan por gastar " + nf.format(pend));
  $("#pjsum-p").textContent = parts.join(" · ") + ".";
}
function renderCars() {
  var cs = cars();
  if (S.car && cs.indexOf(S.car) < 0) S.car = "";
  var el = $("#pjcars");
  el.hidden = cs.length < 2;
  el.innerHTML = '<button type="button" data-car="" aria-pressed="' + (!S.car) + '">Todos los coches</button>' + cs.map(function (c) { return '<button type="button" data-car="' + esc(c) + '" aria-pressed="' + (S.car === c) + '">' + esc(c) + "</button>"; }).join("");
  $("#pj-cars").innerHTML = cs.map(function (c) { return '<option value="' + esc(c) + '">'; }).join("");
}
function render() {
  renderSummary(); renderCars();
  var list = S.items.filter(vis).sort(cmp);
  $("#pjlist").innerHTML = list.map(function (p, i) { return cardHTML(p, i, true); }).join("") || '<p class="empty">' + (S.items.length ? "Nada coincide con este filtro." : "Todavía no hay proyectos. Añade el primero arriba.") + "</p>";
}

/* ===== Interfaz ===== */
var sec = document.createElement("section");
sec.id = "projv"; sec.className = "vsec"; sec.setAttribute("aria-label", "Proyectos de coches");
sec.innerHTML =
  '<section class="glance" aria-labelledby="pjsum-h"><h2 id="pjsum-h">Proyectos de tus coches</h2><p class="gs" id="pjsum-p"></p></section>' +
  '<section class="compose" aria-label="Nuevo proyecto"><input class="ntitle" id="pjtitle" list="pj-sug" placeholder="¿Qué quieres hacerle al coche?" autocomplete="off" maxlength="200" aria-label="Proyecto">' +
  '<div class="ctl"><input class="field" id="pjcar" list="pj-cars" placeholder="Coche (ej. Golf GTI)" autocomplete="off" maxlength="100" aria-label="Coche" style="flex:1;min-width:150px">' +
  '<div class="seg" id="pjst" role="group" aria-label="Estado"><button type="button" data-s="idea" aria-pressed="true">Idea</button><button type="button" data-s="pendiente">Pendiente</button><button type="button" data-s="en_curso">En curso</button></div></div>' +
  '<div class="ctl"><input class="field mono" id="pjbud" type="text" inputmode="decimal" placeholder="Presupuesto €" autocomplete="off" aria-label="Presupuesto en euros" style="width:140px"><input class="field mono" id="pjdue" type="date" aria-label="Fecha objetivo">' +
  '<button class="btn" id="pjadd" type="button" style="margin-left:auto">Añadir proyecto</button></div>' +
  '<p class="vstat mono tmsg" id="pjmsg" role="status" aria-live="polite" hidden><i></i><span></span></p></section>' +
  '<datalist id="pj-sug">' + SUG.map(function (s) { return '<option value="' + esc(s) + '">'; }).join("") + '</datalist><datalist id="pj-parts">' + PARTS.map(function (s) { return '<option value="' + esc(s) + '">'; }).join("") + '</datalist><datalist id="pj-cars"></datalist>' +
  '<div class="tbar"><div class="seg" id="pjflt" role="group" aria-label="Filtrar proyectos"><button type="button" data-f="all">Todos</button><button type="button" data-f="ideas">Ideas</button><button type="button" data-f="curso">En curso</button><button type="button" data-f="hecho">Hechos</button></div>' +
  '<span class="tbar-r"><span class="sync mono" id="pjsync" data-s="local" role="status"><i></i><span>Modo local</span></span></span></div>' +
  '<div class="seg pj-cars" id="pjcars" role="group" aria-label="Filtrar por coche" hidden></div>' +
  '<main id="pjlist"></main>';
var anchor = $("#calv") || $("#trips");
anchor.after(sec);

var msgT;
function msg(k, txt) { var el = $("#pjmsg"); clearTimeout(msgT); el.hidden = !k; if (!k) return; el.dataset.s = k; $("span", el).textContent = txt; if (k === "ok") msgT = setTimeout(function () { msg(); }, 6000); }
var stSel = "idea";
$("#pjst").addEventListener("click", function (e) { var b = e.target.closest("button"); if (b) { stSel = b.dataset.s; mark(this, "s", stSel); } });
$("#pjflt").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; S.filter = b.dataset.f; mark(this, "f", S.filter); saveLocal(); render(); });
$("#pjcars").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; S.car = b.dataset.car; saveLocal(); render(); });
mark($("#pjflt"), "f", S.filter);
function addProject() {
  var t = $("#pjtitle").value.trim();
  if (!t) { nudge($("#pjtitle")); return; }
  var p = norm({ id: uid(), car: $("#pjcar").value, title: t, status: stSel, prio: "media", budget: money($("#pjbud").value), due: $("#pjdue").value, notes: "", items: [] });
  S.items.push(p); S.filter = "all"; mark($("#pjflt"), "f", "all");
  if (S.car && p.car !== S.car) S.car = "";
  UI.open = p.id; UI.tab = "items"; persist();
  $("#pjtitle").value = ""; $("#pjbud").value = ""; $("#pjdue").value = "";
  render(); msg("ok", "Añadido «" + p.title + "»" + (p.car ? " para " + p.car : "") + ". Abre la tarjeta para listar piezas y tareas.");
  var c = $('#projv .tcard[data-id="' + p.id + '"]'); if (c) c.scrollIntoView({ block: "nearest", behavior: reduce.matches ? "auto" : "smooth" });
  $("#pjtitle").focus();
}
$("#pjadd").addEventListener("click", addProject);
$("#pjtitle").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addProject(); } });
function doAdd(card, p) {
  var inp = $(".pj-add", card), txt = inp.value.trim().slice(0, 200);
  if (!txt) { nudge(inp); return; }
  var pr = $(".pj-price", card).value.trim();
  p.items.push({ id: uid(), t: txt, done: false, price: pr ? money(pr) : null });
  persist(); renderCard(p.id, ".pj-add");
}
sec.addEventListener("click", function (e) {
  var b = e.target.closest("[data-act]");
  if (!b || !sec.contains(b)) return;
  var card = b.closest(".tcard"), p = card && get(card.dataset.id), act = b.dataset.act;
  if (!p) return;
  var li = b.closest(".ti"), iid = li && li.dataset.iid;
  if (act === "open") {
    var prev = UI.open; UI.open = prev === p.id ? null : p.id; UI.tab = "items";
    if (prev && prev !== p.id) renderCard(prev);
    renderCard(p.id, null, UI.open === p.id);
  } else if (act === "tab") { UI.tab = b.dataset.tab; renderCard(p.id); }
  else if (act === "titem") {
    var it = p.items.filter(function (x) { return x.id === iid; })[0]; if (!it) return;
    it.done = !it.done; persist(); renderCard(p.id);
  } else if (act === "ditem") { p.items = p.items.filter(function (x) { return x.id !== iid; }); persist(); renderCard(p.id); }
  else if (act === "add") doAdd(card, p);
  else if (act === "remind") {
    var pend = p.items.filter(function (x) { return !x.done; }).slice(0, 8).map(function (x) { return x.t; });
    V.addReminders([{ title: "Proyecto" + (p.car ? " " + p.car : "") + ": " + p.title, date: p.due, prio: p.prio, cat: "Personal", subs: pend }]);
    S.rem[p.id] = 1; saveLocal(); renderCard(p.id); renderSummary();
  } else if (act === "done") { p.status = "hecho"; persist(); renderCard(p.id); renderSummary(); }
  else if (act === "del") {
    if (!b.dataset.arm) { b.dataset.arm = "1"; b.textContent = "¿Seguro? Pulsa de nuevo"; setTimeout(function () { if (b.isConnected) { delete b.dataset.arm; b.textContent = "Eliminar proyecto"; } }, 3500); return; }
    card.classList.add("leaving");
    setTimeout(function () { S.items = S.items.filter(function (x) { return x.id !== p.id; }); delete S.rem[p.id]; if (UI.open === p.id) UI.open = null; persist(); render(); }, reduce.matches ? 0 : 150);
  }
});
sec.addEventListener("keydown", function (e) {
  if (e.key !== "Enter" || !e.target.matches(".pj-add,.pj-price")) return;
  var card = e.target.closest(".tcard"), p = card && get(card.dataset.id);
  if (p) { e.preventDefault(); doAdd(card, p); }
});
sec.addEventListener("change", function (e) {
  var f = e.target.dataset && e.target.dataset.f;
  if (!f) return;
  var card = e.target.closest(".tcard"), p = card && get(card.dataset.id);
  if (!p) return;
  var v = e.target.value;
  if (f === "title") { v = v.trim().slice(0, 200); if (!v) { e.target.value = p.title; return; } p.title = v; }
  else if (f === "car") p.car = v.trim().slice(0, 100);
  else if (f === "status") p.status = STL[v] ? v : p.status;
  else if (f === "prio") p.prio = PRL[v] ? v : p.prio;
  else if (f === "budget") p.budget = v.trim() ? money(v) : null;
  else if (f === "due") { p.due = OK.test(v) ? v : ""; delete S.rem[p.id]; }
  else if (f === "notes") p.notes = v.slice(0, 4000);
  persist(); patchTop(p.id); renderSummary();
  if (f === "due") renderCard(p.id);
  if (f === "car") renderCars();
});

/* ===== Fondo de garaje 3D (plano técnico + piezas flotando) ===== */
function gearPath(cx, cy, r, n) {
  var ri = r * 0.78, s = Math.PI * 2 / n, d = "";
  for (var i = 0; i < n; i++) {
    var a = i * s, pts = [[ri, a - 0.36 * s], [r, a - 0.2 * s], [r, a + 0.2 * s], [ri, a + 0.36 * s]];
    pts.forEach(function (p, j) { d += (i === 0 && j === 0 ? "M" : "L") + (cx + Math.cos(p[1]) * p[0]).toFixed(1) + " " + (cy + Math.sin(p[1]) * p[0]).toFixed(1); });
  }
  return d + "Z" + "M" + (cx + r * 0.3) + " " + cy + "a" + r * 0.3 + " " + r * 0.3 + " 0 1 0 " + (-r * 0.6) + " 0a" + r * 0.3 + " " + r * 0.3 + " 0 1 0 " + r * 0.6 + " 0";
}
function carSVG() {
  var sp = ""; for (var i = 0; i < 5; i++) { var a = i * Math.PI * 2 / 5; sp += "M160 176l" + (Math.cos(a) * 22).toFixed(1) + " " + (Math.sin(a) * 22).toFixed(1) + "M480 176l" + (Math.cos(a) * 22).toFixed(1) + " " + (Math.sin(a) * 22).toFixed(1); }
  return '<svg viewBox="0 0 640 250" aria-hidden="true" focusable="false">' +
    '<path d="M24 168C24 150 40 142 66 138L146 122C170 92 214 68 272 66L372 66C420 68 456 90 482 120L556 130C596 136 616 150 616 168L616 176L24 176Z"/>' +
    '<path d="M176 118C198 92 232 78 274 78L360 78C394 80 420 98 440 120Z"/><path d="M318 78L318 120M240 120L240 168M390 120L390 168M252 134h26"/>' +
    '<path d="M112 176A48 48 0 0 1 208 176M432 176A48 48 0 0 1 528 176"/><circle cx="160" cy="176" r="40"/><circle cx="160" cy="176" r="24"/><circle cx="480" cy="176" r="40"/><circle cx="480" cy="176" r="24"/><path d="' + sp + '"/>' +
    '<path d="M580 140L606 146L606 156L576 152ZM30 150L52 146L52 158L28 160Z"/>' +
    '<path class="dim" d="M24 206H616M24 198v16M616 198v16M160 228H480M160 220v16M480 220v16"/><text x="320" y="200" text-anchor="middle">4 520 mm</text><text x="320" y="246" text-anchor="middle">2 700 mm</text></svg>';
}
function garageHTML() {
  var g = [[8, 10, 170, -380, 60, 1], [78, 62, 230, -150, 90, -1], [88, 8, 120, 120, 40, 1], [4, 66, 120, -40, 50, -1]].map(function (x, i) {
    var R = 50, n = 10 + i * 2;
    return '<div class="gtool" style="--x:' + x[0] + "%;--y:" + x[1] + "%;--s:" + x[2] + "px;--z:" + x[3] + "px;--dir:" + x[5] + ";--d:" + x[4] + 's"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="' + gearPath(50, 50, R, n) + '"/></svg></div>';
  }).join("");
  var wr = [[62, 6, 150, -60, -24], [14, 74, 130, 90, 28]].map(function (x) {
    return '<div class="gtool wr" style="--x:' + x[0] + "%;--y:" + x[1] + "%;--s:" + x[2] + "px;--z:" + x[3] + "px;--r:" + x[4] + 'deg"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/></svg></div>';
  }).join("");
  var dust = ""; for (var i = 0; i < 16; i++) { var r = function (a, b) { return a + Math.random() * (b - a); }; dust += '<i class="dust" style="--x:' + r(2, 98).toFixed(1) + "%;--y:" + r(4, 96).toFixed(1) + "%;--s:" + r(2, 5).toFixed(1) + "px;--z:" + Math.round(r(-200, 300)) + "px;--dx:" + r(-30, 30).toFixed(0) + "px;--dy:" + r(-50, 40).toFixed(0) + "px;--d:" + r(9, 22).toFixed(1) + 's"></i>'; }
  return '<div class="gfloor"></div><div class="gcar">' + carSVG() + "</div>" + g + wr + dust;
}
(function buildGarage() {
  var sc = $("#scene"); if (!sc) return;
  var st = document.createElement("div"); st.className = "stage st-garage"; st.dataset.st = "garage"; st.innerHTML = garageHTML();
  var veil = $(".sveil", sc); sc.insertBefore(st, veil);
})();

/* ===== Inicio ===== */
document.addEventListener("vistazo:user", onUser);
document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && V.user && Date.now() - lastPull > 20000) sync(); });
window.addEventListener("online", function () { if (V.user) sync(); });
T.registerView("proj", { h1: "Proyectos", title: "Proyectos · Vistazo", stage: "garage", hash: "proyectos", onShow: render }, "Proyectos");
render(); stat("local");
if (V.user) onUser();
})();
