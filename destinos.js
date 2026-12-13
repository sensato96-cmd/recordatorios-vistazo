/* Vistazo · Destinos: chinchetas reales en el mapa, tiempo y cambio de moneda por viaje.
   APIs públicas sin clave: Open-Meteo (geocodificación, previsión, histórico) y open.er-api.com / Frankfurter (divisas).
   Solo se envía a esos servicios el nombre del destino o las coordenadas; nada más. */
(function () {
"use strict";
var T = window.VIAJES;
if (!T) return;

var CK = "vistazo.dest.v1";
var $ = function (s, r) { return (r || document).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
var pad = function (n) { return ("0" + n).slice(-2); };
var iso = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
var dt = function (s) { var p = s.split("-"); return new Date(+p[0], p[1] - 1, +p[2]); };
var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
function today() { return iso(new Date()); }
function daysFrom(s) { return Math.round((dt(s) - dt(today())) / 864e5); }
function addDays(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return iso(d); }
function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }

/* ===== Caché local ===== */
function loadC() { try { var r = JSON.parse(localStorage.getItem(CK)); if (r && r.geo) return r; } catch (e) {} return { geo: {}, wx: {}, fx: null }; }
var C = loadC();
function saveC() {
  try {
    var ks = Object.keys(C.wx); if (ks.length > 40) ks.sort(function (a, b) { return C.wx[a].t - C.wx[b].t; }).slice(0, ks.length - 40).forEach(function (k) { delete C.wx[k]; });
    localStorage.setItem(CK, JSON.stringify(C));
  } catch (e) {}
}
function getJSON(url, ms) {
  var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 9000);
  return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) { clearTimeout(to); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }, function (e) { clearTimeout(to); throw e; });
}

