// Conexión con Firebase: inicio de sesión, carga y guardado de datos.
// Los gastos viven en UNA sola colección ("gastos") que comparten la administradora y los empleados:
// - La administradora ve y edita todos los gastos, y recibe en tiempo real lo que capturan los empleados.
// - Cada empleado solo ve y edita los gastos que tienen su correo (employeeEmail).
// La seguridad real la ponen las reglas de Firestore (archivo reglas-firestore.txt).

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, setPersistence, browserSessionPersistence, sendPasswordResetEmail, EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, collection, query, where, onSnapshot, writeBatch, deleteField, serverTimestamp } from "https://www.gstatic.com/firebasejs/12.9.0/firebase-firestore.js";

const ADMIN_EMAIL = "accountspayable@peninsulasteel.com";
const firebaseConfig = {
  apiKey: "AIzaSyCVX-3idv52JFeama-J-xXgljXVkDiUn5U",
  authDomain: "control-gastos-tarjetas.firebaseapp.com",
  projectId: "control-gastos-tarjetas",
  storageBucket: "control-gastos-tarjetas.firebasestorage.app",
  messagingSenderId: "59175865970",
  appId: "1:59175865970:web:f06650346537b6a7413ceb"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
auth.languageCode = "es"; // correos de Firebase en español

// Campos que un empleado puede modificar en sus gastos (debe coincidir con las reglas de Firestore).
const CAMPOS_EMPLEADO = ["concept", "account", "center", "centerSplits", "status", "receipt", "receiptPath", "receiptName", "receiptNA", "receiptNAReason", "receiptNAAt",
  "alcohol", "authStatus", "authRequestedAt", "authRequestedBy"];
// Campos que el jefe inmediato puede modificar al autorizar o rechazar.
const CAMPOS_JEFE = ["authStatus", "authBy", "authByName", "authAt", "authComment"];

let datosCargados = false;              // evita guardar encima de Firebase si la carga falló
let sincronizados = new Map();          // id del gasto -> última versión conocida en Firebase
let accesosSincronizados = new Map();   // correo -> acceso guardado en Firebase
let detenerEscucha = null;
let escuchasSesion = [];          // escuchas del empleado / jefe
let colaGuardado = Promise.resolve();
let renderPendiente = false;

// ---------- "Ver como" (administradora): ver la pantalla de un empleado o jefe SOLO PARA CONSULTA ----------
// Se abre en otra pestaña con ?verComo=correo. En ese modo no se guarda nada (Firebase, correos, Peninsula, comprobantes).
const VER_COMO = (new URLSearchParams(location.search).get("verComo") || "").trim().toLowerCase();
const soloVer = () => !!window.SOLO_VER;
const bloquear = () => { if (soloVer()) throw new Error("Estás en modo «Ver como»: es solo para ver, no se guardan cambios."); };
const updateDocV = (...a) => { bloquear(); return updateDoc(...a); };
const setDocV = (...a) => { bloquear(); return setDoc(...a); };
const deleteDocV = (...a) => { bloquear(); return deleteDoc(...a); };
const writeBatchV = (...a) => { bloquear(); return writeBatch(...a); };
// Correo con el que se buscan "mis" datos: el del empleado que se está viendo, o el de la sesión
const correoVista = u => (soloVer() && window.verComoEmail) || String((u && u.email) || "").trim().toLowerCase();
// (el bloqueo de envíos fuera de Firebase se pone en index.html, antes de cargar las librerías)

// ---------- Utilidades ----------
const norm = v => String(v || "").trim().toLowerCase();
const esAdmin = email => norm(email) === norm(ADMIN_EMAIL);

function estable(v) {
  if (v === undefined) return "null";
  if (Array.isArray(v)) return "[" + v.map(estable).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort().map(k => JSON.stringify(k) + ":" + estable(v[k])).join(",") + "}";
  return JSON.stringify(v);
}
const iguales = (a, b) => estable(a) === estable(b);

// Quita campos temporales de pantalla (los que empiezan con "_") y valores que Firestore no acepta.
function limpio(x) {
  const o = {};
  Object.keys(x || {}).forEach(k => { if (!k.startsWith("_")) o[k] = x[k]; });
  return JSON.parse(JSON.stringify(o));
}

function nuevoId() {
  return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2);
}

function ordenar() {
  s.expenses.sort((a, b) => (typeof a.orden === "number" ? a.orden : 1e15) - (typeof b.orden === "number" ? b.orden : 1e15));
}

function siguienteOrden() {
  return (s.expenses || []).reduce((m, x) => typeof x.orden === "number" && x.orden > m ? x.orden : m, -1) + 1;
}

// Correo de acceso del empleado (vacío si no tiene acceso o está desactivado).
function correoDeEmpleado(nombre) {
  const n = norm(nombre);
  const acceso = (s.userAccess || []).find(a => norm(a.employee) === n && norm(a.email));
  if (acceso) return acceso.enabled === false ? "" : norm(acceso.email);
  const emp = (s.employees || []).find(e => norm(e.name) === n && norm(e.email));
  return emp ? norm(emp.email) : "";
}

