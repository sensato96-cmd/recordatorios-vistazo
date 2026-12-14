/* Vistazo · Calendario mensual + exportación .ics (tareas y viajes).
   Usa window.VISTAZO (tareas) y window.VIAJES (viajes y vistas). */
(function () {
"use strict";
var V = window.VISTAZO, T = window.VIAJES;
if (!V || !T) return;

var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
var pad = function (n) { return ("0" + n).slice(-2); };
var iso = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
var dt = function (s) { var p = s.split("-"); return new Date(+p[0], p[1] - 1, +p[2]); };
var addDays = function (s, n) { var d = dt(s); d.setDate(d.getDate() + n); return iso(d); };
var MES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
var WD = ["L", "M", "X", "J", "V", "S", "D"];
var ST = { sonado: "Soñado", planeado: "Planeado", reservado: "Reservado", hecho: "Hecho" };
var CHK = '<span class="ckf"></span><svg viewBox="0 0 16 16" aria-hidden="true"><path pathLength="1" d="M3.5 8.5l3 3 6-7"/></svg>';
var up = function (s) { return s.charAt(0).toUpperCase() + s.slice(1); };

/* ===================== .ics ===================== */
function icsText(s) { return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
function fold(line) {
  var enc = window.TextEncoder ? new TextEncoder() : null, out = [], cur = "", bytes = 0;
  Array.from(line).forEach(function (ch) {
    var b = enc ? enc.encode(ch).length : 1;
    if (bytes + b > 74) { out.push(cur); cur = " " + ch; bytes = 1 + b; } else { cur += ch; bytes += b; }
  });
  out.push(cur);
  return out.join("\r\n");
}
function stamp() { var d = new Date(); return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + "T" + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + "Z"; }
var dd = function (s) { return s.replace(/-/g, ""); };
function localDT(date, time, plusMin) {
  var p = date.split("-"), t = time.split(":"), d = new Date(+p[0], p[1] - 1, +p[2], +t[0], +t[1] + (plusMin || 0));
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "T" + pad(d.getHours()) + pad(d.getMinutes()) + "00";
}
function reminderEvent(r, st) {
  var L = ["BEGIN:VEVENT", "UID:" + r.id + "@vistazo", "DTSTAMP:" + st];
  if (r.time) L.push("DTSTART:" + localDT(r.date, r.time), "DTEND:" + localDT(r.date, r.time, 30));
  else L.push("DTSTART;VALUE=DATE:" + dd(r.date), "DTEND;VALUE=DATE:" + dd(addDays(r.date, 1)));
  L.push("SUMMARY:" + icsText(r.title));
  var desc = [];
  if (r.cat) desc.push("Categoría: " + r.cat);
  (r.subs || []).forEach(function (s) { desc.push("- " + s); });
  if (desc.length) L.push("DESCRIPTION:" + icsText(desc.join("\n")));
  if (r.cat) L.push("CATEGORIES:" + icsText(r.cat));
  L.push("PRIORITY:" + (r.prio === "alta" ? 1 : r.prio === "baja" ? 9 : 5));
  if (r.time) L.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + icsText(r.title), "TRIGGER:-PT10M", "END:VALARM");
  L.push("END:VEVENT");
  return L;
}
function tripEvent(t, st) {
  var end = t.end && t.end >= t.start ? t.end : t.start;
  var L = ["BEGIN:VEVENT", "UID:" + t.id + "@vistazo", "DTSTAMP:" + st, "DTSTART;VALUE=DATE:" + dd(t.start), "DTEND;VALUE=DATE:" + dd(addDays(end, 1)), "SUMMARY:" + icsText("✈ " + t.dest)];
  var d = ["Estado: " + (ST[t.status] || t.status)];
  if (t.budget != null) d.push("Presupuesto: " + t.budget + " €");
  if (t.notes) d.push(t.notes);
  var iti = t.items.filter(function (x) { return x.g === "itinerario"; }).sort(function (a, b) { return (a.day || 1) - (b.day || 1); });
  if (iti.length) { d.push("", "Itinerario:"); iti.forEach(function (x) { d.push("Día " + (x.day || 1) + ": " + x.t); }); }
  var pend = t.items.filter(function (x) { return x.g === "reservas" && !x.done; });
  if (pend.length) { d.push("", "Reservas pendientes:"); pend.forEach(function (x) { d.push("- " + x.t); }); }
  L.push("DESCRIPTION:" + icsText(d.join("\n")), "STATUS:" + (t.status === "planeado" || t.status === "sonado" ? "TENTATIVE" : "CONFIRMED"), "CATEGORIES:Viajes", "END:VEVENT");
  return L;
}
function buildICS(reminders, trips) {
  var st = stamp(), L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Vistazo//Recordatorios//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Vistazo"];
  (reminders || []).forEach(function (r) { if (r.date) L = L.concat(reminderEvent(r, st)); });
  (trips || []).forEach(function (t) { if (t.start) L = L.concat(tripEvent(t, st)); });
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}
function download(name, text) {
  var blob = new Blob([text], { type: "text/calendar;charset=utf-8" }), url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name.replace(/\.ics$/, "") + ".ics"; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}
function count(txt) { return (txt.match(/BEGIN:VEVENT/g) || []).length; }
window.VCAL = {
  build: buildICS,
  exportTrips: function (list, name) {
    var txt = buildICS([], list.filter(function (t) { return t.start; }));
    var n = count(txt); if (!n) return 0;
    download(name || "viajes-vistazo", txt); note(n === 1 ? "Viaje exportado." : n + " viajes exportados."); return n;
  },
  exportAll: function () {
    var rem = V.items().filter(function (r) { return r.date && !r.done; }), trips = T.list().filter(function (t) { return t.start; });
    var txt = buildICS(rem, trips), n = count(txt);
    if (!n) { note("No hay tareas con fecha ni viajes con salida para exportar."); return 0; }
    download("vistazo-" + iso(new Date()), txt);
    note("Exportados " + rem.length + (rem.length === 1 ? " recordatorio" : " recordatorios") + " y " + trips.length + (trips.length === 1 ? " viaje" : " viajes") + ". Ábrelo para añadirlo a Google Calendar o Apple Calendar.");
    return n;
  }
};
function note(t) { var el = $("#cnote"); if (el) { el.textContent = t; el.hidden = !t; } }

/* ===================== Calendario ===================== */
var now = new Date(), cur = { y: now.getFullYear(), m: now.getMonth() }, sel = iso(now), dirty = true, rT;
var sec = document.createElement("section");
sec.id = "calv"; sec.className = "vsec"; sec.setAttribute("aria-label", "Calendario mensual");
sec.innerHTML = '<div class="vl vl-cal"><div class="vmain"><div class="calh"><button class="cbtn" type="button" data-c="prev" aria-label="Mes anterior">‹</button><h2 class="calt" id="calt" aria-live="polite"></h2><button class="cbtn" type="button" data-c="next" aria-label="Mes siguiente">›</button></div>' +
  '<div class="tbar"><div class="tbar-r"><button class="cbtn" type="button" data-c="today">Hoy</button><button class="cbtn" type="button" data-c="ics">Exportar .ics</button></div></div>' +
  '<p class="tnote" id="cnote" role="status" hidden></p>' +
  '<div class="calgrid" id="cgrid" role="group" aria-label="Días del mes"></div></div>' +
  '<aside class="vside"><section class="glance cday" id="cday" aria-live="polite"></section></aside></div>';
$("#trips").after(sec);

function active() { return $("#app").getAttribute("data-v") === "cal"; }
function sched() { if (!active()) { dirty = true; return; } cancelAnimationFrame(rT); rT = requestAnimationFrame(render); }
function render() {
  dirty = false;
  var items = V.items(), trips = T.list().filter(function (t) { return t.start; }), by = {};
  items.forEach(function (r) { if (r.date) (by[r.date] = by[r.date] || []).push(r); });
  var first = new Date(cur.y, cur.m, 1), off = (first.getDay() + 6) % 7, n = new Date(cur.y, cur.m + 1, 0).getDate(), rows = Math.ceil((off + n) / 7), todayS = iso(new Date());
  $("#calt").textContent = MES[cur.m] + " " + cur.y;
  var h = WD.map(function (w, i) { return '<div class="cl-wd' + (i === 6 ? " cl-sun" : "") + '">' + w + "</div>"; }).join("");
  for (var i = 0; i < rows * 7; i++) {
    var d = new Date(cur.y, cur.m, 1 - off + i), s = iso(d), col = i % 7, tasks = by[s] || [], pend = tasks.filter(function (r) { return !r.done; });
    var cover = trips.filter(function (t) { return s >= t.start && s <= (t.end || t.start); })[0];
    var cls = "cl-day" + (d.getMonth() !== cur.m ? " is-other" : "") + (s === todayS ? " is-today" : "") + (s === sel ? " is-sel" : "") + (col === 6 ? " cl-sun" : "");
    var dots = "";
    if (pend.length) {
      pend.slice().sort(function (a, b) { return ({ alta: 3, media: 2, baja: 1 }[b.prio] || 0) - ({ alta: 3, media: 2, baja: 1 }[a.prio] || 0); }).slice(0, 3).forEach(function (r) { dots += '<i class="' + (r.prio === "alta" ? "p3" : r.prio === "media" ? "p2" : "p1") + '"></i>'; });
      if (pend.length > 3) dots += "+" + (pend.length - 3);
    } else if (tasks.length) dots = '<i class="done"></i>';
    var band = "";
    if (cover) {
      var te = cover.end || cover.start, label = (s === cover.start || col === 0 || d.getDate() === 1) ? "✈ " + cover.dest.split(",")[0] : "";
      cls += (s === cover.start ? " is-ts" : "") + (s === te ? " is-te" : "");
      band = '<em class="cl-band" data-s="' + cover.status + '">' + esc(label) + "</em>";
    }
    var lab = d.getDate() + " de " + MES[d.getMonth()] + (tasks.length ? ": " + pend.length + " pendientes" : "") + (cover ? ", viaje a " + cover.dest : "");
    h += '<button class="' + cls + '" type="button" data-d="' + s + '" aria-label="' + esc(lab) + '" aria-pressed="' + (s === sel) + '"><span class="cl-n">' + d.getDate() + '</span><span class="cl-dots">' + dots + "</span>" + band + "</button>";
  }
  $("#cgrid").innerHTML = h;
  renderDay(by, trips);
}
function renderDay(by, trips) {
  var d = dt(sel), title = up(d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }));
  var tasks = (by[sel] || []).slice().sort(function (a, b) { return (a.time || "99").localeCompare(b.time || "99") || (a.done - b.done); });
  var tr = trips.filter(function (t) { return sel >= t.start && sel <= (t.end || t.start); }).map(function (t) {
    var day = Math.round((d - dt(t.start)) / 864e5) + 1, tot = t.end ? Math.round((dt(t.end) - dt(t.start)) / 864e5) + 1 : 1;
    return '<div class="ctrip">✈ <b>' + esc(t.dest) + "</b> · día " + day + " de " + tot + " · " + (ST[t.status] || t.status) + "</div>";
  }).join("");
  var list = tasks.length ? '<ul class="tlist">' + tasks.map(function (r) {
    return '<li class="ti' + (r.done ? " done" : "") + '" data-id="' + esc(r.id) + '"><button class="chk sm" type="button" data-c="tog" role="checkbox" aria-checked="' + r.done + '" aria-label="Marcar">' + CHK + "</button><span>" + esc(r.title) + "</span>" + (r.time ? "<time>" + esc(r.time) + "</time>" : "") + '<i class="cl-cat">' + esc(r.cat || "") + "</i></li>";
  }).join("") + "</ul>" : '<p class="tnote">Nada apuntado para este día.</p>';
  $("#cday").innerHTML = "<h3>" + esc(title) + "</h3>" + tr + list +
    '<div class="tadd-row"><input class="field cadd" maxlength="200" placeholder="Nueva tarea para este día" autocomplete="off" aria-label="Nueva tarea"><input class="field mono ctime" type="time" aria-label="Hora (opcional)" style="flex:0 0 112px"><button class="ghost mono" type="button" data-c="add">Añadir</button></div>';
}
function addTask() {
  var inp = $(".cadd", sec), v = inp.value.trim();
  if (!v) { inp.classList.remove("nudge"); void inp.offsetWidth; inp.classList.add("nudge"); inp.focus(); return; }
  V.addReminders([{ title: v, date: sel, time: $(".ctime", sec).value || "", prio: "media", cat: "Personal" }]);
  render();
  var n = $(".cadd", sec); if (n) n.focus();
}
sec.addEventListener("click", function (e) {
  var cell = e.target.closest(".cl-day");
  if (cell) {
    sel = cell.dataset.d; var d = dt(sel);
    if (d.getMonth() !== cur.m || d.getFullYear() !== cur.y) cur = { y: d.getFullYear(), m: d.getMonth() };
    render(); return;
  }
  var b = e.target.closest("[data-c]"); if (!b) return;
  var c = b.dataset.c;
  if (c === "prev" || c === "next") { cur.m += c === "next" ? 1 : -1; if (cur.m < 0) { cur.m = 11; cur.y--; } if (cur.m > 11) { cur.m = 0; cur.y++; } render(); }
  else if (c === "today") { var n = new Date(); cur = { y: n.getFullYear(), m: n.getMonth() }; sel = iso(n); render(); }
  else if (c === "ics") window.VCAL.exportAll();
  else if (c === "add") addTask();
  else if (c === "tog") { var li = b.closest(".ti"); if (li) { V.toggle(li.dataset.id); render(); } }
});
sec.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.matches(".cadd,.ctime")) { e.preventDefault(); addTask(); } });
document.addEventListener("vistazo:items", sched);
T.on("trips", sched);

T.registerView("cal", { h1: "Calendario", title: "Calendario · Vistazo", stage: "rec", hash: "calendario", onShow: render }, "Calendario");
})();