/* ===== Lista de destinos con coordenadas (nombres|lat|lon|país) ===== */
var PLACES = [
  "madrid|40.42|-3.70|ES", "barcelona|41.39|2.17|ES", "sevilla|37.39|-5.99|ES", "valencia|39.47|-0.38|ES", "malaga|36.72|-4.42|ES", "granada|37.18|-3.60|ES", "bilbao|43.26|-2.93|ES",
  "san sebastian,donostia|43.32|-1.98|ES", "palma,mallorca,palma de mallorca|39.57|2.65|ES", "ibiza|38.91|1.43|ES", "tenerife|28.29|-16.63|ES", "gran canaria,las palmas|28.12|-15.43|ES",
  "santiago de compostela|42.88|-8.54|ES", "cordoba|37.89|-4.78|ES", "toledo|39.86|-4.02|ES", "zaragoza|41.65|-0.88|ES", "cadiz|36.53|-6.29|ES", "espana,spain|40.2|-3.7|ES",
  "lisboa,lisbon|38.72|-9.14|PT", "oporto,porto|41.15|-8.61|PT", "portugal|39.5|-8.0|PT",
  "paris|48.86|2.35|FR", "niza,nice|43.70|7.27|FR", "lyon|45.76|4.84|FR", "marsella|43.30|5.37|FR", "francia,france|46.6|2.4|FR",
  "roma,rome|41.90|12.50|IT", "venecia,venice|45.44|12.32|IT", "florencia,florence|43.77|11.26|IT", "milan|45.46|9.19|IT", "napoles|40.85|14.27|IT", "sicilia|37.6|14.0|IT", "cerdena,sardinia|40.1|9.0|IT", "italia,italy|42.8|12.5|IT",
  "londres,london|51.51|-0.13|GB", "edimburgo,edinburgh|55.95|-3.19|GB", "escocia|56.8|-4.2|GB", "reino unido,uk,inglaterra,gran bretana,united kingdom|52.5|-1.5|GB", "dublin|53.35|-6.26|IE", "irlanda,ireland|53.2|-8.0|IE",
  "berlin|52.52|13.40|DE", "munich,munchen|48.14|11.58|DE", "hamburgo|53.55|9.99|DE", "francfort,frankfurt|50.11|8.68|DE", "alemania,germany|51.0|10.4|DE",
  "amsterdam|52.37|4.90|NL", "paises bajos,holanda,netherlands|52.2|5.3|NL", "bruselas,brussels|50.85|4.35|BE", "brujas,bruges|51.21|3.22|BE", "belgica|50.6|4.7|BE",
  "zurich|47.38|8.54|CH", "ginebra,geneva|46.20|6.14|CH", "suiza,switzerland|46.8|8.2|CH", "viena,vienna|48.21|16.37|AT", "salzburgo|47.80|13.04|AT", "austria|47.5|14.5|AT",
  "praga,prague|50.08|14.44|CZ", "chequia,republica checa|49.8|15.5|CZ", "budapest|47.50|19.04|HU", "hungria|47.2|19.5|HU", "varsovia,warsaw|52.23|21.01|PL", "cracovia,krakow|50.06|19.94|PL", "polonia|52.0|19.4|PL",
  "atenas,athens|37.98|23.73|GR", "santorini|36.39|25.46|GR", "creta,crete|35.24|24.81|GR", "grecia,greece|39.0|22.0|GR", "estambul,istanbul|41.01|28.98|TR", "capadocia|38.64|34.83|TR", "turquia,turkey|39.0|35.0|TR",
  "copenhague,copenhagen|55.68|12.57|DK", "dinamarca|56.0|9.5|DK", "estocolmo,stockholm|59.33|18.07|SE", "suecia|62.0|15.0|SE", "oslo|59.91|10.75|NO", "noruega|61.0|8.5|NO", "helsinki|60.17|24.94|FI", "laponia|67.9|26.5|FI", "finlandia|64.0|26.0|FI",
  "reikiavik,reykjavik|64.15|-21.94|IS", "islandia,iceland|64.9|-18.6|IS", "dubrovnik|42.65|18.09|HR", "split|43.51|16.44|HR", "croacia|45.1|15.2|HR", "malta,la valeta|35.9|14.4|MT", "chipre,cyprus|35.1|33.4|CY",
  "moscu,moscow|55.75|37.62|RU", "san petersburgo|59.93|30.34|RU", "rusia,russia|60.0|60.0|RU",
  "marrakech|31.63|-8.0|MA", "casablanca|33.57|-7.59|MA", "fez,fes|34.03|-5.0|MA", "tanger|35.76|-5.83|MA", "marruecos,morocco|31.8|-7.1|MA",
  "el cairo,cairo|30.04|31.24|EG", "luxor|25.69|32.64|EG", "egipto,egypt|26.8|30.8|EG", "tunez,tunis|36.8|10.18|TN",
  "ciudad del cabo,cape town|-33.92|18.42|ZA", "sudafrica|-29.0|24.0|ZA", "nairobi|-1.29|36.82|KE", "kenia,kenya|0.0|38.0|KE", "zanzibar|-6.16|39.2|TZ", "tanzania|-6.4|34.9|TZ",
  "dubai|25.20|55.27|AE", "abu dabi|24.45|54.38|AE", "emiratos arabes,emiratos|24.0|54.0|AE", "petra|30.33|35.44|JO", "amman|31.95|35.93|JO", "jordania,jordan|31.0|36.5|JO",
  "tel aviv|32.08|34.78|IL", "jerusalen|31.77|35.21|IL", "israel|31.5|34.9|IL", "doha,catar,qatar|25.29|51.53|QA",
  "delhi,nueva delhi|28.61|77.21|IN", "bombay,mumbai|19.08|72.88|IN", "jaipur|26.91|75.79|IN", "goa|15.3|74.0|IN", "india|22.0|79.0|IN", "katmandu,kathmandu|27.72|85.32|NP", "nepal|28.4|84.1|NP",
  "bangkok|13.76|100.50|TH", "phuket|7.88|98.39|TH", "chiang mai|18.79|98.98|TH", "tailandia,thailand|15.0|101.0|TH", "hanoi|21.03|105.85|VN", "ho chi minh,saigon|10.82|106.63|VN", "vietnam|16.0|107.8|VN",
  "siem reap|13.36|103.86|KH", "camboya,cambodia|12.5|105.0|KH", "bali|-8.34|115.09|ID", "yakarta,jakarta|-6.2|106.85|ID", "indonesia|-2.5|118.0|ID", "kuala lumpur|3.14|101.69|MY", "malasia,malaysia|4.2|102.0|MY",
  "singapur,singapore|1.35|103.82|SG", "manila|14.6|120.98|PH", "filipinas,philippines|12.9|121.8|PH",
  "pekin,beijing|39.90|116.40|CN", "shanghai|31.23|121.47|CN", "china|35.0|103.0|CN", "hong kong|22.32|114.17|HK",
  "tokio,tokyo|35.68|139.69|JP", "kioto,kyoto|35.01|135.77|JP", "osaka|34.69|135.50|JP", "hokkaido|43.2|142.9|JP", "okinawa|26.2|127.7|JP", "japon,japan|36.2|138.25|JP",
  "corea del sur,corea,seul,seoul|37.57|126.98|KR", "taiwan,taipei|25.03|121.57|TW",
  "sidney,sydney|-33.87|151.21|AU", "melbourne|-37.81|144.96|AU", "australia|-25.0|134.0|AU", "auckland|-36.85|174.76|NZ", "nueva zelanda,new zealand|-41.0|172.0|NZ",
  "nueva york,new york|40.71|-74.0|US", "los angeles|34.05|-118.24|US", "san francisco|37.77|-122.42|US", "las vegas|36.17|-115.14|US", "miami|25.76|-80.19|US", "chicago|41.88|-87.63|US", "washington|38.91|-77.04|US",
  "orlando|28.54|-81.38|US", "hawai,hawaii|20.8|-156.3|US", "nueva orleans,new orleans|29.95|-90.07|US", "boston|42.36|-71.06|US", "seattle|47.61|-122.33|US", "san diego|32.72|-117.16|US", "estados unidos,eeuu,ee uu,usa,united states|39.8|-98.6|US",
  "toronto|43.65|-79.38|CA", "vancouver|49.28|-123.12|CA", "montreal|45.50|-73.57|CA", "canada|56.0|-96.0|CA",
  "ciudad de mexico,cdmx|19.43|-99.13|MX", "cancun|21.16|-86.85|MX", "tulum|20.21|-87.46|MX", "mexico|23.6|-102.5|MX",
  "la habana,havana|23.11|-82.37|CU", "cuba|21.5|-79.0|CU", "punta cana|18.58|-68.40|DO", "republica dominicana|18.7|-70.2|DO", "costa rica|9.9|-84.1|CR", "panama|8.5|-80.0|PA",
  "bogota|4.71|-74.07|CO", "cartagena de indias,cartagena|10.39|-75.48|CO", "medellin|6.25|-75.56|CO", "colombia|4.6|-74.1|CO",
  "lima|-12.05|-77.04|PE", "cusco,cuzco|-13.53|-71.97|PE", "machu picchu|-13.16|-72.55|PE", "peru|-9.2|-75.0|PE", "galapagos|-0.95|-90.97|EC", "ecuador|-1.8|-78.2|EC", "bolivia|-16.5|-64.5|BO",
  "santiago de chile|-33.45|-70.67|CL", "chile|-35.7|-71.5|CL", "patagonia|-49.0|-72.0|AR", "buenos aires|-34.60|-58.38|AR", "argentina|-34.0|-64.0|AR", "montevideo|-34.9|-56.16|UY", "uruguay|-32.5|-55.8|UY",
  "rio de janeiro,rio|-22.91|-43.17|BR", "sao paulo|-23.55|-46.63|BR", "salvador de bahia|-12.97|-38.5|BR", "brasil,brazil|-10.0|-52.0|BR"
];
var IDX = {}, NAMES = [];
PLACES.forEach(function (l) {
  var p = l.split("|"), o = { lat: +p[1], lon: +p[2], cc: p[3] };
  p[0].split(",").forEach(function (n) { n = norm(n); IDX[n] = o; NAMES.push(n); });
});
NAMES.sort(function (a, b) { return b.length - a.length; });
function builtin(k) {
  if (IDX[k]) return IDX[k];
  var h = " " + k + " ";
  for (var i = 0; i < NAMES.length; i++) if (h.indexOf(" " + NAMES[i] + " ") >= 0) return IDX[NAMES[i]];
  return null;
}

