var VERSION = "vistazo-v7";
var SHELL = ["./", "./index.html", "./manifest.json", "./viajes.css", "./viajes.js", "./destinos.js", "./calendario.js", "./proyectos.js", "./viajes-mapa.jpeg", "./proyectos-garaje.jpg", "./proyectos-garaje-fondo.jpg"];
var STATIC_HOSTS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(VERSION)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

function store(req, res) {
  if (res && (res.ok || res.type === "opaque")) {
    var copy = res.clone();
    caches.open(VERSION).then(function (c) { c.put(req, copy); });
  }
  return res;
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co") || url.hostname.endsWith("supabase.in")) return;

  if (url.origin === self.location.origin) {
    // Network-first: HTML, manifest y demás archivos propios
    e.respondWith(
      fetch(req, { cache: "no-cache" })
        .then(function (res) { return store(req, res); })
        .catch(function () {
          return caches.match(req, { ignoreSearch: true }).then(function (m) {
            return m || (req.mode === "navigate" ? caches.match("./index.html") : Response.error());
          });
        })
    );
    return;
  }

  if (STATIC_HOSTS.indexOf(url.hostname) !== -1) {
    // Caché primero para librerías y tipografías
    e.respondWith(
      caches.match(req).then(function (m) {
        return m || fetch(req).then(function (res) { return store(req, res); });
      })
    );
  }
});