// Jefe inmediato del empleado (nombre y correo), según Configuración → Jefes inmediatos.
function jefeDeEmpleado(nombre) {
  const emp = (s.employees || []).find(e => norm(e.name) === norm(nombre));
  if (!emp || !emp.boss) return { name: "", email: "" };
  const jefe = (s.bosses || []).find(b => norm(b.name) === norm(emp.boss));
  if (!jefe || jefe.enabled === false || !norm(jefe.email)) return { name: emp.boss, email: "" };
  return { name: jefe.name, email: norm(jefe.email) };
}

// Dirección del sistema de Peninsula (la guarda Erika al conectar "Enviar a Peninsula"); los avisos de reembolso salen desde ahí
function urlPeninsula() { try { const c = JSON.parse(localStorage.getItem("peninsulaConexion") || "null"); return c && c.url ? String(c.url) : ""; } catch (e) { return ""; } }
// Si este navegador no tiene la conexión con Peninsula (ej. la administradora entró desde otro equipo),
// se conserva la dirección que ya estaba guardada para no borrarle el aviso de Steelie a todos.
function urlAvisoGuardada() { for (const a of accesosSincronizados.values()) if (a && a.avisoUrl) return a.avisoUrl; return ""; }
function accesosDeseados() {
  const m = new Map(), avisoUrl = urlPeninsula() || urlAvisoGuardada();
  (s.employees || []).forEach(e => {
    const email = correoDeEmpleado(e.name);
    if (!email || m.has(email)) return;
    // Jefe que autoriza su reporte mensual (vacío si no tiene, o si es él mismo).
    const jefe = jefeDeEmpleado(e.name);
    const jefeEmail = jefe.email && jefe.email !== email ? jefe.email : "";
    m.set(email, { email, employee: e.name, dept: e.dept || "", role: "Empleado", isBoss: false, bossName: "", enabled: true,
      jefeEmail, jefeNombre: jefeEmail ? jefe.name : "", autoSplit: divisionDe(e),
      // Correos que reciben un aviso (solo informativo, en inglés) cuando el empleado envía un reembolso
      avisoReembolso: String(e.avisoReembolso || "").split(/[,;\s]+/).map(norm).filter(x => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)).join(", "),
      avisoUrl });
  });
  (s.bosses || []).forEach(b => {
    const email = norm(b.email);
    if (!email || b.enabled === false) return;
    if (m.has(email)) Object.assign(m.get(email), { isBoss: true, bossName: b.name });
    else m.set(email, { email, employee: "", role: "Jefe", isBoss: true, bossName: b.name, enabled: true, avisoUrl });
  });
  // Personas autorizadas para enviar reembolsos (Configuración → Reembolsos)
  const reemb = new Set((s.reimbursers || []).map(norm));
  // Quienes pueden pedir reembolsos a nombre de empleados de planta (ej. Sheila: botas de seguridad)
  const otros = new Set((s.reimbursersOthers || []).map(norm));
  m.forEach((a, email) => { a.canReimburse = reemb.has(email) || otros.has(email); a.canReimburseOthers = otros.has(email); });
  return m;
}

// Compara nombres sin importar mayúsculas, acentos, espacios de más ni caracteres invisibles.
const claveNombre = v => String(v || "").replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Si el nombre del gasto es el de un empleado configurado, pero escrito con alguna diferencia
// (doble espacio, acento, etc.), lo deja escrito exactamente como en Configuración.
function nombreOficial(nombre) {
  const k = claveNombre(nombre);
  if (!k) return nombre;
  const emp = (s.employees || []).find(e => claveNombre(e.name) === k);
  return emp ? String(emp.name).replace(/\s+/g, " ").trim() : nombre;
}

// Asegura que el gasto tenga id, orden y correo del empleado; devuelve la versión a guardar.
// División automática configurada para el empleado: [{ center, pct }] que suma 100.
function divisionDe(e) {
  const d = (e && Array.isArray(e.autoSplit)) ? e.autoSplit.filter(p => p && p.center && Number(p.pct) > 0) : [];
  const suma = Math.round(d.reduce((t, p) => t + Number(p.pct), 0) * 100) / 100;
  return d.length >= 2 && Math.abs(suma - 100) < 0.01 ? d.map(p => ({ center: p.center, pct: Number(p.pct) })) : [];
}
// Reparte un importe según los porcentajes; los centavos que sobren van al primer centro.
function repartir(importe, division) {
  const total = Math.round(Number(importe || 0) * 100);
  const partes = division.map(p => Math.round(total * p.pct / 100));
  partes[0] += total - partes.reduce((a, b) => a + b, 0);
  return division.map((p, k) => ({ center: p.center, amount: partes[k] / 100 }));
}
window.repartirDivision = repartir;
let divisionesAplicadas = 0;
// Aplica la división automática a un gasto que todavía no tiene centro ni división (una sola vez).
function aplicarDivisionAuto(x) {
  if (x.autoSplitApplied || x.center || (Array.isArray(x.centerSplits) && x.centerSplits.length)) return;
  const emp = (s.employees || []).find(e => claveNombre(e.name) === claveNombre(x.employee));
  const div = divisionDe(emp);
  if (!div.length) return;
  x.centerSplits = repartir(x.amount, div);
  x.autoSplitApplied = true;
  divisionesAplicadas++;
}

