// Configuración pública de Supabase para comprobantes PDF.
// Estas claves son Publishable keys (sb_publishable_...), NO Secret keys.
//
// "url" / "publishableKey": proyecto donde se GUARDAN los comprobantes nuevos.
// "anterior": proyecto viejo (el de la cuenta Denisrdz83, en pausa desde 12/29/2026).
//   Los comprobantes que ya estaban ahí se siguen buscando en ese proyecto: se abren
//   en cuanto ese proyecto se reactive. Si nunca se reactiva, se puede quitar.
window.SUPABASE_CONFIG = {
  // Proyecto nuevo (12/29/2026), en la cuenta de Supabase de accountspayable · organización PENINSULA STEEL
  url: "https://uupaedqknhwehthsyqah.supabase.co",
  publishableKey: "sb_publishable_4AzgLU3lTcw8V3vYmEBepg_vpYISEB0",
  anterior: { url: "https://leavdaquuxcuybawsotl.supabase.co", publishableKey: "sb_publishable_II80nE923gl6S9_4p6bkcQ_54uHH0-6" }
};

// Si un comprobante no está en el proyecto nuevo, se busca en el anterior (mismas rutas).
(function () {
  const cfg = window.SUPABASE_CONFIG, ant = cfg && cfg.anterior;
  if (!ant || !ant.url || typeof window.fetch !== "function") return;
  const fetchOriginal = window.fetch.bind(window);
  const nuevo = cfg.url.replace(/\/$/, "") + "/storage/v1/object/";
  const esLectura = u => u.startsWith(nuevo + "sign/") || u.startsWith(nuevo + "authenticated/");
  window.fetch = async function (recurso, opciones) {
    const url = typeof recurso === "string" ? recurso : (recurso && recurso.url) || "";
    const r = await fetchOriginal(recurso, opciones);
    if (!url || !esLectura(url) || r.ok || ![400, 404].includes(r.status)) return r;
    // Reintento en el proyecto anterior con su propia clave
    const otra = ant.url.replace(/\/$/, "") + url.slice(cfg.url.replace(/\/$/, "").length);
    const op = Object.assign({}, opciones || {});
    if (op.headers) {
      const h = new Headers(op.headers);
      if (h.has("apikey")) h.set("apikey", ant.publishableKey);
      op.headers = h;
    }
    try { const r2 = await fetchOriginal(otra, op); return r2.ok ? r2 : r; } catch (e) { return r; }
  };
})();
