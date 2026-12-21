// Comprobantes PDF privados en Supabase Storage usando la sesión de Firebase.
(function(){
function cfg(){if(!window.SUPABASE_CONFIG)throw new Error("La configuración de comprobantes aún no está lista.");return window.SUPABASE_CONFIG}
async function headers(contentType){const user=window.firebaseAuth&&window.firebaseAuth.currentUser;if(!user)throw new Error("Tu sesión no está activa.");const token=await user.getIdToken(false);return {apikey:cfg().publishableKey,Authorization:"Bearer "+token,...(contentType?{"Content-Type":contentType}:{})}}
function safeName(name){return String(name||"comprobante.pdf").replace(/[^a-zA-Z0-9._-]/g,"_")}
function employeeSession(){try{return JSON.parse(sessionStorage.getItem('controlGastosSession')||'null')?.role==='Empleado'}catch(e){return false}}
async function persistReceipt(x){if(employeeSession()&&window.guardarGastoEmpleado){await window.guardarGastoEmpleado(x)}else{save()}}
window.uploadReceipt=async function(i,input){const x=s.expenses[i],file=input&&input.files&&input.files[0];if(!x||!file)return;if(file.type!=="application/pdf"&&!/\.pdf$/i.test(file.name)){alert("El comprobante debe ser un archivo PDF.");input.value="";return}if(file.size>10*1024*1024){alert("El PDF no puede pesar más de 10 MB.");input.value="";return}if(!file.size){alert("El archivo está vacío (0 bytes). Vuelve a guardar el PDF e inténtalo de nuevo.");input.value="";return}{const t=tipoArchivo(new Uint8Array(await file.slice(0,1024).arrayBuffer()));if(!t.pdf){alert("Este archivo dice .pdf pero en realidad es "+t.desc+". Abre el comprobante original y guárdalo como PDF (Imprimir › Guardar como PDF) antes de subirlo.");input.value="";return}}const user=window.firebaseAuth&&window.firebaseAuth.currentUser;if(!user){alert("Tu sesión no está activa. Vuelve a iniciar sesión.");return}input.disabled=true;try{const path=user.uid+"/"+(x.id||x._firestoreId||("gasto-"+i))+"/"+Date.now()+"-"+safeName(file.name);const res=await fetch(cfg().url+"/storage/v1/object/comprobantes/"+path,{method:"POST",headers:await headers("application/pdf"),body:file});if(!res.ok){const detail=await res.text();throw new Error(detail||("Error "+res.status))}x.receipt=true;x.receiptPath=path;x.receiptName=file.name;x.receiptNA=false;x.receiptNAReason="";x.receiptNAAt="";await persistReceipt(x);render();alert("Comprobante guardado correctamente.")}catch(err){console.error("Error al subir comprobante:",err);alert("No se pudo subir el comprobante. "+(err&&err.message?err.message:""));input.disabled=false}};
window.viewReceipt=async function(i){const x=s.expenses[i];if(!x||!x.receiptPath)return;const w=window.open("","_blank");if(w)w.document.write('<p style="font-family:Arial;padding:20px">Abriendo comprobante…</p>');try{const res=await fetch(cfg().url+"/storage/v1/object/sign/comprobantes/"+x.receiptPath,{method:"POST",headers:await headers("application/json"),body:JSON.stringify({expiresIn:300})});if(!res.ok){const detail=await res.text();throw new Error(detail||("Error "+res.status))}const data=await res.json(),signed=data.signedURL||data.signedUrl;if(!signed)throw new Error("No se recibió el enlace temporal.");
/* Se descarga primero para revisar qué es: si no es un PDF de verdad, Chrome solo dice "Failed to load PDF document" */
const r=await fetch(cfg().url+"/storage/v1"+signed);if(!r.ok)throw new Error("Error "+r.status);const buf=new Uint8Array(await r.arrayBuffer());const tipo=tipoArchivo(buf);const nombre=x.receiptName||"comprobante";
if(tipo.pdf||tipo.img){const u=URL.createObjectURL(new Blob([buf],{type:tipo.mime}));if(w)w.location.href=u;else window.open(u,"_blank");setTimeout(()=>URL.revokeObjectURL(u),300000);return}
if(w)w.close();
const msg=buf.length===0?"El archivo de este comprobante está VACÍO (0 bytes): se subió mal. Pide que lo vuelvan a subir con 🔄 Reemplazar.":"Este comprobante NO es un PDF válido ("+tipo.desc+", "+Math.round(buf.length/1024)+" KB), por eso no se puede ver. Pide el PDF original y súbelo con 🔄 Reemplazar.\n\n¿Quieres descargar el archivo tal como está para revisarlo?";
if(buf.length===0){alert(msg);return}
if(confirm(msg)){const u=URL.createObjectURL(new Blob([buf],{type:"application/octet-stream"})),a=document.createElement("a");a.href=u;a.download=nombre.replace(/\.pdf$/i,"")+tipo.ext;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000)}}catch(err){if(w)w.close();console.error("Error al abrir comprobante:",err);alert("No se pudo abrir el comprobante. "+(err&&err.message?err.message:""))}};
function tipoArchivo(b){const ini=String.fromCharCode.apply(null,b.slice(0,1024));const h=k=>k.every((v,n)=>b[n]===v);
if(ini.indexOf("%PDF")>=0)return{pdf:1,mime:"application/pdf",desc:"PDF",ext:".pdf"};
if(h([0xFF,0xD8,0xFF]))return{img:1,mime:"image/jpeg",desc:"foto JPG",ext:".jpg"};
if(h([0x89,0x50,0x4E,0x47]))return{img:1,mime:"image/png",desc:"imagen PNG",ext:".png"};
if(/^....ftyp(heic|heix|mif1|msf1)/.test(ini))return{desc:"foto HEIC de iPhone",ext:".heic"};
if(h([0x50,0x4B,0x03,0x04]))return{desc:"archivo comprimido / Word / Excel",ext:".zip"};
if(h([0xD0,0xCF,0x11,0xE0]))return{desc:"archivo de Outlook u Office antiguo",ext:".msg"};
if(/<html|<!doctype/i.test(ini))return{desc:"página web (HTML)",ext:".html"};
if(/^(From:|Received:|MIME-Version|Return-Path)/im.test(ini))return{desc:"correo guardado (.eml)",ext:".eml"};
return{desc:"tipo de archivo desconocido",ext:".bin"}}
window.tipoArchivoComprobante=tipoArchivo;

// ---------- Comprobante "No aplica" (ticket perdido, cargo cancelado, etc.) ----------
window.pedirMotivoSinComprobante=function(){return new Promise(res=>{
 const MOT=["Se perdió el comprobante","Cargo cancelado o reembolsado por el comercio","Otro"];
 const fondo=document.createElement("div");fondo.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px";
 fondo.innerHTML='<div style="background:#fff;border-radius:14px;padding:20px;max-width:420px;width:100%;box-shadow:0 10px 30px rgba(0,0,0,.3)"><h3 style="margin:0 0 6px">🚫 Comprobante no aplica</h3><p style="margin:0 0 12px;color:#5F6E70;font-size:14px">Indica por qué este gasto no tiene comprobante. El motivo aparecerá en el reporte firmado.</p>'
  +MOT.map((m,k)=>'<label style="display:flex;gap:8px;align-items:center;margin:8px 0;font-size:15px;cursor:pointer"><input type="radio" name="motivoNA" value="'+k+'"'+(k?'':' checked')+'> '+m+'</label>').join('')
  +'<textarea id="motivoNAtexto" rows="3" placeholder="Explica el motivo (obligatorio si elegiste Otro)" style="width:100%;box-sizing:border-box;margin-top:6px;padding:8px;font-size:15px"></textarea>'
  +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button type="button" class="split-btn" id="motivoNAcancelar">Cancelar</button><button type="button" class="primary" style="width:auto" id="motivoNAok">Guardar</button></div></div>';
 document.body.appendChild(fondo);
 const cerrar=v=>{fondo.remove();res(v)};
 fondo.querySelector("#motivoNAcancelar").onclick=()=>cerrar(null);
 fondo.querySelector("#motivoNAok").onclick=()=>{const k=Number((fondo.querySelector('input[name=motivoNA]:checked')||{}).value||0),extra=fondo.querySelector("#motivoNAtexto").value.trim();
  if(k===2&&!extra){alert("Escribe el motivo.");return}
  cerrar(k===2?extra:(MOT[k]+(extra?": "+extra:"")))};
})};
window.receiptNoAplica=async function(i){const x=s.expenses[i];if(!x)return;const motivo=await window.pedirMotivoSinComprobante();if(!motivo)return;
 x.receiptNA=true;x.receiptNAReason=motivo;x.receiptNAAt=new Date().toISOString();
 try{await persistReceipt(x);render()}catch(e){console.error(e);x.receiptNA=false;x.receiptNAReason="";alert("No se pudo guardar el cambio. "+(e.code||e.message||""))}};
window.receiptQuitarNA=async function(i){const x=s.expenses[i];if(!x)return;if(!confirm("¿Quitar \"No aplica\" de este gasto?"))return;
 x.receiptNA=false;x.receiptNAReason="";x.receiptNAAt="";
 try{await persistReceipt(x);render()}catch(e){console.error(e);alert("No se pudo guardar el cambio. "+(e.code||e.message||""))}};
window.receiptCell=function(x,i){if(!x.receiptPath&&x.receiptNA&&x.receiptNAReason)return '<div><b>🚫 No aplica</b><br><small>'+esc(x.receiptNAReason)+'</small><br><button class="split-btn" onclick="receiptQuitarNA('+i+')">↩️ Quitar</button> <label class="split-btn" style="display:inline-block">📎 Subir PDF<input type="file" accept="application/pdf,.pdf" style="display:none" onchange="uploadReceipt('+i+',this)"></label></div>';if(x.receiptPath)return '<div><b>PDF cargado</b><br><button class="split-btn" onclick="viewReceipt('+i+')">👁️ Ver PDF</button><br><label class="split-btn" style="display:inline-block">🔄 Reemplazar<input type="file" accept="application/pdf,.pdf" style="display:none" onchange="uploadReceipt('+i+',this)"></label></div>';return '<label class="split-btn" style="display:inline-block">📎 Subir PDF<input type="file" accept="application/pdf,.pdf" style="display:none" onchange="uploadReceipt('+i+',this)"></label> <button class="split-btn" title="Sin comprobante (perdido, cancelado...)" onclick="receiptNoAplica('+i+')">🚫 No aplica</button>'}
function installReceiptEditors(){const body=document.getElementById("expenses");if(!body)return;body.querySelectorAll("tr").forEach((tr,i)=>{const td=tr.children[7],x=s.expenses[i];if(!td||!x)return;td.innerHTML=window.receiptCell(x,i)})}
const previousRender=window.render||render;window.render=render=function(){previousRender();installReceiptEditors()};installReceiptEditors();
})();