function prepararGasto(x) {
  if (!x.id) x.id = x.importId || nuevoId();
  x.id = String(x.id).replace(/\//g, "_");
  if (typeof x.orden !== "number") x.orden = siguienteOrden();
  x.employee = nombreOficial(x.employee);
  aplicarDivisionAuto(x);
  x.employeeEmail = correoDeEmpleado(x.employee);
  const jefe = jefeDeEmpleado(x.employee);
  x.bossEmail = jefe.email;
  x.bossName = jefe.name;
  return limpio(x);
}

function datosSinGastos() {
  const copia = { ...s };
  delete copia.expenses;
  return limpio(copia);
}

async function ejecutarEnLotes(operaciones) {
  for (let i = 0; i < operaciones.length; i += 400) {
    const lote = writeBatchV(db);
    operaciones.slice(i, i + 400).forEach(op => op(lote));
    await lote.commit();
  }
}

function enEdicion() {
  const a = document.activeElement;
  return !!(a && a.closest && a.closest("main") && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName));
}

// Redibuja sin interrumpir si la usuaria está escribiendo en un campo.
function renderSeguro() {
  if (enEdicion()) { renderPendiente = true; return; }
  window.render();
}
document.addEventListener("focusout", () => setTimeout(() => {
  if (renderPendiente && !enEdicion()) { renderPendiente = false; window.render(); }
}, 80));

// ---------- Sesión ----------
window.firebaseAuth = auth;
window.esAdministrador = esAdmin;
window.firebaseLogin = async (email, password) => {
  // La sesión termina al cerrar el navegador (más seguro en computadoras compartidas).
  await setPersistence(auth, browserSessionPersistence);
  return signInWithEmailAndPassword(auth, email, password);
};
window.firebaseLogout = () => signOut(auth);
window.detenerSincronizacion = () => { if (detenerEscucha) { detenerEscucha(); detenerEscucha = null; } escuchasSesion.forEach(f => f()); escuchasSesion = []; datosCargados = false; };

// ---------- Contraseñas ----------
// Recuperar: envía un correo con un enlace para crear una contraseña nueva.
window.olvideContrasena = async function () {
  const campo = document.getElementById("loginUser");
  let email = norm(campo && campo.value);
  if (!email) email = norm(prompt("Escribe tu correo para enviarte el enlace de recuperación:") || "");
  if (!email) return;
  try {
    await sendPasswordResetEmail(auth, email);
    alert("Si el correo " + email + " está registrado, en unos minutos recibirás un mensaje para crear una contraseña nueva.\n\nRevisa también la carpeta de correo no deseado (spam).");
  } catch (e) {
    console.error(e);
    const msg = e.code === "auth/invalid-email" ? "El correo no tiene un formato válido."
      : e.code === "auth/too-many-requests" ? "Se hicieron demasiados intentos. Espera unos minutos e inténtalo de nuevo."
      : "No se pudo enviar el correo. " + (e.code || e.message);
    alert(msg);
  }
};

// Cambiar: ventana para escribir la contraseña actual y la nueva.
window.abrirCambioContrasena = function () {
  let dlg = document.getElementById("dlgContrasena");
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "dlgContrasena";
    dlg.style.cssText = "border:0;border-radius:14px;padding:26px;width:min(380px,92vw);box-shadow:0 20px 55px rgba(0,0,0,.25)";
    dlg.innerHTML = '<h3 style="margin-top:0">Cambiar contraseña</h3>'
      + '<label>Contraseña actual</label><input id="pwActual" type="password" autocomplete="current-password">'
      + '<label>Contraseña nueva (mínimo 8 caracteres)</label><input id="pwNueva" type="password" autocomplete="new-password">'
      + '<label>Repite la contraseña nueva</label><input id="pwNueva2" type="password" autocomplete="new-password">'
      + '<div id="pwError" class="login-error"></div>'
      + '<div style="display:flex;gap:10px;margin-top:16px"><button type="button" class="primary" id="pwGuardar" style="text-align:center">Guardar</button>'
      + '<button type="button" id="pwCancelar" style="text-align:center;border:1px solid #cbd5e1">Cancelar</button></div>';
    document.body.appendChild(dlg);
    dlg.querySelector("#pwCancelar").onclick = () => dlg.close();
    dlg.querySelector("#pwGuardar").onclick = guardarNuevaContrasena;
  }
  ["pwActual", "pwNueva", "pwNueva2"].forEach(id => { dlg.querySelector("#" + id).value = ""; });
  dlg.querySelector("#pwError").style.display = "none";
  dlg.showModal();
};

