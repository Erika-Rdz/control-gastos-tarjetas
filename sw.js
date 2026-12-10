// App instalable de Control de Gastos.
// No guarda copias de la página: siempre carga la versión más reciente desde internet.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
// Con este "fetch" Chrome reconoce la app como instalable en más versiones (sin guardar copias)
self.addEventListener("fetch", () => {});
