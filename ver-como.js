// "Ver como" (solo la administradora): abre en otra pestaña la pantalla de un empleado o jefe,
// tal como la ve esa persona, SOLO PARA CONSULTA (no se guarda nada). No necesita su contraseña.
(function () {
  const sesion = () => { try { return JSON.parse(sessionStorage.getItem("controlGastosSession") || "null"); } catch (e) { return null; } };
  const esAdmin = () => (sesion() || {}).role === "Administrador";
  const esc = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function asegurarBoton() {
    const zona = document.querySelector(".topbar .user-area");
    if (!zona) return;
    let b = document.getElementById("btnVerComo");
    if (!b) {
      b = document.createElement("button");
      b.id = "btnVerComo"; b.className = "logout"; b.type = "button";
      b.textContent = "👁 Ver como…";
      b.title = "Ver la pantalla de un empleado o jefe, solo para revisar (no se cambia nada)";
      b.addEventListener("click", abrir);
      zona.insertBefore(b, zona.querySelector("button"));
    }
    b.style.display = esAdmin() ? "" : "none";
  }

  function abrir() {
    const usuarios = window.usuariosParaVer ? window.usuariosParaVer() : [];
    if (!usuarios.length) return alert("No encontré usuarios con acceso. Revisa Configuración › Accesos.");
    let dlg = document.getElementById("dlgVerComo");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.id = "dlgVerComo";
      dlg.style.cssText = "border:1px solid #cbd5e1;border-radius:10px;padding:20px;max-width:440px;width:92%";
      document.body.appendChild(dlg);
    }
    dlg.innerHTML = `<h3 style="margin-top:0">👁 Ver como…</h3>
      <p style="color:#475569;margin-top:0">Se abre en otra pestaña la pantalla de esa persona, igual que la ve ella. Es <b>solo para revisar</b>: no se guarda ni se envía nada.</p>
      <label style="display:block;margin-bottom:14px">Usuario<br><select id="verComoUsuario" style="width:100%;margin-top:4px">`
      + usuarios.map(u => `<option value="${esc(u.email)}">${esc(u.nombre)}${u.jefe ? " · jefe" : ""}${u.empleado ? "" : " (solo acceso)"} — ${esc(u.email)}</option>`).join("")
      + `</select></label>
      <div style="display:flex;gap:10px;justify-content:flex-end"><button type="button" class="logout" id="verComoCancelar">Cancelar</button><button type="button" id="verComoAbrir" style="background:#1F3361;color:#fff;border:0;border-radius:6px;padding:8px 16px;font-weight:bold">Abrir</button></div>`;
    dlg.querySelector("#verComoCancelar").onclick = () => dlg.close();
    dlg.querySelector("#verComoAbrir").onclick = () => {
      const email = dlg.querySelector("#verComoUsuario").value;
      dlg.close();
      // Sin "noopener": la pestaña nueva hereda la sesión de esta (la de la administradora)
      window.open(location.pathname + "?verComo=" + encodeURIComponent(email), "_blank");
    };
    dlg.showModal();
  }

  const anterior = window.render || (typeof render === "function" ? render : null);
  if (anterior) {
    window.render = render = function () { anterior.apply(this, arguments); asegurarBoton(); };
  }
  asegurarBoton();
})();
