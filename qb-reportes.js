// Parte 4 (estilo QuickBooks): panel de reportes con tarjetas y gráficas sencillas.
//  • Administrador (página "Reportes"): gasto por cuenta, por centro, por empleado y por comercio,
//    y los últimos 6 meses. Usa los mismos filtros de mes y empleado que ya existen.
//  • Empleado (página "Mis reportes"): sus gastos por cuenta y por comercio, y sus últimos 6 meses.
//  • Clic en una barra = lista de los gastos de esa barra.
// Solo lee los datos; no cambia nada. Las gráficas se dibujan con HTML (sin servicios externos).
(function () {
  const sesion = () => { try { return JSON.parse(sessionStorage.getItem("controlGastosSession") || "null"); } catch (e) { return null; } };
  const en = () => (window.idiomaActual ? window.idiomaActual() : "es") === "en";
  const L = (es, ing) => en() ? ing : es;
  const dinero = n => (typeof money === "function" ? money(n) : "$" + Number(n || 0).toFixed(2));
  const h = v => (typeof esc === "function" ? esc(v) : String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));
  const estadoDe = x => (typeof expenseStatus === "function" ? expenseStatus(x) : (x.status || ""));
  const datos = () => (typeof s !== "undefined" ? s : window.s) || { expenses: [] };
  const MESES_ES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const MESES_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function periodo(x) {
    if (/^\d{4}-\d{2}$/.test(String(x.statementPeriod || ""))) return x.statementPeriod;
    const v = String(x.postingDate || x.date || ""), m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + "-" + m[1].padStart(2, "0");
    const d = new Date(v); return isNaN(d) ? "" : d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }
  function mmdd(x) {
    const v = String(x.date || x.postingDate || ""), m = v.match(/^(\d{1,2})\/(\d{1,2})/);
    if (m) return m[1].padStart(2, "0") + "/" + m[2].padStart(2, "0");
    const d = new Date(v); return isNaN(d) ? v : d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit" });
  }
  const sinComp = x => !x.receipt && !x.receiptPath && !x.receiptName && !x.receiptNA;

  // Cada página: dónde va el panel y qué filtros usa
  const PAGINAS = {
    reportes: { mes: "reportMonth", emp: "reportEmployee", admin: true },
    employeeReports: { mes: "employeeReportMonth", emp: null, admin: false }
  };
  const estado = {}; // por página: { modo: "mes"|"anio", sel: {tipo, clave} }

  function ultimoMes() {
    const ps = (datos().expenses || []).map(periodo).filter(Boolean).sort();
    if (ps.length) return ps[ps.length - 1];
    const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }
  // Pasa el filtro del panel a los filtros de abajo (Excel y ZIP) para que todo coincida
  function sincronizar(cfg, st) {
    const m = document.getElementById(cfg.mes);
    if (m && m.value !== st.mes) { m.value = st.mes; m.dispatchEvent(new Event("change", { bubbles: true })); }
    const e = cfg.emp && document.getElementById(cfg.emp);
    if (e && e.value !== st.emp) {
      if (st.emp && ![...e.options].some(o => o.value === st.emp)) { const o = document.createElement("option"); o.value = o.textContent = st.emp; e.appendChild(o); }
      e.value = st.emp; e.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  function filtrar(cfg, st) {
    const mes = st.mes, emp = st.emp;
    const todos = (datos().expenses || []).filter(x => !emp || x.employee === emp);
    const enPeriodo = todos.filter(x => {
      const p = periodo(x);
      if (!mes) return true;
      return st.modo === "anio" ? p.slice(0, 4) === mes.slice(0, 4) : p === mes;
    });
    return { mes, emp, todos, xs: enPeriodo };
  }

  // Agrupa; para centros respeta los gastos divididos
  function agrupar(xs, tipo) {
    const mapa = new Map();
    const sumar = (k, imp, x) => { const o = mapa.get(k) || { k, t: 0, n: 0, ids: [] }; o.t += imp; o.n++; o.ids.push(x); mapa.set(k, o); };
    xs.forEach(x => {
      const imp = Number(x.amount || 0);
      if (tipo === "centro" && Array.isArray(x.centerSplits) && x.centerSplits.length) x.centerSplits.forEach(p => sumar(p.center || L("Sin centro", "No center"), Number(p.amount || 0), x));
      else if (tipo === "centro") sumar(x.center || L("Sin centro", "No center"), imp, x);
      else if (tipo === "cuenta") sumar(x.account || L("Sin cuenta", "No account"), imp, x);
      else if (tipo === "empleado") sumar(x.employee || L("Sin empleado", "No employee"), imp, x);
      else sumar((x.supplier || x.merchant || L("Sin comercio", "No merchant")).trim(), imp, x);
    });
    return [...mapa.values()].sort((a, b) => b.t - a.t);
  }

  function grafica(pag, titulo, tipo, xs, max) {
    const g = agrupar(xs, tipo), top = g.slice(0, max || 8), resto = g.slice(max || 8);
    if (resto.length) top.push({ k: L("Otros (", "Others (") + resto.length + ")", t: resto.reduce((a, o) => a + o.t, 0), n: resto.reduce((a, o) => a + o.n, 0), otros: true });
    const mayor = Math.max(1, ...top.map(o => o.t)), total = g.reduce((a, o) => a + o.t, 0) || 1;
    const sel = estado[pag].sel;
    return '<div class="qbr-graf"><h3>' + h(titulo) + "</h3>"
      + (top.length ? top.map(o => {
        const activo = sel && sel.tipo === tipo && sel.clave === o.k;
        return '<div class="qbr-barra' + (activo ? " activo" : "") + (o.otros ? " otros" : "") + '"' + (o.otros ? "" : ' data-tipo="' + tipo + '" data-clave="' + h(o.k) + '"') + ' title="' + h(o.k) + '">'
          + '<span class="qbr-nom">' + h(o.k) + '</span><span class="qbr-pista"><span style="width:' + Math.max(2, o.t / mayor * 100).toFixed(1) + '%"></span></span>'
          + '<span class="qbr-imp">' + dinero(o.t) + '<small>' + Math.round(o.t / total * 100) + "%</small></span></div>";
      }).join("") : '<p class="qbr-vacio">' + L("Sin gastos en este periodo.", "No expenses in this period.") + "</p>")
      + "</div>";
  }

  function tendencia(f) {
    const base = f.mes || periodo({ date: new Date().toLocaleDateString("en-US") });
    let [a, m] = base.split("-").map(Number); const meses = [];
    for (let i = 5; i >= 0; i--) { let mm = m - i, aa = a; while (mm < 1) { mm += 12; aa--; } meses.push(aa + "-" + String(mm).padStart(2, "0")); }
    const tot = meses.map(p => f.todos.filter(x => periodo(x) === p).reduce((s2, x) => s2 + Number(x.amount || 0), 0));
    const mayor = Math.max(1, ...tot), nombres = en() ? MESES_EN : MESES_ES;
    return '<div class="qbr-graf qbr-tend"><h3>' + L("Últimos 6 meses", "Last 6 months") + '</h3><div class="qbr-cols">'
      + meses.map((p, i) => '<div class="qbr-col' + (p === f.mes ? " actual" : "") + '"><span class="qbr-colv">' + dinero(tot[i]).replace(/\.\d\d$/, "") + '</span><span class="qbr-colb" style="height:' + Math.max(2, tot[i] / mayor * 100).toFixed(1) + '%"></span><span class="qbr-coln">' + nombres[Number(p.slice(5)) - 1] + "</span></div>").join("")
      + "</div></div>";
  }

  function detalle(pag, f) {
    const sel = estado[pag].sel; if (!sel) return "";
    const g = agrupar(f.xs, sel.tipo).find(o => o.k === sel.clave); if (!g) return "";
    const filas = [...new Set(g.ids)];
    return '<div class="qbr-det"><div class="qbr-det-t"><b>' + h(sel.clave) + "</b> · " + filas.length + " " + L("gasto(s)", "expense(s)") + " · " + dinero(g.t)
      + ' <button type="button" class="qbr-cerrar" data-cerrar="1">✕ ' + L("Cerrar", "Close") + "</button></div>"
      + '<div class="qbr-tabla"><table><thead><tr><th>' + L("Fecha", "Date") + "</th>" + (PAGINAS[pag].admin ? "<th>" + L("Empleado", "Employee") + "</th>" : "") + "<th>" + L("Comercio", "Merchant") + "</th><th>" + L("Concepto", "Description") + "</th><th>" + L("Cuenta", "Account") + '</th><th class="d">' + L("Importe", "Amount") + "</th><th>" + L("Estado", "Status") + "</th></tr></thead><tbody>"
      + filas.slice(0, 300).map(x => "<tr><td>" + h(mmdd(x)) + "</td>" + (PAGINAS[pag].admin ? "<td>" + h(x.employee || "") + "</td>" : "") + "<td>" + h(x.supplier || x.merchant || "") + "</td><td>" + h(x.concept || "") + "</td><td>" + h(x.account || "") + '</td><td class="d">' + dinero(x.amount) + "</td><td>" + h(estadoDe(x)) + "</td></tr>").join("")
      + "</tbody></table></div></div>";
  }

  function pintar(pag) {
    const cfg = PAGINAS[pag], sec = document.getElementById(pag); if (!sec) return;
    const st = estado[pag] || (estado[pag] = { modo: "mes", sel: null, mes: "", emp: "" });
    if (!st.mes || !st.tocado) st.mes = ultimoMes();
    sincronizar(cfg, st);
    const emps = cfg.admin ? [...new Set((datos().expenses || []).map(x => x.employee).filter(Boolean))].sort() : [];
    let cont = sec.querySelector(".qbr");
    if (!cont) { cont = document.createElement("div"); cont.className = "qbr"; const h2 = sec.querySelector("h2"); if (h2) h2.after(cont); else sec.prepend(cont); }
    const f = filtrar(cfg, st);
    const total = f.xs.reduce((a, x) => a + Number(x.amount || 0), 0);
    const pend = f.xs.filter(x => estadoDe(x) !== "Completo").length, falt = f.xs.filter(sinComp).length;
    const nombres = en() ? MESES_EN : MESES_ES;
    const etiqueta = f.mes ? (st.modo === "anio" ? L("Año ", "Year ") + f.mes.slice(0, 4) : nombres[Number(f.mes.slice(5)) - 1] + " " + f.mes.slice(0, 4)) : L("Todo", "All");
    cont.innerHTML =
      '<div class="qbr-top"><div class="qbr-modo"><button type="button" data-modo="mes" class="' + (st.modo === "mes" ? "on" : "") + '">' + L("Mes", "Month") + '</button><button type="button" data-modo="anio" class="' + (st.modo === "anio" ? "on" : "") + '">' + L("Año completo", "Full year") + "</button></div>"
      + '<input type="month" class="qbr-mes" value="' + h(st.mes) + '">'
      + (cfg.admin ? '<select class="qbr-emp"><option value="">' + L("Todos los empleados", "All employees") + "</option>" + emps.map(n => '<option' + (n === st.emp ? " selected" : "") + ">" + h(n) + "</option>").join("") + "</select>" : "")
      + '<span class="qbr-per">' + h(etiqueta) + "</span></div>"
      + '<div class="qbr-kpis"><div class="qbr-kpi"><span>' + L("Total gastado", "Total spent") + "</span><b>" + dinero(total) + "</b></div>"
      + '<div class="qbr-kpi"><span>' + L("Movimientos", "Transactions") + "</span><b>" + f.xs.length + "</b></div>"
      + '<div class="qbr-kpi' + (pend ? " alerta" : "") + '"><span>' + L("Pendientes", "Pending") + "</span><b>" + pend + "</b></div>"
      + '<div class="qbr-kpi' + (falt ? " alerta" : "") + '"><span>' + L("Sin comprobante", "Missing receipt") + "</span><b>" + falt + "</b></div></div>"
      + '<div class="qbr-rejilla">'
      + grafica(pag, L("Por cuenta de gasto", "By expense account"), "cuenta", f.xs)
      + (cfg.admin ? grafica(pag, L("Por centro de costos", "By cost center"), "centro", f.xs) : "")
      + (cfg.admin && !f.emp ? grafica(pag, L("Por empleado", "By employee"), "empleado", f.xs, 10) : "")
      + grafica(pag, L("Comercios donde más se gasta", "Top merchants"), "comercio", f.xs)
      + tendencia(f)
      + "</div>" + detalle(pag, f);
    cont.dataset.firma = firma(pag);
  }

  function firma(pag) {
    const cfg = PAGINAS[pag], xs = datos().expenses || [];
    return [xs.length, xs.reduce((a, x) => a + Number(x.amount || 0), 0).toFixed(2), xs.filter(sinComp).length, en(), JSON.stringify(estado[pag] || {})].join("|");
  }

  document.addEventListener("click", e => {
    const sec = e.target.closest && e.target.closest("#reportes, #employeeReports"); if (!sec || !estado[sec.id]) return;
    const st = estado[sec.id];
    const md = e.target.closest("[data-modo]"); if (md) { st.modo = md.dataset.modo; st.sel = null; pintar(sec.id); return; }
    const br = e.target.closest(".qbr-barra[data-tipo]");
    if (br) { const k = br.dataset.clave, t = br.dataset.tipo; st.sel = st.sel && st.sel.tipo === t && st.sel.clave === k ? null : { tipo: t, clave: k }; pintar(sec.id); if (st.sel) sec.querySelector(".qbr-det")?.scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
    if (e.target.closest("[data-cerrar]")) { st.sel = null; pintar(sec.id); }
  });
  document.addEventListener("change", e => {
    const sec = e.target.closest && e.target.closest("#reportes, #employeeReports"); if (!sec || !estado[sec.id]) return;
    const st = estado[sec.id], c = PAGINAS[sec.id];
    if (e.target.classList.contains("qbr-mes") && e.target.value) { st.mes = e.target.value; st.tocado = true; st.sel = null; pintar(sec.id); }
    else if (e.target.classList.contains("qbr-emp")) { st.emp = e.target.value; st.sel = null; pintar(sec.id); }
    else if (e.target.id === c.mes && e.target.value && e.target.value !== st.mes) { st.mes = e.target.value; st.tocado = true; st.sel = null; pintar(sec.id); }
    else if (c.emp && e.target.id === c.emp && e.target.value !== st.emp) { st.emp = e.target.value; st.sel = null; pintar(sec.id); }
  });

  // Repinta cuando la página está abierta y algo cambió
  setInterval(() => {
    try {
      for (const pag in PAGINAS) {
        const sec = document.getElementById(pag);
        if (!sec || !sec.classList.contains("active") || !sesion()) continue;
        const cont = sec.querySelector(".qbr");
        if (!cont || cont.dataset.firma !== firma(pag)) pintar(pag);
      }
    } catch (e) { console.error("Reportes QB:", e); }
  }, 700);
})();