async function guardarNuevaContrasena() {
  const dlg = document.getElementById("dlgContrasena");
  const err = dlg.querySelector("#pwError");
  const boton = dlg.querySelector("#pwGuardar");
  const actual = dlg.querySelector("#pwActual").value;
  const nueva = dlg.querySelector("#pwNueva").value;
  const nueva2 = dlg.querySelector("#pwNueva2").value;
  const mostrar = m => { err.textContent = m; err.style.display = "block"; };
  if (!actual || !nueva) return mostrar("Llena todos los campos.");
  if (nueva.length < 8) return mostrar("La contraseña nueva debe tener al menos 8 caracteres.");
  if (nueva !== nueva2) return mostrar("Las contraseñas nuevas no coinciden.");
  if (nueva === actual) return mostrar("La contraseña nueva debe ser diferente a la actual.");
  const u = auth.currentUser;
  if (!u) return mostrar("Tu sesión no está activa. Vuelve a iniciar sesión.");
  boton.disabled = true;
  try {
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, actual));
    await updatePassword(u, nueva);
    dlg.close();
    alert("Tu contraseña se cambió correctamente.");
  } catch (e) {
    console.error(e);
    mostrar(e.code === "auth/wrong-password" || e.code === "auth/invalid-credential" ? "La contraseña actual no es correcta."
      : e.code === "auth/weak-password" ? "La contraseña nueva es muy débil."
      : e.code === "auth/too-many-requests" ? "Demasiados intentos. Espera unos minutos."
      : "No se pudo cambiar la contraseña. " + (e.code || e.message));
  } finally {
    boton.disabled = false;
  }
}

// ---------- Administradora ----------
window.cargarDatosAdmin = async function () {
  const u = auth.currentUser;
  if (!u || !esAdmin(u.email)) throw new Error("La sesión de administradora no es válida.");
  datosCargados = false;

  const ref = doc(db, "usuarios", u.uid);
  const snap = await getDoc(ref);
  const datos = snap.exists() ? (snap.data().datos || {}) : null;
  if (datos) Object.keys(datos).forEach(k => { if (k !== "expenses") s[k] = datos[k]; });

  // Migración única: pasa los gastos del documento de la administradora a la colección "gastos".
  if (datos && Array.isArray(datos.expenses) && datos.expenses.length && !datos.gastosMigrados) {
    try {
      await setDocV(doc(db, "respaldos", "antes-de-migrar-" + Date.now()), { fecha: new Date().toISOString(), datos });
    } catch (e) {
      console.warn("No se pudo guardar el respaldo en Firebase; se descargará en tu computadora.", e);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" }));
      a.download = "respaldo-control-gastos-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a); a.click(); a.remove();
    }
    s.expenses = datos.expenses.map((x, i) => ({ ...x, orden: typeof x.orden === "number" ? x.orden : i }));
    // Si un empleado ya había capturado datos en la colección "gastos", se conservan.
    const existentes = new Map((await getDocs(collection(db, "gastos"))).docs.map(d => [d.id, d.data()]));
    const tieneValor = v => !(v === undefined || v === null || v === "" || v === false || (Array.isArray(v) && !v.length));
    const ops = s.expenses.map(x => {
      prepararGasto(x);
      const ex = existentes.get(x.id);
      if (ex) CAMPOS_EMPLEADO.forEach(k => { if (tieneValor(ex[k])) x[k] = ex[k]; });
      const d = limpio(x);
      return lote => lote.set(doc(db, "gastos", d.id), d);
    });
    await ejecutarEnLotes(ops);
    s.gastosMigrados = true;
    await setDocV(ref, { datos: datosSinGastos() });
  }

  const gastos = await getDocs(collection(db, "gastos"));
  s.expenses = gastos.docs.map(d => ({ ...d.data(), id: d.id }));
  ordenar();
  sincronizados = new Map(s.expenses.map(x => [x.id, limpio(x)]));

  const accesos = await getDocs(collection(db, "accesos"));
  accesosSincronizados = new Map(accesos.docs.map(d => [d.id, d.data()]));

  asignarPeriodos();
  datosCargados = true;
  escucharGastos();
  await window.guardarEnFirebase(); // actualiza accesos, catálogos y correos de los gastos si cambiaron
};

// Mes del estado de cuenta (statementPeriod "AAAA-MM") de los gastos que se subieron antes de guardarlo.
// El estado de cuenta corta unos días después de fin de mes: un cargo del 1 o 2 de diciembre que vino en el archivo
// de noviembre es de noviembre. Regla: si el mes de la fecha de cargo todavía no tiene cargos después del día 7
// (ese estado de cuenta no se ha subido), los cargos de sus primeros días son del mes anterior.
// Se guarda una sola vez; los que se suban después toman el mes al importarse.
function asignarPeriodos() {
  const fecha = x => { const m = String(x.postingDate || x.date || "").match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); return m ? { y: +m[3], mo: +m[1], d: +m[2] } : null; };
  const clave = (y, mo) => y + "-" + String(mo).padStart(2, "0");
  const sin = (s.expenses || []).filter(x => !/^\d{4}-\d{2}$/.test(String(x.statementPeriod || "")));
  if (!sin.length) return;
  const llenos = new Set();
  (s.expenses || []).forEach(x => { const f = fecha(x); if (f && f.d > 7) llenos.add(clave(f.y, f.mo)); });
  sin.forEach(x => {
    const f = fecha(x); if (!f) return;
    let k = clave(f.y, f.mo);
    if (f.d <= 7 && !llenos.has(k)) k = f.mo === 1 ? clave(f.y - 1, 12) : clave(f.y, f.mo - 1);
    x.statementPeriod = k;
  });
}

