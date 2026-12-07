// Dashboard › Cotejar con SAP: se sube el reporte de partidas del vendor de la tarjeta (FBL1N en Excel)
// y se compara, por empleado, contra lo que el sistema tiene en el mes. Así se ve si todo quedó contabilizado.
(function () {
  const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  let ultimo = null; // { filas SAP, mes }

  const norm = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const num = v => { if (typeof v === "number") return v; const t = String(v || "").replace(/[$,\s]/g, ""); const neg = /-$/.test(t) || /^\(.*\)$/.test(t); const n = Number(t.replace(/[()-]/g, "")); return isFinite(n) ? (neg ? -n : n) : 0; };
  const fecha = v => {
    if (v instanceof Date) return { y: v.getFullYear(), m: v.getMonth() };
    if (typeof v === "number" && window.XLSX) { const d = XLSX.SSF.parse_date_code(v); return d ? { y: d.y, m: d.m - 1 } : null; }
    const t = String(v || "").trim(); let m = t.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/); if (m) return { y: +m[3], m: +m[1] - 1 };
    m = t.match(/^(\d{4})-(\d{1,2})/); return m ? { y: +m[1], m: +m[2] - 1 } : null;
  };
  // Mismo periodo que usa el Dashboard: el mes del estado de cuenta
  function periodo(x) {
    if (x.statementPeriod) { const m = String(x.statementPeriod).match(/^(\d{4})-(\d{1,2})$/); if (m) return { y: +m[1], m: +m[2] - 1 }; }
    return fecha(x.postingDate || x.date);
  }
  // Empleados sin repetir: "Sylvia Miranda" y "Sylvia  miranda " son la misma persona
  function empleados() {
    const n = [], vistos = new Set();
    const agregar = t => { const k = norm(t); if (k && !vistos.has(k)) { vistos.add(k); n.push(String(t).trim()); } };
    (s.employees || []).forEach(e => agregar(e.name));
    (s.expenses || []).forEach(x => agregar(x.employee));
    return n.sort((a, b) => a.localeCompare(b));
  }
  // Documentos que ligaste a mano a un empleado, o que quitaste del cotejo (se guardan en este navegador)
  const LLAVE = "cotejoSapLigas";
  let memoria = null; // por si el navegador no deja guardar: al menos dura mientras la página esté abierta
  function ligas() { if (memoria) return Object.assign({}, memoria); try { memoria = JSON.parse(localStorage.getItem(LLAVE) || "{}") || {}; } catch (e) { memoria = {}; } return Object.assign({}, memoria); }
  function guardarLigas(x) { memoria = x; try { localStorage.setItem(LLAVE, JSON.stringify(x)); } catch (e) { /* sin almacenamiento */ } }
  window.cotejoSapLigar = function (doc, sel) {
    const nombre = sel && sel.value; if (!nombre) return alert("Escoge el empleado.");
    const x = ligas(); x[doc] = nombre; guardarLigas(x); pintar();
  };
  window.cotejoSapQuitar = function (doc) { const x = ligas(); x[doc] = "__quitar"; guardarLigas(x); pintar(); };
  window.cotejoSapRegresar = function (doc) { const x = ligas(); delete x[doc]; guardarLigas(x); pintar(); };
  // ¿De qué empleado es el texto de SAP? ("*Credit card 11.30 Juan Hernández duties…"): el nombre más largo que aparezca
  function quien(texto, nombres) {
    const t = " " + norm(texto) + " ";
    let mejor = "";
    nombres.forEach(n => { const k = norm(n); if (k && t.includes(" " + k + " ") && k.length > norm(mejor).length) mejor = n; });
    return mejor;
  }

  function leer(hoja) {
    const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, raw: true, defval: "" });
    const iEnc = filas.findIndex(r => r.some(c => /document number/i.test(String(c))) && r.some(c => /amount/i.test(String(c))));
    if (iEnc < 0) throw new Error("No encontré los encabezados (Document Number, Amount in local currency, Text…). Sube el reporte de partidas del vendor en Excel.");
    const enc = filas[iEnc].map(c => String(c).trim().toLowerCase());
    const col = (...xs) => enc.findIndex(h => xs.some(x => h === x || h.includes(x)));
    const cDoc = col("document number"), cTipo = col("document type"), cPost = col("posting date"), cImp = col("amount in local currency", "amount in doc", "amount"), cTxt = col("text"), cRef = col("reference");
    const salida = [];
    filas.slice(iEnc + 1).forEach(r => {
      const doc = String(r[cDoc] || "").trim();
      if (!/^\d{6,}$/.test(doc)) return; // totales y renglones vacíos
      salida.push({ doc, tipo: cTipo >= 0 ? String(r[cTipo] || "").trim() : "", fecha: cPost >= 0 ? fecha(r[cPost]) : null,
        importe: -num(r[cImp]), texto: cTxt >= 0 ? String(r[cTxt] || "").replace(/^\*/, "").trim() : "", ref: cRef >= 0 ? String(r[cRef] || "").trim() : "" });
    });
    if (!salida.length) throw new Error("El archivo no trae documentos de SAP.");
    return salida;
  }

  function cotejar(filasSap, y, m) {
    const nombres = empleados(), porEmp = new Map(), sinEmp = [], quitados = [], lg = ligas();
    const canon = t => nombres.find(n => norm(n) === norm(t)) || "";
    filasSap.forEach(f => {
      if (lg[f.doc] === "__quitar") { quitados.push(f); return; }
      const manual = lg[f.doc] ? canon(lg[f.doc]) : "";
      const n = manual || quien(f.texto, nombres);
      if (!n) { sinEmp.push(f); return; }
      const x = porEmp.get(n) || { sap: 0, docs: [] };
      x.sap += f.importe; x.docs.push(Object.assign({}, f, { manual: !!manual })); porEmp.set(n, x);
    });
    const sistema = new Map();
    (s.expenses || []).forEach(x => { const p = periodo(x), n = canon(x.employee); if (p && p.y === y && p.m === m && n) sistema.set(n, (sistema.get(n) || 0) + Number(x.amount || 0)); });
    const filas = nombres.filter(n => porEmp.has(n) || Math.abs(sistema.get(n) || 0) > 0.004).map(n => {
      const sap = Math.round(((porEmp.get(n) || {}).sap || 0) * 100) / 100, sis = Math.round((sistema.get(n) || 0) * 100) / 100;
      return { nombre: n, sap, sis, dif: Math.round((sis - sap) * 100) / 100, docs: (porEmp.get(n) || {}).docs || [] };
    }).sort((a, b) => (Math.abs(b.dif) > 0.004) - (Math.abs(a.dif) > 0.004) || a.nombre.localeCompare(b.nombre));
    return { filas, sinEmp, quitados };
  }

  function pintar() {
    const caja = document.getElementById("cotejoSapRes");
    if (!caja || !ultimo) return;
    const [y, m] = document.getElementById("cotejoSapMes").value.split("-").map(Number);
    const { filas, sinEmp, quitados } = cotejar(ultimo, y, m);
    const tSap = filas.reduce((a, f) => a + f.sap, 0) + sinEmp.reduce((a, f) => a + f.importe, 0), tSis = filas.reduce((a, f) => a + f.sis, 0);
    const mal = filas.filter(f => Math.abs(f.dif) > 0.004).length;
    const q = t => String(t).replace(/'/g, "\\'");
    const docs = d => d.map(x => esc(x.doc) + (x.tipo ? " (" + esc(x.tipo) + ")" : "") + " " + money(x.importe)
      + (x.manual ? ` <a href="javascript:void 0" title="Lo ligaste a mano: quitar la liga" onclick="cotejoSapRegresar('${q(x.doc)}')">🔗✕</a>` : "")).join("<br>");
    const opciones = '<option value="">Ligar a…</option>' + empleados().map(n => `<option>${esc(n)}</option>`).join("");
    caja.innerHTML =
      `<p style="margin:10px 0"><b>${mal ? "❌ " + mal + (mal === 1 ? " empleado no cuadra" : " empleados no cuadran") : "✅ Todo cuadra"}</b> · SAP ${money(tSap)} · Sistema ${money(tSis)} · Diferencia ${money(tSis - tSap)}</p>`
      + `<table><thead><tr><th>Empleado</th><th style="text-align:right">SAP</th><th style="text-align:right">Sistema (${MESES[m]} ${y})</th><th style="text-align:right">Diferencia</th><th>Documentos de SAP</th></tr></thead><tbody>`
      + filas.map(f => {
        const ok = Math.abs(f.dif) < 0.005, nota = !f.docs.length ? "No está en SAP" : (!f.sis ? "En SAP, pero el sistema no tiene gastos de este mes" : (f.dif > 0 ? "Falta contabilizar " + money(f.dif) : "SAP tiene " + money(-f.dif) + " de más"));
        return `<tr style="background:${ok ? "#EEF8F1" : "#FDECEC"}"><td><b>${esc(f.nombre)}</b>${ok ? "" : `<br><small style="color:#A33">${esc(nota)}</small>`}</td><td style="text-align:right">${money(f.sap)}</td><td style="text-align:right">${money(f.sis)}</td><td style="text-align:right"><b>${ok ? "✅ 0.00" : money(f.dif)}</b></td><td style="font-size:12px">${docs(f.docs) || "—"}</td></tr>`;
      }).join("")
      + (sinEmp.length ? `<tr><td colspan="5" style="background:#FFF6D6"><b>En SAP sin empleado reconocido</b> (el nombre del texto no es de ningún empleado del sistema):</td></tr>`
        + sinEmp.map(f => `<tr style="background:#FFFBEA"><td>${esc(f.texto)}</td><td style="text-align:right">${money(f.importe)}</td>`
          + `<td colspan="2" style="white-space:nowrap"><select id="lig-${esc(f.doc)}">${opciones}</select> <button type="button" class="split-btn" onclick="cotejoSapLigar('${q(f.doc)}',document.getElementById('lig-${q(f.doc)}'))">🔗 Ligar</button> <button type="button" class="split-btn" title="No cuenta en el cotejo (ej. el pago de la tarjeta)" onclick="cotejoSapQuitar('${q(f.doc)}')">🗑 Quitar</button></td>`
          + `<td style="font-size:12px">${esc(f.doc)} (${esc(f.tipo)})</td></tr>`).join("") : "")
      + (quitados.length ? `<tr><td colspan="5" style="background:#F2F2F2"><b>Quitados del cotejo</b> (no cuentan):</td></tr>`
        + quitados.map(f => `<tr style="background:#FAFAFA;color:#777"><td>${esc(f.texto)}</td><td style="text-align:right">${money(f.importe)}</td><td colspan="2"><button type="button" class="split-btn" onclick="cotejoSapRegresar('${q(f.doc)}')">↩ Regresar</button></td><td style="font-size:12px">${esc(f.doc)} (${esc(f.tipo)})</td></tr>`).join("") : "")
      + `</tbody></table><p><button type="button" class="split-btn" onclick="cotejoSapExcel()">⬇️ Bajar este cotejo en Excel</button></p>`;
  }

  window.cotejoSapExcel = function () {
    if (!ultimo || !window.XLSX) return;
    const [y, m] = document.getElementById("cotejoSapMes").value.split("-").map(Number);
    const { filas, sinEmp } = cotejar(ultimo, y, m);
    const datos = [["Empleado", "SAP", "Sistema", "Diferencia", "Documentos SAP"]]
      .concat(filas.map(f => [f.nombre, f.sap, f.sis, f.dif, f.docs.map(d => d.doc + (d.tipo ? " " + d.tipo : "") + " " + d.importe.toFixed(2)).join(", ")]))
      .concat(sinEmp.map(f => ["(sin empleado) " + f.texto, f.importe, "", "", f.doc + " " + f.tipo]));
    const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(datos);
    ws["!cols"] = [{ wch: 40 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, ws, "Cotejo");
    XLSX.writeFile(wb, `Cotejo SAP ${MESES[m]} ${y}.xlsx`);
  };

  window.cotejoSapSubir = function (input) {
    const f = input.files && input.files[0];
    if (!f) return;
    const res = document.getElementById("cotejoSapRes");
    res.innerHTML = "<p>Leyendo…</p>";
    const r = new FileReader();
    r.onload = e => {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array", cellDates: true });
        ultimo = leer(wb.Sheets[wb.SheetNames[0]]);
        // Mes: el de la mayoría de los documentos (Posting Date)
        const cuenta = {};
        ultimo.forEach(x => { if (x.fecha) { const k = x.fecha.y + "-" + x.fecha.m; cuenta[k] = (cuenta[k] || 0) + 1; } });
        const k = Object.keys(cuenta).sort((a, b) => cuenta[b] - cuenta[a])[0];
        if (k) { llenarMeses(); document.getElementById("cotejoSapMes").value = k; }
        pintar();
      } catch (err) { res.innerHTML = `<p style="color:#A33">${esc(err.message || String(err))}</p>`; }
      input.value = "";
    };
    r.readAsArrayBuffer(f);
  };

  function llenarMeses() {
    const sel = document.getElementById("cotejoSapMes"); if (!sel) return;
    const antes = sel.value, hoy = new Date(), op = [];
    for (let i = 0; i < 24; i++) { const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1); op.push(`<option value="${d.getFullYear()}-${d.getMonth()}">${MESES[d.getMonth()]} ${d.getFullYear()}</option>`); }
    sel.innerHTML = op.join("");
    if (antes) sel.value = antes; else { const d = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1); sel.value = d.getFullYear() + "-" + d.getMonth(); }
  }

  function montar() {
    if (document.getElementById("cotejoSap")) return;
    const body = document.getElementById("control"), tabla = body && body.closest("table"), caja = tabla && tabla.closest(".box");
    if (!caja) return;
    const div = document.createElement("div");
    div.className = "box"; div.id = "cotejoSap"; div.style.overflowX = "auto";
    div.innerHTML = `<h3>Cotejar con SAP</h3>
      <p style="margin:4px 0 10px;color:#556">Sube el reporte de partidas del vendor de la tarjeta (4010762) bajado de SAP en Excel. El sistema junta los documentos por empleado (por el nombre del texto, incluidas las MIROs) y los compara con los gastos del mes.</p>
      <label><b>Mes:</b> <select id="cotejoSapMes" onchange="window.__cotejoSapPintar()"></select></label>
      <label class="split-btn" style="display:inline-block;margin-left:10px">⬆️ Subir reporte de SAP<input type="file" accept=".xlsx,.xls,.csv" style="display:none" onchange="cotejoSapSubir(this)"></label>
      <div id="cotejoSapRes"></div>`;
    caja.parentNode.insertBefore(div, caja.nextSibling);
    llenarMeses();
  }
  window.__cotejoSapPintar = pintar;

  const previo = window.render || render;
  window.render = render = function () { previo(); montar(); if (ultimo) pintar(); };
  montar();
})();