/* País → moneda */
var CUR = {};
"EUR:ES FR DE IT PT NL BE AT IE FI GR HR SK SI LU MT CY EE LV LT BG|GBP:GB|CHF:CH|USD:US PA EC|CAD:CA|MXN:MX|JPY:JP|CNY:CN|HKD:HK|TWD:TW|KRW:KR|INR:IN|NPR:NP|THB:TH|VND:VN|KHR:KH|IDR:ID|MYR:MY|SGD:SG|PHP:PH|AUD:AU|NZD:NZ|BRL:BR|ARS:AR|CLP:CL|COP:CO|PEN:PE|UYU:UY|BOB:BO|CUP:CU|DOP:DO|CRC:CR|MAD:MA|EGP:EG|TND:TN|ZAR:ZA|KES:KE|TZS:TZ|AED:AE|JOD:JO|ILS:IL|QAR:QA|TRY:TR|CZK:CZ|PLN:PL|HUF:HU|RON:RO|SEK:SE|NOK:NO|DKK:DK|ISK:IS|RUB:RU|SAR:SA".split("|").forEach(function (g) {
  var p = g.split(":"); p[1].split(" ").forEach(function (cc) { CUR[cc] = p[0]; });
});

/* ===== Geolocalización ===== */
var gp = {};
function geo(dest) {
  var full = norm(dest), b = builtin(full) || builtin(norm(String(dest).split(",")[0]));
  if (b) return Promise.resolve(b);
  if (!full) return Promise.resolve(null);
  var c = C.geo[full];
  if (c && Date.now() - c.t < (c.miss ? 7 : 90) * 864e5) return Promise.resolve(c.miss ? null : c);
  if (gp[full]) return gp[full];
  var q = String(dest).split(",")[0].trim().slice(0, 100);
  gp[full] = getJSON("https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent(q) + "&count=1&language=es&format=json").then(function (j) {
    var r = j && j.results && j.results[0], e = r ? { lat: r.latitude, lon: r.longitude, cc: r.country_code || "", t: Date.now() } : { miss: 1, t: Date.now() };
    C.geo[full] = e; saveC(); return r ? e : null;
  }).catch(function () { return null; }).then(function (v) { delete gp[full]; return v; });
  return gp[full];
}