async function guardarTodo() {
  const u = auth.currentUser;
  if (!u || !esAdmin(u.email) || !datosCargados) return;
  const ops = [];

  ops.push(lote => lote.set(doc(db, "usuarios", u.uid), { datos: datosSinGastos() }));
  ops.push(lote => lote.set(doc(db, "catalogos", "empleados"), { accounts: limpio({ a: s.accounts || [] }).a, centers: limpio({ c: s.centers || [] }).c }));

  const deseados = accesosDeseados();
  deseados.forEach((a, email) => { if (!iguales(accesosSincronizados.get(email), a)) ops.push(lote => lote.set(doc(db, "accesos", email), a)); });
  accesosSincronizados.forEach((a, email) => { if (!deseados.has(email)) ops.push(lote => lote.delete(doc(db, "accesos", email))); });

  const guardados = new Map();
  const borrados = [];
  (s.expenses || []).forEach(x => {
    const d = prepararGasto(x);
    guardados.set(d.id, d);
    const previo = sincronizados.get(d.id);
    if (!previo) { ops.push(lote => lote.set(doc(db, "gastos", d.id), d)); return; }
    const cambios = {};
    new Set([...Object.keys(previo), ...Object.keys(d)]).forEach(k => {
      if (!iguales(previo[k], d[k])) cambios[k] = (k in d) ? d[k] : deleteField();
    });
    if (Object.keys(cambios).length) ops.push(lote => lote.update(doc(db, "gastos", d.id), cambios));
  });
  sincronizados.forEach((v, id) => { if (!guardados.has(id)) { borrados.push(id); ops.push(lote => lote.delete(doc(db, "gastos", id))); } });

  await ejecutarEnLotes(ops);
  if (divisionesAplicadas) { divisionesAplicadas = 0; renderSeguro(); }
  guardados.forEach((d, id) => sincronizados.set(id, d));
  borrados.forEach(id => sincronizados.delete(id));
  accesosSincronizados = deseados;
}

// Los guardados se hacen en fila para que no se pisen entre sí.
window.guardarEnFirebase = function () {
  colaGuardado = colaGuardado.catch(() => {}).then(guardarTodo);
  return colaGuardado;
};

// Recibe en tiempo real lo que capturan los empleados.
function escucharGastos() {
  if (detenerEscucha) detenerEscucha();
  detenerEscucha = onSnapshot(collection(db, "gastos"), snap => {
    let cambio = false;
    snap.docChanges().forEach(ch => {
      if (ch.doc.metadata.hasPendingWrites) return;
      const id = ch.doc.id;
      const i = s.expenses.findIndex(x => x.id === id);
      if (ch.type === "removed") {
        if (i >= 0) { s.expenses.splice(i, 1); cambio = true; }
        sincronizados.delete(id);
        return;
      }
      const remoto = { ...ch.doc.data(), id };
      const remotoLimpio = limpio(remoto);
      if (iguales(sincronizados.get(id), remotoLimpio)) return;
      sincronizados.set(id, remotoLimpio);
      if (i >= 0) {
        const x = s.expenses[i];
        Object.keys(x).forEach(k => { if (!k.startsWith("_") && !(k in remoto)) delete x[k]; });
        Object.assign(x, remoto);
      } else {
        s.expenses.push(remoto);
      }
      cambio = true;
    });
    if (cambio) { ordenar(); renderSeguro(); }
  }, err => console.error("Error en la sincronización de gastos:", err));
}

// ---------- Empleados y jefes ----------
const base = x => { const o = {}; CAMPOS_EMPLEADO.forEach(k => { o[k] = x[k] === undefined ? null : JSON.parse(JSON.stringify(x[k])); }); return o; };

// Mantiene una lista (s.expenses o s.teamExpenses) al día con lo que cambia en Firebase.
function escucharLista(q, obtenerLista, alCambiar) {
  return onSnapshot(q, snap => {
    let cambio = false;
    const lista = obtenerLista();
    snap.docChanges().forEach(ch => {
      if (ch.doc.metadata.hasPendingWrites) return;
      const id = ch.doc.id;
      const i = lista.findIndex(x => x.id === id);
      if (ch.type === "removed") { if (i >= 0) { lista.splice(i, 1); cambio = true; } return; }
      const remoto = { ...ch.doc.data(), id, _firestoreId: id };
      if (i >= 0) {
        const x = lista[i];
        if (iguales(limpio(x), limpio(remoto))) return;
        Object.keys(x).forEach(k => { if (!k.startsWith("_") && !(k in remoto)) delete x[k]; });
        Object.assign(x, remoto);
        x._base = base(x);
      } else {
        remoto._base = base(remoto);
        lista.push(remoto);
      }
      cambio = true;
    });
    if (cambio) { lista.sort((a, b) => (a.orden ?? 1e15) - (b.orden ?? 1e15)); alCambiar(); }
  }, err => console.error("Error en la sincronización:", err));
}

// Para el botón "Ver como": usuarios con acceso (nombre, correo, si es jefe)
window.usuariosParaVer = function () {
  try { return [...accesosDeseados().entries()].filter(([, a]) => a && a.enabled !== false).map(([email, a]) => ({ email, nombre: a.employee || a.bossName || email, jefe: !!a.isBoss, empleado: !!a.employee }))
    .sort((x, y) => x.nombre.localeCompare(y.nombre)); } catch (e) { return []; }
};

