// Reporte mensual de tarjeta de crédito (Monthly Credit Card Report).
// Empleado: descarga su reporte en Excel o PDF, lo firma electrónicamente y lo envía.
// Administradora: recibe los reportes en el sistema y descarga un solo PDF con el reporte y todos los comprobantes.
// El PDF se arma al momento de descargarlo con los comprobantes que ya están guardados: no se guarda ningún archivo extra.
(function () {
  const LIBS = {
    exceljs: "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js",
    pdflib: "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"
  };
  const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const PIZARRA = [0x1D, 0x3B, 0x45];
  let mesElegido = "";
  let misEnvios = [];
  let recibidos = [];
  let cargado = false;
  let delEquipo = [];
  let cargadoJefe = false;
  const CON_JEFE = "Por autorizar jefe";

  // ---------- Utilidades ----------
  function session() { try { return JSON.parse(sessionStorage.getItem("controlGastosSession") || "null"); } catch (e) { return null; } }
  const esEmpleado = () => session()?.role === "Empleado" && !!session()?.employee;
  const esAdmin = () => session()?.role === "Administrador";
  const esJefe = () => session()?.role === "Empleado" && !!session()?.isBoss;
  const q = v => String(v || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");

  function cargarScript(url) {
    return new Promise((ok, mal) => {
      if (document.querySelector(`script[src="${url}"]`)) {
        const esperar = () => (url.includes("exceljs") ? window.ExcelJS : window.PDFLib) ? ok() : setTimeout(esperar, 100);
        return esperar();
      }
      const sc = document.createElement("script");
      sc.src = url; sc.onload = () => ok(); sc.onerror = () => mal(new Error("No se pudo cargar " + url));
      document.head.appendChild(sc);
    });
  }

  // Mes según la Posting Date del estado de cuenta (si no la tiene, usa la Tran Date).
  function periodo(x) {
    if (/^\d{4}-\d{2}$/.test(String(x.statementPeriod || ""))) return x.statementPeriod;
    const t = String(x.postingDate || x.date || "").trim();
    let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + "-" + m[1].padStart(2, "0");
    m = t.match(/^(\d{4})-(\d{1,2})/);
    if (m) return m[1] + "-" + m[2].padStart(2, "0");
    return "";
  }
  const etiquetaMes = p => { const [y, m] = p.split("-"); return (MESES[Number(m) - 1] || m) + " " + y; };
  function fechaOrden(d) {
    const m = String(d || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? m[3] + m[1].padStart(2, "0") + m[2].padStart(2, "0") : String(d || "");
  }
  function ultimoDia(p) { const [y, m] = p.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  const mmddyyyy = (p, d) => { const [y, m] = p.split("-"); return m + "/" + String(d).padStart(2, "0") + "/" + y; };
  const dinero = n => Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function fechaHora(iso) { if (!iso) return ""; const d = new Date(iso); return d.toLocaleDateString("es-MX") + " " + d.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }); }

  function codigoCuenta(nombre) { const a = (s.accounts || []).find(a => a.name === nombre); return a ? String(a.code || "") : ""; }
  function ubicacion(lineas) {
    let fl = 0, tx = 0;
    lineas.forEach(l => (l.centers || "").split(" + ").forEach(c => { if (/\bFL\b/i.test(c)) fl++; if (/\bTX\b/i.test(c)) tx++; }));
    return fl > tx ? "Florida" : tx > fl ? "Texas" : (fl ? "Florida / Texas" : "");
  }

  // Arma los datos del reporte a partir de los gastos del mes.
  function armarReporte(p) {
    const sess = session() || {};
    const gastos = (s.expenses || []).filter(x => periodo(x) === p).sort((a, b) => fechaOrden(a.date).localeCompare(fechaOrden(b.date)));
    const lineas = gastos.map(x => ({
      id: x.id || x._firestoreId || "",
      date: x.date || "",
      amount: Number(x.amount || 0),
      place: x.supplier || x.merchant || "",
      description: x.concept || "",
      accountCode: codigoCuenta(x.account),
      accountName: x.account || "",
      centers: (x.centerSplits && x.centerSplits.length) ? x.centerSplits.map(c => c.center).join(" + ") : (x.center || ""),
      receiptPath: x.receiptPath || "",
      receiptNA: !x.receiptPath && x.receiptNA ? (x.receiptNAReason || "") : "",
      status: expenseStatus(x)
    }));
    return {
      period: p,
      from: mmddyyyy(p, 1),
      to: mmddyyyy(p, ultimoDia(p)),
      employee: sess.employee || sess.name || "",
      email: sess.user || "",
      supervisor: (gastos.find(x => x.bossName) || {}).bossName || "",
      department: sess.dept || "",
      location: ubicacion(lineas),
      purpose: "All",
      lines: lineas,
      count: lineas.length,
      total: Math.round(lineas.reduce((t, l) => t + l.amount, 0) * 100) / 100
    };
  }

  function revisar(rep) {
    const sinClasificar = rep.lines.filter(l => l.status === "Pendiente de clasificar").length;
    const autorizacion = rep.lines.filter(l => /autorizaci|Rechazado/i.test(l.status)).length;
    const sinPdf = rep.lines.filter(l => !l.receiptPath && !l.receiptNA && l.amount > 0).length;
    return { sinClasificar, autorizacion, sinPdf, bloquea: sinClasificar > 0 || autorizacion > 0 };
  }

  async function logo() {
    try { const r = await fetch("logo.jpg"); if (!r.ok) return null; return new Uint8Array(await r.arrayBuffer()); } catch (e) { return null; }
  }
  function nombreArchivo(rep, ext) {
    return ((rep.fileTitle || "Credit Card Report") + " " + rep.employee + " " + rep.period).replace(/[^a-zA-Z0-9 _-]/g, "").replace(/\s+/g, "_") + "." + ext;
  }
  function descargar(bytes, nombre, tipo) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([bytes], { type: tipo }));
    a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function aFecha(d) {
    const m = String(d || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? new Date(Date.UTC(+m[3], +m[1] - 1, +m[2])) : d;
  }

  // ---------- Excel ----------
  async function excel(rep) {
    await cargarScript(LIBS.exceljs);
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Credit Card Report", { pageSetup: { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .3, footer: .3 } } });
    ws.columns = [{ width: 17 }, { width: 14 }, { width: 32 }, { width: 46 }, { width: 16 }];
    const fuente = { name: "Arial", size: 10 };
    const negrita = { ...fuente, bold: true };
    const borde = { style: "thin", color: { argb: "FFD9E2E0" } };
    const img = await logo();
    if (img) {
      const id = wb.addImage({ buffer: img, extension: "jpeg" });
      ws.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: 220, height: 61 } });
    }
    ws.getRow(1).height = 26; ws.getRow(2).height = 26;
    ws.getCell("D1").value = rep.title || "Monthly Credit Card Report";
    ws.getCell("D1").font = { name: "Arial", size: 16, bold: true, color: { argb: "FF1D3B45" } };
    ws.getCell("D2").value = "Period: " + rep.from + " to " + rep.to;
    ws.getCell("D2").font = negrita;

    const info = [["Employee Name:", rep.employee, "Supervisor Name:", rep.supervisor],
                  ["Email:", rep.email, "Department:", rep.department],
                  ["Purpose:", rep.purpose, "Location:", rep.location]];
    info.forEach((f, i) => {
      const r = ws.getRow(4 + i);
      r.getCell(1).value = f[0]; r.getCell(1).font = negrita;
      r.getCell(2).value = f[1]; ws.mergeCells(4 + i, 2, 4 + i, 3);
      r.getCell(4).value = f[2] + " " + (f[3] || ""); r.getCell(4).font = fuente;
      r.getCell(2).font = fuente;
    });

    const enc = ws.getRow(8);
    ["Date", "Amount", "Place", "Description", "Account #"].forEach((t, i) => {
      const c = enc.getCell(i + 1);
      c.value = t; c.font = { ...negrita, color: { argb: "FFFFFFFF" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D3B45" } };
      c.alignment = { horizontal: i === 1 ? "right" : "left", vertical: "middle" };
    });
    enc.height = 20;
    const primera = 9;
    rep.lines.forEach((l, i) => {
      const r = ws.getRow(primera + i);
      r.getCell(1).value = aFecha(l.date); r.getCell(1).numFmt = "mm/dd/yyyy";
      r.getCell(2).value = l.amount; r.getCell(2).numFmt = "#,##0.00;[Red]-#,##0.00";
      r.getCell(3).value = l.place; r.getCell(3).alignment = { indent: 1 };
      r.getCell(4).value = l.receiptNA ? (l.description ? l.description + " — " : "") + "No receipt: " + l.receiptNA : l.description;
      r.getCell(5).value = l.accountCode && /^\d+$/.test(l.accountCode) ? Number(l.accountCode) : l.accountCode;
      for (let c = 1; c <= 5; c++) { r.getCell(c).font = fuente; r.getCell(c).border = { bottom: borde }; if (i % 2) r.getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7FAF9" } }; }
    });
    const ultima = primera + Math.max(rep.lines.length, 1) - 1;
    const tot = ws.getRow(ultima + 1);
    tot.getCell(1).value = "Total"; tot.getCell(1).font = negrita;
    tot.getCell(2).value = { formula: `SUM(B${primera}:B${ultima})`, result: rep.total };
    tot.getCell(2).numFmt = "#,##0.00"; tot.getCell(2).font = negrita;
    tot.getCell(1).border = tot.getCell(2).border = { top: { style: "medium", color: { argb: "FF1D3B45" } } };

    let f = ultima + 3;
    ws.getCell(f, 1).value = "I certify that the above information is accurate and complete."; ws.getCell(f, 1).font = negrita;
    ws.getCell(f, 5).value = "All amounts in USD"; ws.getCell(f, 5).font = { ...fuente, italic: true };
    f += 2;
    const firma = rep.signedName ? `Signed electronically by ${rep.signedName} (${rep.email}) on ${fechaHora(rep.signedAt)}` : "";
    ws.getCell(f, 1).value = firma || rep.employee; ws.getCell(f, 1).font = { ...negrita, color: { argb: firma ? "FF2F7A68" : "FF1F2B2E" } };
    if (rep.bossApprovedName) {
      ws.getCell(f, 4).value = `Approved electronically by ${rep.bossApprovedName}`;
      ws.getCell(f, 4).font = { ...negrita, color: { argb: "FF2F7A68" } };
      ws.getCell(f, 5).value = fechaHora(rep.bossApprovedAt);
      ws.getCell(f, 5).font = { ...fuente, color: { argb: "FF2F7A68" } };
    }
    ws.getCell(f + 1, 1).value = "Employee Signature"; ws.getCell(f + 1, 4).value = "Supervisor Approval";
    ws.getCell(f + 1, 5).value = "Date";
    f += 4;
    ws.getCell(f + 1, 1).value = "Finance"; ws.getCell(f + 1, 4).value = "Director of Administration"; ws.getCell(f + 1, 5).value = "Date";
    [f - 3, f + 1].forEach(r => [1, 4, 5].forEach(c => { const cel = ws.getCell(r, c); cel.font = negrita; cel.border = { top: { style: "thin", color: { argb: "FF5F6E70" } } }; }));

    const buf = await wb.xlsx.writeBuffer();
    descargar(buf, nombreArchivo(rep, "xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  }

  // ---------- PDF con comprobantes ----------
  // Descarga el comprobante igual que el botón "Ver PDF": pide un enlace firmado y lo baja.
  async function comprobante(path) {
    const cfg = window.SUPABASE_CONFIG;
    const u = window.firebaseAuth && window.firebaseAuth.currentUser;
    if (!cfg || !u) throw new Error("Sesión no activa");
    const token = await u.getIdToken(false);
    const h = { apikey: cfg.publishableKey, Authorization: "Bearer " + token, "Content-Type": "application/json" };
    const r = await fetch(cfg.url + "/storage/v1/object/sign/comprobantes/" + path, { method: "POST", headers: h, body: JSON.stringify({ expiresIn: 120 }) });
    if (!r.ok) throw new Error("Permiso " + r.status + " " + (await r.text()).slice(0, 120));
    const data = await r.json();
    let url = data.signedURL || data.signedUrl || "";
    if (!url) throw new Error("Sin enlace firmado");
    if (!/^https?:/.test(url)) url = cfg.url + "/storage/v1" + (url.startsWith("/") ? "" : "/") + url;
    const archivo = await fetch(url);
    if (!archivo.ok) throw new Error("Descarga " + archivo.status);
    return new Uint8Array(await archivo.arrayBuffer());
  }

  async function pdf(rep, conComprobantes, aviso) {
    await cargarScript(LIBS.pdflib);
    const { PDFDocument, StandardFonts, rgb } = PDFLib;
    const docu = await PDFDocument.create();
    docu.setTitle((rep.title || "Monthly Credit Card Report") + " - " + rep.employee + " - " + rep.period);
    const reg = await docu.embedFont(StandardFonts.Helvetica);
    const neg = await docu.embedFont(StandardFonts.HelveticaBold);
    const piz = rgb(PIZARRA[0] / 255, PIZARRA[1] / 255, PIZARRA[2] / 255);
    const gris = rgb(.37, .43, .44), linea = rgb(.85, .89, .88), verde = rgb(.18, .48, .41);
    const limpio = t => String(t ?? "").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, "-").replace(/[^\x20-\xFF]/g, "?");
    const corto = (t, f, tam, ancho) => { t = limpio(t); if (f.widthOfTextAtSize(t, tam) <= ancho) return t; while (t.length && f.widthOfTextAtSize(t + "...", tam) > ancho) t = t.slice(0, -1); return t + "..."; };
    const W = 612, H = 792, M = 40;
    const cols = [{ t: "Date", x: M, w: 62 }, { t: "Amount", x: M + 62, w: 66, der: true }, { t: "Place", x: M + 140, w: 132 }, { t: "Description", x: M + 276, w: 172 }, { t: "Account #", x: M + 452, w: 80 }];
    const imgBytes = await logo();
    const img = imgBytes ? await docu.embedJpg(imgBytes) : null;
    let pag, y, n = 0;

    function pie(p) {
      n++;
      p.drawText("All amounts listed in USD", { x: M, y: 24, size: 8, font: reg, color: gris });
      p.drawText("Page " + n, { x: W - M - 40, y: 24, size: 8, font: reg, color: gris });
      if (!rep.signedName) p.drawText("DRAFT - NOT SIGNED", { x: W / 2 - 60, y: 24, size: 8, font: neg, color: rgb(.66, .45, .12) });
    }
    function encabezadoTabla() {
      pag.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 18, color: piz });
      cols.forEach(c => {
        const ancho = neg.widthOfTextAtSize(c.t, 9);
        pag.drawText(c.t, { x: c.der ? c.x + c.w - ancho - 4 : c.x + 4, y: y + 1, size: 9, font: neg, color: rgb(1, 1, 1) });
      });
      y -= 20;
    }
    function nuevaPagina(primera, sinTabla) {
      if (pag) pie(pag);
      pag = docu.addPage([W, H]);
      y = H - M;
      if (primera) {
        if (img) { const e = img.scale(110 / img.width); pag.drawImage(img, { x: M, y: y - e.height, width: e.width, height: e.height }); }
        pag.drawText(rep.title || "Monthly Credit Card Report", { x: W - M - neg.widthOfTextAtSize(rep.title || "Monthly Credit Card Report", 16), y: y - 16, size: 16, font: neg, color: piz });
        const per = "Period: " + rep.from + " to " + rep.to;
        pag.drawText(per, { x: W - M - reg.widthOfTextAtSize(per, 10), y: y - 32, size: 10, font: reg, color: gris });
        y -= 50;
        pag.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1.5, color: rgb(.72, .58, .35) });
        y -= 18;
        const datos = [["Employee Name", rep.employee, "Supervisor Name", rep.supervisor], ["Email", rep.email, "Department", rep.department], ["Purpose", rep.purpose, "Location", rep.location]];
        datos.forEach(d => {
          pag.drawText(d[0] + ":", { x: M, y, size: 9, font: neg, color: piz });
          pag.drawText(corto(d[1], reg, 9, 170), { x: M + 82, y, size: 9, font: reg });
          pag.drawText(d[2] + ":", { x: M + 280, y, size: 9, font: neg, color: piz });
          pag.drawText(corto(d[3], reg, 9, 160), { x: M + 372, y, size: 9, font: reg });
          y -= 15;
        });
        y -= 10;
        pag.drawText("Explanation by day of business purpose", { x: M, y, size: 11, font: neg, color: piz });
        y -= 20;
      } else {
        pag.drawText((rep.title || "Monthly Credit Card Report") + " - " + limpio(rep.employee) + (rep.period ? " - " + etiquetaMes(rep.period) : ""), { x: M, y: y - 10, size: 9, font: neg, color: piz });
        y -= 30;
      }
      if (!sinTabla) encabezadoTabla();
    }

    nuevaPagina(true);
    rep.lines.forEach((l, i) => {
      if (y < 70) nuevaPagina(false);
      if (i % 2) pag.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 15, color: rgb(.97, .98, .98) });
      const vals = [l.date, dinero(l.amount), l.place, (l.receiptNA ? "(No receipt) " : "") + (l.note ? "(See note) " : "") + l.description, l.accountCode];
      cols.forEach((c, k) => {
        const t = corto(vals[k], reg, 8.5, c.w - 8);
        const ancho = reg.widthOfTextAtSize(t, 8.5);
        pag.drawText(t, { x: c.der ? c.x + c.w - ancho - 4 : c.x + 4, y, size: 8.5, font: reg, color: l.amount < 0 && k === 1 ? rgb(.63, .23, .23) : rgb(.12, .17, .18) });
      });
      y -= 15;
    });
    if (y < 230) nuevaPagina(false, true);
    pag.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 1, color: piz });
    pag.drawText("Total", { x: M + 4, y: y - 6, size: 10, font: neg, color: piz });
    const totTxt = dinero(rep.total);
    pag.drawText(totTxt, { x: cols[1].x + cols[1].w - neg.widthOfTextAtSize(totTxt, 10) - 4, y: y - 6, size: 10, font: neg, color: piz });
    pag.drawText(rep.count + " transactions", { x: cols[2].x + 4, y: y - 6, size: 9, font: reg, color: gris });
    y -= 40;
    pag.drawText("I certify that the above information is accurate and complete.", { x: M, y, size: 10, font: neg });
    y -= 36;
    if (rep.signedName) {
      pag.drawText(corto("Signed electronically by " + rep.signedName, neg, 9, 280), { x: M, y: y + 16, size: 9, font: neg, color: verde });
      pag.drawText(corto(rep.email, reg, 8, 280), { x: M, y: y + 5, size: 8, font: reg, color: verde });
      pag.drawText(limpio(fechaHora(rep.signedAt)), { x: M + 330, y: y + 5, size: 9, font: reg, color: verde });
    }
    const firmas = (yy, a, b) => {
      [[M, 280, a], [M + 330, 90, "Date"]].forEach(([x, w, t]) => { pag.drawLine({ start: { x, y: yy }, end: { x: x + w, y: yy }, thickness: .6, color: gris }); pag.drawText(t, { x, y: yy - 11, size: 8, font: neg, color: gris }); });
      if (b) [[M + 440, 92, b]].forEach(([x, w, t]) => { pag.drawLine({ start: { x, y: yy }, end: { x: x + w, y: yy }, thickness: .6, color: gris }); pag.drawText(t, { x, y: yy - 11, size: 8, font: neg, color: gris }); });
    };
    firmas(y, "Employee Signature", "");
    y -= 42;
    if (rep.bossApprovedName) {
      pag.drawText(corto("Approved electronically by " + rep.bossApprovedName, neg, 9, 280), { x: M, y: y + 16, size: 9, font: neg, color: verde });
      pag.drawText(corto(rep.bossApprovedBy, reg, 8, 280), { x: M, y: y + 5, size: 8, font: reg, color: verde });
      pag.drawText(limpio(fechaHora(rep.bossApprovedAt)), { x: M + 330, y: y + 5, size: 9, font: reg, color: verde });
    }
    firmas(y, "Supervisor Approval", "");
    y -= 42; firmas(y, "Finance", "");
    y -= 42; firmas(y, "Director of Administration", "");
    pie(pag);

    // Gastos sin comprobante, con su motivo (queda cubierto por la firma)
    const sinRecibo = rep.lines.filter(l => !l.receiptPath && l.receiptNA);
    if (sinRecibo.length) {
      pag = docu.addPage([W, H]); y = H - M;
      pag.drawText("Missing Receipt Statement", { x: M, y: y - 16, size: 16, font: neg, color: piz });
      pag.drawText(corto(limpio(rep.employee) + (rep.period ? " - " + etiquetaMes(rep.period) : ""), reg, 10, W - 2 * M), { x: M, y: y - 32, size: 10, font: reg, color: gris });
      y -= 50;
      pag.drawText("The following expenses have no receipt. The reason given by the employee is shown for each one.", { x: M, y, size: 9, font: reg, color: gris });
      y -= 20;
      const cs = [{ t: "Date", x: M, w: 62 }, { t: "Amount", x: M + 62, w: 66, der: true }, { t: "Place", x: M + 140, w: 130 }, { t: "Reason", x: M + 274, w: W - M - (M + 274) }];
      const encab = () => {
        pag.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 18, color: piz });
        cs.forEach(c => { const an = neg.widthOfTextAtSize(c.t, 9); pag.drawText(c.t, { x: c.der ? c.x + c.w - an - 4 : c.x + 4, y: y + 1, size: 9, font: neg, color: rgb(1, 1, 1) }); });
        y -= 20;
      };
      encab();
      let suma = 0;
      sinRecibo.forEach((l, i) => {
        // el motivo puede ocupar varias líneas
        const palabras = limpio(l.receiptNA).split(/\s+/), lineas = []; let act = "";
        palabras.forEach(p => { const prueba = act ? act + " " + p : p; if (reg.widthOfTextAtSize(prueba, 8.5) > cs[3].w - 8 && act) { lineas.push(act); act = p; } else act = prueba; });
        if (act) lineas.push(act);
        const alto = 15 * Math.max(1, lineas.length);
        if (y - alto < 90) { pie(pag); pag = docu.addPage([W, H]); y = H - M - 20; encab(); }
        if (i % 2) pag.drawRectangle({ x: M, y: y - alto + 11, width: W - 2 * M, height: alto, color: rgb(.97, .98, .98) });
        [l.date, dinero(l.amount), l.place].forEach((v, k) => { const c = cs[k], tx = corto(v, reg, 8.5, c.w - 8), an = reg.widthOfTextAtSize(tx, 8.5); pag.drawText(tx, { x: c.der ? c.x + c.w - an - 4 : c.x + 4, y, size: 8.5, font: reg }); });
        lineas.forEach((ln, k) => pag.drawText(ln, { x: cs[3].x + 4, y: y - 15 * k, size: 8.5, font: reg }));
        suma += Number(l.amount || 0);
        y -= alto;
      });
      pag.drawLine({ start: { x: M, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 1, color: piz });
      pag.drawText("Total without receipt", { x: M + 4, y: y - 6, size: 10, font: neg, color: piz });
      const st = dinero(suma);
      pag.drawText(st, { x: cs[2].x + cs[2].w - neg.widthOfTextAtSize(st, 10) - 4, y: y - 6, size: 10, font: neg, color: piz });
      y -= 36;
      pag.drawText("I certify that these expenses were incurred for business purposes and that the receipts are not available for the reasons stated.", { x: M, y, size: 8.5, font: neg, maxWidth: W - 2 * M, lineHeight: 11 });
      y -= 30;
      if (rep.signedName) {
        pag.drawText(corto("Signed electronically by " + rep.signedName, neg, 9, 280), { x: M, y, size: 9, font: neg, color: verde });
        pag.drawText(limpio(fechaHora(rep.signedAt)), { x: M + 330, y, size: 9, font: reg, color: verde });
      }
      if (rep.bossApprovedName) {
        y -= 16;
        pag.drawText(corto("Approved electronically by " + rep.bossApprovedName, neg, 9, 280), { x: M, y, size: 9, font: neg, color: verde });
        pag.drawText(limpio(fechaHora(rep.bossApprovedAt)), { x: M + 330, y, size: 9, font: reg, color: verde });
      }
      pie(pag);
    }

    // Notas del empleado (ej. por qué el comprobante no cuadra con el importe)
    const conNota = rep.lines.filter(l => l.note);
    if (conNota.length) {
      pag = docu.addPage([W, H]); y = H - M;
      pag.drawText("Employee Notes", { x: M, y: y - 16, size: 16, font: neg, color: piz });
      pag.drawText(corto(limpio(rep.employee) + (rep.period ? " - " + etiquetaMes(rep.period) : ""), reg, 10, W - 2 * M), { x: M, y: y - 32, size: 10, font: reg, color: gris });
      y -= 50;
      pag.drawText("Notes written by the employee for these expenses (for example, when the receipt does not match the amount).", { x: M, y, size: 9, font: reg, color: gris });
      y -= 20;
      const cs = [{ t: "Date", x: M, w: 62 }, { t: "Amount", x: M + 62, w: 66, der: true }, { t: "Place", x: M + 140, w: 130 }, { t: "Note", x: M + 274, w: W - M - (M + 274) }];
      const encab = () => {
        pag.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 18, color: piz });
        cs.forEach(c => { const an = neg.widthOfTextAtSize(c.t, 9); pag.drawText(c.t, { x: c.der ? c.x + c.w - an - 4 : c.x + 4, y: y + 1, size: 9, font: neg, color: rgb(1, 1, 1) }); });
        y -= 20;
      };
      encab();
      conNota.forEach((l, i) => {
        const palabras = limpio(l.note).split(/\s+/), lineas = []; let act = "";
        palabras.forEach(p => { const prueba = act ? act + " " + p : p; if (reg.widthOfTextAtSize(prueba, 8.5) > cs[3].w - 8 && act) { lineas.push(act); act = p; } else act = prueba; });
        if (act) lineas.push(act);
        const alto = 15 * Math.max(1, lineas.length);
        if (y - alto < 70) { pie(pag); pag = docu.addPage([W, H]); y = H - M - 20; encab(); }
        if (i % 2) pag.drawRectangle({ x: M, y: y - alto + 11, width: W - 2 * M, height: alto, color: rgb(.97, .98, .98) });
        [l.date, dinero(l.amount), l.place].forEach((v, k) => { const c = cs[k], tx = corto(v, reg, 8.5, c.w - 8), an = reg.widthOfTextAtSize(tx, 8.5); pag.drawText(tx, { x: c.der ? c.x + c.w - an - 4 : c.x + 4, y, size: 8.5, font: reg }); });
        lineas.forEach((ln, k) => pag.drawText(ln, { x: cs[3].x + 4, y: y - 15 * k, size: 8.5, font: reg }));
        y -= alto;
      });
      pie(pag);
    }

    if (conComprobantes) {
      const conPdf = rep.lines.filter(l => l.receiptPath);
      for (let i = 0; i < conPdf.length; i++) {
        const l = conPdf[i];
        if (aviso) aviso("Agregando comprobante " + (i + 1) + " de " + conPdf.length + "...");
        const etiqueta = "Receipt: " + l.date + "  " + l.place + "  USD " + dinero(l.amount);
        try {
          const origen = await PDFDocument.load(await comprobante(l.receiptPath), { ignoreEncryption: true });
          const paginas = await docu.copyPages(origen, origen.getPageIndices());
          paginas.forEach((p, k) => {
            docu.addPage(p);
            if (k === 0) {
              const ancho = reg.widthOfTextAtSize(limpio(etiqueta), 8) + 10;
              p.drawRectangle({ x: 8, y: 8, width: Math.min(ancho, p.getWidth() - 16), height: 14, color: rgb(1, 1, 1), opacity: .9 });
              p.drawText(corto(etiqueta, reg, 8, p.getWidth() - 26), { x: 13, y: 12, size: 8, font: reg, color: piz });
              // Nota del empleado arriba del comprobante, en un recuadro amarillo
              if (l.note) {
                const anchoMax = p.getWidth() - 16, palabras = limpio("Note: " + l.note).split(/\s+/), lineas = []; let act = "";
                palabras.forEach(w => { const prueba = act ? act + " " + w : w; if (neg.widthOfTextAtSize(prueba, 9) > anchoMax - 12 && act) { lineas.push(act); act = w; } else act = prueba; });
                if (act) lineas.push(act);
                const alto = 12 * lineas.length + 8, tope = p.getHeight() - 8;
                p.drawRectangle({ x: 8, y: tope - alto, width: anchoMax, height: alto, color: rgb(1, .96, .7), opacity: .95, borderColor: rgb(.85, .65, .1), borderWidth: 1 });
                lineas.forEach((ln, j) => p.drawText(ln, { x: 14, y: tope - 14 - 12 * j, size: 9, font: neg, color: rgb(.35, .25, 0) }));
              }
            }
          });
        } catch (e) {
          console.error("Comprobante no incluido", l, e);
          const p = docu.addPage([W, H]);
          p.drawText("No se pudo incluir este comprobante:", { x: M, y: H - 80, size: 12, font: neg, color: rgb(.63, .23, .23) });
          p.drawText(corto(etiqueta, reg, 10, W - 2 * M), { x: M, y: H - 100, size: 10, font: reg });
          p.drawText(corto("Detalle: " + (e && e.message ? e.message : e), reg, 8, W - 2 * M), { x: M, y: H - 118, size: 8, font: reg, color: gris });
        }
      }
    }
    return await docu.save();
  }

  // ---------- Empleado ----------
  function estadoEnvio(p) { return misEnvios.find(r => r.period === p); }
  function bloqueados() { return new Set(misEnvios.filter(r => r.status === "Enviado" || r.status === "Aceptado" || r.status === CON_JEFE).map(r => r.period)); }

  // Los gastos de un mes ya enviado quedan solo de lectura para el empleado.
  function bloquearFilas() {
    if (!esEmpleado()) return;
    const meses = bloqueados();
    const body = document.getElementById("expenses");
    if (!body) return;
    [...body.children].forEach((tr, i) => {
      const x = s.expenses[i];
      const cerrado = !!(x && meses.has(periodo(x)));
      tr.querySelectorAll("input,select,button").forEach(el => { el.disabled = cerrado; el.title = cerrado ? "Este mes ya se envió firmado" : ""; });
      tr.querySelectorAll("label").forEach(el => { el.style.pointerEvents = cerrado ? "none" : ""; el.style.opacity = cerrado ? ".45" : ""; });
      tr.style.opacity = cerrado ? ".8" : "";
    });
    // Aviso arriba de la tabla con los meses cerrados
    const sec = document.getElementById("gastos");
    if (!sec) return;
    let aviso = document.getElementById("avisoMesCerrado");
    if (!meses.size) { if (aviso) aviso.remove(); return; }
    if (!aviso) { aviso = document.createElement("div"); aviso.id = "avisoMesCerrado"; aviso.className = "box"; aviso.style.cssText = "border-left:4px solid #B8955A;padding:10px 14px"; const h = sec.querySelector("p"); if (h) h.after(aviso); else sec.prepend(aviso); }
    aviso.innerHTML = "🔒 <b>" + [...meses].sort().map(etiquetaMes).join(", ") + "</b>: reporte ya firmado y enviado. Esos gastos ya no se pueden modificar; si necesitas corregir algo, pide que te devuelvan el reporte.";
  }

  async function refrescarEnvios() {
    try { misEnvios = window.misReportesMensuales ? await window.misReportesMensuales() : []; } catch (e) { console.error(e); misEnvios = []; }
    pintarEmpleado(); pintarInicio(); bloquearFilas();
  }

  function pintarEmpleado() {
    if (!esEmpleado()) return;
    const sec = document.getElementById("employeeReports");
    if (!sec) return;
    let box = document.getElementById("reporteMensualBox");
    if (!box) { box = document.createElement("div"); box.className = "box"; box.id = "reporteMensualBox"; sec.appendChild(box); }
    const meses = [...new Set((s.expenses || []).map(periodo).filter(Boolean))].sort().reverse();
    if (!mesElegido || !meses.includes(mesElegido)) mesElegido = meses[0] || "";
    if (!mesElegido) { box.innerHTML = "<h3>Reporte mensual de tarjeta</h3><p>Todavía no tienes gastos.</p>"; return; }
    const rep = armarReporte(mesElegido), rev = revisar(rep), envio = estadoEnvio(mesElegido);
    const enviado = envio && (envio.status === "Enviado" || envio.status === "Aceptado" || envio.status === CON_JEFE);
    const avisos = [];
    if (rev.sinClasificar) avisos.push(`<li style="color:#A13A3A">${rev.sinClasificar} gasto(s) sin clasificar (concepto, cuenta o centro de costos).</li>`);
    if (rev.autorizacion) avisos.push(`<li style="color:#A13A3A">${rev.autorizacion} gasto(s) con autorización pendiente o rechazada.</li>`);
    if (rev.sinPdf) avisos.push(`<li style="color:#A9741F">${rev.sinPdf} gasto(s) sin comprobante PDF.</li>`);
    let estado = "";
    if (envio && envio.status === CON_JEFE) estado = `<p style="color:#A9741F"><b>⏳ Firmado y enviado a ${esc(envio.bossName || "tu jefe")} para su autorización</b> el ${fechaHora(envio.signedAt)}. Cuando lo autorice, pasará a Cuentas por Pagar. Ya no se pueden modificar los gastos de este mes.</p>`;
    else if (envio && envio.status === "Enviado") estado = `<p style="color:#2F7A68"><b>✅ Enviado y firmado</b> el ${fechaHora(envio.signedAt)}${envio.bossApprovedName ? `, autorizado por ${esc(envio.bossApprovedName)} el ${fechaHora(envio.bossApprovedAt)}` : ""}. Ya no se pueden modificar los gastos de este mes.</p>`;
    else if (envio && envio.status === "Aceptado") estado = `<p style="color:#2F7A68"><b>✅ Aceptado por Cuentas por Pagar</b> el ${fechaHora(envio.reviewedAt)}.</p>`;
    else if (envio && envio.status === "Devuelto") estado = `<p style="color:#A13A3A"><b>↩️ Devuelto para corrección${envio.reviewedByName ? " por " + esc(envio.reviewedByName) : ""}:</b> ${esc(envio.reviewComment || "")}<br>Corrige lo necesario y vuelve a firmar y enviar.</p>`;
    box.innerHTML = `<h3>Reporte mensual de tarjeta (Monthly Credit Card Report)</h3>`
      + `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b>Mes:</b><select style="width:auto" onchange="reporteElegirMes(this.value)">`
      + meses.map(p => `<option value="${p}" ${p === mesElegido ? "selected" : ""}>${etiquetaMes(p)}</option>`).join("")
      + `</select><span><b>${rep.count}</b> movimientos · <b>USD ${dinero(rep.total)}</b></span></div>`
      + (avisos.length ? `<ul style="margin:12px 0">${avisos.join("")}</ul>` : `<p style="color:#2F7A68;margin:12px 0">Todo está clasificado y con comprobante. ✔</p>`)
      + estado
      + `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">`
      + `<button class="split-btn" onclick="reporteDescargar('xlsx')">⬇️ Descargar Excel</button>`
      + `<button class="split-btn" onclick="reporteDescargar('pdf')">⬇️ Descargar PDF con comprobantes</button>`
      + (enviado ? "" : `<button class="primary" style="width:auto;display:inline-block;${rev.bloquea ? "opacity:.55" : ""}" ${rev.bloquea ? "title=\"Primero clasifica todos los gastos y resuelve las autorizaciones\"" : ""} onclick="reporteFirmar()">✍️ Firmar y enviar</button>`)
      + `</div><div id="reporteAviso" style="margin-top:8px;color:#5F6E70"></div>`;
  }

  window.reporteElegirMes = v => { mesElegido = v; pintarEmpleado(); };

  // Lista de reportes ya enviados en la página de Inicio del empleado.
  function pintarInicio() {
    if (!esEmpleado()) return;
    const sec = document.getElementById("employeeHome");
    if (!sec) return;
    let box = document.getElementById("misReportesInicio");
    if (!box) { box = document.createElement("div"); box.className = "box"; box.id = "misReportesInicio"; box.style.marginTop = "20px"; sec.appendChild(box); }
    const lista = [...misEnvios].sort((a, b) => String(b.period).localeCompare(String(a.period)));
    const etiqueta = st => st === "Aceptado" ? '<b style="color:#2F7A68">✅ Aceptado</b>' : st === "Devuelto" ? '<b style="color:#A13A3A">↩️ Devuelto</b>' : st === CON_JEFE ? '<b style="color:#A9741F">⏳ Con tu jefe para autorizar</b>' : '<b style="color:#A9741F">📨 Enviado, en revisión</b>';
    box.innerHTML = "<h3>Mis reportes enviados</h3>"
      + (lista.length ? `<div style="overflow-x:auto"><table><thead><tr><th>Mes</th><th style="text-align:right">Movimientos</th><th style="text-align:right">Total USD</th><th>Firmado</th><th>Estado</th><th>Descargar</th></tr></thead><tbody>`
        + lista.map(r => `<tr><td><b>${etiquetaMes(r.period)}</b></td><td style="text-align:right">${r.count}</td><td style="text-align:right">${dinero(r.total)}</td>`
          + `<td>${esc(r.signedName || "")}<br><small>${fechaHora(r.signedAt)}</small></td>`
          + `<td>${etiqueta(r.status)}${r.status === "Devuelto" && r.reviewComment ? "<br><small>" + esc(r.reviewComment) + "</small>" : ""}</td>`
          + `<td style="white-space:nowrap"><button class="split-btn" onclick="reporteInicio('${q(r.id)}','pdf')">⬇️ PDF</button> <button class="split-btn" onclick="reporteInicio('${q(r.id)}','xlsx')">⬇️ Excel</button></td></tr>`).join("")
        + `</tbody></table></div>` : "<p>Todavía no has enviado ningún reporte. Cuando termines de clasificar un mes, fírmalo y envíalo desde <b>Reportes</b>.</p>")
      + `<div id="inicioReporteAviso" style="margin-top:8px;color:#5F6E70"></div>`;
  }
  window.reporteInicio = async function (id, tipo) {
    const r = misEnvios.find(x => x.id === id); if (!r) return;
    const aviso = t => { const el = document.getElementById("inicioReporteAviso"); if (el) el.textContent = t; };
    try {
      aviso("Preparando archivo...");
      if (tipo === "xlsx") await excel(r);
      else descargar(await pdf(r, true, aviso), nombreArchivo(r, "pdf"), "application/pdf");
      aviso("");
    } catch (e) { console.error(e); aviso(""); alert("No se pudo generar el archivo. " + (e.message || "")); }
  };

  window.reporteDescargar = async function (tipo) {
    const aviso = t => { const el = document.getElementById("reporteAviso"); if (el) el.textContent = t; };
    try {
      const envio = estadoEnvio(mesElegido);
      const rep = envio && envio.status !== "Devuelto" ? envio : armarReporte(mesElegido);
      aviso("Preparando archivo...");
      if (tipo === "xlsx") await excel(rep);
      else descargar(await pdf(rep, true, aviso), nombreArchivo(rep, "pdf"), "application/pdf");
      aviso("");
    } catch (e) { console.error(e); aviso(""); alert("No se pudo generar el archivo. " + (e.message || "")); }
  };

  window.reporteFirmar = function () {
    const rep = armarReporte(mesElegido), rev = revisar(rep);
    if (rev.bloquea) {
      const partes = [];
      if (rev.sinClasificar) partes.push("- " + rev.sinClasificar + " gasto(s) sin clasificar (falta concepto, cuenta o centro de costos).");
      if (rev.autorizacion) partes.push("- " + rev.autorizacion + " gasto(s) con autorización del jefe pendiente o rechazada.");
      alert("Todavía no puedes firmar el reporte de " + etiquetaMes(mesElegido) + ":\n\n" + partes.join("\n") + "\n\nCorrígelos en Mis gastos (filtra por este mes) y vuelve aquí.");
      return;
    }
    let dlg = document.getElementById("dlgFirma");
    if (!dlg) {
      dlg = document.createElement("dialog"); dlg.id = "dlgFirma";
      dlg.style.cssText = "border:0;border-radius:12px;padding:26px;width:min(460px,92vw);box-shadow:0 20px 55px rgba(0,0,0,.25)";
      document.body.appendChild(dlg);
    }
    dlg.innerHTML = `<h3 style="margin-top:0">Firmar y enviar reporte</h3>`
      + `<p><b>${etiquetaMes(rep.period)}</b> · ${rep.count} movimientos · <b>USD ${dinero(rep.total)}</b></p>`
      + (rev.sinPdf ? `<p style="color:#A9741F">Atención: ${rev.sinPdf} gasto(s) no tienen comprobante PDF.</p>` : "")
      + `<label style="display:flex;gap:8px;align-items:flex-start;margin:14px 0"><input type="checkbox" id="firmaCertifico" style="width:auto;margin-top:3px"> <span>Certifico que la información es correcta y completa (<i>I certify that the above information is accurate and complete</i>).</span></label>`
      + `<label>Escribe tu nombre completo como firma</label><input id="firmaNombre" style="width:100%;box-sizing:border-box" value="">`
      + `<p style="font-size:12px;color:#5F6E70">${session()?.jefeEmail ? `Tu reporte irá primero a <b>${esc(session().jefeNombre || "tu jefe")}</b> para su autorización y después a Cuentas por Pagar.` : "Tu reporte irá a Cuentas por Pagar."} Al enviar, los gastos de este mes quedarán bloqueados. Si hay que corregir algo, te lo devolverán.</p>`
      + `<div id="firmaError" class="login-error"></div>`
      + `<div style="display:flex;gap:10px;margin-top:14px"><button class="primary" id="firmaEnviar" style="width:auto">Firmar y enviar</button><button class="split-btn" onclick="document.getElementById('dlgFirma').close()">Cancelar</button></div>`;
    dlg.querySelector("#firmaEnviar").onclick = async () => {
      const err = dlg.querySelector("#firmaError");
      const nombre = dlg.querySelector("#firmaNombre").value.trim();
      const mostrar = m => { err.textContent = m; err.style.display = "block"; };
      if (!dlg.querySelector("#firmaCertifico").checked) return mostrar("Marca la casilla de certificación.");
      if (nombre.split(/\s+/).length < 2) return mostrar("Escribe tu nombre y apellido.");
      const boton = dlg.querySelector("#firmaEnviar"); boton.disabled = true;
      try {
        const datos = { ...armarReporte(mesElegido), signedName: nombre, signedAt: new Date().toISOString() };
        await window.enviarReporteMensual(datos);
        dlg.close();
        await refrescarEnvios();
        const sj = session() || {};
        alert("Tu reporte de " + etiquetaMes(datos.period) + " quedó firmado y enviado " + (sj.jefeEmail ? "a " + (sj.jefeNombre || "tu jefe") + " para su autorización." : "a Cuentas por Pagar."));
      } catch (e) { console.error(e); mostrar("No se pudo enviar. " + (e.code || e.message || "")); boton.disabled = false; }
    };
    dlg.showModal();
  };

  // ---------- Administradora ----------
  async function refrescarRecibidos() {
    try { recibidos = window.reportesMensualesRecibidos ? await window.reportesMensualesRecibidos() : []; } catch (e) { console.error(e); recibidos = []; }
    pintarAdmin();
  }

  let mesAdmin = "";
  window.reportesMes = m => { mesAdmin = m; pintarAdmin(); };
  // Renglón de encabezado de cada mes, con totales y el layout SAP del mes.
  function filaMes(p, lista) {
    const del = lista.filter(r => r.period === p);
    const acept = del.filter(r => r.status === "Aceptado");
    const tot = del.reduce((a, r) => a + Number(r.total || 0), 0);
    return `<tr style="background:#E6F1EE"><td colspan="7" style="padding:10px 8px"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">`
      + `<b style="font-size:16px">📅 ${etiquetaMes(p)}</b><span>${del.length} reporte(s) · USD ${dinero(tot)} · ${acept.length} aceptado(s)</span>`
      + `<button class="split-btn" style="margin-left:auto" onclick="reporteDriveMes('${p}')" title="Guarda en Google Drive (Accountspayable › Report Credit Card › año › mes) el PDF de cada reporte aceptado">📁 Guardar en Drive</button>`
      + `<button class="split-btn" onclick="reporteSapMes('${p}')" title="Un solo Excel con todos los reportes aceptados del mes">📤 Layout SAP del mes</button></div></td></tr>`;
  }

  function pintarAdmin() {
    if (!esAdmin()) return;
    const sec = document.getElementById("reportes");
    if (!sec) return;
    let box = document.getElementById("reportesRecibidosBox");
    if (!box) { box = document.createElement("div"); box.className = "box"; box.id = "reportesRecibidosBox"; sec.insertBefore(box, sec.children[1] || null); }
    const todos = [...recibidos].sort((a, b) => String(b.period).localeCompare(String(a.period)) || String(a.employee).localeCompare(String(b.employee)));
    const pendientes = todos.filter(r => r.status === "Enviado").length;
    const meses = [...new Set(todos.map(r => r.period))];
    if (mesAdmin && !meses.includes(mesAdmin)) mesAdmin = "";
    const lista = todos.filter(r => !mesAdmin || r.period === mesAdmin);
    const etiqueta = (st, r) => st === "Aceptado" ? '<b style="color:#2F7A68">Aceptado</b>' : st === "Devuelto" ? '<b style="color:#A13A3A">Devuelto</b>' : st === CON_JEFE ? `<b style="color:#5F6E70">⏳ Esperando autorización de ${esc(r.bossName || "su jefe")}</b>` : '<b style="color:#A9741F">Por revisar</b>';
    const aprobacion = r => r.bossApprovedName ? `<br><small style="color:#2F7A68">✔ Autorizó ${esc(r.bossApprovedName)} · ${fechaHora(r.bossApprovedAt)}</small>` : "";
    box.innerHTML = `<h3>📨 Reportes mensuales recibidos ${pendientes ? `(${pendientes} por revisar)` : ""}</h3>`
      + `<p>Reportes firmados por los empleados. Los de empleados con jefe asignado llegan aquí para revisión cuando el jefe los autoriza. El PDF incluye el reporte y todos sus comprobantes.</p>`
      + `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="split-btn" onclick="reportesActualizar()">🔄 Actualizar</button>`
      + `<button class="split-btn" onclick="abrirDriveTarjetas('tarjetas')" title="Abre en Google Drive la carpeta Accountspayable › Report Credit Card">📁 Report Credit Card (Drive)</button>`
      + `<button class="split-btn" onclick="abrirDriveTarjetas('ap')" title="Abre en Google Drive la carpeta Accountspayable (facturas y tarjetas)">📁 Accountspayable</button>`
      + `<b>Mes:</b><select class="expense-select" style="width:auto" onchange="reportesMes(this.value)"><option value="">Todos los meses</option>${meses.map(m => `<option value="${m}" ${m === mesAdmin ? "selected" : ""}>${etiquetaMes(m)}</option>`).join("")}</select></div>`
      + (lista.length ? `<div style="overflow-x:auto"><table style="margin-top:10px"><thead><tr><th>Empleado</th><th>Mes</th><th style="text-align:right">Movimientos</th><th style="text-align:right">Total USD</th><th>Firmado</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>`
        + lista.map((r, k) => (k === 0 || lista[k - 1].period !== r.period ? filaMes(r.period, lista) : "") + `<tr><td>${esc(r.employee)}</td><td>${etiquetaMes(r.period)}</td><td style="text-align:right">${r.count}</td><td style="text-align:right">${dinero(r.total)}</td>`
          + `<td>${esc(r.signedName)}<br><small>${fechaHora(r.signedAt)}</small>${aprobacion(r)}</td><td>${etiqueta(r.status, r)}${r.reviewComment ? "<br><small>" + (r.reviewedByName ? esc(r.reviewedByName) + ": " : "") + esc(r.reviewComment) + "</small>" : ""}</td>`
          + `<td style="white-space:nowrap"><button class="split-btn" onclick="reporteAdmin('${q(r.id)}','pdf')">⬇️ PDF</button> <button class="split-btn" onclick="reporteAdmin('${q(r.id)}','xlsx')">⬇️ Excel</button>`
          + (r.status === "Enviado" ? ` <button class="split-btn" onclick="reporteRevisar('${q(r.id)}','Aceptado')">✅ Aceptar</button> <button class="split-btn" onclick="reporteRevisar('${q(r.id)}','Devuelto')">↩️ Devolver</button>` : "")
          + ` <button class="split-btn" title="Layout para contabilizar en SAP" onclick="reporteSap('${q(r.id)}')">📤 Layout SAP</button>`
          + (r.status === "Aceptado" ? ` <button class="split-btn" title="Guardar este PDF en Google Drive" onclick="reporteDrive('${q(r.id)}')">📁</button>` : "")
          + `<span class="drive-estado" data-clave="tc-${esc(r.id)}"></span>`
          + ` <button class="split-btn" title="Eliminar" onclick="reporteEliminar('${q(r.id)}')">🗑️</button>`
          + `</td></tr>`).join("") + `</tbody></table></div>`
        : "<p>Todavía no hay reportes enviados.</p>")
      + `<div id="reporteAdminAviso" style="margin-top:8px;color:#5F6E70"></div>`;
    estadosDrive();
  }

  window.reportesActualizar = refrescarRecibidos;

  // ---------- Guardar en Google Drive (a través de Peninsula y su programa de Gmail) ----------
  const MESES_ES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  function datosDrive(r) {
    const [y, m] = String(r.period || "").split("-");
    const mes = MESES_ES[Number(m) - 1] || m;
    return { clave: "tc-" + r.id, carpeta: `Report Credit Card/${y}/${m} ${mes}`, nombre: `${String(r.employee || "").trim()} - ${mes} ${y}.pdf` };
  }
  const aB64 = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  async function mandarDrive(r, aviso) {
    if (!window.peninsulaLlamar) throw new Error("Falta la conexión con Peninsula.");
    const d = datosDrive(r);
    aviso("Armando el PDF de " + r.employee + "...");
    const bytes = new Uint8Array(await pdf(r, true, aviso));
    const TAM = 2500000, partes = Math.max(1, Math.ceil(bytes.length / TAM));
    const ini = await window.peninsulaLlamar("/drive/inicio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...d, partes }) });
    for (let n = 0; n < partes; n++) {
      aviso(`Enviando ${r.employee} (${n + 1} de ${partes})...`);
      await window.peninsulaLlamar("/drive/parte", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: ini.id, n, data: aB64(bytes.subarray(n * TAM, (n + 1) * TAM)) }) });
    }
  }
  // Accesos directos a las carpetas de Drive (Peninsula guarda los enlaces que manda su programa de Gmail)
  window.abrirDriveTarjetas = async function (cual) {
    const v = window.open("about:blank", "_blank");
    try {
      const c = await window.peninsulaLlamar("/drive/carpetas");
      const url = c && c[cual];
      if (!url) { if (v) v.close(); return alert("Todavía no tengo el enlace de la carpeta. Aparece cuando corra el programa de Gmail de Peninsula (versión 27)."); }
      if (v) v.location = url; else location.href = url;
    } catch (e) { if (v) v.close(); alert("No se pudo abrir: " + (e.message || "")); }
  };
  const avisoDrive = t => { const el = document.getElementById("reporteAdminAviso"); if (el) el.textContent = t; };
  window.reporteDrive = async function (id) {
    const r = recibidos.find(x => x.id === id); if (!r) return;
    try { await mandarDrive(r, avisoDrive); avisoDrive("✅ Listo: " + r.employee + " se guardará en Drive en los próximos minutos (Accountspayable › Report Credit Card)."); estadosDrive(); }
    catch (e) { console.error(e); avisoDrive(""); alert("No se pudo mandar a Drive. " + (e.message || "")); }
  };
  window.reporteDriveMes = async function (p) {
    const lista = recibidos.filter(r => r.period === p && r.status === "Aceptado");
    if (!lista.length) return alert("No hay reportes aceptados en " + etiquetaMes(p) + ".");
    if (!confirm(`Se guardarán en Drive ${lista.length} reporte(s) aceptado(s) de ${etiquetaMes(p)}.\n(Si ya estaban, se reemplazan.)`)) return;
    let ok = 0; const malos = [];
    for (const r of lista) { try { await mandarDrive(r, avisoDrive); ok++; } catch (e) { malos.push(r.employee + ": " + (e.message || "error")); } }
    avisoDrive(`✅ ${ok} reporte(s) enviados; aparecerán en Drive en los próximos minutos (Accountspayable › Report Credit Card › ${p.slice(0, 4)}).` + (malos.length ? " ❌ " + malos.join(" · ") : ""));
    estadosDrive();
  };
  // Cuáles ya están en Drive
  async function estadosDrive() {
    const els = [...document.querySelectorAll(".drive-estado[data-clave]")];
    if (!els.length || !window.peninsulaConectada || !window.peninsulaConectada()) return;
    try {
      const est = await window.peninsulaLlamar("/drive/estado?claves=" + encodeURIComponent(els.map(e => e.dataset.clave).join(",")));
      els.forEach(e => {
        const x = est[e.dataset.clave];
        e.innerHTML = !x ? "" : x.estado === "subido" ? ` <a href="${esc(x.url)}" target="_blank" rel="noopener" title="Abrir en Drive" style="color:#2F7A68;font-size:12px">✅ En Drive</a>`
          : x.estado === "error" ? ` <small style="color:#A33" title="${esc(x.error)}">❌ Drive</small>` : ` <small style="color:#A9741F">⏳ Drive</small>`;
      });
    } catch (e) { /* sin conexión con Peninsula */ }
  }
  window.reporteAdmin = async function (id, tipo) {
    const r = recibidos.find(x => x.id === id); if (!r) return;
    const aviso = t => { const el = document.getElementById("reporteAdminAviso"); if (el) el.textContent = t; };
    try {
      aviso("Preparando archivo...");
      if (tipo === "xlsx") await excel(r);
      else descargar(await pdf(r, true, aviso), nombreArchivo(r, "pdf"), "application/pdf");
      aviso("");
    } catch (e) { console.error(e); aviso(""); alert("No se pudo generar el archivo. " + (e.message || "")); }
  };
  // ---------- Layout SAP (solo administradora) ----------
  const codigoCentro = nombre => { const c = (s.centers || []).find(c => c.name === nombre); return c ? String(c.code || "") : String(nombre || ""); };
  const numero = v => /^\d+$/.test(String(v || "")) ? Number(v) : (v || "");
  // Renglones contables: un renglón por gasto, o uno por cada centro si el gasto está dividido.
  function renglonesSap(r) {
    const [y, m] = String(r.period || "").split("-");
    const fechaTexto = m ? m + "." + String(ultimoDia(r.period)).padStart(2, "0") : "";
    const avisos = [];
    const filas = [];
    (r.lines || []).forEach(l => {
      const texto = ("Credit card " + fechaTexto + " " + (r.employee || "") + " " + (l.description || "")).replace(/\s+/g, " ").trim();
      const cuenta = numero(l.accountCode);
      const x = (s.expenses || []).find(e => (e.id || e._firestoreId) === l.id);
      const splits = x && Array.isArray(x.centerSplits) && x.centerSplits.length ? x.centerSplits : null;
      if (splits) {
        splits.forEach(sp => filas.push({ cuenta, importe: Number(sp.amount || 0), texto, centro: numero(codigoCentro(sp.center)) }));
        const suma = Math.round(splits.reduce((a, sp) => a + Number(sp.amount || 0), 0) * 100) / 100;
        if (Math.abs(suma - Number(l.amount || 0)) > 0.005) avisos.push(`${l.date} ${l.place}: la división (${dinero(suma)}) no coincide con el importe del reporte (${dinero(l.amount)}).`);
      } else {
        const centro = x && x.center ? x.center : String(l.centers || "").split(" + ")[0];
        if (!x && String(l.centers || "").includes(" + ")) avisos.push(`${l.date} ${l.place}: estaba dividido pero ya no se encontró el gasto en el sistema; se puso completo en el primer centro.`);
        filas.push({ cuenta, importe: Number(l.amount || 0), texto, centro: numero(codigoCentro(centro)) });
      }
      if (!l.accountCode) avisos.push(`${l.date} ${l.place}: no tiene código de cuenta.`);
    });
    return { filas, avisos };
  }
  function pedirEncabezadoSap(r) {
    return new Promise(res => {
      const hoy = new Date(), iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      const fin = r.period ? r.period + "-" + String(ultimoDia(r.period)).padStart(2, "0") : iso(hoy);
      const [y, m] = String(r.period || "").split("-");
      const textoSug = ("Credit card " + (m ? m + "." + String(ultimoDia(r.period)).padStart(2, "0") : "") + " " + (r.employee || "")).trim();
      const f = document.createElement("div");
      f.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px";
      const campo = (id, etq, tipo, val) => `<label style="display:block;margin:8px 0"><b>${etq}</b><br><input id="${id}" type="${tipo}" value="${esc(val)}" ${tipo === "number" ? 'step="0.01"' : ""} style="width:100%;box-sizing:border-box;padding:8px"></label>`;
      f.innerHTML = `<div style="background:#fff;border-radius:14px;padding:20px;max-width:440px;width:100%;box-shadow:0 10px 30px rgba(0,0,0,.3)">`
        + `<h3 style="margin:0 0 4px">📤 Layout SAP</h3><p style="margin:0 0 6px;color:#5F6E70;font-size:14px">${esc(r.employee)} · ${etiquetaMes(r.period)} · USD ${dinero(r.total)}</p>`
        + campo("sapInv", "Invoice date", "date", fin) + campo("sapPost", "Posting date", "date", fin) + campo("sapRef", "Reference", "text", "Credicard" + (m ? m + String(ultimoDia(r.period)).padStart(2, "0") : ""))
        + campo("sapAmt", "Amount", "number", Number(r.total || 0).toFixed(2)) + campo("sapTxt", "Text", "text", textoSug)
        + `<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button type="button" class="split-btn" id="sapCancel">Cancelar</button><button type="button" class="primary" style="width:auto" id="sapOk">Descargar Excel</button></div></div>`;
      document.body.appendChild(f);
      const v = id => f.querySelector("#" + id).value;
      f.querySelector("#sapCancel").onclick = () => { f.remove(); res(null); };
      f.querySelector("#sapOk").onclick = () => {
        if (!v("sapInv") || !v("sapPost")) { alert("Indica Invoice date y Posting date."); return; }
        if (!v("sapRef").trim()) { alert("Escribe la Reference."); return; }
        if (v("sapAmt") === "" || isNaN(Number(v("sapAmt")))) { alert("Escribe un Amount válido."); return; }
        const fecha = s2 => { const [a, b, c] = s2.split("-").map(Number); return new Date(Date.UTC(a, b - 1, c)); };
        const datos = { inv: fecha(v("sapInv")), post: fecha(v("sapPost")), ref: v("sapRef").trim(), amt: Math.round(Number(v("sapAmt")) * 100) / 100, txt: v("sapTxt").trim() };
        f.remove(); res(datos);
      };
    });
  }
  // Escribe una hoja con el formato SAP para un reporte; regresa la suma de renglones y los avisos.
  const VENDOR_SAP = 4010762; // Proveedor de la tarjeta de crédito en SAP (siempre el mismo)
  // Formato plano que pidió sistemas: un renglón de títulos y, por cada documento,
  // el encabezado (Vendor…Text) solo en su primer renglón contable.
  const COLS_SAP = ["Vendor", "Invoice date", "Posting date", "Reference", "Amount", "Text", "G/L acct", "Amount in doc. curr.", "Tax", "Text", "Cost center"];
  function hojaSapNueva(wb, nombre) {
    const ws = wb.addWorksheet(nombre);
    ws.columns = [12, 13, 13, 16, 12, 34, 13, 20, 6, 60, 13].map(w => ({ width: w }));
    const enc = ws.getRow(1);
    COLS_SAP.forEach((c, k) => { enc.getCell(k + 1).value = c; enc.getCell(k + 1).font = { name: "Calibri", size: 11, bold: true }; });
    return ws;
  }
  function documentoSap(ws, fila, r, enc) {
    const { filas, avisos } = renglonesSap(r);
    filas.forEach((x, k) => {
      const row = ws.getRow(fila + k);
      if (k === 0) {
        row.getCell(1).value = VENDOR_SAP;
        row.getCell(2).value = enc.inv; row.getCell(2).numFmt = "mm/dd/yyyy";
        row.getCell(3).value = enc.post; row.getCell(3).numFmt = "mm/dd/yyyy";
        row.getCell(4).value = enc.ref;
        row.getCell(5).value = enc.amt; row.getCell(5).numFmt = "0.00";
        row.getCell(6).value = enc.txt;
      }
      row.getCell(7).value = x.cuenta;
      row.getCell(8).value = x.importe; row.getCell(8).numFmt = "0.00";
      row.getCell(9).value = "I0";
      row.getCell(10).value = x.texto;
      row.getCell(11).value = x.centro;
      row.font = { name: "Calibri", size: 11 };
    });
    return { siguiente: fila + filas.length, suma: Math.round(filas.reduce((a, x) => a + x.importe, 0) * 100) / 100, avisos };
  }
  function hojaSap(wb, nombreHoja, r, enc) {
    const ws = hojaSapNueva(wb, nombreHoja);
    const d = documentoSap(ws, 2, r, enc);
    return { suma: d.suma, avisos: d.avisos };
  }
  const textoMes = r => { const m = String(r.period || "").split("-")[1]; return ("Credit card " + (m ? m + "." + String(ultimoDia(r.period)).padStart(2, "0") : "") + " " + (r.employee || "")).trim(); };

  // Layout SAP de todo el mes: todos los documentos en una sola hoja, uno debajo de otro, más una hoja de revisión.
  window.reporteSapMes = async function (p) {
    const del = recibidos.filter(r => r.period === p && r.status === "Aceptado").sort((a, b) => String(a.employee).localeCompare(String(b.employee)));
    const pend = recibidos.filter(r => r.period === p && r.status !== "Aceptado");
    if (!del.length) { alert("No hay reportes aceptados de " + etiquetaMes(p) + ". Acepta los reportes primero."); return; }
    if (pend.length && !confirm("Hay " + pend.length + " reporte(s) de " + etiquetaMes(p) + " que todavía no están aceptados (" + pend.map(r => r.employee).join(", ") + ").\n\nEl layout solo incluirá los " + del.length + " aceptados. ¿Continuar?")) return;
    const fin = p + "-" + String(ultimoDia(p)).padStart(2, "0");
    const f = document.createElement("div");
    f.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px";
    const campo = (id, etq, tipo, val) => `<label style="display:block;margin:8px 0"><b>${etq}</b><br><input id="${id}" type="${tipo}" value="${esc(val)}" style="width:100%;box-sizing:border-box;padding:8px"></label>`;
    f.innerHTML = `<div style="background:#fff;border-radius:14px;padding:20px;max-width:440px;width:100%;box-shadow:0 10px 30px rgba(0,0,0,.3)">`
      + `<h3 style="margin:0 0 4px">📤 Layout SAP · ${etiquetaMes(p)}</h3><p style="margin:0 0 6px;color:#5F6E70;font-size:14px">${del.length} reporte(s) aceptado(s). Cada empleado es un documento con su total como Amount y "${esc(textoMes(del[0]))}" como Text.</p>`
      + campo("sapInv", "Invoice date", "date", fin) + campo("sapPost", "Posting date", "date", fin) + campo("sapRef", "Reference (igual para todos)", "text", "Credicard" + p.split("-")[1] + String(ultimoDia(p)).padStart(2, "0"))
      + `<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button type="button" class="split-btn" id="sapCancel">Cancelar</button><button type="button" class="primary" style="width:auto" id="sapOk">Descargar Excel</button></div></div>`;
    document.body.appendChild(f);
    const datos = await new Promise(res => {
      const v = id => f.querySelector("#" + id).value;
      f.querySelector("#sapCancel").onclick = () => { f.remove(); res(null); };
      f.querySelector("#sapOk").onclick = () => {
        if (!v("sapInv") || !v("sapPost")) { alert("Indica Invoice date y Posting date."); return; }
        if (!v("sapRef").trim()) { alert("Escribe la Reference."); return; }
        const fecha = s2 => { const [a, b, c] = s2.split("-").map(Number); return new Date(Date.UTC(a, b - 1, c)); };
        const d = { inv: fecha(v("sapInv")), post: fecha(v("sapPost")), ref: v("sapRef").trim() };
        f.remove(); res(d);
      };
    });
    if (!datos) return;
    const aviso = t2 => { const el = document.getElementById("reporteAdminAviso"); if (el) el.textContent = t2; };
    try {
      aviso("Preparando layout SAP del mes...");
      await cargarScript(LIBS.exceljs);
      const wb = new ExcelJS.Workbook();
      const resumen = [], todosAvisos = [];
      const ws = hojaSapNueva(wb, "SAP");
      let fila = 2;
      del.forEach(r => {
        const enc = { ...datos, amt: Math.round(Number(r.total || 0) * 100) / 100, txt: textoMes(r) };
        const d = documentoSap(ws, fila, r, enc);
        fila = d.siguiente;
        const { suma, avisos } = d;
        resumen.push([r.employee, enc.amt, suma, Math.round((enc.amt - suma) * 100) / 100]);
        avisos.forEach(a => todosAvisos.push(r.employee + " · " + a));
      });
      const rv = wb.addWorksheet("Revisión");
      rv.columns = [{ width: 30 }, { width: 16 }, { width: 18 }, { width: 14 }, { width: 22 }];
      const b = { name: "Calibri", size: 11, bold: true };
      rv.getRow(1).values = ["Empleado", "Amount", "Suma de renglones", "Diferencia", "Resultado"];
      rv.getRow(1).font = b;
      resumen.forEach((e, k) => {
        const row = rv.getRow(k + 2); row.values = [...e, Math.abs(e[3]) < 0.005 ? "✓ Cuadra" : "✗ NO cuadra"];
        [2, 3, 4].forEach(c => row.getCell(c).numFmt = "#,##0.00");
      });
      const tr = rv.getRow(resumen.length + 2);
      tr.values = ["Total", resumen.reduce((a, e) => a + e[1], 0), resumen.reduce((a, e) => a + e[2], 0)]; tr.font = b;
      [2, 3].forEach(c => tr.getCell(c).numFmt = "#,##0.00");
      if (todosAvisos.length) { const r0 = resumen.length + 4; rv.getRow(r0).getCell(1).value = "Avisos"; rv.getRow(r0).getCell(1).font = b; todosAvisos.forEach((a, k) => { rv.getRow(r0 + 1 + k).getCell(1).value = a; }); }
      const buf = await wb.xlsx.writeBuffer();
      descargar(buf, ("SAP " + etiquetaMes(p)).replace(/[^a-zA-Z0-9 _-]/g, "").replace(/\s+/g, "_") + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      aviso("");
      const malos = resumen.filter(e => Math.abs(e[3]) >= 0.005);
      if (malos.length || todosAvisos.length) alert("Se descargó el layout, pero revisa la hoja \"Revisión\":\n\n" + malos.map(e => "• " + e[0] + ": no cuadra por " + dinero(e[3])).join("\n") + (malos.length ? "\n" : "") + todosAvisos.map(a => "• " + a).join("\n"));
    } catch (e) { console.error(e); aviso(""); alert("No se pudo generar el layout. " + (e.message || "")); }
  };

  window.reporteSap = async function (id) {
    const r = recibidos.find(x => x.id === id); if (!r) return;
    const enc = await pedirEncabezadoSap(r); if (!enc) return;
    const aviso = t => { const el = document.getElementById("reporteAdminAviso"); if (el) el.textContent = t; };
    try {
      aviso("Preparando layout SAP...");
      await cargarScript(LIBS.exceljs);
      const wb = new ExcelJS.Workbook();
      const { suma, avisos } = hojaSap(wb, "SAP", r, enc);
      const dif = Math.round((enc.amt - suma) * 100) / 100;
      const rv = wb.addWorksheet("Revisión");
      rv.columns = [{ width: 34 }, { width: 16 }];
      const b = { name: "Calibri", size: 11, bold: true };
      [["Empleado", r.employee], ["Mes", etiquetaMes(r.period)], ["Amount (encabezado)", enc.amt], ["Suma de renglones", suma], ["Diferencia", dif],
       ["Resultado", Math.abs(dif) < 0.005 ? "✓ Cuadra" : "✗ NO cuadra, revisa antes de subir"]].forEach((e, k) => {
        const row = rv.getRow(k + 1); row.getCell(1).value = e[0]; row.getCell(1).font = b; row.getCell(2).value = e[1];
        if (typeof e[1] === "number" && k >= 2) row.getCell(2).numFmt = "#,##0.00";
      });
      if (avisos.length) { rv.getRow(8).getCell(1).value = "Avisos"; rv.getRow(8).getCell(1).font = b; avisos.forEach((a, k) => { rv.getRow(9 + k).getCell(1).value = a; }); }
      const buf = await wb.xlsx.writeBuffer();
      descargar(buf, ("SAP " + r.employee + " " + r.period).replace(/[^a-zA-Z0-9 _-]/g, "").replace(/\s+/g, "_") + ".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      aviso("");
      if (Math.abs(dif) >= 0.005 || avisos.length) alert("Se descargó el layout, pero revisa la hoja \"Revisión\":\n\n" + (Math.abs(dif) >= 0.005 ? "• El Amount (" + dinero(enc.amt) + ") no cuadra con la suma de renglones (" + dinero(suma) + ").\n" : "") + avisos.map(a => "• " + a).join("\n"));
    } catch (e) { console.error(e); aviso(""); alert("No se pudo generar el layout. " + (e.message || "")); }
  };

  window.reporteEliminar = async function (id) {
    const r = recibidos.find(x => x.id === id); if (!r) return;
    if (!confirm("¿Eliminar el reporte de " + r.employee + " de " + etiquetaMes(r.period) + " por USD " + dinero(r.total) + "?\n\nSe borra para todos y no se puede recuperar. El empleado podrá volver a firmar y enviar ese mes.")) return;
    try { await window.eliminarReporteMensual(id); await refrescarRecibidos(); }
    catch (e) { console.error(e); alert("No se pudo eliminar. " + (e.code || e.message || "")); }
  };
  window.reporteRevisar = async function (id, status) {
    let comentario = "";
    if (status === "Devuelto") {
      comentario = prompt("Motivo para devolver el reporte (el empleado lo verá):");
      if (comentario === null) return;
      if (!comentario.trim()) { alert("Escribe el motivo."); return; }
    }
    try { await window.cambiarEstadoReporte(id, status, comentario.trim()); await refrescarRecibidos(); }
    catch (e) { console.error(e); alert("No se pudo actualizar. " + (e.code || e.message || "")); }
  };

  // ---------- Jefe: reportes de su equipo por autorizar ----------
  async function refrescarEquipo() {
    try { delEquipo = window.reportesPorAutorizar ? await window.reportesPorAutorizar() : []; } catch (e) { console.error(e); delEquipo = []; }
    pintarJefe();
  }

  function pintarJefe() {
    if (!esJefe()) return;
    const sec = document.getElementById("autorizaciones");
    if (!sec) return;
    let box = document.getElementById("reportesJefeBox");
    if (!box) {
      box = document.createElement("div"); box.className = "box"; box.id = "reportesJefeBox";
      const ap = document.getElementById("approvals");
      if (ap) ap.before(box); else sec.appendChild(box);
    }
    const lista = [...delEquipo].sort((a, b) => String(b.signedAt).localeCompare(String(a.signedAt)));
    const pendientes = lista.filter(r => r.status === CON_JEFE);
    const historial = lista.filter(r => r.status !== CON_JEFE);
    const botones = r => `<button class="split-btn" onclick="reporteJefeDescargar('${q(r.id)}','pdf')">⬇️ PDF</button> <button class="split-btn" onclick="reporteJefeDescargar('${q(r.id)}','xlsx')">⬇️ Excel</button>`;
    const estado = r => r.status === "Devuelto" ? '<b style="color:#A13A3A">↩️ Devuelto</b>' + (r.reviewComment ? "<br><small>" + (r.reviewedByName ? esc(r.reviewedByName) + ": " : "") + esc(r.reviewComment) + "</small>" : "")
      : r.status === "Aceptado" ? '<b style="color:#2F7A68">✅ Aceptado por Cuentas por Pagar</b>'
      : '<b style="color:#2F7A68">✔ Autorizado</b>' + (r.bossApprovedAt ? "<br><small>" + fechaHora(r.bossApprovedAt) + "</small>" : "");
    box.innerHTML = `<h3>📋 Reportes mensuales por autorizar ${pendientes.length ? `(${pendientes.length})` : ""}</h3>`
      + `<p>Reportes de tarjeta firmados por tu equipo. Revisa el PDF (incluye los comprobantes) y autorízalo para que pase a Cuentas por Pagar, o devuélvelo al empleado con un comentario.</p>`
      + `<button class="split-btn" onclick="reportesJefeActualizar()">🔄 Actualizar</button>`
      + (pendientes.length ? `<div style="overflow-x:auto"><table style="margin-top:10px"><thead><tr><th>Empleado</th><th>Mes</th><th style="text-align:right">Movimientos</th><th style="text-align:right">Total USD</th><th>Firmado</th><th>Acciones</th></tr></thead><tbody>`
        + pendientes.map(r => `<tr><td>${esc(r.employee)}</td><td>${etiquetaMes(r.period)}</td><td style="text-align:right">${r.count}</td><td style="text-align:right">${dinero(r.total)}</td>`
          + `<td>${esc(r.signedName)}<br><small>${fechaHora(r.signedAt)}</small></td>`
          + `<td style="white-space:nowrap">${botones(r)} <button class="primary" style="display:inline-block;width:auto" onclick="reporteJefeDecidir('${q(r.id)}',true)">✅ Autorizar</button> <button class="split-btn" onclick="reporteJefeDecidir('${q(r.id)}',false)">↩️ Devolver</button></td></tr>`).join("")
        + `</tbody></table></div>` : "<p style=\"margin-top:10px\"><b>No tienes reportes pendientes de autorizar.</b></p>")
      + (historial.length ? `<h4 style="margin-top:20px">Historial</h4><div style="overflow-x:auto"><table><thead><tr><th>Empleado</th><th>Mes</th><th style="text-align:right">Total USD</th><th>Estado</th><th>Descargar</th></tr></thead><tbody>`
        + historial.map(r => `<tr><td>${esc(r.employee)}</td><td>${etiquetaMes(r.period)}</td><td style="text-align:right">${dinero(r.total)}</td><td>${estado(r)}</td><td style="white-space:nowrap">${botones(r)}</td></tr>`).join("")
        + `</tbody></table></div>` : "")
      + `<div id="reporteJefeAviso" style="margin-top:8px;color:#5F6E70"></div>`;
  }

  window.reportesJefeActualizar = refrescarEquipo;
  window.reporteJefeDescargar = async function (id, tipo) {
    const r = delEquipo.find(x => x.id === id); if (!r) return;
    const aviso = t => { const el = document.getElementById("reporteJefeAviso"); if (el) el.textContent = t; };
    try {
      aviso("Preparando archivo...");
      if (tipo === "xlsx") await excel(r);
      else descargar(await pdf(r, true, aviso), nombreArchivo(r, "pdf"), "application/pdf");
      aviso("");
    } catch (e) { console.error(e); aviso(""); alert("No se pudo generar el archivo. " + (e.message || "")); }
  };
  window.reporteJefeDecidir = async function (id, autorizar) {
    const r = delEquipo.find(x => x.id === id); if (!r) return;
    let comentario = "";
    if (autorizar) {
      if (!confirm("¿Autorizar el reporte de " + r.employee + " de " + etiquetaMes(r.period) + " por USD " + dinero(r.total) + "?\n\nPasará a Cuentas por Pagar con tu autorización.")) return;
    } else {
      comentario = prompt("Motivo para devolver el reporte a " + r.employee + " (lo verá el empleado):");
      if (comentario === null) return;
      if (!comentario.trim()) { alert("Escribe el motivo."); return; }
    }
    try { await window.decidirReporteJefe(id, autorizar, comentario.trim()); await refrescarEquipo(); }
    catch (e) { console.error(e); alert("No se pudo guardar. " + (e.code || e.message || "")); }
  };

  // Para que otros módulos (reembolsos) generen el mismo formato.
  window.ReporteAPI = { pdf, excel, descargar, nombreArchivo };

  // ---------- Integración ----------
  function vigilar() {
    const body = document.getElementById("expenses");
    if (!body || body._reporteMensual) return;
    body._reporteMensual = true;
    new MutationObserver(() => setTimeout(bloquearFilas, 0)).observe(body, { childList: true });
  }
  // La página de Reportes del empleado se crea después de iniciar sesión: pintar en cuanto aparezca.
  const main = document.querySelector("main");
  if (main) new MutationObserver(() => {
    if (esEmpleado() && document.getElementById("employeeReports") && !document.getElementById("reporteMensualBox")) pintarEmpleado();
  }).observe(main, { childList: true });

  // Respaldo: revisa cada segundo que el recuadro exista (por si la página se creó antes que este archivo).
  setInterval(() => {
    try {
      if (esEmpleado() && document.getElementById("employeeHome") && !document.getElementById("misReportesInicio")) pintarInicio();
      if (esEmpleado() && document.getElementById("employeeReports") && !document.getElementById("reporteMensualBox")) {
        pintarEmpleado();
        if (!cargado && window.firebaseAuth && window.firebaseAuth.currentUser) { cargado = true; refrescarEnvios(); }
      }
      if (esJefe() && document.getElementById("autorizaciones") && !document.getElementById("reportesJefeBox")) {
        pintarJefe();
        if (!cargadoJefe && window.firebaseAuth && window.firebaseAuth.currentUser) { cargadoJefe = true; refrescarEquipo(); }
      }
      if (esAdmin() && document.getElementById("reportes") && !document.getElementById("reportesRecibidosBox")) {
        pintarAdmin();
        if (!cargado && window.firebaseAuth && window.firebaseAuth.currentUser) { cargado = true; refrescarRecibidos(); }
      }
    } catch (e) { console.error("Reporte mensual:", e); }
  }, 1000);

  const anterior = window.render || render;
  window.render = render = function () {
    anterior(); vigilar();
    if (!cargado && (esEmpleado() || esAdmin()) && window.firebaseAuth && window.firebaseAuth.currentUser) {
      cargado = true;
      if (esEmpleado()) refrescarEnvios(); else refrescarRecibidos();
    }
    if (!cargadoJefe && esJefe() && window.firebaseAuth && window.firebaseAuth.currentUser) { cargadoJefe = true; refrescarEquipo(); }
    try { if (esEmpleado()) { pintarEmpleado(); bloquearFilas(); } else pintarAdmin(); if (esJefe()) pintarJefe(); }
    catch (e) { console.error("Reporte mensual:", e); }
  };
})();