/* ===== Chinchetas reales en el mapa ===== */
function proj(lat, lon) {
  var x = 0.49748 + 0.00247121 * lon, y = 0.47721 - 0.00533664 * lat + 0.00000284309 * lat * lat;
  return { x: Math.max(0.02, Math.min(0.98, x)) * 100, y: Math.max(0.03, Math.min(0.97, y)) * 100 };
}
var pinT, pinSeq = 0;
function schedulePins() { clearTimeout(pinT); pinT = setTimeout(updatePins, 250); }
async function updatePins() {
  var mapw = $(".mapw"); if (!mapw) return;
  var seq = ++pinSeq, list = T.list().filter(function (t) { return t.dest; });
  var pts = await Promise.all(list.map(function (t) { return geo(t.dest).then(function (g) { return g ? { t: t, p: proj(g.lat, g.lon) } : null; }); }));
  if (seq !== pinSeq) return;
  pts = pts.filter(Boolean);
  var layer = $(".reallayer", mapw);
  if (!layer) { layer = document.createElement("div"); layer.className = "reallayer"; mapw.appendChild(layer); }
  mapw.classList.toggle("has-real", pts.length > 0);
  var upcoming = pts.filter(function (o) { return o.t.status !== "hecho" && o.t.start && daysFrom(o.t.end || o.t.start) >= 0; }).sort(function (a, b) { return a.t.start.localeCompare(b.t.start); });
  var nextId = upcoming[0] && upcoming[0].t.id;
  var pins = pts.map(function (o, i) {
    var c = o.t.start ? T.countdown(o.t) : null, extra = c && c.u !== "sin fecha" && o.t.status !== "hecho" ? " · " + (c.n === "¡Ya!" ? "ahora" : c.n + (c.u === "meses" ? " m" : " d")) : "";
    return '<i class="pin real' + (o.t.id === nextId ? " next" : "") + '" data-s="' + o.t.status + '" style="left:' + o.p.x.toFixed(2) + "%;top:" + o.p.y.toFixed(2) + "%;--d:" + (i * 0.6).toFixed(1) + 's"><b></b><span class="mono">' + esc(o.t.dest.split(",")[0].toUpperCase().slice(0, 22) + extra) + "</span></i>";
  }).join("");
  var route = upcoming, d = "";
  route.forEach(function (o, i) {
    var x = o.p.x * 10, y = o.p.y * 5;
    if (!i) { d += "M" + x.toFixed(1) + " " + y.toFixed(1); return; }
    var pr = route[i - 1].p, px = pr.x * 10, py = pr.y * 5, mx = (px + x) / 2, my = (py + y) / 2 - Math.min(Math.hypot(x - px, y - py) * 0.28, 90);
    d += "Q" + mx.toFixed(1) + " " + my.toFixed(1) + " " + x.toFixed(1) + " " + y.toFixed(1);
  });
  var svg = '<svg class="arc" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">' + (route.length > 1 ? '<path id="fpr" d="' + d + '"/>' + (reduce.matches ? "" : '<path class="jet" d="M-9 -4L9 0-9 4-5 0z"><animateMotion dur="' + Math.max(12, route.length * 8) + 's" repeatCount="indefinite" rotate="auto"><mpath href="#fpr"/></animateMotion></path>') : "") + "</svg>";
  layer.innerHTML = svg + pins;
}

