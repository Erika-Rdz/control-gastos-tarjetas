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
      // Abre "Por revisar" y el selector de archivos (puede escoger varios)
      if (typeof abrirRevisar === "function" && sesion()?.employee) { pestana = "pend"; abrirRevisar(); document.getElementById("qbArchivos")?.click(); return; }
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
      + (pend.length ? '<button type="button" class="qb-accion" data-ir="revisar">' + L("Revisar ahora", "Review now") + " →</button>" : "") + "</div>"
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

    sec.querySelectorAll("[data-ir]").forEach(el => el.addEventListener("click", () => el.dataset.ir === "revisar" ? abrirRevisar() : irA(el.dataset.ir)));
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

  // ---------- Parte 2: bandeja "Por revisar" (como "For review" de QuickBooks) ----------
  // Cada cargo sin terminar se revisa ahí mismo: cuenta, centro, concepto y comprobante → "Aceptar".
  const borrador = {};          // lo que el empleado va escribiendo, por gasto (no se pierde si la página se repinta)
  let pestana = "pend";
  const datos = () => ((typeof s !== "undefined" ? s : window.s) || {});
  const idDe = x => x.id || x._firestoreId || "";
  const valor = (x, campo) => (borrador[idDe(x)] && campo in borrador[idDe(x)]) ? borrador[idDe(x)][campo] : (x[campo] || "");
  const dividido = x => Array.isArray(x.centerSplits) && x.centerSplits.length > 0;
  const listoPara = x => valor(x, "concept").trim() && valor(x, "account") && (valor(x, "center") || dividido(x));
  function navRevisar() {
    const nav = document.querySelector("nav"); if (!nav) return null;
    let b = document.getElementById("qbNavRevisar");
    if (!b) {
      b = document.createElement("button"); b.id = "qbNavRevisar"; b.type = "button";
      b.addEventListener("click", abrirRevisar);
      const inicio = [...nav.querySelectorAll("button")].find(x => /inicio|home/i.test(x.textContent || ""));
      if (inicio && inicio.nextSibling) nav.insertBefore(b, inicio.nextSibling); else nav.appendChild(b);
    }
    const n = (datos().expenses || []).filter(x => !/complet/i.test(estadoDe(x))).length;
    b.innerHTML = "📥 " + L("Por revisar", "For review") + (n ? ' <span class="qb-badge">' + n + "</span>" : "");
    b.style.display = sesion()?.employee ? "block" : "none";
    return b;
  }
  function seccionRevisar() {
    let sec = document.getElementById("qbRevisar");
    if (!sec) { sec = document.createElement("section"); sec.id = "qbRevisar"; sec.className = "page qb-revisar"; document.querySelector("main").appendChild(sec); }
    return sec;
  }
  function abrirRevisar() {
    const sec = seccionRevisar(), b = navRevisar();
    document.querySelectorAll(".page").forEach(x => x.classList.remove("active")); sec.classList.add("active");
    document.querySelectorAll("nav button").forEach(x => x.classList.remove("active")); b && b.classList.add("active");
    pintarRevisar(); window.scrollTo(0, 0);
  }
  function filaRevisar(x) {
    const xs = datos().expenses || [], i = xs.indexOf(x), id = h(idDe(x));
    const estado = estadoDe(x), listo = listoPara(x);
    const falta = [!valor(x, "account") && L("cuenta", "account"), !(valor(x, "center") || dividido(x)) && L("centro", "center"), !valor(x, "concept").trim() && L("concepto", "memo")].filter(Boolean);
    const centro = dividido(x)
      ? '<span class="qb-pill gris">✂️ ' + L("Dividido en ", "Split in ") + x.centerSplits.length + "</span>"
      : '<select data-c="center" aria-label="' + L("Centro de costos", "Cost center") + '">' + (typeof centerOptions === "function" ? centerOptions(valor(x, "center")) : "") + "</select>";
    return '<div class="qb-rev ' + (listo ? "listo" : "") + '" data-id="' + id + '" data-i="' + i + '">'
      + '<div class="qb-rev-top"><span class="f">' + h(mmdd(fecha(x.date))) + '</span><b class="com">' + h(x.supplier || x.merchant || "") + '</b><span class="m">' + dinero(x.amount) + "</span>" + pill(estado) + "</div>"
      + (pestana === "pend" && /comprobante|receipt/i.test(estado) && !borrador[idDe(x)]
        // Ya clasificado: solo le falta el comprobante
        ? '<div class="qb-rev-solo"><span class="qb-rev-resumen">' + h(x.account || "") + " · " + h(dividido(x) ? L("Dividido", "Split") : (x.center || "")) + " · " + h(x.concept || "") + '</span><div class="comp">' + (typeof receiptCell === "function" ? receiptCell(x, i) : "") + "</div></div>"
        : pestana === "pend"
        ? '<div class="qb-rev-campos">'
          + '<label>' + L("Cuenta de gasto", "Expense account") + '<select data-c="account">' + (typeof accountOptions === "function" ? accountOptions(valor(x, "account")) : "") + "</select></label>"
          + '<label>' + L("Centro de costos", "Cost center") + centro + (dividido(x) ? "" : ' <button type="button" class="qb-link" data-dividir="' + i + '">✂️ ' + L("Dividir", "Split") + "</button>") + "</label>"
          + '<label class="ancho">' + L("Concepto", "Memo") + '<input type="text" data-c="concept" maxlength="200" value="' + h(valor(x, "concept")) + '" placeholder="' + L("¿Para qué fue este gasto?", "What was this expense for?") + '"></label>'
          + '<div class="comp"><span class="lbl">' + L("Comprobante", "Receipt") + "</span>" + (typeof receiptCell === "function" ? receiptCell(x, i) : "") + "</div>"
          + '<div class="acc"><span class="falta">' + (falta.length ? L("Falta: ", "Missing: ") + falta.join(", ") : (sinComp(x) ? L("Listo · sin comprobante todavía", "Ready · no receipt yet") : "")) + "</span>"
          + '<button type="button" class="qb-aceptar" data-aceptar="1"' + (listo ? "" : " disabled") + ">" + L("Aceptar", "Accept") + "</button></div></div>"
        : '<div class="qb-rev-resumen">' + h(x.account || "") + " · " + h(dividido(x) ? L("Dividido", "Split") : (x.center || "")) + " · " + h(x.concept || "") + "</div>")
      + "</div>";
  }
  function pintarRevisar(forzar) {
    const sec = seccionRevisar(); if (!sec.classList.contains("active")) return;
    const xs = (datos().expenses || []).slice().sort((a, b) => (fecha(b.date) || 0) - (fecha(a.date) || 0));
    const pend = xs.filter(x => !/complet/i.test(estadoDe(x))), hechos = xs.filter(x => /complet/i.test(estadoDe(x)));
    const lista = pestana === "pend" ? pend : hechos.slice(0, 50);
    const yaClasif = x => /comprobante|receipt/i.test(estadoDe(x)) && !borrador[idDe(x)];
    const listos = pend.filter(x => !yaClasif(x) && listoPara(x)).length;
    // No repintar mientras escribe (se pierde el cursor)
    const enfocado = document.activeElement && sec.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName);
    if (enfocado && !forzar) return;
    sec.innerHTML = "<h2>" + L("Por revisar", "For review") + '</h2><p class="qb-sub">' + L("Revisa cada cargo de tu tarjeta: ponle cuenta, centro, concepto y comprobante, y dale Aceptar.", "Review each card charge: add the account, cost center, memo and receipt, then click Accept.") + "</p>"
      + '<div class="qb-tabs"><button type="button" data-tab="pend" class="' + (pestana === "pend" ? "on" : "") + '">' + L("Por revisar", "For review") + " (" + pend.length + ')</button><button type="button" data-tab="hechos" class="' + (pestana === "hechos" ? "on" : "") + '">' + L("Revisados", "Reviewed") + " (" + hechos.length + ")</button>"
      + (pestana === "pend" && listos > 1 ? '<button type="button" class="qb-accion todos" data-todos="1">✓ ' + L("Aceptar los {n} listos", "Accept the {n} ready").replace("{n}", listos) + "</button>" : "") + "</div>"
      + (pestana === "pend" ? zonaComprobantes() : "")
      + (pestana === "pend" && lista.length
        ? (() => { const solo = lista.filter(x => /comprobante|receipt/i.test(estadoDe(x)) && !borrador[idDe(x)]), clas = lista.filter(x => !solo.includes(x));
            return clas.map(filaRevisar).join("") + (solo.length ? '<h3 class="qb-sep">📎 ' + L("Solo les falta el comprobante", "Only the receipt is missing") + " (" + solo.length + ")</h3>" + solo.map(filaRevisar).join("") : ""); })()
        : lista.length ? lista.map(filaRevisar).join("") : '<div class="qb-vacio">🎉 ' + (pestana === "pend" ? L("¡No tienes cargos por revisar!", "You have no charges to review!") : L("Todavía no hay cargos revisados.", "No reviewed charges yet.")) + "</div>");
  }
  // ---------- Parte 3: subir varios comprobantes y ligarlos solos ----------
  // Se lee el texto de cada PDF (monto, fecha y comercio) y se sugiere el cargo que coincide.
  // Las fotos no se pueden leer: se escoge el cargo de la lista. El empleado siempre confirma.
  const archivos = [];   // { id, file, nombre, montos, fechas, texto, sugerido, elegido, estado }
  let pdfjs = null;
  function cargarPdfJs() {
    if (pdfjs) return pdfjs;
    pdfjs = new Promise((ok, mal) => {
      if (window.pdfjsLib) return ok(window.pdfjsLib);
      const sc = document.createElement("script");
      sc.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      sc.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; ok(window.pdfjsLib); };
      sc.onerror = () => { pdfjs = null; mal(new Error("pdf.js")); };
      document.head.appendChild(sc);
    });
    return pdfjs;
  }
  async function textoPdf(file) {
    try {
      const lib = await cargarPdfJs();
      const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      let t = "";
      for (let n = 1; n <= Math.min(doc.numPages, 3); n++) { const c = await (await doc.getPage(n)).getTextContent(); t += " " + c.items.map(it => it.str).join(" "); }
      return t;
    } catch (e) { return ""; }
  }
  const MESES = { jan: 0, ene: 0, feb: 1, mar: 2, apr: 3, abr: 3, may: 4, jun: 5, jul: 6, aug: 7, ago: 7, sep: 8, oct: 9, nov: 10, dec: 11, dic: 11 };
  function leerDatos(texto) {
    const t = String(texto || "");
    const montos = [...new Set([...t.matchAll(/(?:\$|USD)?\s?(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?!\d)/g)].map(m => Number(m[1].replace(/,/g, "") + "." + m[2])).filter(n => n > 0 && n < 1e6))];
    const fechas = [];
    for (const m of t.matchAll(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/g)) fechas.push(new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[1] - 1, +m[2]));
    for (const m of t.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) fechas.push(new Date(+m[1], +m[2] - 1, +m[3]));
    for (const m of t.matchAll(/\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b/g)) { const k = m[1].toLowerCase(); if (k in MESES) fechas.push(new Date(+m[3], MESES[k], +m[2])); }
    for (const m of t.matchAll(/\b(\d{1,2})[\s-]([A-Za-z]{3})[a-z]*[\s-](\d{4})\b/g)) { const k = m[2].toLowerCase(); if (k in MESES) fechas.push(new Date(+m[3], MESES[k], +m[1])); }
    return { montos, fechas: fechas.filter(d => !isNaN(d) && d.getFullYear() > 2000) };
  }
  // ¿Qué tan bien coincide un archivo con un cargo? (monto exacto pesa más; luego fecha y comercio)
  function puntaje(a, x) {
    let p = 0; const imp = Number(x.amount || 0);
    if (a.montos.some(m => Math.abs(m - imp) < 0.005)) p += 60;
    const d = fecha(x.date);
    if (d && a.fechas.length) { const dif = Math.min(...a.fechas.map(f => Math.abs(f - d) / 864e5)); if (dif <= 3) p += 25; else if (dif <= 10) p += 10; }
    const com = String(x.supplier || x.merchant || "").toLowerCase().replace(/[^a-z0-9& ]/g, " ").split(/\s+/).filter(w => w.length >= 3 && !/^(inc|llc|the|com|www|pos|tst|sq)$/.test(w));
    const txt = (a.texto + " " + a.nombre).toLowerCase();
    if (com.some(w => txt.includes(w))) p += 20;
    return p;
  }
  function candidatos() { return (datos().expenses || []).filter(x => sinComp(x)); }
  function sugerir() {
    const usados = new Set(archivos.filter(a => a.estado === "ligado").map(a => a.elegido));
    archivos.filter(a => a.estado === "listo").forEach(a => {
      const opciones = candidatos().filter(x => !usados.has(idDe(x)) || a.elegido === idDe(x)).map(x => ({ x, p: puntaje(a, x) })).sort((p1, p2) => p2.p - p1.p);
      a.sugerido = opciones[0] && opciones[0].p >= 60 ? idDe(opciones[0].x) : "";
      if (!a.tocado) a.elegido = a.sugerido;
    });
  }
  function zonaComprobantes() {
    const cands = candidatos();
    const filas = archivos.filter(a => a.estado !== "ligado").map(a => {
      const sug = cands.find(x => idDe(x) === a.sugerido);
      const info = a.estado === "leyendo" ? L("Leyendo…", "Reading…")
        : (a.montos.length ? L("Montos: ", "Amounts: ") + a.montos.slice(0, 4).map(dinero).join(", ") : (a.esFoto ? L("Foto: escoge el cargo", "Photo: choose the charge") : L("No se pudo leer el monto", "Could not read the amount")));
      return '<div class="qb-arch" data-a="' + a.id + '"><div class="qb-arch-n">📄 <b>' + h(a.nombre) + '</b><span class="f">' + h(info) + "</span></div>"
        + (a.estado === "leyendo" ? "" : '<div class="qb-arch-c">' + (sug ? '<span class="qb-pill ok">✓ ' + L("Coincide", "Match") + "</span> " : (a.montos.length ? '<span class="qb-pill pend">' + L("Sin coincidencia", "No match") + "</span> " : ""))
          + '<select data-elegir="' + a.id + '"><option value="">' + L("Escoge el cargo…", "Choose the charge…") + "</option>"
          + cands.map(x => '<option value="' + h(idDe(x)) + '"' + (a.elegido === idDe(x) ? " selected" : "") + ">" + h(mmdd(fecha(x.date))) + " · " + h(x.supplier || x.merchant || "") + " · " + dinero(x.amount) + "</option>").join("")
          + '</select><button type="button" class="qb-aceptar chico" data-ligar="' + a.id + '"' + (a.elegido ? "" : " disabled") + ">" + (a.estado === "subiendo" ? L("Subiendo…", "Uploading…") : L("Ligar", "Attach")) + '</button><button type="button" class="qb-link" data-quitar-a="' + a.id + '">' + L("Quitar", "Remove") + "</button></div>")
        + "</div>";
    }).join("");
    return '<div class="qb-zona" id="qbZona"><input type="file" id="qbArchivos" multiple accept="application/pdf,.pdf,image/*" hidden>'
      + '<div class="qb-drop" data-elegir-archivos="1">📎 <b>' + L("Sube tus comprobantes aquí", "Drop your receipts here") + "</b><br><span>" + L("Arrastra varios PDF o fotos, o haz clic para escogerlos. El sistema busca a qué cargo va cada uno.", "Drag several PDFs or photos, or click to choose them. The system finds the charge for each one.") + "</span></div>"
      + filas + "</div>";
  }
  async function agregarArchivos(lista) {
    for (const file of lista) {
      const a = { id: "a" + Date.now() + Math.random().toString(36).slice(2, 6), file, nombre: file.name, montos: [], fechas: [], texto: "", estado: "leyendo", esFoto: /^image\//.test(file.type) };
      archivos.push(a);
    }
    pintarRevisar(true);
    for (const a of archivos.filter(x => x.estado === "leyendo")) {
      a.texto = a.esFoto ? "" : await textoPdf(a.file);
      const d = leerDatos(a.texto + " " + a.nombre.replace(/_/g, " "));
      a.montos = d.montos; a.fechas = d.fechas; a.estado = "listo";
    }
    sugerir(); pintarRevisar(true);
  }
  async function ligar(a) {
    const xs = datos().expenses || [], i = xs.findIndex(x => idDe(x) === a.elegido);
    if (i < 0 || !window.uploadReceipt) return;
    a.estado = "subiendo"; pintarRevisar(true);
    const dt = new DataTransfer(); dt.items.add(a.file);
    const inp = document.createElement("input"); inp.type = "file"; inp.files = dt.files;
    try { await window.uploadReceipt(i, inp); } catch (e) { console.error(e); }
    if (sinComp(xs[i])) { a.estado = "listo"; alert(L("No se pudo subir ", "Could not upload ") + a.nombre); }
    else a.estado = "ligado";
    sugerir(); navRevisar(); pintarRevisar(true);
  }
  document.addEventListener("click", e => {
    if (e.target.closest && e.target.closest("[data-elegir-archivos]")) document.getElementById("qbArchivos")?.click();
    const lg = e.target.closest && e.target.closest("[data-ligar]");
    if (lg) { const a = archivos.find(x => x.id === lg.dataset.ligar); if (a && a.elegido) ligar(a); }
    const qa = e.target.closest && e.target.closest("[data-quitar-a]");
    if (qa) { const k = archivos.findIndex(x => x.id === qa.dataset.quitarA); if (k >= 0) archivos.splice(k, 1); pintarRevisar(true); }
  });
  document.addEventListener("change", e => {
    if (e.target.id === "qbArchivos" && e.target.files.length) { agregarArchivos([...e.target.files]); e.target.value = ""; }
    if (e.target.dataset && e.target.dataset.elegir) { const a = archivos.find(x => x.id === e.target.dataset.elegir); if (a) { a.elegido = e.target.value; a.tocado = true; pintarRevisar(true); } }
  });
  document.addEventListener("dragover", e => { if (e.target.closest && e.target.closest("#qbZona")) { e.preventDefault(); document.getElementById("qbZona").classList.add("encima"); } });
  document.addEventListener("dragleave", e => { if (e.target.closest && e.target.closest("#qbZona")) document.getElementById("qbZona")?.classList.remove("encima"); });
  document.addEventListener("drop", e => { if (e.target.closest && e.target.closest("#qbZona")) { e.preventDefault(); document.getElementById("qbZona")?.classList.remove("encima"); if (e.dataTransfer.files.length) agregarArchivos([...e.dataTransfer.files]); } });

  async function aceptar(div) {
    const xs = datos().expenses || [], x = xs[Number(div.dataset.i)]; if (!x) return;
    const b = borrador[idDe(x)] || {};
    ["concept", "account", "center"].forEach(c => { if (c in b) x[c] = b[c]; });
    if (x.center) x.centerSplits = [];
    x.status = (!x.concept || !x.account || !(typeof hasCenter === "function" ? hasCenter(x) : x.center)) ? "Pendiente de clasificar" : "Completo";
    const btn = div.querySelector("[data-aceptar]"); if (btn) { btn.disabled = true; btn.textContent = L("Guardando…", "Saving…"); }
    try { if (window.guardarGastoEmpleado) await window.guardarGastoEmpleado(x); delete borrador[idDe(x)]; }
    catch (e) { console.error(e); alert(L("No se pudo guardar. Inténtalo de nuevo.", "Could not save. Please try again.")); if (btn) { btn.disabled = false; btn.textContent = L("Aceptar", "Accept"); } return; }
    div.classList.add("aceptado");
    setTimeout(() => { navRevisar(); pintarRevisar(); }, 350);
  }
  document.addEventListener("input", e => {
    const div = e.target.closest && e.target.closest("#qbRevisar .qb-rev"); if (!div || !e.target.dataset.c) return;
    const x = (datos().expenses || [])[Number(div.dataset.i)]; if (!x) return;
    (borrador[idDe(x)] = borrador[idDe(x)] || {})[e.target.dataset.c] = e.target.value;
    const listo = listoPara(x); div.classList.toggle("listo", !!listo);
    const btn = div.querySelector("[data-aceptar]"); if (btn) btn.disabled = !listo;
    const falta = [!valor(x, "account") && L("cuenta", "account"), !(valor(x, "center") || dividido(x)) && L("centro", "center"), !valor(x, "concept").trim() && L("concepto", "memo")].filter(Boolean);
    const ft = div.querySelector(".falta"); if (ft) ft.textContent = falta.length ? L("Falta: ", "Missing: ") + falta.join(", ") : (sinComp(x) ? L("Listo · sin comprobante todavía", "Ready · no receipt yet") : "");
  });
  document.addEventListener("change", e => { if (e.target.closest && e.target.closest("#qbRevisar") && e.target.dataset.c) e.target.dispatchEvent(new Event("input", { bubbles: true })); });
  document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset && e.target.dataset.c === "concept") { const d = e.target.closest(".qb-rev"); const b = d && d.querySelector("[data-aceptar]"); if (b && !b.disabled) { e.preventDefault(); aceptar(d); } } });
  document.addEventListener("click", async e => {
    const sec = document.getElementById("qbRevisar"); if (!sec || !sec.contains(e.target)) return;
    const t = e.target.closest("[data-tab],[data-aceptar],[data-todos],[data-dividir]"); if (!t) return;
    if (t.dataset.tab) { pestana = t.dataset.tab; pintarRevisar(); }
    else if (t.dataset.aceptar) aceptar(t.closest(".qb-rev"));
    else if (t.dataset.todos) { t.disabled = true; for (const d of [...sec.querySelectorAll(".qb-rev.listo")].filter(d => d.querySelector("[data-aceptar]"))) await aceptar(d); }
    else if (t.dataset.dividir) { irA("gastos"); setTimeout(() => window.employeeOpenSplits && window.employeeOpenSplits(Number(t.dataset.dividir)), 100); }
  });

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
      // El estilo QuickBooks es para todos (empleados, jefes y administrador);
      // el "+ Nuevo", el Inicio con tarjetas y "Por revisar" son de la vista del empleado
      const conSesion = !!sesion() && document.getElementById("appShell")?.style.display !== "none";
      document.body.classList.toggle("qb-emp", conSesion);
      document.body.classList.toggle("qb-admin", conSesion && !esEmp());
      etiquetas();
      if (!esEmp()) { ["qbNuevo", "qbNavRevisar"].forEach(id => { const n = document.getElementById(id); if (n) n.remove(); }); return; }
      instalarNuevo();
      navRevisar();
      if (document.getElementById("employeeHome")?.classList.contains("active")) pintarInicio();
      if (document.getElementById("qbRevisar")?.classList.contains("active")) pintarRevisar();
      etiquetas();
    } finally { pintando = false; }
  }
  const prevRender = window.render || (typeof render === "function" ? render : null);
  if (prevRender) window.render = render = function () { prevRender.apply(this, arguments); aplicar(); };
  const prevShow = window.showEmployeePage;
  if (prevShow) window.showEmployeePage = function (id, b) { prevShow(id, b); aplicar(); if (id === "employeeHome") pintarInicio(); };
  const prevOpen = window.openApp;
  if (typeof prevOpen === "function") window.openApp = async function () { const r = await prevOpen.apply(this, arguments); aplicar(); return r; };
  const prevRole = window.applyRoleUI;
  if (prevRole) window.applyRoleUI = function (ses) { prevRole(ses); aplicar(); };
  // Al cambiar la tabla de gastos (se vuelve a pintar seguido) se ponen las etiquetas
  const obs = new MutationObserver(() => { if (sesion()) etiquetas(); });
  const vigilar = () => { const t = document.getElementById("expenses"); if (t) obs.observe(t, { childList: true }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { vigilar(); aplicar(); }); else { vigilar(); aplicar(); }
})();
