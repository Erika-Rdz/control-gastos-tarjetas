// Selector de idioma (Español / English).
// Traduce los textos de la pantalla sin tocar la lógica del sistema.
// No traduce los datos (nombres, comercios, conceptos, cuentas, centros).
// Si una frase no está en el diccionario, se queda en español.
(function () {
  const CLAVE = "controlGastosIdioma";
  // En inglés por defecto (la entrada y todo); quien escoja Español lo deja guardado en su navegador
  let idioma = "en";
  try { idioma = localStorage.getItem(CLAVE) === "es" ? "es" : "en"; } catch (e) {}
  window.idiomaActual = () => idioma;

  // ---------- Diccionario (frase completa) ----------
  const D = {
    // Inicio de sesión y barra superior
    "Control de Gastos y Tarjetas": "Expense & Card Control",
    "Inicia sesión para entrar al sistema.": "Sign in to access the system.",
    "Usuario": "User", "Contraseña": "Password", "Mostrar contraseña": "Show password",
    "Iniciar sesión": "Sign in", "¿Olvidaste tu contraseña?": "Forgot your password?",
    "Cambiar contraseña": "Change password", "Cerrar sesión": "Sign out",
    "Administrador": "Administrator", "Empleado": "Employee", "Jefe": "Manager",
    "Mi cuenta": "My account",
    "Contraseña actual": "Current password", "Contraseña nueva (mínimo 8 caracteres)": "New password (at least 8 characters)",
    "Contraseña nueva (mínimo 8 caracteres": "New password (at least 8 characters",
    "Repite la contraseña nueva": "Repeat the new password", "Guardar": "Save", "Cancelar": "Cancel",
    "Usuario o contraseña incorrectos.": "Incorrect user or password.",
    "Correo o contraseña incorrectos.": "Incorrect email or password.",
    "Firebase aún no está listo. Recarga la página.": "Firebase is not ready yet. Reload the page.",
    "Este usuario no tiene acceso habilitado.": "This user does not have access enabled.",
    "Escribe tu correo para enviarte el enlace de recuperación:": "Enter your email to receive the recovery link:",
    "Escribe un correo válido.": "Enter a valid email.",
    "Tu contraseña se cambió correctamente.": "Your password was changed successfully.",
    "La contraseña actual no es correcta.": "The current password is incorrect.",
    "La contraseña nueva debe ser diferente a la actual.": "The new password must be different from the current one.",
    "La contraseña nueva debe tener al menos 8 caracteres.": "The new password must have at least 8 characters.",
    "Las contraseñas nuevas no coinciden.": "The new passwords do not match.",
    "Llena todos los campos.": "Fill in all fields.",
    "Tu sesión no está activa. Vuelve a iniciar sesión.": "Your session is not active. Please sign in again.",
    "Tu sesión no está activa.": "Your session is not active.",

    // Menú
    "Inicio": "Home", "Mis gastos": "My expenses", "Reportes": "Reports", "Mis reportes": "My reports",
    "Reembolsos": "Reimbursements", "Mis reembolsos": "My reimbursements", "Autorizaciones": "Approvals",
    "Resumen del equipo": "Team summary", "Resumen por empleado": "Summary by employee",
    "Dashboard": "Dashboard", "Estados de cuenta": "Statements", "Gastos": "Expenses",
    "Cuentas de gasto": "Expense accounts", "Centros de costos": "Cost centers", "Configuración": "Settings",
    "Empleados": "Employees", "Tarjetas": "Cards", "Límites": "Limits", "Usuarios y accesos": "Users & access",

    // Tablas y campos
    "Fecha": "Date", "Comercio": "Merchant", "Importe": "Amount", "Importe (USD)": "Amount (USD)", "Importe USD": "Amount USD",
    "Concepto": "Description", "Cuenta de gasto": "Expense account", "Cuenta de gastos": "Expense account", "Cuenta": "Account",
    "Centro de costos": "Cost center", "Centro de costos (dividido)": "Cost center (split)", "Centro de costos (dividido": "Cost center (split",
    "Centro": "Center", "Comprobante": "Receipt", "Estado": "Status", "Acciones": "Actions", "Mes": "Month",
    "Total": "Total", "Total USD": "Total USD", "Movimientos": "Transactions", "Gastos del periodo": "Expenses for the period",
    "Firmado": "Signed", "Empleado(a)": "Employee", "Solicitante": "Requester", "Persona": "Person", "Tipo": "Type",
    "Correo": "Email", "Correo de acceso": "Login email", "Departamento": "Department", "Jefe inmediato": "Direct manager",
    "Código": "Code", "Código cuenta": "Account code", "Periodo": "Period", "Detalle": "Details", "Motivo": "Reason",
    "Decisión": "Decision", "Tarjeta": "Card", "Límite": "Limit", "Gastado": "Spent", "Disponible": "Available",
    "💵 Reembolsos enviados": "💵 Reimbursements submitted", "No hay reembolsos enviados en este mes.": "No reimbursements submitted this month.",
    "No hay gastos de tarjeta clasificados para este filtro.": "No classified card expenses for this filter.", "Cargando…": "Loading…", "Total:": "Total:",
    "Lo que tu equipo y tú han clasificado en cada cuenta de gasto, y los reembolsos enviados. Pantalla solo de consulta.": "What your team and you have classified in each expense account, and the reimbursements submitted. View only.",
    "Por autorizar jefe": "Pending manager approval",
    "Incluye los gastos de tarjeta y los de los reembolsos enviados (por la fecha de solicitud del reembolso).": "Includes card expenses and expenses from submitted reimbursements (by the reimbursement request date).", "💵 Reembolso": "💵 Reimbursement", "Anual": "Annual", "Fecha de compra": "Transaction date", "Fecha de cargo (Posting)": "Posting date",
    "Reembolso": "Reimbursement", "Fecha de solicitud": "Request date", "Nombre del reembolso": "Reimbursement name",
    "Monto total": "Total amount", "Historial": "History", "Descargar": "Download", "Distribuido": "Distributed",
    "Total distribuido": "Total distributed", "Total clasificado": "Total classified", "Código de la cuenta": "Account code",
    "Filtrar por empleado": "Filter by employee", "Todos los empleados": "All employees", "Todos los meses": "All months",
    "Todos": "All", "Departamento:": "Department:", "Periodo:": "Period:",

    // Estados
    "Pendiente de clasificar": "Pending classification", "Falta comprobante": "Missing receipt", "Completo": "Complete",
    "Borrador": "Draft", "Enviado": "Sent", "Devuelto": "Returned", "Aceptado": "Accepted", "Pagado": "Paid",
    "Por revisar": "To review", "Rechazado": "Rejected", "Autorizado": "Approved", "Solicitado": "Requested",
    "Sin solicitar": "Not requested", "Requiere autorización": "Requires approval", "Pendiente del jefe": "Pending manager",
    "Enviado, en revisión": "Sent, under review", "Con tu jefe para autorizar": "With your manager for approval",
    "Aceptado por Cuentas por Pagar": "Accepted by Accounts Payable", "Enviado y firmado": "Sent and signed",
    "Activo": "Active", "Desactivado": "Disabled", "Atención": "Attention", "Fuera de límite": "Over limit",
    "Sin comprobante": "No receipt", "Sin comprobante.": "No receipt.", "Sin jefe asignado": "No manager assigned",
    "Sin departamento": "No department", "Sin acceso configurado": "No access configured", "Sin nombre": "No name",
    "Sin límite": "No limit", "Pendientes": "Pending", "Pendientes de autorizar": "Pending approval",

    // Botones
    "Ver": "View", "Ver PDF": "View PDF", "Subir PDF": "Upload PDF", "Foto / PDF": "Photo / PDF", "Reemplazar": "Replace",
    "Cambiar": "Change", "Abrir": "Open", "Editar": "Edit", "Eliminar": "Delete", "Quitar": "Remove",
    "Quitar centro": "Remove center", "Quitar división": "Remove split", "Dividir": "Split",
    "Dividir entre centros": "Split between centers", "Dividir entre varios centros": "Split between several centers",
    "Cambiar división": "Change split", "Guardar división": "Save split", "Otro centro": "Another center", "+ Otro centro": "+ Another center",
    "+ Centro": "+ Center", "Distribuir": "Distribute", "Actualizar": "Refresh", "Aceptar": "Accept", "Devolver": "Return",
    "Autorizar": "Approve", "Rechazar": "Reject", "Marcar pagado": "Mark as paid", "Firmar y enviar": "Sign and send",
    "Firmar y enviar reporte": "Sign and send report", "Firmar y enviar reembolso": "Sign and send reimbursement",
    "+ Agregar gasto": "+ Add expense", "+ Nuevo reembolso": "+ New reimbursement", "Guardar y terminar después": "Save and finish later",
    "PDF con comprobantes": "PDF with receipts", "Descargar PDF con comprobantes": "Download PDF with receipts",
    "Descargar Excel": "Download Excel", "Tomar foto del ticket": "Take a photo of the receipt",
    "Elegir foto o PDF": "Choose photo or PDF", "Comprobante cargado": "Receipt uploaded",
    "Cambiar a vista normal": "Switch to normal view", "Cambiar a vista de hoja": "Switch to sheet view",
    "Bebidas alcohólicas": "Alcoholic beverages", "Cliente": "Client", "Personal": "Personal", "No aplica": "Not applicable",
    "Seleccionar...": "Select...", "Seleccionar cuenta...": "Select account...", "Seleccionar centro...": "Select center...",
    "Configurar": "Configure", "Configurar tarjeta": "Configure card", "Importar estado de cuenta": "Import statement",

    // Textos de pantallas
    "Captura el concepto, cuenta de gasto, centro de costos y comprobante de tus movimientos. También puedes dividir un gasto entre varios centros de costos.":
      "Enter the description, expense account, cost center and receipt for your transactions. You can also split an expense between several cost centers.",
    "En cada movimiento puedes capturar el concepto, seleccionar una cuenta y un centro de costos o dividir manualmente el importe entre varios centros. La distribución debe sumar exactamente el importe del gasto.":
      "For each transaction you can enter the description, select an account and a cost center, or manually split the amount between several centers. The split must add up exactly to the expense amount.",
    "Reporte de gastos": "Expense report",
    "Descarga en Excel únicamente tus gastos. El archivo incluye fecha, gasto, comercio y concepto.":
      "Download only your expenses in Excel. The file includes date, expense, merchant and description.",
    "Reporte mensual de tarjeta (Monthly Credit Card Report)": "Monthly Credit Card Report",
    "Reporte mensual de tarjeta (Monthly Credit Card Report": "Monthly Credit Card Report",
    "Reporte mensual de tarjeta": "Monthly card report",
    "Todo está clasificado y con comprobante.": "Everything is classified and has a receipt.",
    "Todo está clasificado y con comprobante. ✔": "Everything is classified and has a receipt. ✔",
    "Mis reportes enviados": "My submitted reports",
    "No tienes gastos asignados.": "You have no assigned expenses.", "No tienes gastos en este mes.": "You have no expenses this month.",
    "Todavía no tienes gastos.": "You don't have any expenses yet.",
    "Todavía no hay reembolsos enviados.": "No reimbursements have been sent yet.",
    "Todavía no hay reportes enviados.": "No reports have been sent yet.",
    "Captura los gastos que pagaste tú (sin tarjeta de la empresa), sube cada comprobante y envíalos firmados a Cuentas por Pagar.":
      "Enter the expenses you paid yourself (without the company card), upload each receipt and send them signed to Accounts Payable.",
    "Los cambios se guardan solos como borrador.": "Changes are saved automatically as a draft.",
    "Los cambios se guardan solos como borrador. Puedes guardarlo y terminarlo después: lo encontrarás en Mis reembolsos.":
      "Changes are saved automatically as a draft. You can save it and finish later: you'll find it in My reimbursements.",
    "Este reembolso ya se envió; solo es de consulta.": "This reimbursement has already been sent; it is view only.",
    "Ej. Viaje a Monterrey, comida con cliente...": "E.g. Trip to Monterrey, client lunch...",
    "¿Para qué fue el gasto?": "What was the expense for?", "Concepto del gasto": "Expense description",
    "Primero escribe el importe total del gasto en": "First enter the total expense amount in",
    "La división cuadra": "The split adds up", "✓ La división cuadra": "✓ The split adds up",
    "Este mes ya se envió firmado; no se puede modificar.": "This month was already sent signed; it can't be changed.",
    "Reportes mensuales por autorizar": "Monthly reports to approve", "Reembolsos por autorizar": "Reimbursements to approve",
    "Reportes de tarjeta firmados por tu equipo. Revisa el PDF (incluye los comprobantes) y autorízalo para que pase a Cuentas por Pagar, o devuélvelo al empleado con un comentario.":
      "Card reports signed by your team. Review the PDF (it includes the receipts) and approve it so it goes to Accounts Payable, or return it to the employee with a comment.",
    "Reembolsos firmados por tu equipo. Revisa el PDF (incluye los comprobantes) y autorízalo para que pase a Cuentas por Pagar, o devuélvelo con un comentario.":
      "Reimbursements signed by your team. Review the PDF (it includes the receipts) and approve it so it goes to Accounts Payable, or return it with a comment.",
    "No tienes reportes pendientes de autorizar.": "You have no reports pending approval.",
    "No tienes reembolsos pendientes de autorizar.": "You have no reimbursements pending approval.",
    "No tienes gastos pendientes de autorizar.": "You have no expenses pending approval.",
    "No hay gastos pendientes de autorización.": "There are no expenses pending approval.",
    "Bebidas alcohólicas de consumo personal": "Alcoholic beverages for personal consumption",
    "No hay gastos con consumo personal de bebidas alcohólicas.": "There are no expenses with personal alcohol consumption.",
    "Todavía no hay autorizaciones registradas.": "No approvals have been recorded yet.",
    "Gastos de comidas de tu equipo de ventas donde el empleado indicó consumo de bebidas alcohólicas": "Meal expenses from your sales team where the employee reported alcoholic beverages",
    "No hay gastos clasificados para este filtro.": "There are no classified expenses for this filter.",
    "Reportes firmados por los empleados. Los de empleados con jefe asignado llegan aquí para revisión cuando el jefe los autoriza. El PDF incluye el reporte y todos sus comprobantes.":
      "Reports signed by employees. Those from employees with an assigned manager arrive here for review once the manager approves them. The PDF includes the report and all its receipts.",
    "Gastos pagados por los usuarios que solicitan reembolso. Los de empleados con jefe asignado llegan aquí para revisión cuando el jefe los autoriza.":
      "Expenses paid by users requesting reimbursement. Those from employees with an assigned manager arrive here for review once the manager approves them.",
    "Certifico que la información es correcta y completa": "I certify that the information is correct and complete",
    "Certifico que estos gastos fueron pagados por mí para fines de la empresa y que la información es correcta.":
      "I certify that I paid these expenses for company purposes and that the information is correct.",
    "Escribe tu nombre completo como firma": "Type your full name as signature",
    "Escribe tu nombre y apellido.": "Type your first and last name.", "Marca la casilla de certificación.": "Check the certification box.",
    "Corrige lo necesario y vuelve a firmar y enviar.": "Make the needed corrections and sign and send again.",
    "Preparando archivo...": "Preparing file...", "Preparando la foto...": "Preparing the photo...", "Subiendo comprobante...": "Uploading receipt...",
    "Agregando comprobante": "Adding receipt", "Comprobante guardado correctamente.": "Receipt saved successfully.",
    "El comprobante debe ser un archivo PDF.": "The receipt must be a PDF file.", "El PDF no puede pesar más de 10 MB.": "The PDF can't be larger than 10 MB.",
    "Escribe el motivo.": "Enter the reason.", "Escribe el motivo del rechazo.": "Enter the reason for rejection.",
    "Comentario (opcional):": "Comment (optional):", "Escribe un importe válido, por ejemplo 200.00": "Enter a valid amount, for example 200.00",
    "No se pudo guardar.": "Could not save.", "No se pudo enviar.": "Could not send.", "No se pudo eliminar.": "Could not delete.",
    "No se pudo actualizar.": "Could not update.", "No se pudo generar el archivo.": "Could not generate the file.",
    "No se pudo subir el comprobante.": "Could not upload the receipt.", "No se pudo abrir el comprobante.": "Could not open the receipt.",
    "No se pudo guardar el borrador.": "Could not save the draft.", "No se pudo guardar el cambio.": "Could not save the change.",
    "No se pudo guardar la decisión.": "Could not save the decision.", "No se pudo enviar la solicitud.": "Could not send the request.",
    "El generador de reportes todavía no está listo. Recarga la página.": "The report generator is not ready yet. Reload the page.",
    "Este empleado todavía no tiene un jefe inmediato con acceso al sistema. Avisa a la administradora para que lo configure.":
      "This employee doesn't have a direct manager with system access yet. Ask the administrator to set it up.",
    "¿Quitar este gasto del reembolso?": "Remove this expense from the reimbursement?",
    "¿Eliminar este borrador de reembolso?": "Delete this reimbursement draft?",
    "Antes de enviar, completa lo siguiente:": "Before sending, complete the following:",
    "Escribe el nombre del reembolso.": "Enter the reimbursement name.", "Indica la fecha de solicitud.": "Enter the request date.",
    "Agrega al menos un gasto.": "Add at least one expense.",
    "Escribe el concepto": "Enter the description", "Selecciona el Excel de tu estado de cuenta.": "Select your statement Excel file.",
    "Primero agrega empleados.": "Add employees first.", "Primero configura usuarios con correo de acceso.": "Set up users with a login email first.",
    "Puede enviar reembolsos": "Can send reimbursements", "Todavía no hay jefes registrados.": "No managers registered yet.",
    "Departamento y jefe inmediato de cada empleado": "Department and direct manager of each employee",
    "El empleado solo verá los centros de costos de su departamento. Si no tiene departamento, verá todos.":
      "The employee will only see their department's cost centers. If they have no department, they'll see all of them.",
    "Jefes inmediatos": "Direct managers", "Activar": "Enable", "Desactivar": "Disable",
    "Código cuenta / Cuenta de gastos": "Account code / Expense account",
    "No aplica": "Not applicable", "Revisado": "Reviewed", "Marcar todos": "Mark all", "Desmarcar todos": "Unmark all",
    "Marca los gastos que ya revisaste (solo tú lo ves)": "Mark the expenses you already reviewed (only you see it)", "División automática": "Automatic split", "Sin división automática": "No automatic split",
    "Agrega al menos dos centros de costos.": "Add at least two cost centers.", "Elige el centro de costos en cada renglón.": "Choose the cost center on each row.",
    "Cada centro necesita un porcentaje mayor a 0.": "Each center needs a percentage greater than 0.", "No repitas el mismo centro de costos.": "Don't repeat the same cost center.", "Comprobante no aplica": "Receipt not applicable", "Subir ticket": "Upload receipt",
    "Indica por qué este gasto no tiene comprobante. El motivo aparecerá en el reporte firmado.": "Tell us why this expense has no receipt. The reason will appear on the signed report.",
    "Se perdió el comprobante": "The receipt was lost", "Cargo cancelado o reembolsado por el comercio": "Charge cancelled or refunded by the merchant", "Otro": "Other",
    "Explica el motivo (obligatorio si elegiste Otro)": "Explain the reason (required if you chose Other)",
    "Sin comprobante (perdido, cancelado...)": "No receipt (lost, cancelled...)",
    "¿Quitar \"No aplica\" de este gasto?": "Remove \"Not applicable\" from this expense?",
  };

  // ---------- Frases con datos variables ----------
  const MESES = { enero: "January", febrero: "February", marzo: "March", abril: "April", mayo: "May", junio: "June", julio: "July", agosto: "August", septiembre: "September", octubre: "October", noviembre: "November", diciembre: "December" };
  const P = [
    [/^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre) (\d{4})$/i, (m, a, b) => MESES[a.toLowerCase()] + " " + b],
    [/^\((\d+) movimientos?\)$/, (m, n) => `(${n} transaction${n === "1" ? "" : "s"})`],
    [/^(\d+) movimientos?$/, (m, n) => `${n} transaction${n === "1" ? "" : "s"}`],
    [/^(\d+) gasto\(s\)$/, (m, n) => `${n} expense(s)`],
    [/^Falta distribuir: (.+)$/, (m, a) => "Left to distribute: " + a],
    [/^La división se pasa por (.+)$/, (m, a) => "The split is over by " + a],
    [/^Esperando autorización de (.+)$/, (m, a) => "Waiting for approval from " + a],
    [/^Autorizado por (.+)$/, (m, a) => "Approved by " + a],
    [/^Autorizó (.+)$/, (m, a) => "Approved by " + a],
    [/^Rechazado por (.+)$/, (m, a) => "Rejected by " + a],
    [/^Pedir autorización a (.+)$/, (m, a) => "Request approval from " + a],
    [/^Devuelto para corrección( por (.+))?$/, (m, x, a) => "Returned for correction" + (a ? " by " + a : "")],
    [/^(\d+) de (\d+) revisados$/, (m, a, b) => `${a} of ${b} reviewed`],
    [/^Movimientos: (.+)$/, (m, a) => "Transactions: " + a],
    [/^Gasto (\d+): falta (.+)$/, (m, n, a) => `Expense ${n}: missing ${traducirFrases(a)}`],
    [/^Se guardó el reembolso (.*)$/, (m, a) => "Reimbursement saved " + a],
  ];

  // ---------- Partes de frases largas ----------
  const F = [
    ["Firmado y enviado a ", "Signed and sent to "], [" para su autorización", " for approval"],
    ["Cuando lo autorice, pasará a Cuentas por Pagar.", "Once approved, it will go to Accounts Payable."],
    ["Ya no se pueden modificar los gastos de este mes.", "Expenses for this month can no longer be changed."],
    ["Todavía no puedes firmar el reporte de", "You can't sign the report for"],
    ["gasto(s) sin clasificar (concepto, cuenta o centro de costos)", "expense(s) not classified (description, account or cost center)"],
    ["gasto(s) sin comprobante PDF", "expense(s) without a PDF receipt"], ["gasto(s) no tienen comprobante PDF", "expense(s) have no PDF receipt"],
    ["gasto(s) con autorización pendiente o rechazada", "expense(s) with pending or rejected approval"],
    ["Tu reporte irá primero a", "Your report will go first to"], ["para su autorización y después a Cuentas por Pagar.", "for approval and then to Accounts Payable."],
    ["Tu reporte irá a Cuentas por Pagar.", "Your report will go to Accounts Payable."],
    ["Al enviar, los gastos de este mes quedarán bloqueados. Si hay que corregir algo, te lo devolverán.", "Once sent, this month's expenses will be locked. If something needs to be fixed, it will be returned to you."],
    ["quedó firmado y enviado a Cuentas por Pagar.", "was signed and sent to Accounts Payable."],
    ["quedó firmado y enviado a", "was signed and sent to"],
    ["Cuando lo autorice, pasará a Cuentas por Pagar", "Once approved, it will go to Accounts Payable"],
    ["Tu reporte de", "Your report for"], ["Tu reembolso", "Your reimbursement"],
    ["Cuando esté listo, búscalo en la lista y da clic en", "When it's ready, find it in the list and click"],
    ["¿Autorizar el reporte de", "Approve the report for"], ["¿Autorizar el reembolso", "Approve the reimbursement"],
    ["Pasará a Cuentas por Pagar con tu autorización.", "It will go to Accounts Payable with your approval."],
    ["Motivo para devolver el reporte a", "Reason for returning the report to"], ["Motivo para devolver el reembolso a", "Reason for returning the reimbursement to"],
    ["(lo verá el empleado)", "(the employee will see it)"],
    ["¿Eliminar el reembolso", "Delete the reimbursement"], ["¿Eliminar el reporte de", "Delete the report for"],
    ["Ya fue enviado: se cancelará y dejará de aparecer también para Cuentas por Pagar", "It was already sent: it will be cancelled and will also disappear for Accounts Payable"],
    [" y para tu jefe.", " and for your manager."],
    ["Se borra para todos (también para el empleado) y no se puede recuperar.", "It will be deleted for everyone (including the employee) and can't be recovered."],
    ["¿Cuál es el importe total de este gasto (USD)?", "What is the total amount of this expense (USD)?"],
    ["Después lo repartes entre los centros de costos.", "Then you split it between the cost centers."],
    ["que la división sume exactamente", "the split to add up exactly to"], ["centro de costos en la división", "cost center in the split"],
    ["importe en la división", "amount in the split"], ["comprobante PDF", "PDF receipt"], ["centro de costos", "cost center"],
    ["No se pudo convertir la foto.", "Could not convert the photo."],
    ["No se pudo leer la foto. Intenta tomarla de nuevo con la cámara, o súbela como JPG o PDF.", "Could not read the photo. Try taking it again with the camera, or upload it as JPG or PDF."],
    ["No se pudieron cargar los datos desde Firebase. Revisa tu conexión y vuelve a entrar.", "Could not load data from Firebase. Check your connection and sign in again."],
    ["Si el correo", "If the email"], ["está registrado, en unos minutos recibirás un mensaje para crear una contraseña nueva.", "is registered, you will receive a message to create a new password in a few minutes."],
    ["Revisa también la carpeta de correo no deseado (spam).", "Also check your spam folder."],
    ["Todavía no tienes reembolsos. Pulsa", "You don't have reimbursements yet. Tap"], ["para capturar tus gastos.", "to enter your expenses."],
    ["Todavía no has enviado ningún reporte. Cuando termines de clasificar un mes, fírmalo y envíalo desde", "You haven't sent any reports yet. When you finish classifying a month, sign and send it from"],
    ["Fecha de solicitud:", "Request date:"], ["gasto(s)", "expense(s)"],
    ["No aplica: ", "Not applicable: "], ["comprobante (súbelo o marca \"No aplica\")", "receipt (upload it or mark \"Not applicable\")"],
    ["Se perdió el comprobante", "The receipt was lost"], ["Cargo cancelado o reembolsado por el comercio", "Charge cancelled or refunded by the merchant"],
  ].sort((a, b) => b[0].length - a[0].length);

  function traducirFrases(t) {
    let r = t;
    for (const [es, en] of F) if (r.includes(es)) r = r.split(es).join(en);
    return r;
  }

  // Traduce un texto; regresa null si no hay cambio.
  function traducir(texto) {
    if (!texto || !/[A-Za-zÁÉÍÓÚáéíóúÑñ¿]/.test(texto)) return null;
    const m = texto.match(/^([^A-Za-z0-9ÁÉÍÓÚáéíóúÑñ¿(+$]*)([\s\S]*?)([\s.:…✔]*)$/);
    const pre = m ? m[1] : "", nucleo = m ? m[2] : texto, post = m ? m[3] : "";
    if (D[nucleo] != null) return pre + D[nucleo] + post;
    if (D[nucleo + post.trim()] != null) return pre + D[nucleo + post.trim()];
    for (const [re, fn] of P) { const k = nucleo.match(re); if (k) return pre + fn(...k) + post; }
    const f = traducirFrases(texto);
    return f !== texto ? f : null;
  }
  const traducirMensaje = msg => String(msg).split("\n").map(l => traducir(l) || l).join("\n");
  window.traducirTexto = t => idioma === "en" ? (traducir(t) || t) : t;

  // ---------- Aplicar a la pantalla ----------
  const SALTAR = new Set(["SCRIPT", "STYLE", "TEXTAREA", "CODE", "PRE"]);
  function traducirNodo(raiz) {
    if (idioma !== "en" || !raiz) return;
    if (raiz.nodeType === 3) { cambiarTexto(raiz); return; }
    if (raiz.nodeType !== 1 || SALTAR.has(raiz.tagName) || raiz.isContentEditable || raiz.closest?.("[data-sin-traducir]")) return;
    atributos(raiz);
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.nodeType === 1 && (SALTAR.has(n.tagName) || n.hasAttribute("data-sin-traducir"))) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) cambiarTexto(n); else atributos(n); }
  }
  function cambiarTexto(nodo) {
    const v = nodo.nodeValue; if (!v || !v.trim()) return;
    const padre = nodo.parentElement;
    if (padre && padre.tagName === "OPTION" && !padre.hasAttribute("value")) padre.setAttribute("value", padre.textContent);
    const ini = v.match(/^\s*/)[0], fin = v.match(/\s*$/)[0];
    const t = traducir(v.trim());
    if (t != null && t !== v.trim()) nodo.nodeValue = ini + t + fin;
  }
  function atributos(el) {
    for (const a of ["placeholder", "title", "aria-label"]) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v) { const t = traducir(v.trim()); if (t) el.setAttribute(a, t); }
    }
    if (el.tagName === "INPUT" && /^(button|submit)$/i.test(el.type) && el.value) { const t = traducir(el.value); if (t) el.value = t; }
  }

  let observador = null;
  function activarIngles() {
    document.documentElement.lang = "en";
    traducirNodo(document.body);
    if (document.title) document.title = traducir(document.title) || document.title;
    if (!observador) {
      observador = new MutationObserver(cambios => {
        for (const c of cambios) {
          if (c.type === "characterData") cambiarTexto(c.target);
          else c.addedNodes.forEach(traducirNodo);
        }
      });
      observador.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    // Mensajes emergentes
    if (!window._alertaOriginal) {
      window._alertaOriginal = window.alert; window._confirmOriginal = window.confirm; window._promptOriginal = window.prompt;
      window.alert = m => window._alertaOriginal(traducirMensaje(m));
      window.confirm = m => window._confirmOriginal(traducirMensaje(m));
      window.prompt = (m, d) => window._promptOriginal(traducirMensaje(m), d);
    }
  }

  // ---------- Selector ----------
  function pintarSelector() {
    let b = document.getElementById("idiomaBtn");
    if (!b) {
      b = document.createElement("button"); b.id = "idiomaBtn"; b.type = "button"; b.setAttribute("data-sin-traducir", "");
      b.title = "Español / English";
      b.onclick = () => {
        const nuevo = idioma === "en" ? "es" : "en";
        try { localStorage.setItem(CLAVE, nuevo); } catch (e) {}
        location.reload();
      };
    }
    b.textContent = idioma === "en" ? "🌐 Español" : "🌐 English";
    const zona = document.querySelector("header .user-area");
    const visible = zona && zona.offsetParent !== null;
    if (visible) {
      if (b.parentElement !== zona) { zona.prepend(b); }
      b.style.cssText = "background:transparent;color:inherit;border:1px solid rgba(255,255,255,.5);border-radius:8px;padding:8px 12px;cursor:pointer;font:inherit;width:auto";
    } else {
      if (b.parentElement !== document.body) document.body.appendChild(b);
      b.style.cssText = "position:fixed;top:14px;right:14px;z-index:9999;background:#fff;color:#1D3B45;border:1px solid #cbd5e1;border-radius:999px;padding:8px 14px;cursor:pointer;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.15);width:auto";
    }
  }

  function iniciar() {
    pintarSelector();
    if (idioma === "en") activarIngles();
    setInterval(pintarSelector, 1000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
