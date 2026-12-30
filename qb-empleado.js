// Vista del EMPLEADO al estilo QuickBooks (Parte 1: apariencia y menú).
//  • Menú lateral oscuro con botón verde "+ Nuevo" (en el celular: menú abajo y botón + flotante).
//  • Inicio con tarjetas: Por hacer, Gastado este mes, Mi tarjeta, Mis reembolsos y Últimos cargos.
//  • Estados como etiquetas de color en "Mis gastos".
// No cambia cómo funcionan las cosas ni los datos; el administrador ve todo igual que antes.
(function () {
  const sesion = () => { try { return JSON.parse(sessionStorage.getItem("controlGastosSession") || "null"); } catch (e) { return null; } };
  const esEmp = () => sesion()?.role === "Empleado";
  const en = () => (window.idiomaActual ? window.idiomaActual() : "es") === "en";
  const L = (es, ing) => en() ? ing : es;
  const dinero = n => (typeof money === "function" ? money(n) : "$" + Number(n || 0).toFixed(2));
  const h = v => (typeof esc === "function" ? esc(v) : String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));
  const estadoDe = x => (typeof expenseStatus === "function" ? expenseStatus(x) : (x.status || ""));
  const sinComp = x => !x.receipt && !x.receiptPath && !x.receiptName && !x.receiptNA;
  // Fecha del gasto (acepta 2026-12-05, 12/05/2026 o 12/05/26)
  function fecha(v) {
    const s = String(v || "").trim(); let m;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return new Date(+m[1], +m[2] - 1, +m[3]);
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/))) return new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[1] - 1, +m[2]);
    const d = new Date(s); return isNaN(d) ? null : d;
  }
  const mmdd = d => d ? d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit" }) : "";

  function pill(estado) {
    const e = String(estado || "");
    const cls = /complet/i.test(e) ? "ok" : /rechaz|error/i.test(e) ? "mal" : /pend|falta|clasific/i.test(e) ? "pend" : "gris";
    const txt = /complet/i.test(e) ? "✓ " + L("Completo", "Complete") : /clasific/i.test(e) ? "⏳ " + L("Falta clasificar", "Needs details") : e;
    return '<span class="qb-pill ' + cls + '">' + h(txt) + "</span>";
  }

  // ---------- Menú: botón "+ Nuevo" ----------
  function irA(id, navId) {
    const b = navId ? document.getElementById(navId) : [...document.querySelectorAll("nav button")].find(x => (x.textContent || "").match(id === "gastos" ? /gastos|expenses/i : /inicio|home/i));
    if (b && b.onclick) b.onclick(); else if (window.showEmployeePage) window.showEmployeePage(id, b);
  }
  const acciones = {
    comprobante() {
      irA("gastos");
      const fila = [...document.querySelectorAll("#expenses tr")].find(tr => tr.querySelector('input[type="file"]') && /pendiente|pending|sin comprobante|upload/i.test(tr.textContent));
      const inp = (fila || document).querySelector('#expenses input[type="file"]');
      if (inp) { inp.closest("tr")?.scrollIntoView({ block: "center" }); inp.click(); }
      else alert(L("No tienes cargos que necesiten comprobante.", "You have no charges that need a receipt."));
    },
    reembolso() {
      const b = document.getElementById("navReembolsos");
      if (!b || b.style.display === "none") return alert(L("Tu usuario no tiene reembolsos activados. Pídelo a Cuentas por Pagar.", "Reimbursements are not enabled for your user. Ask Accounts Payable."));
      b.click(); setTimeout(() => window.reembolsoNuevo && window.reembolsoNuevo(), 300);
    },
    nota() {
      irA("gastos");
      const inp = [...document.querySelectorAll("#expenses .concept-input")].find(i => !i.value) || document.querySelector("#expenses .concept-input");
      if (inp) { inp.scrollIntoView({ block: "center" }); inp.focus(); }
    }
  };
  function instalarNuevo() {
    const nav = document.querySelector("nav"); if (!nav) return;
    let caja = document.getElementById("qbNuevo");
    if (!caja) {
      caja = document.createElement("div"); caja.id = "qbNuevo"; caja.className = "qb-nuevo";
      nav.prepend(caja);
      caja.addEventListener("click", e => {
        const a = e.target.closest("[data-qb]");
        if (e.target.closest(".qb-nuevo-btn")) { caja.classList.toggle("abierto"); return; }
        if (a) { caja.classList.remove("abierto"); acciones[a.dataset.qb](); }
      });
      document.addEventListener("click", e => { if (!e.target.closest("#qbNuevo")) caja.classList.remove("abierto"); });
    }
    const conReemb = !!sesion()?.canReimburse;
    caja.innerHTML = '<button type="button" class="qb-nuevo-btn" aria-haspopup="true">+<span class="txt"> ' + L("Nuevo", "New") + '</span></button>'
      + '<div class="qb-nuevo-menu" role="menu">'
      + '<button type="button" data-qb="comprobante" role="menuitem">📎 ' + L("Subir comprobante", "Upload receipt") + "</button>"
      + (conReemb ? '<button type="button" data-qb="reembolso" role="menuitem">💵 ' + L("Nuevo reembolso", "New reimbursement") + "</button>" : "")
      + '<button type="button" data-qb="nota" role="menuitem">📝 ' + L("Agregar nota a un cargo", "Add a note to a charge") + "</button></div>";
    caja.style.display = sesion()?.employee ? "" : "none";
  }

  // ---------- Inicio ----------
  let reemb = null, reembCuando = 0;
  async function cargarReembolsos() {
    if (!sesion()?.canReimburse || !window.misReembolsos) return null;
    if (reemb && Date.now() - reembCuando < 60000) return reemb;
    try { reemb = await window.misReembolsos(); reembCuando = Date.now(); } catch (e) { reemb = []; }
    return reemb;
  }
  function pintarInicio() {
    const sec = document.getElementById("employeeHome"); if (!sec) return;
    const ses = sesion() || {}, xs = ((typeof s !== "undefined" ? s : window.s) || {}).expenses || [];
    const hoy = new Date(), mes = hoy.getMonth(), anio = hoy.getFullYear();
    const pend = xs.filter(x => !/complet/i.test(estadoDe(x))), faltaComp = xs.filter(sinComp);
    const delMes = xs.filter(x => { const d = fecha(x.date); return d && d.getMonth() === mes && d.getFullYear() === anio; });
    const totalMes = delMes.reduce((a, x) => a + Number(x.amount || 0), 0);
    const delAnio = xs.filter(x => { const d = fecha(x.date); return d && d.getFullYear() === anio; }).reduce((a, x) => a + Number(x.amount || 0), 0);
    const porCuenta = {};
    delMes.forEach(x => { const k = x.account || L("Sin cuenta", "No account"); porCuenta[k] = (porCuenta[k] || 0) + Number(x.amount || 0); });
    const top = Object.entries(porCuenta).sort((a, b) => b[1] - a[1]).slice(0, 4), max = top.length ? top[0][1] : 1;
    const orden = xs.slice().sort((a, b) => (fecha(b.date) || 0) - (fecha(a.date) || 0));
    const ultimo = orden[0];
    const nombre = String(ses.name || "").split(/\s+/)[0];
    const fechaHoy = hoy.toLocaleDateString(en() ? "en-US" : "es-MX", { weekday: "long", month: "long", day: "numeric" });

    sec.classList.add("qb-home");
    sec.innerHTML =
      "<h2>" + (nombre ? L("Hola, ", "Hi, ") + h(nombre) : L("Inicio", "Home")) + '</h2><p class="qb-sub">' + h(fechaHoy) + "</p>"
      + '<div class="qb-cards">'
      // Por hacer
      + '<div class="qb-card ' + (pend.length ? "alerta" : "bien") + '"><h3>' + L("Por hacer", "To do") + "</h3>"
      + '<div class="qb-grande">' + pend.length + "</div>"
      + '<div class="qb-chico">' + (pend.length ? L("cargos sin terminar", "charges to finish") + (faltaComp.length ? " · " + faltaComp.length + " " + L("sin comprobante", "without receipt") : "") : L("¡Todo al día!", "All caught up!")) + "</div>"
      + (pend.length ? '<button type="button" class="qb-accion" data-ir="gastos">' + L("Completar ahora", "Finish now") + " →</button>" : "") + "</div>"
      // Gastado este mes
      + '<div class="qb-card"><h3>' + L("Gastado este mes", "Spent this month") + "</h3>"
      + '<div class="qb-grande">' + dinero(totalMes) + '</div><div class="qb-chico">' + delMes.length + " " + L("cargos", "charges") + "</div>"
      + '<div class="qb-barras">' + top.map(([k, v]) => '<div class="qb-barra"><span>' + h(k) + "</span><b>" + dinero(v) + '</b><div class="pista"><span style="width:' + Math.max(4, Math.round(v / max * 100)) + '%"></span></div></div>').join("") + "</div></div>"
      // Mi tarjeta
      + '<div class="qb-card"><h3>' + L("Mi tarjeta", "My card") + "</h3>"
      + '<div class="qb-grande">' + dinero(delAnio) + '</div><div class="qb-chico">' + L("en ", "in ") + anio + "</div>"
      + (ultimo ? '<div class="qb-chico">' + L("Último cargo: ", "Last charge: ") + "<b>" + h(mmdd(fecha(ultimo.date))) + "</b> · " + h(ultimo.supplier || ultimo.merchant || "") + " · " + dinero(ultimo.amount) + "</div>" : "")
      + '<button type="button" class="qb-accion" data-ir="gastos">' + L("Ver mis cargos", "See my charges") + " →</button></div>"
      // Mis reembolsos
      + (ses.canReimburse ? '<div class="qb-card" id="qbReemb"><h3>' + L("Mis reembolsos", "My reimbursements") + '</h3><div class="qb-chico">' + L("Cargando…", "Loading…") + "</div></div>" : "")
      + "</div>"
      // Últimos cargos
      + '<div class="qb-lista"><h3>' + L("Últimos cargos", "Recent charges") + "</h3>"
      + (orden.slice(0, 6).map(x => '<div class="qb-fila" data-ir="gastos"><span class="f">' + h(mmdd(fecha(x.date))) + "</span><span>" + h(x.supplier || x.merchant || "") + "<br><span class=\"f\">" + h(x.concept || x.account || "") + '</span></span><span class="m">' + dinero(x.amount) + "</span>" + pill(estadoDe(x)) + "</div>").join("")
        || '<div class="qb-fila"><span class="f">—</span><span>' + L("No tienes cargos todavía.", "You have no charges yet.") + "</span></div>")
      + "</div>";

    sec.querySelectorAll("[data-ir]").forEach(el => el.addEventListener("click", () => irA(el.dataset.ir)));
    if (ses.canReimburse) cargarReembolsos().then(lista => {
      const c = document.getElementById("qbReemb"); if (!c || !lista) return;
      const cuenta = re => lista.filter(r => re.test(String(r.status || ""))).length;
      const borr = cuenta(/borrador|draft/i), env = cuenta(/enviado|autorizar|aprob|sent/i), pag = cuenta(/pagad|paid/i);
      c.innerHTML = "<h3>" + L("Mis reembolsos", "My reimbursements") + '</h3><div class="qb-grande">' + lista.length + "</div>"
        + '<div class="qb-chico">📝 ' + borr + " " + L("en borrador", "draft") + " · 📤 " + env + " " + L("enviados", "sent") + " · ✓ " + pag + " " + L("pagados", "paid") + "</div>"
        + '<button type="button" class="qb-accion" data-qbn="1">+ ' + L("Nuevo reembolso", "New reimbursement") + "</button>";
      c.querySelector("[data-qbn]").addEventListener("click", acciones.reembolso);
    });
  }

  // ---------- Etiquetas de estado en "Mis gastos" ----------
  function etiquetas() {
    document.querySelectorAll("#expenses tr").forEach(tr => {
      const td = tr.lastElementChild;
      if (!td || td.dataset.qb || td.colSpan > 1 || td.querySelector("input,select,button")) return;
      const t = td.textContent.trim(); if (!t) return;
      td.dataset.qb = "1"; td.innerHTML = pill(t);
    });
  }

  // ---------- Aplicar ----------
  let pintando = false;
  function aplicar() {
    if (pintando) return; pintando = true;
    try {
      const on = esEmp();
      document.body.classList.toggle("qb-emp", on);
      if (!on) { const n = document.getElementById("qbNuevo"); if (n) n.remove(); return; }
      instalarNuevo();
      if (document.getElementById("employeeHome")?.classList.contains("active")) pintarInicio();
      etiquetas();
    } finally { pintando = false; }
  }
  const prevRender = window.render || (typeof render === "function" ? render : null);
  if (prevRender) window.render = render = function () { prevRender.apply(this, arguments); aplicar(); };
  const prevShow = window.showEmployeePage;
  if (prevShow) window.showEmployeePage = function (id, b) { prevShow(id, b); aplicar(); if (id === "employeeHome") pintarInicio(); };
  const prevRole = window.applyRoleUI;
  if (prevRole) window.applyRoleUI = function (ses) { prevRole(ses); aplicar(); };
  // Al cambiar la tabla de gastos (se vuelve a pintar seguido) se ponen las etiquetas
  const obs = new MutationObserver(() => { if (esEmp()) etiquetas(); });
  const vigilar = () => { const t = document.getElementById("expenses"); if (t) obs.observe(t, { childList: true }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { vigilar(); aplicar(); }); else { vigilar(); aplicar(); }
})();
