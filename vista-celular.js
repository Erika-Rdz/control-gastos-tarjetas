// Vista para celular y fotos de comprobantes.
//  • En el celular, "Mis gastos" del empleado se muestra como tarjetas (una por gasto).
//    En la computadora todo se ve igual que siempre.
//  • Los comprobantes se pueden subir como foto (cámara o galería) o PDF.
//    La foto se convierte sola a PDF antes de guardarse, así todo lo demás sigue igual.
//  • Registra la app para poder "Agregar a pantalla de inicio".
(function () {
  const PDF_LIB = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js";
  const esMovil = () => window.matchMedia("(max-width: 760px)").matches;
  function session() { try { return JSON.parse(sessionStorage.getItem("controlGastosSession") || "null"); } catch (e) { return null; } }
  const esEmpleado = () => session()?.role === "Empleado" && !!session()?.employee;
  const q = v => String(v || "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const dinero = n => (typeof money === "function" ? money(n) : "$" + Number(n || 0).toFixed(2));

  // ---------- Estilos ----------
  const css = document.createElement("style");
  css.textContent = `
  @media (max-width:760px){
    header.topbar{flex-wrap:wrap;padding:12px 14px}
    .user-area{flex-wrap:wrap;font-size:13px}
    nav{position:sticky;top:0;z-index:5;gap:4px;padding:8px;border-right:0;border-bottom:1px solid var(--linea,#ddd)}
    nav button{white-space:nowrap;width:auto;padding:10px 12px}
    main{padding:12px}
    input,select,textarea{font-size:16px}
    .box{padding:14px}
  }
  body.vc-activo .vc-tabla, body.vc-activo #hojaToggle{display:none !important}
  #vcTarjetas{display:flex;flex-direction:column;gap:12px;margin-top:12px}
  .vc-card{background:#fff;border:1px solid var(--linea,#D9E2E0);border-radius:14px;padding:14px;box-shadow:0 1px 3px rgba(0,0,0,.05)}
  .vc-card.vc-cerrada{opacity:.75}
  .vc-top{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
  .vc-comercio{font-weight:600;font-size:16px;color:var(--pizarra,#1D3B45)}
  .vc-fecha{font-size:13px;color:var(--texto-2,#5F6E70);margin-top:2px}
  .vc-monto{font-size:20px;font-weight:700;white-space:nowrap;color:var(--pizarra,#1D3B45)}
  .vc-estado{display:inline-block;margin-top:8px;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600}
  .vc-ok{background:#E6F1EE;color:#2F7A68}.vc-pend{background:#FFF4E5;color:#A9741F}.vc-mal{background:#FDECEC;color:#A13A3A}
  .vc-campo{margin-top:12px}
  .vc-campo > label{display:block;font-size:13px;font-weight:600;color:var(--texto-2,#5F6E70);margin-bottom:4px}
  .vc-campo input,.vc-campo select{width:100%;box-sizing:border-box;padding:11px}
  .vc-falta{border-color:#d97706 !important;background:#fff7ed !important}
  .vc-foto{display:block;text-align:center;padding:14px;border-radius:10px;background:var(--pizarra,#1D3B45);color:#fff;font-weight:600;font-size:16px;cursor:pointer}
  .vc-botones{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
  .vc-btn{display:inline-block;padding:10px 12px;border:1px solid #94a3b8;background:#fff;border-radius:8px;font-size:14px;cursor:pointer;text-align:center}
  .vc-btn.vc-ancho{flex:1}
  .vc-recibo{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px;border-radius:10px;background:#E6F1EE;color:#2F7A68;font-weight:600}
  .vc-split{border:1px solid #cbd5e1;border-radius:10px;padding:10px;background:#f8fafc}
  .vc-split-fila{display:flex;gap:6px;margin-bottom:8px}
  .vc-split-fila select{flex:1;min-width:0}
  .vc-split-fila input{width:95px;text-align:right}
  .vc-nota{font-size:13px;margin-top:6px}
  .vc-cerrado{margin-top:10px;font-size:13px;color:#5F6E70}
  .vc-vacio{padding:20px;text-align:center;color:#5F6E70;background:#fff;border-radius:12px;border:1px solid var(--linea,#D9E2E0)}
  .vc-crop{position:fixed;inset:0;background:rgba(15,23,42,.82);z-index:10000;display:flex;align-items:center;justify-content:center;padding:12px}
  .vc-crop-caja{background:#fff;border-radius:12px;padding:12px;max-width:100%;max-height:100%;display:flex;flex-direction:column;align-items:center;gap:8px}
  .vc-crop-titulo{margin:0;font-weight:700;font-size:16px;color:#1D3B45}
  .vc-crop-ayuda{margin:0;font-size:13px;color:#5F6E70}
  .vc-crop-area{position:relative;touch-action:none;user-select:none;-webkit-user-select:none}
  .vc-crop-area canvas{display:block}
  .vc-crop-marco{position:absolute;border:2px solid #fff;box-shadow:0 0 0 9999px rgba(0,0,0,.5);cursor:move;touch-action:none}
  .vc-crop-marco i{position:absolute;width:26px;height:26px;background:#fff;border:2px solid #2F7A68;border-radius:50%;touch-action:none}
  .vc-crop-marco i[data-e=nw]{left:-14px;top:-14px;cursor:nwse-resize}.vc-crop-marco i[data-e=ne]{right:-14px;top:-14px;cursor:nesw-resize}
  .vc-crop-marco i[data-e=sw]{left:-14px;bottom:-14px;cursor:nesw-resize}.vc-crop-marco i[data-e=se]{right:-14px;bottom:-14px;cursor:nwse-resize}
  .vc-crop-area{overflow:hidden}
  .vc-crop-botones{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
  .vc-crop-ok{background:#2F7A68;color:#fff;border-color:#2F7A68;font-weight:600}
.vc-app-caja{max-width:560px;overflow:auto}
  .vc-pasos{display:flex;gap:16px;flex-wrap:wrap;text-align:left;font-size:14px}.vc-pasos>div{flex:1 1 200px}.vc-pasos ol{margin:4px 0 0 18px;padding:0}
  .vc-nota{font-size:13px;color:#5F6E70;text-align:left;margin:4px 0 0}.vc-link{font-size:12px;word-break:break-all;color:#1D3B45;margin:0}
  .vc-qr{display:flex;justify-content:center;min-height:120px}a.vc-btn{text-decoration:none;display:inline-flex;align-items:center}.vc-msg{width:100%;font:inherit;font-size:13px;border:1px solid #D6DEDD;border-radius:8px;padding:8px}
  .vc-instalar-card{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-left:4px solid #2F7A68}.vc-nota-inline{color:#5F6E70;font-size:13px}.vc-ico-instalar{display:inline-block;border:1px solid #9AA8AA;border-radius:4px;padding:0 4px;font-size:12px}
  .vc-app-btn{margin-left:6px;border:1px solid #2F7A68;color:#2F7A68;background:#fff;border-radius:6px;padding:4px 8px;cursor:pointer;font-size:13px}
  #vcAviso{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1D3B45;color:#fff;padding:12px 18px;border-radius:10px;z-index:9999;font-size:15px;display:none;box-shadow:0 6px 20px rgba(0,0,0,.25)}
  `;
  document.head.appendChild(css);

  function aviso(texto) {
    let el = document.getElementById("vcAviso");
    if (!el) { el = document.createElement("div"); el.id = "vcAviso"; document.body.appendChild(el); }
    el.textContent = texto || ""; el.style.display = texto ? "block" : "none";
  }

  // ---------- Foto → PDF ----------
  function cargarPdfLib() {
    if (window.PDFLib) return Promise.resolve();
    return new Promise((ok, mal) => {
      const sc = document.createElement("script");
      sc.src = PDF_LIB; sc.onload = ok;
      sc.onerror = () => mal(new Error("No se pudo cargar el convertidor de PDF. Revisa tu conexión."));
      document.head.appendChild(sc);
    });
  }
  const esImagen = f => /^image\//i.test(f.type || "") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || "");

  // ---------- Recortar la foto (crop) ----------
  // Antes de convertir la foto a PDF se muestra con un cuadro que se ajusta con el dedo o el mouse
  // (arrastra las esquinas o el cuadro). "Recortar" se queda solo con lo de adentro; "Usar completa" no recorta.
  function recortarFoto(img) {
    return new Promise((resolver, rechazar) => {
      const W = img.naturalWidth, H = img.naturalHeight;
      const capa = document.createElement("div");
      capa.className = "vc-crop";
      capa.innerHTML = '<div class="vc-crop-caja"><p class="vc-crop-titulo">✂️ Recorta el recibo</p>'
        + '<p class="vc-crop-ayuda">Mueve las esquinas para dejar solo el recibo.</p>'
        + '<div class="vc-crop-area"><canvas></canvas><div class="vc-crop-marco"><i data-e="nw"></i><i data-e="ne"></i><i data-e="sw"></i><i data-e="se"></i></div></div>'
        + '<div class="vc-crop-botones"><button type="button" class="vc-btn" data-a="cancelar">Cancelar</button>'
        + '<button type="button" class="vc-btn" data-a="completa">Usar completa</button>'
        + '<button type="button" class="vc-btn vc-crop-ok" data-a="recortar">✂️ Recortar</button></div></div>';
      document.body.appendChild(capa);
      const area = capa.querySelector(".vc-crop-area"), cv = capa.querySelector("canvas"), marco = capa.querySelector(".vc-crop-marco");
      // La foto se dibuja al tamaño de la pantalla
      const maxW = Math.min(window.innerWidth - 40, 900), maxH = window.innerHeight - 220;
      const k = Math.min(maxW / W, maxH / H, 1);
      const vw = Math.max(1, Math.round(W * k)), vh = Math.max(1, Math.round(H * k));
      cv.width = vw; cv.height = vh; cv.style.width = vw + "px"; cv.style.height = vh + "px";
      area.style.width = vw + "px"; area.style.height = vh + "px";
      cv.getContext("2d").drawImage(img, 0, 0, vw, vh);
      // Cuadro inicial: casi toda la foto
      const m = Math.round(Math.min(vw, vh) * 0.04);
      let r = { x: m, y: m, w: vw - 2 * m, h: vh - 2 * m };
      const MIN = 30;
      const pintar = () => { marco.style.left = r.x + "px"; marco.style.top = r.y + "px"; marco.style.width = r.w + "px"; marco.style.height = r.h + "px"; };
      pintar();
      let arrastre = null;
      area.addEventListener("pointerdown", e => {
        const esquina = e.target.dataset && e.target.dataset.e;
        if (!esquina && e.target !== marco) return;
        e.preventDefault();
        arrastre = { esquina: esquina || "mover", x0: e.clientX, y0: e.clientY, r0: Object.assign({}, r) };
        try { area.setPointerCapture(e.pointerId); } catch (er) {}
      });
      area.addEventListener("pointermove", e => {
        if (!arrastre) return;
        e.preventDefault();
        const dx = e.clientX - arrastre.x0, dy = e.clientY - arrastre.y0, o = arrastre.r0;
        let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
        if (arrastre.esquina === "mover") {
          const nx = Math.min(Math.max(0, o.x + dx), vw - o.w), ny = Math.min(Math.max(0, o.y + dy), vh - o.h);
          r = { x: nx, y: ny, w: o.w, h: o.h }; pintar(); return;
        }
        if (arrastre.esquina.includes("w")) x1 = Math.min(Math.max(0, o.x + dx), x2 - MIN);
        if (arrastre.esquina.includes("e")) x2 = Math.max(Math.min(vw, x2 + dx), x1 + MIN);
        if (arrastre.esquina.includes("n")) y1 = Math.min(Math.max(0, o.y + dy), y2 - MIN);
        if (arrastre.esquina.includes("s")) y2 = Math.max(Math.min(vh, y2 + dy), y1 + MIN);
        r = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }; pintar();
      });
      const soltar = () => { arrastre = null; };
      area.addEventListener("pointerup", soltar); area.addEventListener("pointercancel", soltar);
      capa.addEventListener("click", e => {
        const a = e.target.dataset && e.target.dataset.a;
        if (!a) return;
        capa.remove();
        if (a === "cancelar") { const er = new Error("Se canceló la foto."); er.cancelado = true; return rechazar(er); }
        if (a === "completa") return resolver({ x: 0, y: 0, w: W, h: H });
        resolver({ x: Math.round(r.x / k), y: Math.round(r.y / k), w: Math.round(r.w / k), h: Math.round(r.h / k) });
      });
    });
  }

  async function fotoComoJpeg(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, mal) => {
        const im = new Image();
        im.onload = () => ok(im);
        im.onerror = () => mal(new Error("No se pudo leer la foto. Intenta tomarla de nuevo con la cámara, o súbela como JPG o PDF."));
        im.src = url;
      });
      const rc = await recortarFoto(img);
      const max = 1800, k = Math.min(1, max / Math.max(rc.w, rc.h));
      const w = Math.max(1, Math.round(rc.w * k)), h = Math.max(1, Math.round(rc.h * k));
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(img, rc.x, rc.y, rc.w, rc.h, 0, 0, w, h);
      const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.82));
      return { bytes: new Uint8Array(await blob.arrayBuffer()), w, h };
    } finally { URL.revokeObjectURL(url); }
  }

  // Convierte una foto en un PDF de una página (tamaño carta). Si ya es PDF, lo regresa igual.
  window.comprobanteComoPdf = async function (file) {
    if (!file || !esImagen(file)) return file;
    await cargarPdfLib();
    const { bytes, w, h } = await fotoComoJpeg(file);
    const doc = await window.PDFLib.PDFDocument.create();
    const jpg = await doc.embedJpg(bytes);
    const horizontal = w > h, PW = horizontal ? 792 : 612, PH = horizontal ? 612 : 792, M = 24;
    const k = Math.min((PW - 2 * M) / w, (PH - 2 * M) / h);
    const pag = doc.addPage([PW, PH]);
    pag.drawImage(jpg, { x: (PW - w * k) / 2, y: (PH - h * k) / 2, width: w * k, height: h * k });
    const salida = await doc.save();
    const nombre = String(file.name || "ticket").replace(/\.[^.]+$/, "") + ".pdf";
    return new File([salida], nombre, { type: "application/pdf" });
  };

  // Envuelve las funciones que suben comprobantes para que acepten fotos.
  function conFotos(nombre) {
    const original = window[nombre];
    if (typeof original !== "function" || original._conFotos) return;
    const nueva = async function (a, input) {
      const f = input && input.files && input.files[0];
      if (!f || !esImagen(f)) return original(a, input);
      let pdf;
      try { aviso("📷 Preparando la foto..."); pdf = await window.comprobanteComoPdf(f); }
      catch (e) { aviso(""); if (input) input.value = ""; if (e && e.cancelado) return; console.error(e); alert(e.message || "No se pudo convertir la foto."); return; }
      aviso("⬆️ Subiendo comprobante...");
      const falso = { files: [pdf], value: "", disabled: false };
      try { return await original(a, falso); }
      finally { aviso(""); try { if (input) input.value = ""; } catch (e) {} }
    };
    nueva._conFotos = true;
    window[nombre] = nueva;
  }
  function botonesConFotos() {
    const celda = window.receiptCell;
    if (typeof celda === "function" && !celda._conFotos) {
      const nueva = function (x, i) {
        return String(celda(x, i))
          .split('accept="application/pdf,.pdf"').join('accept="application/pdf,.pdf,image/*"')
          .split('accept="application/pdf,.pdf"').join('accept="application/pdf,.pdf,image/*"')
          .split("📎 Subir PDF").join("📷 Foto / PDF");
      };
      nueva._conFotos = true;
      window.receiptCell = nueva;
    }
  }

  // ---------- Tarjetas de "Mis gastos" en el celular ----------
  const estadoDe = x => (window.expenseStatus || expenseStatus)(x);
  const claseEstado = st => st === "Completo" ? "vc-ok" : /Rechaz/i.test(st) ? "vc-mal" : "vc-pend";
  let pendiente = false;

  function seccionRecibo(x, i, dis) {
    const subir = (texto, accept, capture, clase) => `<label class="${clase}">${texto}<input type="file" accept="${accept}" ${capture ? 'capture="environment"' : ""} style="display:none" ${dis} onchange="uploadReceipt(${i},this)"></label>`;
    if (x.receiptPath) {
      return `<div class="vc-recibo"><span>✅ Comprobante cargado</span><span class="vc-botones" style="margin:0">`
        + `<button type="button" class="vc-btn" onclick="viewReceipt(${i})">👁️ Ver</button>`
        + (dis ? "" : subir("🔄 Cambiar", "image/*,application/pdf,.pdf", false, "vc-btn")) + `</span></div>`;
    }
    if (x.receiptNA && x.receiptNAReason) {
      return `<div class="vc-recibo" style="background:#FFF4E5;color:#A9741F"><span>🚫 No aplica: ${esc(x.receiptNAReason)}</span>`
        + (dis ? "" : `<span class="vc-botones" style="margin:0"><button type="button" class="vc-btn" onclick="receiptQuitarNA(${i})">↩️ Quitar</button>${subir("📷 Subir ticket", "image/*,application/pdf,.pdf", false, "vc-btn")}</span>`) + `</div>`;
    }
    if (dis) return `<div class="vc-nota">Sin comprobante.</div>`;
    return subir("📷 Tomar foto del ticket", "image/*", true, "vc-foto")
      + `<div class="vc-botones">${subir("🖼️ Elegir foto o PDF", "image/*,application/pdf,.pdf", false, "vc-btn vc-ancho")}<button type="button" class="vc-btn" onclick="receiptNoAplica(${i})">🚫 No aplica</button></div>`;
  }

  function seccionBebidas(x, dis) {
    if (!(window.requiereBebidas && window.requiereBebidas(x))) return "";
    const ops = ["Cliente", "Personal", "No aplica"].map(o => `<option value="${o}" ${x.alcohol === o ? "selected" : ""}>${o}</option>`).join("");
    let nota = "";
    if (x.alcohol === "Personal") {
      if (x.authStatus === "Autorizada") nota = `<div class="vc-nota" style="color:#2F7A68">✅ Autorizado por ${esc(x.authByName || x.authBy || "el jefe")}</div>`;
      else if (x.authStatus === "Solicitada") nota = `<div class="vc-nota" style="color:#A9741F">⏳ Esperando autorización de ${esc(x.bossName || "tu jefe")}</div>`;
      else nota = (x.authStatus === "Rechazada" ? `<div class="vc-nota" style="color:#A13A3A">❌ Rechazado por el jefe${x.authComment ? ": " + esc(x.authComment) : ""}</div>` : "")
        + (dis ? "" : `<div class="vc-botones"><button type="button" class="vc-btn vc-ancho" onclick="bebidasSolicitar('${q(x.id)}')">📨 Pedir autorización a ${esc(x.bossName || "mi jefe")}</button></div>`);
    }
    return `<div class="vc-campo"><label>🍷 Bebidas alcohólicas</label><select ${dis} class="${x.alcohol ? "" : "vc-falta"}" onchange="bebidasCambiar('${q(x.id)}',this.value)"><option value="">Seleccionar...</option>${ops}</select>${nota}</div>`;
  }

  function seccionCentro(x, i, dis) {
    const dividido = Array.isArray(x.centerSplits) && x.centerSplits.length > 0;
    if (x._splitOpen && !dis) {
      const filas = x._editingSplits || [];
      const suma = filas.reduce((a, p) => a + Number(p.amount || 0), 0);
      return `<div class="vc-campo"><label>Centro de costos (dividido)</label><div class="vc-split">`
        + filas.map((p, j) => `<div class="vc-split-fila"><select onchange="employeeSplitValue(${i},${j},'center',this.value)">${centerOptions(p.center)}</select>`
          + `<input type="number" inputmode="decimal" step="0.01" value="${esc(p.amount)}" placeholder="0.00" oninput="employeeSplitValue(${i},${j},'amount',this.value);vcSuma(${i})">`
          + `<button type="button" class="vc-btn" onclick="employeeRemoveSplitRow(${i},${j})">✕</button></div>`).join("")
        + `<button type="button" class="vc-btn" onclick="employeeAddSplitRow(${i})">+ Otro centro</button>`
        + `<div class="vc-nota"><b>Distribuido:</b> <span id="vcSuma${i}">${dinero(suma)}</span> de ${dinero(x.amount)}</div>`
        + `<div class="vc-botones"><button type="button" class="primary vc-ancho" onclick="employeeSaveSplits(${i})">Guardar división</button><button type="button" class="vc-btn" onclick="employeeCancelSplits(${i})">Cancelar</button></div>`
        + `</div></div>`;
    }
    if (dividido) {
      return `<div class="vc-campo"><label>Centro de costos (dividido)</label>`
        + `<div class="vc-split">${x.centerSplits.map(p => `<div>${esc(p.center)} — <b>${dinero(p.amount)}</b></div>`).join("")}</div>` + (typeof avisoDivision === "function" ? avisoDivision(x, true) : "")
        + (dis ? "" : `<div class="vc-botones"><button type="button" class="vc-btn" onclick="employeeOpenSplits(${i})">✂️ Cambiar división</button></div>`) + `</div>`;
    }
    return `<div class="vc-campo"><label>Centro de costos</label><select ${dis} class="${x.center ? "" : "vc-falta"}" onchange="employeeUpdateField(${i},'center',this.value)">${centerOptions(x.center)}</select>`
      + (dis ? "" : `<div class="vc-botones"><button type="button" class="vc-btn" onclick="employeeOpenSplits(${i})">✂️ Dividir entre centros</button></div>`) + `</div>`;
  }

  function tarjeta(o) {
    const { x, i, cerrado } = o, dis = cerrado ? "disabled" : "", st = estadoDe(x);
    return `<div class="vc-card ${cerrado ? "vc-cerrada" : ""}">`
      + `<div class="vc-top"><div><div class="vc-comercio">${esc(x.supplier || x.merchant || "Sin comercio")}</div><div class="vc-fecha">${esc(x.date || "")}</div></div><div class="vc-monto">${dinero(x.amount)}</div></div>`
      + `<span class="vc-estado ${claseEstado(st)}">${esc(st)}</span>`
      + `<div class="vc-campo"><label>Comprobante</label>${seccionRecibo(x, i, dis)}</div>`
      + `<div class="vc-campo"><label>Concepto</label><input ${dis} class="${x.concept ? "" : "vc-falta"}" value="${esc(x.concept || "")}" placeholder="¿Para qué fue el gasto?" onchange="employeeUpdateField(${i},'concept',this.value)"></div>`
      + `<div class="vc-campo"><label>Cuenta de gasto</label><select ${dis} class="${x.account ? "" : "vc-falta"}" onchange="employeeUpdateField(${i},'account',this.value)">${accountOptions(x.account)}</select></div>`
      + seccionBebidas(x, dis)
      + seccionCentro(x, i, dis)
      + (cerrado ? `<div class="vc-cerrado">🔒 Este mes ya se envió firmado; no se puede modificar.</div>` : "")
      + `</div>`;
  }

  window.vcSuma = function (i) {
    const x = (s.expenses || [])[i], el = document.getElementById("vcSuma" + i);
    if (x && el) el.textContent = dinero((x._editingSplits || []).reduce((a, p) => a + Number(p.amount || 0), 0));
  };

  function pintarTarjetas() {
    const body = document.getElementById("expenses");
    const activo = !!(esEmpleado() && esMovil() && body);
    document.body.classList.toggle("vc-activo", activo);
    let cont = document.getElementById("vcTarjetas");
    if (!activo) { if (cont) cont.style.display = "none"; return; }
    const tabla = body.closest("table");
    const contenedor = (tabla && tabla.closest(".box")) || tabla;
    if (!contenedor) return;
    contenedor.classList.add("vc-tabla");
    if (!cont) { cont = document.createElement("div"); cont.id = "vcTarjetas"; contenedor.before(cont); }
    cont.style.display = "";
    // No repintar mientras la persona escribe, para no perder lo que está capturando.
    const foco = document.activeElement;
    if (foco && cont.contains(foco) && /^(INPUT|SELECT|TEXTAREA)$/.test(foco.tagName)) { pendiente = true; return; }
    pendiente = false;
    const filas = [...body.children];
    const items = (s.expenses || []).map((x, i) => ({ x, i, tr: filas[i] }))
      .filter(o => o.tr && o.tr.children.length > 1 && o.tr.style.display !== "none")
      .map(o => ({ ...o, cerrado: !!o.tr.querySelector("input[disabled],select[disabled]") }));
    cont.innerHTML = items.length ? items.map(tarjeta).join("") : `<div class="vc-vacio">No tienes gastos en este mes.</div>`;
  }

  let timer = null;
  const programar = () => { clearTimeout(timer); timer = setTimeout(() => { try { pintarTarjetas(); } catch (e) { console.error("Vista celular:", e); } }, 60); };
  document.addEventListener("focusout", e => { if (pendiente && e.target.closest && e.target.closest("#vcTarjetas")) setTimeout(programar, 150); });
  window.addEventListener("resize", programar);

  function vigilar() {
    const body = document.getElementById("expenses");
    if (!body || body._vcVigilado) return;
    body._vcVigilado = true;
    new MutationObserver(programar).observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled", "style"] });
  }

  setInterval(() => {
    try {
      botonesConFotos();
      conFotos("uploadReceipt");
      conFotos("reembolsoSubir");
      vigilar();
      if (esEmpleado() && esMovil() && !document.getElementById("vcTarjetas")) programar();
    } catch (e) { console.error("Vista celular:", e); }
  }, 1000);

  const anterior = window.render || render;
  window.render = render = function () { anterior(); try { botonesConFotos(); programar(); } catch (e) { console.error(e); } };

  // ---------- App instalable ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(e => console.warn("App:", e)); });
  }

  // ---------- "Instala la app en tu celular" ----------
  // En Android/Chrome el navegador ofrece instalarla con un clic; en iPhone se hace desde Compartir › Agregar a pantalla de inicio.
  // El administrador tiene un botón 📲 por empleado con el link, un código QR y el mensaje listo para mandárselo.
  let avisoInstalar = null;
  window.addEventListener("beforeinstallprompt", e => { avisoInstalar = e; const b = document.getElementById("btnInstalarApp"); if (b) b.hidden = false; }); // sin preventDefault: en Android Chrome muestra solo su aviso "Agregar a la pantalla principal"
  window.addEventListener("appinstalled", () => { avisoInstalar = null; const b = document.getElementById("btnInstalarApp"); if (b) b.hidden = true; document.querySelectorAll(".vc-instalar-card").forEach(x => x.remove()); });
  const instalada = () => (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  const esIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  const LINK_APP = location.origin + location.pathname.replace(/index\.html$/, "");
  const escH = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function pasosHtml() {
    return '<div class="vc-pasos"><div><b>📱 iPhone</b> (Safari)<ol><li>Abre el link en <b>Safari</b>.</li><li>Toca <b>Compartir</b> <span class="vc-ico">⬆️</span> (abajo).</li><li>Toca <b>"Agregar a pantalla de inicio"</b> y luego <b>Agregar</b>.</li></ol></div>'
      + '<div><b>🤖 Android</b> (Chrome)<ol><li>Abre el link en <b>Chrome</b>.</li><li>Toca el menú <b>⋮</b> (arriba a la derecha).</li><li>Toca <b>"Instalar app"</b> o <b>"Agregar a la pantalla principal"</b>.</li></ol></div></div>'
      + '<p class="vc-nota">Queda un ícono <b>"Gastos PS"</b> en tu celular; entras con tu mismo correo y contraseña. Desde ahí puedes tomar foto a tus recibos.</p>';
  }
  function ventana(html) {
    const capa = document.createElement("div"); capa.className = "vc-crop";
    capa.innerHTML = '<div class="vc-crop-caja vc-app-caja">' + html + '<div class="vc-crop-botones"><button type="button" class="vc-btn" data-cerrar>Cerrar</button></div></div>';
    capa.addEventListener("click", e => { if (e.target === capa || e.target.hasAttribute("data-cerrar")) capa.remove(); });
    document.body.appendChild(capa); return capa;
  }
  // Código QR con qrcode.js (incluido en la app, no depende de internet)
  function qrEn(el, texto) {
    const pintar = () => { try { const q = window.qrcode(0, "M"); q.addData(texto); q.make(); el.innerHTML = q.createSvgTag({ cellSize: 5, margin: 2, scalable: false }); } catch (e) { el.textContent = ""; } };
    if (window.qrcode) return pintar();
    const sc = document.createElement("script"); sc.src = "qrcode.js?v=1"; sc.onload = pintar; document.head.appendChild(sc);
  }
  window.instalarApp = async function () {
    if (instalada()) return alert("La app ya está instalada en este dispositivo.");
    if (avisoInstalar) { avisoInstalar.prompt(); try { await avisoInstalar.userChoice; } catch (e) {} avisoInstalar = null; return; }
    const capa = ventana('<p class="vc-crop-titulo">📲 Instala la app en tu celular</p>'
      + (esMovil() ? (esIphone() ? '<p class="vc-crop-ayuda">En iPhone se instala desde Safari:</p>' : '') : '<p class="vc-crop-ayuda">Escanea este código con la cámara de tu celular para abrir la app, y luego sigue los pasos:</p><div class="vc-qr"></div><p class="vc-link">' + escH(LINK_APP) + '</p>')
      + pasosHtml());
    const q = capa.querySelector(".vc-qr"); if (q) qrEn(q, LINK_APP);
  };
  // Administrador: link, QR y mensaje para un empleado
  window.appParaEmpleado = function (nombre, correo) {
    const msg = "Hola " + (nombre || "") + ", instala la app de Control de Gastos en tu celular para subir tus recibos con foto:\n" + LINK_APP
      + "\n\niPhone: ábrelo en Safari › Compartir ⬆️ › \"Agregar a pantalla de inicio\".\nAndroid: ábrelo en Chrome › menú ⋮ › \"Instalar app\".\nEntras con tu correo" + (correo ? " (" + correo + ")" : "") + " y tu contraseña.";
    const capa = ventana('<p class="vc-crop-titulo">📲 App en el celular · ' + escH(nombre || "") + '</p><p class="vc-crop-ayuda">Mándale este mensaje, o que escanee el código con su celular:</p><div class="vc-qr"></div>'
      + '<textarea class="vc-msg" rows="7" readonly>' + escH(msg) + '</textarea>'
      + '<div class="vc-crop-botones"><button type="button" class="vc-btn vc-crop-ok" data-copiar>📋 Copiar mensaje</button>'
      + (correo ? '<a class="vc-btn" href="mailto:' + encodeURIComponent(correo) + '?subject=' + encodeURIComponent("App de Control de Gastos para tu celular") + '&body=' + encodeURIComponent(msg) + '">✉️ Enviar por correo</a>' : '') + '</div>' + pasosHtml());
    qrEn(capa.querySelector(".vc-qr"), LINK_APP);
    capa.querySelector("[data-copiar]").addEventListener("click", async e => {
      try { await navigator.clipboard.writeText(msg); } catch (er) { const t = capa.querySelector(".vc-msg"); t.select(); document.execCommand("copy"); }
      e.target.textContent = "✓ Copiado";
    });
  };
  function tarjetaInstalar() {
    if (instalada()) return;
    const casa = document.getElementById("employeeHome");
    if (!casa || casa.querySelector(".vc-instalar-card")) return;
    const c = document.createElement("div"); c.className = "box vc-instalar-card";
    // Solo instrucciones según el aparato (el botón de instalar lo pone el navegador arriba)
    const pasos = esIphone()
      ? 'En <b>Safari</b>: toca <b>Compartir</b> ⬆️ (abajo) › <b>"Agregar a pantalla de inicio"</b> › <b>Agregar</b>.'
      : esMovil()
        ? 'En <b>Chrome</b>: toca <b>"Instalar"</b> en el aviso de abajo, o el menú <b>⋮</b> (arriba a la derecha) › <b>"Instalar app"</b>.'
        : 'Arriba, en la barra de direcciones de Chrome o Edge, da clic en el ícono de <b>instalar</b> <span class="vc-ico-instalar" aria-hidden="true">⤓</span> (a la derecha) › <b>Instalar</b>. También puedes usar el botón <b>📲 Instalar app</b> junto a tu nombre.';
    c.innerHTML = '<div><b>📲 Instala la app</b> <span class="vc-nota-inline">y toma foto a tus recibos en cuanto pagues</span><br><span>' + pasos + '</span></div>';
    const cards = casa.querySelector(".cards"); casa.insertBefore(c, cards ? cards.nextSibling : null);
  }
  function botonesAppEmpleados() {
    const tb = document.getElementById("employees"); if (!tb) return;
    tb.querySelectorAll("tr").forEach(tr => {
      const tds = tr.querySelectorAll("td"); if (tds.length < 3 || tr.querySelector(".vc-app-btn")) return;
      const nombre = (tds[0].querySelector("input") ? tds[0].querySelector("input").value : tds[0].textContent).trim();
      const correo = (tds[1].querySelector("input") ? tds[1].querySelector("input").value : tds[1].textContent).trim();
      const b = document.createElement("button"); b.type = "button"; b.className = "vc-app-btn"; b.textContent = "📲 App"; b.title = "Link, código QR y mensaje para que instale la app en su celular";
      b.addEventListener("click", () => window.appParaEmpleado(nombre, correo));
      tds[tds.length - 1].appendChild(b);
    });
  }
  setInterval(() => { try { tarjetaInstalar(); botonesAppEmpleados(); } catch (e) { console.error(e); } }, 1000);
})();