window.cargarSesionEmpleado = async function (email) {
  email = norm(email);
  const acceso = await getDoc(doc(db, "accesos", email));
  if (!acceso.exists() || acceso.data().enabled === false) throw new Error("Este usuario no tiene acceso habilitado.");
  const info = acceso.data();
  const catalogo = await getDoc(doc(db, "catalogos", "empleados"));
  s.employees = [];
  s.userAccess = [];
  s.statementSummaries = {};
  s.expenses = [];
  s.teamExpenses = [];
  if (catalogo.exists()) {
    s.accounts = catalogo.data().accounts || [];
    s.centers = catalogo.data().centers || [];
  }
  const centrosTodos = s.centers;
  escuchasSesion.forEach(f => f()); escuchasSesion = [];
  if (info.employee) {
    const q = query(collection(db, "gastos"), where("employeeEmail", "==", email));
    const gastos = await getDocs(q);
    s.expenses = gastos.docs.map(d => { const x = { ...d.data(), id: d.id, _firestoreId: d.id }; x._base = base(x); return x; });
    ordenar();
    escuchasSesion.push(escucharLista(q, () => s.expenses, renderSeguro));
  }
  // Cada empleado solo ve los centros de costos de su departamento
  // (más los que ya tenga usados en sus gastos, para no perderlos).
  const sinAcentos = v => norm(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (info.employee && info.dept) {
    const usados = new Set();
    s.expenses.forEach(x => { if (x.center) usados.add(x.center); (x.centerSplits || []).forEach(p => usados.add(p.center)); });
    const propios = centrosTodos.filter(c => sinAcentos(c.dept) === sinAcentos(info.dept) || usados.has(c.name));
    if (propios.length) s.centers = propios;
  }
  if (info.isBoss) {
    const q = query(collection(db, "gastos"), where("bossEmail", "==", email));
    const equipo = await getDocs(q);
    s.teamExpenses = equipo.docs.map(d => ({ ...d.data(), id: d.id, _firestoreId: d.id }));
    s.teamExpenses.sort((a, b) => (a.orden ?? 1e15) - (b.orden ?? 1e15));
    escuchasSesion.push(escucharLista(q, () => s.teamExpenses, () => { if (window.renderAutorizaciones) window.renderAutorizaciones(); }));
  }
  return {
    user: email,
    name: info.employee || info.bossName || email,
    employee: info.employee || "",
    role: "Empleado",
    isBoss: !!info.isBoss,
    bossName: info.bossName || "",
    dept: info.dept || "",
    jefeEmail: info.jefeEmail || "",
    jefeNombre: info.jefeNombre || "",
    autoSplit: Array.isArray(info.autoSplit) ? info.autoSplit : [],
    canReimburse: !!info.canReimburse,
    canReimburseOthers: !!info.canReimburseOthers,
    avisoReembolso: info.avisoReembolso || "",
    avisoUrl: info.avisoUrl || ""
  };
};

// Dirección de Peninsula para avisar a Steelie, leída en el momento (por si la sesión se abrió antes de que se guardara)
window.urlAvisoActual = async function () {
  try {
    const u = auth.currentUser; if (!u || !u.email) return "";
    const d = await getDoc(doc(db, "accesos", u.email.toLowerCase()));
    return d.exists() ? String(d.data().avisoUrl || "") : "";
  } catch (e) { return ""; }
};

// El empleado guarda solo los campos permitidos que realmente cambió.
window.guardarGastoEmpleado = async function (x) {
  const id = x && (x._firestoreId || x.id);
  if (!id) return;
  const previo = x._base || {};
  const cambios = {};
  // Vacío (sin dato, "", false) contra vacío no es un cambio: así no se mandan campos de más
  const vacio = v => v === undefined || v === null || v === "" || v === false;
  CAMPOS_EMPLEADO.forEach(k => {
    const valor = x[k] === undefined ? null : x[k];
    if (vacio(previo[k]) && vacio(valor)) return;
    if (!iguales(previo[k], valor)) cambios[k] = x[k] === undefined ? deleteField() : JSON.parse(JSON.stringify(x[k]));
  });
  if (!Object.keys(cambios).length) return;
  try {
    await updateDocV(doc(db, "gastos", id), cambios);
  } catch (e) {
    // Para saber por qué Firebase no dejó guardar: qué campos se mandaron y de quién es el gasto
    const u = auth.currentUser;
    throw new Error((e.code || e.message || "error") + " · campos: " + Object.keys(cambios).join(", ")
      + " · gasto de: " + (x.employeeEmail || "?") + " · sesión: " + (u ? u.email : "?") + " · id: " + id);
  }
  x._base = base(x);
};

// El jefe autoriza o rechaza un gasto de su equipo.
window.decidirAutorizacion = async function (id, decision, comentario) {
  const u = auth.currentUser;
  if (!u) throw new Error("Tu sesión no está activa.");
  if (!["Autorizada", "Rechazada"].includes(decision)) throw new Error("Decisión no válida.");
  let nombre = u.email;
  try { nombre = JSON.parse(sessionStorage.getItem("controlGastosSession") || "{}").bossName || u.email; } catch (e) {}
  const cambios = { authStatus: decision, authBy: norm(u.email), authByName: nombre, authAt: new Date().toISOString(), authComment: comentario || "" };
  await updateDocV(doc(db, "gastos", id), cambios);
  const x = (s.teamExpenses || []).find(g => g.id === id);
  if (x) Object.assign(x, cambios);
};

// ---------- Reporte mensual firmado ----------
// El empleado firma y envía su reporte del mes; queda una copia fija de las líneas.
window.enviarReporteMensual = async function (datos) {
  const u = auth.currentUser;
  if (!u) throw new Error("Tu sesión no está activa.");
  const email = norm(u.email);
  const id = email + "_" + datos.period;
  // Si el empleado tiene jefe asignado, el reporte va primero con el jefe; si no, directo a Cuentas por Pagar.
  let sess = {};
  try { sess = JSON.parse(sessionStorage.getItem("controlGastosSession") || "{}"); } catch (e) {}
  const jefeEmail = norm(sess.jefeEmail);
  const registro = JSON.parse(JSON.stringify({ ...datos, employeeEmail: email,
    status: jefeEmail ? "Por autorizar jefe" : "Enviado", reviewComment: "",
    bossEmail: jefeEmail, bossName: jefeEmail ? (sess.jefeNombre || "") : "",
    bossApprovedBy: "", bossApprovedName: "", bossApprovedAt: "" }));
  registro.signedAtServer = serverTimestamp();
  await setDocV(doc(db, "reportes", id), registro);
  if (window.avisarCorreo) window.avisarCorreo(registro.status === "Por autorizar jefe" ? "reporte_jefe" : "reporte_admin", registro);
  return id;
};
window.misReportesMensuales = async function () {
  const u = auth.currentUser;
  if (!u) return [];
  const r = await getDocs(query(collection(db, "reportes"), where("employeeEmail", "==", correoVista(u))));
  return r.docs.map(d => ({ id: d.id, ...d.data() }));
};
window.reportesMensualesRecibidos = async function () {
  const r = await getDocs(collection(db, "reportes"));
  return r.docs.map(d => ({ id: d.id, ...d.data() }));
};
// Jefe: reportes de su equipo (pendientes y ya revisados por él).
window.reportesPorAutorizar = async function () {
  const u = auth.currentUser;
  if (!u) return [];
  const r = await getDocs(query(collection(db, "reportes"), where("bossEmail", "==", correoVista(u))));
  return r.docs.map(d => ({ id: d.id, ...d.data() }));
};
// Jefe: autoriza (pasa a Cuentas por Pagar) o devuelve al empleado.
window.decidirReporteJefe = async function (id, autorizar, comentario) {
  const u = auth.currentUser;
  if (!u) throw new Error("Tu sesión no está activa.");
  let nombre = u.email;
  try { const ss = JSON.parse(sessionStorage.getItem("controlGastosSession") || "{}"); nombre = ss.bossName || ss.employee || u.email; } catch (e) {}
  const ahora = new Date().toISOString();
  const cambios = autorizar
    ? { status: "Enviado", bossApprovedBy: norm(u.email), bossApprovedName: nombre, bossApprovedAt: ahora }
    : { status: "Devuelto", reviewComment: comentario || "", reviewedBy: norm(u.email), reviewedByName: nombre, reviewedAt: ahora };
  await updateDocV(doc(db, "reportes", id), cambios);
  if (autorizar && window.avisarCorreo) {
    getDoc(doc(db, "reportes", id)).then(d => { if (d.exists()) window.avisarCorreo("reporte_autorizado", d.data()); }).catch(e => console.warn(e));
  }
};
window.cambiarEstadoReporte = async function (id, status, comentario) {
  const u = auth.currentUser;
  await updateDocV(doc(db, "reportes", id), { status, reviewComment: comentario || "", reviewedBy: norm(u && u.email), reviewedByName: "Cuentas por Pagar", reviewedAt: new Date().toISOString() });
};

// ---------- Reembolsos ----------
window.misReembolsos = async function () {
  const u = auth.currentUser; if (!u) return [];
  const r = await getDocs(query(collection(db, "reembolsos"), where("ownerEmail", "==", correoVista(u))));
  return r.docs.map(d => ({ id: d.id, ...d.data() }));
};
window.guardarReembolso = async function (id, datos) {
  const u = auth.currentUser; if (!u) throw new Error("Tu sesión no está activa.");
  const registro = JSON.parse(JSON.stringify({ ...datos, ownerEmail: norm(u.email) }));
  registro.updatedAt = new Date().toISOString();
  // Al enviarlo: si el empleado tiene jefe asignado, va primero con el jefe; si no, directo a Cuentas por Pagar.
  if (registro.status === "Enviado") {
    let sess = {};
    try { sess = JSON.parse(sessionStorage.getItem("controlGastosSession") || "{}"); } catch (e) {}
    const jefeEmail = norm(sess.jefeEmail);
    Object.assign(registro, { status: jefeEmail ? "Por autorizar jefe" : "Enviado", bossEmail: jefeEmail, bossName: jefeEmail ? (sess.jefeNombre || "") : "",
      bossApprovedBy: "", bossApprovedName: "", bossApprovedAt: "" });
  } else if (registro.status === "Borrador") {
    registro.bossEmail = "";
  }
  await setDocV(doc(db, "reembolsos", id), registro);
  if (window.avisarCorreo && registro.status === "Por autorizar jefe") window.avisarCorreo("reembolso_jefe", registro);
  else if (window.avisarCorreo && registro.status === "Enviado") window.avisarCorreo("reembolso", registro);
};
window.eliminarReembolso = async function (id) { await deleteDocV(doc(db, "reembolsos", id)); };
// Administradora: elimina un reporte mensual recibido.
window.eliminarReporteMensual = async function (id) { await deleteDocV(doc(db, "reportes", id)); };
window.reembolsosRecibidos = async function () {
  const r = await getDocs(collection(db, "reembolsos"));
  return r.docs.map(d => ({ id: d.id, ...d.data() })).filter(x => x.status !== "Borrador");
};
// Jefe: reembolsos de su equipo (pendientes y ya revisados por él).
window.reembolsosPorAutorizar = async function () {
  const u = auth.currentUser; if (!u) return [];
  const r = await getDocs(query(collection(db, "reembolsos"), where("bossEmail", "==", correoVista(u))));
  return r.docs.map(d => ({ id: d.id, ...d.data() }));
};
// Jefe: autoriza (pasa a Cuentas por Pagar) o devuelve al empleado.
window.decidirReembolsoJefe = async function (id, autorizar, comentario) {
  const u = auth.currentUser;
  if (!u) throw new Error("Tu sesión no está activa.");
  let nombre = u.email;
  try { const ss = JSON.parse(sessionStorage.getItem("controlGastosSession") || "{}"); nombre = ss.bossName || ss.employee || u.email; } catch (e) {}
  const ahora = new Date().toISOString();
  const cambios = autorizar
    ? { status: "Enviado", bossApprovedBy: norm(u.email), bossApprovedName: nombre, bossApprovedAt: ahora }
    : { status: "Devuelto", reviewComment: comentario || "", reviewedBy: norm(u.email), reviewedByName: nombre, reviewedAt: ahora };
  await updateDocV(doc(db, "reembolsos", id), cambios);
  if (autorizar && window.avisarCorreo) {
    getDoc(doc(db, "reembolsos", id)).then(d => { if (d.exists()) window.avisarCorreo("reembolso_autorizado", d.data()); }).catch(e => console.warn(e));
  }
};
// Administradora: guarda el envío a Peninsula y el estado de pago que regresa de allá.
window.pagoReembolso = async function (id, cambios) {
  await updateDocV(doc(db, "reembolsos", id), JSON.parse(JSON.stringify(cambios)));
};
window.estadoReembolso = async function (id, status, comentario) {
  const u = auth.currentUser;
  await updateDocV(doc(db, "reembolsos", id), { status, reviewComment: comentario || "", reviewedBy: norm(u && u.email), reviewedByName: "Cuentas por Pagar", reviewedAt: new Date().toISOString() });
};

// ---------- Restaurar sesión al recargar la página ----------
const primerEstado = new Promise(res => { const off = onAuthStateChanged(auth, u => { off(); res(u); }); });

(async function restaurarSesion() {
  const u = await primerEstado;
  if (!u) { sessionStorage.removeItem("controlGastosSession"); return; }
  try {
    if (esAdmin(u.email) && VER_COMO) {
      // La administradora viendo la pantalla de un empleado o jefe (solo lectura)
      window.SOLO_VER = true; window.verComoEmail = VER_COMO;
      const sess = await window.cargarSesionEmpleado(VER_COMO);
      sess.soloVer = true;
      sessionStorage.setItem("controlGastosSession", JSON.stringify(sess));
      document.getElementById("loginScreen").style.display = "none";
      document.getElementById("appShell").style.display = "block";
      document.getElementById("userLabel").textContent = sess.name;
      document.getElementById("roleLabel").textContent = sess.isBoss ? "Jefe" : sess.role;
      const aviso = document.createElement("div");
      aviso.id = "avisoVerComo";
      aviso.style.cssText = "position:sticky;top:0;z-index:9999;background:#FFF3CD;color:#7A5200;border-bottom:2px solid #E0B400;padding:8px 14px;font-weight:bold;text-align:center";
      aviso.textContent = "👁 Estás viendo la pantalla de " + sess.name + " (" + VER_COMO + "). Es solo para ver: no se guarda ningún cambio. Cierra esta pestaña para volver.";
      document.body.prepend(aviso);
      document.title = "👁 " + sess.name + " · " + document.title;
      window.render();
      if (window.applyRoleUI) window.applyRoleUI(sess);
      if (window.installEmployeeReports) window.installEmployeeReports();
      return;
    }
    if (esAdmin(u.email)) {
      const sess = { user: u.email, name: "Administrador", role: "Administrador" };
      sessionStorage.setItem("controlGastosSession", JSON.stringify(sess));
      await window.openApp(sess);
    } else {
      const sess = await window.cargarSesionEmpleado(u.email);
      sessionStorage.setItem("controlGastosSession", JSON.stringify(sess));
      document.getElementById("loginScreen").style.display = "none";
      document.getElementById("appShell").style.display = "block";
      document.getElementById("userLabel").textContent = sess.name;
      document.getElementById("roleLabel").textContent = sess.role;
      window.render();
      if (window.applyRoleUI) window.applyRoleUI(sess);
      if (window.installEmployeeReports) window.installEmployeeReports();
    }
  } catch (e) {
    console.error("No se pudo restaurar la sesión:", e);
    await signOut(auth);
    sessionStorage.removeItem("controlGastosSession");
  }
})();