// Administración completa del catálogo de cuentas de gasto.
(function(){
function askLimit(current){const value=prompt("Límite (opcional). Déjalo vacío si no deseas límite:",current===null||current===undefined||Number(current)===0?"":current);if(value===null)return null;if(String(value).trim()==="")return 0;const n=Number(String(value).replace(/[$,\s]/g,""));if(!Number.isFinite(n)||n<0){alert("Escribe un límite válido o déjalo vacío.");return askLimit(current)}return n}
function accountInUse(name){return s.expenses.some(x=>x.account===name)}
window.addAccount=function(){const code=(prompt("Código de la cuenta:")||"").trim();if(!code)return;if(s.accounts.some(a=>String(a.code).toLowerCase()===code.toLowerCase())){alert("Ya existe una cuenta con ese código.");return}const name=(prompt("Nombre de la cuenta:")||"").trim();if(!name)return;const limit=askLimit(0);if(limit===null)return;const period=(prompt("Periodo (por ejemplo: Por compra, Diario, Semanal o Mensual):","Por compra")||"Por compra").trim();s.accounts.push({code,name,limit,period});save();render()};
window.editAccount=function(i){const a=s.accounts[i];if(!a)return;const oldName=a.name;const code=prompt("Código de la cuenta:",a.code);if(code===null||!code.trim())return;if(s.accounts.some((x,n)=>n!==i&&String(x.code).toLowerCase()===code.trim().toLowerCase())){alert("Ya existe otra cuenta con ese código.");return}const name=prompt("Nombre de la cuenta:",a.name);if(name===null||!name.trim())return;const limit=askLimit(a.limit);if(limit===null)return;const period=prompt("Periodo:",a.period||"Por compra");if(period===null)return;a.code=code.trim();a.name=name.trim();a.limit=limit;a.period=period.trim()||"Por compra";if(oldName!==a.name)s.expenses.forEach(x=>{if(x.account===oldName)x.account=a.name});save();render()};
window.deleteAccount=function(i){const a=s.accounts[i];if(!a)return;if(accountInUse(a.name)){alert("No se puede eliminar esta cuenta porque ya está asignada a uno o más gastos. Puedes editarla si necesitas cambiar su nombre o código.");return}if(!confirm("¿Eliminar la cuenta "+a.code+" - "+a.name+"?"))return;s.accounts.splice(i,1);save();render()};
function installAccountManager(){const body=document.getElementById("accounts");if(!body)return;const table=body.closest("table"),head=table&&table.querySelector("thead tr");if(head&&!head.querySelector("th[data-account-actions]")){const th=document.createElement("th");th.dataset.accountActions="1";th.textContent="Acciones";head.appendChild(th)}body.innerHTML=s.accounts.map((a,i)=>'<tr><td>'+esc(a.code)+'</td><td>'+esc(a.name)+'</td><td>'+(Number(a.limit)>0?money(a.limit):'Sin límite')+'</td><td>'+esc(a.period||'Por compra')+'</td><td><button onclick="editAccount('+i+')">✏️ Editar</button> <button onclick="deleteAccount('+i+')">🗑️ Eliminar</button></td></tr>').join("")}
const priorRender=window.render||render;window.render=render=function(){priorRender();installAccountManager()};installAccountManager();
})();

// Carga la administración de centros de costos después de las funciones principales.
(function(){const script=document.createElement("script");script.src="center-admin.js?v=20261211d";document.body.appendChild(script)})();

// La administración de límites se hace desde Cuentas de gasto; se oculta la sección duplicada.
(function(){
const limitsPage=document.getElementById("limites");if(limitsPage)limitsPage.style.display="none";
document.querySelectorAll("nav button").forEach(btn=>{if(btn.getAttribute("onclick")&&btn.getAttribute("onclick").includes("'limites'"))btn.remove()});
})();

// Carga la sección de reportes contables.
(function(){const script=document.createElement("script");script.src="reports.js?v=20261211d";document.body.appendChild(script)})();

// Carga el resumen anual por empleado en el Dashboard.
(function(){const script=document.createElement("script");script.src="dashboard-annual.js";script.onload=function(){const c=document.createElement("script");c.src="cotejo-sap.js?v=2";document.body.appendChild(c)};document.body.appendChild(script)})();

// Carga la conciliación manual del estado de cuenta en el Dashboard.
(function(){const script=document.createElement("script");script.src="statement-summary.js?v=20261211d";document.body.appendChild(script)})();