/* ===== Tiempo ===== */
var WMO = [[0, "☀️", "despejado"], [1, "🌤️", "poco nuboso"], [2, "⛅", "parcialmente nuboso"], [3, "☁️", "nublado"], [45, "🌫️", "niebla"], [51, "🌦️", "llovizna"], [61, "🌧️", "lluvia"], [71, "🌨️", "nieve"], [80, "🌧️", "chubascos"], [85, "🌨️", "chubascos de nieve"], [95, "⛈️", "tormenta"]];
function wmo(c) { var r = WMO[0]; WMO.forEach(function (w) { if (c >= w[0]) r = w; }); return r; }
var deg = function (n) { return Math.round(n) + "°"; };
var DOW = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
function forecast(g) {
  return getJSON("https://api.open-meteo.com/v1/forecast?latitude=" + g.lat + "&longitude=" + g.lon + "&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16").then(function (j) {
    var d = j.daily || {}, days = (d.time || []).map(function (x, i) { return { d: x, code: d.weather_code[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], pop: d.precipitation_probability_max ? d.precipitation_probability_max[i] : null }; });
    return { now: j.current ? { t: j.current.temperature_2m, code: j.current.weather_code } : null, days: days };
  });
}
function typical(t, g) {
  if (!t.start) return Promise.resolve(null);
  var s = addDays(t.start, 0), e = t.end || addDays(s, 6);
  if (daysFrom(e) - daysFrom(s) > 13) e = addDays(s, 13);
  var ys = dt(s), ye = dt(e); ys.setFullYear(ys.getFullYear() - 1); ye.setFullYear(ye.getFullYear() - 1);
  if (ys > new Date(Date.now() - 10 * 864e5)) { ys.setFullYear(ys.getFullYear() - 1); ye.setFullYear(ye.getFullYear() - 1); }
  return getJSON("https://archive-api.open-meteo.com/v1/archive?latitude=" + g.lat + "&longitude=" + g.lon + "&start_date=" + iso(ys) + "&end_date=" + iso(ye) + "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto").then(function (j) {
    var d = j.daily || {}, mx = (d.temperature_2m_max || []).filter(function (x) { return x != null; }), mn = (d.temperature_2m_min || []).filter(function (x) { return x != null; }), pr = d.precipitation_sum || [];
    if (!mx.length) return null;
    var av = function (a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; };
    return { max: av(mx), min: av(mn), rain: pr.filter(function (x) { return x >= 1; }).length, n: mx.length, year: ys.getFullYear() };
  }).catch(function () { return null; });
}
var wp = {};
function weather(t, g) {
  var key = norm(t.dest) + "|" + (t.start || "") + "|" + (t.end || ""), c = C.wx[key];
  if (c && Date.now() - c.t < 3 * 36e5) return Promise.resolve(c.v);
  if (wp[key]) return wp[key];
  var near = t.start && daysFrom(t.start) <= 15;
  wp[key] = Promise.all([forecast(g).catch(function () { return null; }), near ? Promise.resolve(null) : typical(t, g)]).then(function (r) {
    var v = { now: r[0] && r[0].now, days: r[0] ? r[0].days : [], typ: r[1] };
    if (!v.now && !v.days.length && !v.typ) return null;
    C.wx[key] = { t: Date.now(), v: v }; saveC(); return v;
  }).catch(function () { return null; }).then(function (v) { delete wp[key]; return v; });
  return wp[key];
}
function tripDays(t, w) {
  if (!w || !t.start) return [];
  var s = t.start, e = t.end || t.start;
  return w.days.filter(function (d) { return d.d >= s && d.d <= e; });
}

