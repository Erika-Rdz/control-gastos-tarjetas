// 1) Fila seleccionada: das clic en un renglón de gastos y queda resaltado para distinguirlo (otro clic lo quita).
//    Se recuerda en esta computadora aunque la tabla se vuelva a dibujar.
// 2) División entre centros: en la hoja solo se ve "✂️ N centros"; al darle clic aparece el desglose en una ventanita.
(function () {
  const css = document.createElement("style");
  css.textContent = `
  #expenses tr{cursor:default}
  #expenses tr.fila-sel td{background:#FFF4C2 !important;border-top:2px solid #E0A800 !important;border-bottom:2px solid #E0A800 !important}
  #expenses tr.fila-sel td:first-child{box-shadow:inset 5px 0 0 #E0A800}
  .split-chip{display:inline-block;margin:3px 0 0;padding:2px 8px;border:1px solid #9DB8C9;border-radius:999px;background:#EEF5F9;color:#173b67;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;width:auto}
  .split-chip:hover{background:#DCEAF2}
  #divPop{position:fixed;z-index:9999;background:#fff;border:1px solid #9DB8C9;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:10px 12px;font-size:13px;max-width:440px;max-height:60vh;overflow:auto}
  #divPop table{border-collapse:collapse;width:100%}
  #divPop td{padding:3px 6px;border-bottom:1px solid #eef1f4;background:#fff !important}
  #divPop td.n{text-align:right;white-space:nowrap;font-weight:600}
  #divPop .cab{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:6px;font-weight:700;color:#173b67}
  #divPop .x{border:0;background:none;font-size:16px;cursor:pointer;padding:0 4px;width:auto;color:#5F6E70}
  `;
  document.head.appendChild(css);

  // ---------- Fila seleccionada ----------
  const CLAVE = "cg_filaSeleccionada";
  const leer = () => { try { return localStorage.getItem(CLAVE) || ""; } catch (e) { return ""; } };
  const guardar = v => { try { v ? localStorage.setItem(CLAVE, v) : localStorage.removeItem(CLAVE); } catch (e) {} };
  const idDe = i => { const x = (s.expenses || [])[i]; return x ? String(x.id || "") : ""; };

  function pintarSeleccion() {
    const body = document.getElementById("expenses"); if (!body) return;
    const sel = leer();
    [...body.children].forEach((tr, i) => tr.classList.toggle("fila-sel", !!sel && idDe(i) === sel));
  }
  document.addEventListener("click", e => {
    const tr = e.target.closest && e.target.closest("#expenses > tr");
    if (!tr) return;
    // Los clics en campos, botones y ligas siguen funcionando normal y no cambian la selección
    if (e.target.closest("input,select,textarea,button,a,label")) return;
    const i = [...tr.parentNode.children].indexOf(tr), id = idDe(i);
    if (!id) return;
    guardar(leer() === id ? "" : id);
    pintarSeleccion();
  });
  // La tabla se redibuja seguido; se vuelve a pintar la selección
  new MutationObserver(() => pintarSeleccion()).observe(document.body, { childList: true, subtree: true });

  // ---------- Desglose de la división ----------
  function cerrar() { const p = document.getElementById("divPop"); if (p) p.remove(); }
  window.verDivision = function (i, btn) {
    const x = (s.expenses || [])[i];
    const abierto = document.getElementById("divPop");
    if (abierto && abierto.dataset.i === String(i)) return cerrar();
    cerrar();
    if (!x || !Array.isArray(x.centerSplits)) return;
    const total = x.centerSplits.reduce((a, p) => a + Number(p.amount || 0), 0);
    const pop = document.createElement("div");
    pop.id = "divPop"; pop.dataset.i = i;
    pop.innerHTML = `<div class="cab"><span>✂️ ${esc(x.supplier || x.merchant || "")} · ${money(x.amount)}</span><button type="button" class="x" title="Cerrar">✕</button></div>`
      + `<table>${x.centerSplits.map(p => `<tr><td>${esc(p.center)}</td><td class="n">${money(p.amount)}</td></tr>`).join("")}`
      + `<tr><td><b>Total distribuido</b></td><td class="n">${money(total)}</td></tr></table>`
      + (typeof avisoDivision === "function" ? avisoDivision(x, true) : "");
    document.body.appendChild(pop);
    pop.querySelector(".x").onclick = cerrar;
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let left = Math.min(r.left, window.innerWidth - w - 10), top = r.bottom + 4;
    if (top + h > window.innerHeight - 10) top = Math.max(10, r.top - h - 4);
    pop.style.left = Math.max(10, left) + "px"; pop.style.top = top + "px";
  };
  document.addEventListener("click", e => { const p = document.getElementById("divPop"); if (p && !p.contains(e.target) && !e.target.closest(".split-chip")) cerrar(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") cerrar(); });
  window.addEventListener("scroll", cerrar, true);
})();
