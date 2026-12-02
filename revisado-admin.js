// Palomita de "Revisado" en cada gasto. Solo la ve y la usa la administradora.
// Se guarda en el gasto (adminReviewed / adminReviewedAt); los empleados no la ven en su pantalla.
(function () {
  function session() { try { return JSON.parse(sessionStorage.getItem("controlGastosSession") || "null"); } catch (e) { return null; } }
  const esAdmin = () => session()?.role === "Administrador";

  const css = document.createElement("style");
  css.textContent = `
  .rev-check{display:flex;align-items:center;gap:4px;margin-top:3px;font-size:11px;color:#5F6E70;cursor:pointer;white-space:nowrap;user-select:none}
  .rev-check input{width:15px;height:15px;margin:0;cursor:pointer;accent-color:#2F7A68}
  tr.rev-ok td{background:#EAF5F1 !important}
  tr.rev-ok .rev-check{color:#2F7A68;font-weight:600}
  #revResumen{font-size:13px;color:#5F6E70}
  `;
  document.head.appendChild(css);

  window.marcarRevisado = function (i, valor) {
    const x = (s.expenses || [])[i]; if (!x) return;
    x.adminReviewed = !!valor;
    x.adminReviewedAt = valor ? new Date().toISOString() : "";
    save();
    pintar();
  };

  // Marca o desmarca todos los gastos que se ven con el filtro actual.
  window.marcarRevisadoVisibles = function (valor) {
    const body = document.getElementById("expenses"); if (!body) return;
    const visibles = [...body.children].map((tr, i) => ({ tr, i })).filter(o => o.tr.style.display !== "none" && s.expenses[o.i]);
    if (!visibles.length) return;
    if (!confirm((valor ? "¿Marcar como revisados " : "¿Quitar la marca de revisado a ") + visibles.length + " gasto(s) que se ven en pantalla?")) return;
    const ahora = new Date().toISOString();
    visibles.forEach(o => { const x = s.expenses[o.i]; x.adminReviewed = !!valor; x.adminReviewedAt = valor ? ahora : ""; });
    save();
    pintar();
  };

  function pintar() {
    if (!esAdmin()) return;
    const body = document.getElementById("expenses"); if (!body) return;
    let vistos = 0, revisados = 0;
    [...body.children].forEach((tr, i) => {
      const x = s.expenses[i], td = tr.children[0];
      if (!x || !td || tr.children.length < 2) return;
      let cont = td.querySelector(".rev-check");
      if (!cont) {
        cont = document.createElement("label"); cont.className = "rev-check"; cont.title = "Marca los gastos que ya revisaste (solo tú lo ves)";
        cont.innerHTML = `<input type="checkbox"> Revisado`;
        td.appendChild(cont);
      }
      const cb = cont.querySelector("input");
      cb.checked = !!x.adminReviewed;
      cb.onchange = () => window.marcarRevisado(i, cb.checked);
      tr.classList.toggle("rev-ok", !!x.adminReviewed);
      if (tr.style.display !== "none") { vistos++; if (x.adminReviewed) revisados++; }
    });
    const bar = document.getElementById("adminEmployeeFilterBar");
    if (bar) {
      let r = document.getElementById("revResumen");
      if (!r) { r = document.createElement("div"); r.id = "revResumen"; bar.appendChild(r); }
      r.innerHTML = `✔ <b>${revisados}</b> de ${vistos} revisados `
        + `<button class="split-btn" onclick="marcarRevisadoVisibles(true)">Marcar todos</button> `
        + `<button class="split-btn" onclick="marcarRevisadoVisibles(false)">Desmarcar todos</button>`;
    }
  }

  let t = null;
  const programar = () => { clearTimeout(t); t = setTimeout(() => { try { pintar(); } catch (e) { console.error("Revisado:", e); } }, 80); };
  const anterior = window.render || render;
  window.render = render = function () { anterior(); programar(); };
  // Respaldo por si otro módulo redibuja la tabla después.
  setInterval(() => {
    if (!esAdmin()) return;
    const body = document.getElementById("expenses");
    if (body && body.children.length && (!body.querySelector(".rev-check") || (document.getElementById("adminEmployeeFilterBar") && !document.getElementById("revResumen")))) programar();
  }, 1000);
})();