/* ===== Divisas ===== */
var fxp = null;
function rates() {
  if (C.fx && Date.now() - C.fx.t < 6 * 36e5) return Promise.resolve(C.fx.r);
  if (fxp) return fxp;
  fxp = getJSON("https://open.er-api.com/v6/latest/EUR").then(function (j) { if (!j || !j.rates) throw new Error("fx"); return j.rates; })
    .catch(function () { return getJSON("https://api.frankfurter.dev/v1/latest?base=EUR").then(function (j) { return j.rates; }); })
    .then(function (r) { if (r) { C.fx = { t: Date.now(), r: r }; saveC(); } return r || (C.fx && C.fx.r) || null; })
    .catch(function () { return (C.fx && C.fx.r) || null; })
    .then(function (v) { fxp = null; return v; });
  return fxp;
}
var nfN = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 });
function cname(code) { try { return new Intl.DisplayNames(["es"], { type: "currency" }).of(code); } catch (e) { return code; } }
function rateTxt(r) { return new Intl.NumberFormat("es-ES", { maximumFractionDigits: r >= 100 ? 1 : r >= 1 ? 2 : 4 }).format(r); }

/* ===== Relleno de tarjetas ===== */
var hy = 0, hT;
function scheduleHydrate() { clearTimeout(hT); hT = setTimeout(hydrate, 60); }
function hydrate() {
  $$(".tcard").forEach(function (card) {
    var t = T.get(card.dataset.id); if (!t) return;
    geo(t.dest).then(function (g) {
      if (!g) return;
      return Promise.all([weather(t, g), rates()]).then(function (r) { fill(t.id, g, r[0], r[1]); });
    });
  });
}
function fill(id, g, w, rt) {
  var t = T.get(id), card = $('.tcard[data-id="' + id + '"]'); if (!t || !card) return;
  var code = CUR[g.cc] || "", rate = rt && code && code !== "EUR" ? rt[code] : null, parts = [];
  var td = tripDays(t, w), first = td[0];
  if (w && w.now) parts.push("<span>" + wmo(w.now.code)[1] + " <b>" + deg(w.now.t) + "</b> ahora</span>");
  if (first) parts.push("<span>Previsión viaje <b>" + deg(first.max) + "/" + deg(first.min) + "</b></span>");
  else if (w && w.typ) parts.push('<span title="Media de ' + w.typ.year + ' en esas fechas">Típico <b>' + deg(w.typ.max) + "/" + deg(w.typ.min) + "</b></span>");
  if (code === "EUR") parts.push("<span>Moneda: <b>euro</b></span>");
  else if (rate) parts.push('<span title="' + esc(cname(code)) + '">1 € = <b>' + rateTxt(rate) + " " + code + "</b></span>");
  var info = $(".tc-info", card); if (info) info.innerHTML = parts.join("");
  var box = $(".tinfo", card); if (!box) return;
  var h = "";
  if (w) {
    var body = "";
    if (td.length) body = '<div class="wxrow">' + td.slice(0, 10).map(function (d) { var o = wmo(d.code), dd = dt(d.d); return '<div class="wxd" title="' + esc(o[2]) + '">' + DOW[dd.getDay()] + " " + dd.getDate() + "<i>" + o[1] + "</i><b>" + deg(d.max) + "/" + deg(d.min) + "</b></div>"; }).join("") + "</div>";
    else if (w.days.length) body = '<div class="wxrow">' + w.days.slice(0, 7).map(function (d) { var o = wmo(d.code), dd = dt(d.d); return '<div class="wxd" title="' + esc(o[2]) + '">' + DOW[dd.getDay()] + " " + dd.getDate() + "<i>" + o[1] + "</i><b>" + deg(d.max) + "/" + deg(d.min) + "</b></div>"; }).join("") + "</div>";
    var note = "";
    if (w.typ) note = "<p>En esas fechas del " + w.typ.year + ": máx. media " + deg(w.typ.max) + ", mín. " + deg(w.typ.min) + " y " + w.typ.rain + (w.typ.rain === 1 ? " día" : " días") + " de lluvia.</p>";
    else if (td.length) note = "<p>Previsión para tus fechas" + (td[0].pop != null ? ". Probabilidad de lluvia el primer día: " + td[0].pop + " %." : ".") + "</p>";
    else if (w.days.length && t.start) note = "<p>Aún faltan demasiados días para tener previsión de tus fechas; esto es la próxima semana en el destino.</p>";
    if (body || note) h += '<div class="tbox"><h4>Clima en ' + esc(t.dest.split(",")[0]) + "</h4>" + body + note + "</div>";
  }
  if (code === "EUR") h += '<div class="tbox"><h4>Moneda</h4><p>El destino usa el <b>euro</b>: no hace falta cambiar dinero.</p></div>';
  else if (rate) {
    var bud = t.budget ? "<p>Tu presupuesto de " + nfN.format(t.budget) + " € ≈ <b>" + nfN.format(t.budget * rate) + " " + code + "</b>.</p>" : "";
    h += '<div class="tbox" data-fx="' + code + '" data-rate="' + rate + '"><h4>Cambio · ' + esc(cname(code)) + "</h4><p>1 € = <b>" + rateTxt(rate) + " " + code + "</b> · 100 " + code + " = " + nfN.format(100 / rate) + ' €</p><div class="fxrow"><label>€<input class="field mono" type="text" inputmode="decimal" autocomplete="off" data-fxin="eur" placeholder="0"></label><span>=</span><label>' + code + '<input class="field mono" type="text" inputmode="decimal" autocomplete="off" data-fxin="loc" placeholder="0"></label></div>' + bud + "</div>";
  }
  var prev = box.getAttribute("data-h");
  if (prev !== h) { box.setAttribute("data-h", h); box.innerHTML = h; }
}
document.addEventListener("input", function (e) {
  var k = e.target.dataset && e.target.dataset.fxin; if (!k) return;
  var box = e.target.closest("[data-rate]"), rate = +box.dataset.rate;
  var raw = String(e.target.value).trim(), v = parseFloat(raw.indexOf(",") >= 0 ? raw.replace(/\./g, "").replace(",", ".") : raw); var other = $('[data-fxin="' + (k === "eur" ? "loc" : "eur") + '"]', box);
  if (!isFinite(v)) { other.value = ""; return; }
  other.value = nfN.format(k === "eur" ? v * rate : v / rate);
});

T.on("trips", schedulePins);
T.on("dom", scheduleHydrate);
schedulePins(); scheduleHydrate();
})();
