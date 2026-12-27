# 📱 GastosApp - Control de Gastos y Presupuestos

Aplicación web *mobile-first* para finanzas personales: registra gastos e ingresos en dólares canadienses (CAD) o pesos colombianos (COP), controla presupuestos mensuales por categoría y analiza en qué se va el dinero. Funciona sola en el navegador y, si quieres, se sincroniza con tu Google Sheet **BDGastosApp** a través de Google Apps Script.

Diseño concebido con **Google Stitch** (`stitch.withgoogle.com`) y desarrollado como una SPA en JavaScript puro, sin dependencias ni paso de compilación.

---

## ✨ Características

- 📊 **Inicio**
  - **Saldo en cuentas** (con modo privacidad) como número principal: el mismo de la pestaña Cuentas, en CAD (débito y efectivo menos la deuda de las tarjetas); al tocarlo se abre Cuentas. Debajo, la barra del presupuesto del mes con lo que queda o, en rojo, cuánto te pasaste (misma barra que en Presupuesto: excedido = gris hasta el límite y rojo lo que se pasó) y, en *Detalle* (plegable), el resultado del mes, ingresos, gastos y tasa de ahorro.
  - Selector de mes para revisar meses anteriores. Movimientos, Estadísticas y Presupuesto tienen el mismo selector arriba (‹ Noviembre 2026 ›) y comparten el mes: cambiarlo en una pantalla lo cambia en todas; tocar el nombre vuelve al mes actual.
  - Barra de presupuesto global con lo que queda y los días restantes del mes.
  - Recurrentes por confirmar y los últimos 5 movimientos (por día). Al final, en **Herramientas**, el conversor de divisas plegable.
  - **Impuestos Quebec** (en Herramientas, plegable, como el conversor): escribe el precio en CAD y calcula TPS/GST 5 % (federal) + TVQ/QST 9,975 % (provincial) y el total, con un botón para copiarlo.
- ➕ **Registrar** (desde los botones *Añadir Gasto* y *Añadir Ingreso* de Inicio)
  - **Frecuentes**: arriba, las combinaciones concepto + cuenta más usadas en los últimos 4 meses (al menos 2 veces; pesan más las recientes, no cuentan los recurrentes). Un toque llena categoría, concepto y cuenta y deja el cursor en el monto.
  - Gastos por macro-categoría → subcategoría → concepto (Necesidades, Deseos, Deudas, Ahorros, Inversiones).
  - **Presupuesto del concepto** bajo el concepto: lo que queda en el mes de la fecha elegida («Supermercado en diciembre: quedan CA$980 de CA$1,400») y cómo queda con el monto escrito («Con este gasto quedarían…» o, en rojo, «te pasarías por…»). Si el concepto no tiene límite y la macro-categoría usa su límite general, se muestra el de la macro-categoría.
  - Ingresos por tipo → concepto.
  - **Monto en CAD o COP** (CAD por defecto) con la equivalencia en la otra moneda.
  - **Cuenta** de cada gasto e ingreso (obligatoria): botones con la sigla y el color del banco, agrupados por titular (se recuerda la última usada). El medio de pago (Débito, Efectivo o Tarjeta de crédito) sale de la cuenta.
  - **Tienda** (opcional, solo gastos): dónde se hizo la compra. Debajo aparecen las tiendas ya usadas (las más frecuentes y recientes primero; al escribir se filtran). Al elegir una en un gasto nuevo se propone su concepto habitual (Costco → Supermercado). Si escribes una que ya existe con otras mayúsculas o tildes, se usa el nombre ya registrado.
  - **Fecha editable** (para registrar movimientos de días anteriores) y nota opcional.
  - **Repetir cada mes**: convierte el movimiento en recurrente.
  - **Aviso de duplicado**: si ya hay un movimiento con el mismo concepto, monto y fecha (p. ej. los dos lo anotaron), pregunta antes de guardar otro igual.
  - El botón **Guardar** queda siempre visible sobre la barra inferior.
- 💳 **Cuentas**
  - Las tarjetas de Lina y Santiago (Nu débito y crédito, Royal Bank, Caja Social, Wealthsimple, Scotiabank, Canadian Tire) y Efectivo, con su saldo en CAD, separadas por persona: un bloque para **Lina**, otro para **Santiago** y al final las **compartidas** (Efectivo). Cada bloque muestra su saldo neto (disponible menos deuda) y tiene primero las de débito y después las tarjetas de crédito.
  - Arriba: patrimonio (disponible en débito y efectivo menos la deuda de las tarjetas de crédito).
  - **Saldo inicial**: al abrir una cuenta escribes su saldo (o lo que debes, en crédito) al empezar un día; desde ahí suman los ingresos y restan los gastos registrados con esa cuenta. En crédito, los gastos aumentan la deuda.
  - **Transferir**: mueve dinero entre cuentas sin contarlo como gasto ni ingreso. Se borra desde la lista de movimientos de la cuenta.
  - **Pagar** (en cada tarjeta de crédito con deuda): abre la transferencia con la tarjeta como destino, una débito del mismo titular como origen y toda la deuda como monto (se puede cambiar). Junto al botón: lo cargado este mes y cuántas compras.
  - **¿Pagos de tarjeta registrados como gasto?**: lista los gastos de *Tarjetas de crédito* que salieron de una débito (o sin cuenta). Si fueron pagos, **Fue un pago** los convierte en transferencia a la tarjeta (adivina la tarjeta por el banco del concepto): la deuda baja y las compras no se cuentan dos veces; el gasto se borra también de Google Sheets. **Es un gasto** lo deja como está y no vuelve a preguntar en ese dispositivo. Los intereses que el banco carga a la propia tarjeta no aparecen aquí.
  - **Cuadrar con el banco**: una pantalla con todas las cuentas para escribir el saldo (o la deuda) de cada banco; las que no coinciden se ajustan. Cada cuenta muestra cuándo se revisó por última vez (en ámbar si pasó más de un mes).
  - **Ajustar al saldo real**: si el banco muestra otro saldo (o, en crédito, otra deuda), lo escribes y la app registra la diferencia como «Ajuste de saldo» con fecha de hoy, para que la cuenta quede igual al banco. Se guarda en la pestaña Transferencias (contraparte *Ajuste de saldo*), no cuenta como gasto ni ingreso y se puede borrar.
  - Los bloques de cada persona se pliegan tocando su nombre. Cada cuenta muestra «Este mes: entró / salió» (en crédito, cargado / pagado) y sus movimientos agrupados por día desde el saldo inicial y un acceso a *Movimientos* filtrado por esa cuenta. Los registros anteriores a las cuentas no tienen cuenta y no cuentan en los saldos hasta que los edites y elijas una: el botón **Asignar cuenta** de la alerta abre *Movimientos* con los que no tienen cuenta (filtro *Sin cuenta*, todo el historial); al guardar cada uno vuelves a la lista en el mismo punto.
  - **¿Por qué no es igual a ingresos − gastos?**: cuadre fila por fila desde los ingresos − gastos de todo el historial hasta el saldo en cuentas: movimientos sin cuenta, en cuentas inactivas o que ya no existen, anteriores a la fecha del saldo inicial (ya están en ese saldo), saldos iniciales, ajustes de saldo y transferencias con cuentas fuera del cálculo. Inicio y Cuentas avisan cuántos movimientos no tienen una cuenta activa.
  - **Alerta de diferencia**: si el saldo en cuentas no es igual a saldos iniciales + ingresos − gastos (por movimientos sin cuenta o en cuentas inactivas, ajustes de saldo o transferencias con cuentas fuera del cálculo), Cuentas muestra un aviso en rojo con el monto y las causas, y la pestaña Cuentas lleva un punto rojo. Las cuentas con ajustes de saldo muestran «ajustada ±monto».
  - Cada cuenta lleva el color y las iniciales de su banco (Nu, RBC, Caja Social, Wealthsimple, Scotiabank, Canadian Tire), con un icono pequeño de débito o crédito.
- 🔁 **Movimientos recurrentes** (arriendo, nómina, suscripciones, cuota de la TC)
  - 🔔 *Proponer*: cada mes aparece en Inicio para **Registrar**, revisarlo (✏️) u **Omitir**.
  - ⚡ *Automático*: se registra solo el día indicado (si no abriste la app, se ponen al día los meses vencidos, hasta 12).
  - Desde *Ajustes → Movimientos recurrentes* se cambia el monto, el modo, se pausa o se elimina.
  - Cada mes genera un movimiento con id fijo (`rec_<plantilla>_<AAAA-MM>`), así nunca se duplica aunque uses varios dispositivos.
  - Con el script v7 los recurrentes se guardan en la pestaña **Recurrentes** de la hoja: son los mismos en todos tus dispositivos.
- 💵 **Dos monedas**
  - Los movimientos en CAD guardan el **monto original y la tasa del día**; `Valor` queda en COP para los totales y la hoja.
  - **Toda la app se muestra en CAD.** Lo registrado en CAD se suma exacto; lo registrado en COP se convierte con la tasa de hoy (y bajo el monto se ve el valor original en COP).
  - COP queda como opción al registrar un movimiento y en el conversor.
  - Los presupuestos se guardan en CAD (los que estaban en COP se convierten una vez con la tasa del día).
- 📈 **Estadísticas**
  - Periodos: semana, mes, año y todo el historial. Las flechas ‹ › mueven el periodo elegido (semana anterior, mes anterior, año anterior).
  - Gasto total con la comparación contra el periodo anterior (por ejemplo «↓ 9% vs. noviembre»), ingresos, ahorro neto y promedio por día.
  - **Presupuesto y gasto por concepto**: columnas verticales pareadas para los conceptos con límite: azul (presupuesto) y verde (gasto) pegadas, en la misma escala, con ⚠ en los excedidos. Filtros por macro-categoría, subcategoría y conceptos (varios a la vez; al cambiar de filtro se marcan los 8 de mayor presupuesto). Barras gruesas con números grandes; si no caben, se desliza de lado («Desliza para ver más →»). Cada barra lleva su valor encima, en diagonal; al tocar una columna se ve su presupuesto, gasto y cuánto queda o se pasó. Solo en Mes o Año (en Año, el límite × los meses que van).
  - **Dónde compramos**: las tiendas del periodo ordenadas por gasto, con barra, número de compras, ticket promedio, su parte del total con tienda y el cambio vs. el periodo anterior (↑/↓ %, o «nueva»). Arriba, cuánto se gastó en tiendas y qué porcentaje de los gastos tiene tienda. Muestra 6 (con «Ver las N tiendas»); tocar una abre sus compras en Movimientos (en Mes, las de ese mes).
  - **En qué se va el dinero**: donut por macro-categoría; al tocar una se ve el reparto por subcategoría, y al tocar una subcategoría, por concepto. La flecha vuelve un nivel atrás.
  - Orden: resumen del periodo, **Presupuesto vs. gasto**, donut, barras por mes y Evolución. Si gastas más que en el periodo anterior, la comparación sale en ámbar (el rojo queda para «excedido»).
  - **Presupuesto vs. gasto**: arriba, lo gastado en total y cuánto fue en conceptos con límite y sin límite. Debajo, cuatro acordeones: **Excedidos** (con cuánto te pasaste; abierto al entrar), **Les falta** (van bien o cerca del tope, con lo que queda), **Completos** (justo el límite) y **Sin límite** (conceptos con gastos pero sin límite, de mayor a menor, con lo que gastas en promedio). En *Sin límite*, **Poner límite** propone ese promedio (en Mes, los 3 meses anteriores; en Año, el promedio mensual del año); si la macro-categoría usa un límite general, avisa que pasará a sumar los límites de sus conceptos. Si no hay excedidos se abre *Les falta*, y si no hay ningún límite, *Sin límite*. En *Año* los límites se multiplican por los meses que van del año (con los límites actuales); en *Semana* y *Todo* no aplica, porque los límites son mensuales.
  - **Últimos 6 meses** (o «Desde octubre» mientras no haya 6 meses de datos): barras de ingresos (verde) y gastos (gris) con su valor, y debajo de cada mes lo que quedó (+, verde) o faltó (−, rojo).
  - **Evolución**: una línea por macro-categoría con el gasto de cada mes (máximo 12, desde el primer registro) y el promedio mensual. Al elegir una categoría, la gráfica pasa a sus subcategorías; al elegir además una subcategoría, a sus conceptos. Una lista con casillas elige qué líneas dibujar (quedan marcadas las 3 con más gasto). Las líneas son rectas; el tramo que llega a un mes incompleto va punteado y su punto, hueco: el mes en curso («en curso») y el primer mes con datos si se empezó a registrar después del día 3 («parcial»). El promedio solo cuenta los meses completos.
  - El seguimiento de límites está en la pestaña Presupuesto.
- 🧾 **Movimientos**
  - Todo el historial con buscador (concepto, tienda, nota o categoría, sin importar tildes). Si un gasto no tiene nota, se titula con su tienda.
  - **Filtros** plegados tras un botón: tipo (gastos/ingresos), periodo (mes elegido o todo), categoría o medio de pago, **concepto** (se ajusta a la categoría elegida) y **cuentas**: botones con el color de cada banco, agrupados por persona, para ver los movimientos de una o varias tarjetas a la vez (más *Sin cuenta*); el resumen suma solo esas cuentas. Los filtros activos se ven como etiquetas que se quitan con ✕.
  - Resumen de lo filtrado: «Ingresos +X · Gastos Y».
  - Agrupado por mes («Te quedaron» o «Te faltaron» X) y, dentro, **por día** («Hoy», «Ayer», «sáb 19 dic») con lo gastado ese día. Filas compactas: el título es la **nota** si la hay (si no, el concepto); debajo, el concepto o la subcategoría y la **cuenta** con el color de su banco (WS, Nu, RBC…). Cada fila tiene un ícono según su concepto o subcategoría (regalo, ropa, comida…) con el color de su macro-categoría. Los gastos van sin signo y los ingresos en verde con «+».
  - Las **transferencias** entre cuentas y los **ajustes de saldo** aparecen en *Todos* y al filtrar por sus cuentas (cuenta → cuenta); no suman en ingresos ni gastos y se borran con la papelera. Los gastos e ingresos se borran desde su edición (tócalo → *Eliminar*).
  - La ayuda «Toca un movimiento para editarlo» desaparece después de editar uno por primera vez. Inicio muestra los últimos movimientos con el mismo diseño.
- 💰 **Presupuesto**
  - Límites mensuales editables en línea por macro-categoría, estado de cada uno y proyección de cierre de mes.
  - **Límite por concepto**: al abrir una macro-categoría aparecen sus subcategorías y conceptos (los mismos de Registrar), cada concepto con su campo de límite mensual, lo gastado en el mes y su barra. La subcategoría compara lo gastado en sus conceptos con límite contra la suma de esos límites (con barra y lo que queda), y la macro-categoría también; lo gastado en conceptos sin límite se muestra aparte («+ X sin límite») y no cuenta contra el presupuesto, ni en el total, ni en Inicio, ni en las alertas. Si ninguno de sus conceptos tiene límite, la macro-categoría usa su límite general (editable como antes) y cuenta todo su gasto.
  - **Colores**: verde (vas bien), ámbar (desde el 85 %), verde claro con ✓ (completo: gastaste justo el límite, por ejemplo un alquiler fijo) y rojo solo si te pasas. Cuando te pasas, la barra se llena y se ve dónde estaba el límite: gris hasta el límite y en rojo solo lo que te pasaste.
  - **Comparación con el mes anterior** en cada concepto, siempre con la misma frase («En noviembre: CA$X», con todo lo gastado); en meses ya cerrados se añade la flecha «(↑ CA$X más)» o «(↓ CA$X menos)». En el mes en curso no hay flecha, porque el mes aún no termina.
  - **Cada macro-categoría** muestra lo gastado contra su límite (lo mismo que mide la barra y el %; lo de conceptos sin límite aparece al mantener el dedo sobre «Gastaste»). Cada **subcategoría** muestra lo gastado en total y su barra (el detalle aparece al mantener el dedo sobre la barra).
  - Tarjeta de arriba: límite total, barra (excedido = gris hasta el límite y rojo lo que se pasó), gastado y disponible (o *Te pasaste*, en rojo).
  - **Proyección del mes** («A este ritmo: CA$X (N%) al cerrar el mes»): solo se extiende al resto del mes el gasto variable; los gastos fijos (recurrentes y conceptos que ya llegaron justo a su límite, como el alquiler) no se repiten.
  - **Agrupar / desagrupar**: cada macro-categoría se abre para ver sus subcategorías, y cada subcategoría para ver sus conceptos (con sus límites). *Expandir* / *Contraer* abre o cierra todo; lo abierto se recuerda en el dispositivo. Al buscar, todo se abre.
  - Con el script v7 los límites se guardan en la pestaña **Presupuestos** de la hoja y se comparten entre dispositivos; desde la v9 también los límites por concepto.
  - Buscador de conceptos; toca un concepto para registrarlo.
  - **Conceptos propios**: botón *Concepto* para añadir conceptos, subcategorías y macro-categorías nuevas.
  - **Categorías y conceptos** (en *Ajustes*): renombra (✏️) o elimina (🗑️) macro-categorías, subcategorías y conceptos desde la app. Renombrar también cambia los gastos ya registrados, sus límites y los recurrentes; si el nombre ya existe, se combinan. Si lo que eliminas tiene gastos, eliges a dónde moverlos (sus subcategorías o conceptos pasan al destino). Con Google Sheets se aplica también en BDGastos y en *Registro de Gastos* (script v10).
  - Los conceptos largos se muestran con un nombre corto (p. ej. “Restaurantes y bares”); en la hoja se guarda el nombre completo.
- 🔔 **Alertas** (campana) de categorías cerca del tope o excedidas, gastos mayores que ingresos y registros que la hoja rechazó. Los avisos técnicos (cambios sin sincronizar, actualizar el Apps Script) están en *Ajustes*, marcados con un punto en el engranaje.
- 💱 **Conversor COP ⇄ CAD** con tasa de mercado en vivo (es la tasa que usan los registros en CAD) (open.er-api.com, con respaldo en exchangerate-api.com).
- 💾 **Datos**
  - Todo se guarda en el navegador (`localStorage`); con Google Sheets conectado, los movimientos, presupuestos y recurrentes también quedan en la hoja.
  - Respaldo e importación en JSON y exportación a CSV desde *Ajustes*.
- 📲 **PWA**: instalable en el celular y con caché sin conexión (service worker).
- 🔔 **Aviso de versión nueva**: al abrir la app o volver a ella, compara la marca (ETag) del `app.js` publicado con la que está corriendo; si cambió, muestra «Hay una versión nueva de la app» con un botón **Actualizar** que descarga los archivos sin caché y recarga. No hay que numerar versiones.

---

## 🔄 Sincronización con Google Sheets

La sincronización es **en ambos sentidos**: lo que crees, edites o borres en la app llega a la hoja, y lo que cambies en la hoja (o desde otro dispositivo) aparece en la app. Desde el script **v7** esto incluye los **presupuestos** y los **movimientos recurrentes**, y desde la **v8** las **cuentas** (con su saldo inicial), la cuenta de cada movimiento y las **transferencias**.

### Instalar el script

> Haz una copia de la hoja antes de pasar a la v4 (*Archivo → Hacer una copia*): la primera sincronización convierte la columna Valor a CAD.

1. Abre tu hoja **BDGastosApp** → *Extensiones* → *Apps Script*.
2. **Guarda una copia de tu script actual** (por si acaso) y reemplaza el contenido de `Code.gs` por [`apps-script/Code.gs`](apps-script/Code.gs).
3. Si tus pestañas no se llaman `Registro de Gastos`, `Registro de Ingresos`, `BDGastos` y `BDIngresos`, ajusta `CONFIG.SHEETS` y `CONFIG.CATALOG` al inicio del archivo.
4. Publica: *Implementar* → *Administrar implementaciones* → ✏️ editar la implementación actual → *Versión: nueva versión* → *Implementar*. Así la URL no cambia. (Si es la primera vez: *Nueva implementación* → *Aplicación web*, ejecutar como **tú**, acceso **cualquier usuario**.)
5. **Pon una clave (obligatoria desde la v11):** antes de publicar, escribe en `CONFIG.TOKEN` (al inicio de `Code.gs`) un texto largo y difícil de adivinar, por ejemplo 20 letras y números al azar. Sin clave el script no responde, para que nadie que conozca la URL pueda leer ni cambiar tu hoja.
6. En la app abre **Ajustes** (⚙️), pega la URL, escribe la misma clave en *Clave del script* y pulsa *Guardar y verificar*. Debe decir “Sincronización completa”.

7. **Prepara la hoja (una vez):** recarga la hoja y usa el menú **GastosApp → Preparar hoja para la app**. Sin borrar ni mover datos:
   - crea las pestañas que falten (Registro de Gastos, Registro de Ingresos, BDGastos, BDIngresos, Presupuestos, Recurrentes) con sus encabezados;
   - agrega al final las columnas que falten (Medio de pago, ID, Moneda, Monto original, Tasa CAD→COP);
   - fija la fila de encabezados y da formato de fecha y número;
   - pone listas desplegables en modo *advertencia* donde no hay ninguna (categorías desde BDGastos/BDIngresos y medio de pago) y avisa si alguna de las tuyas *rechaza* valores;
   - crea la pestaña **Resumen** (gastos por mes y macro-categoría, ingresos por mes) con fórmulas `QUERY`.

   Se puede ejecutar de nuevo cuando quieras: lo que ya está bien no se toca.


### Cómo funciona

- **Funciona con Tablas de Google Sheets** (o rangos normales): cada columna se ubica por su encabezado en la fila 1 (acepta variantes como “Concepto de Gasto” o “Macro-categoría”), así que puedes reordenarlas o agregar otras. Los registros nuevos van en la primera fila vacía de la Tabla.
- **Tus categorías salen de la hoja:** la app lee **BDGastos** (Macro-categoría · Subcategoría · Concepto) y **BDIngresos** (Tipo de ingreso · Concepto). Lo que agregues o borres ahí aparece en la app al sincronizar; las macro-categorías nuevas reciben su ícono y color. El botón *+ Concepto* de la app también agrega la fila a BDGastos.
- **Listas desplegables:** si la hoja rechaza un valor (por ejemplo una categoría que borraste), la fila no queda a medias, el registro queda marcado en rojo y la campana dice qué valor y en qué columna; al editarlo a uno válido se envía.

- **Tarjeta de crédito:** cada compra con la TC se registra como gasto en su categoría el día de la compra, con la cuenta de la tarjeta. El pago de la tarjeta **no** es un gasto: regístralo en *Cuentas → Pagar tarjeta* (una transferencia de la débito a la tarjeta). En *Deudas → Tarjetas de crédito → Intereses y cargos TC* registra solo intereses, cuota de manejo o cargos del banco. En *Movimientos* filtra por la cuenta de la tarjeta para ver cuánto llevas cargado.
- **La hoja está en CAD.** La columna **Valor (CAD)** guarda el monto en dólares canadienses; al final de cada pestaña se agregan **ID**, **Moneda** (en qué moneda se registró), **Monto original** (en esa moneda), **Tasa CAD→COP**, **Medio de pago** y **Cuenta** (se buscan por encabezado, así que puedes moverlas).
- **Migración automática (una vez):** al sincronizar por primera vez con el script v4, las filas que estaban en COP se convierten a CAD con la tasa del día; su monto exacto en COP queda en *Monto original*. Las registradas en CAD recuperan su monto original exacto.
- **Puedes editar la hoja a mano:** *Valor (CAD)* manda. Si lo cambias, la app ajusta el monto original; una fila nueva escrita a mano se toma como CAD y recibe su id.
- Hacia la app el script entrega el valor en COP y en CAD, así una versión vieja de la app abierta en otro dispositivo no muestra cifras erradas.
- Con un script anterior la app sigue funcionando (con un script anterior a la v6, con su catálogo propio y conservando moneda y medio de pago en el dispositivo; con la v6, con presupuestos y recurrentes solo en el dispositivo), con la v7, con la cuenta de cada movimiento, los saldos iniciales y las transferencias solo en el dispositivo), y la campana avisa para actualizarlo a la v8.
- La app envía `POST` con JSON en `text/plain` (sin preflight CORS), lee la respuesta y solo marca un cambio como enviado cuando el script confirma `ok`.
- Sin conexión, los cambios quedan **pendientes** (☁️ tachado) y se envían solos al volver la red o al abrir la app; también con *Reenviar pendientes*.
- La app se sincroniza sola al abrirse y al volver a ella (como máximo cada 2 minutos), o con *Sincronizar ahora*.
- Primero se envían los cambios locales y luego se descarga la hoja, de modo que nada pendiente se pisa.
- *Vaciar registros* solo borra los datos del dispositivo; la hoja no se toca.
- Con el **script antiguo** la app sigue funcionando en modo compatible (solo envía registros nuevos) y muestra un aviso para actualizarlo.

### Presupuestos y recurrentes en la hoja (v7)

- **Presupuestos** (`Macro-categoría | Límite | Moneda`): una fila por macro-categoría con su límite mensual en la moneda en que lo editaste (CAD o COP).
- **Recurrentes** (`ID | Tipo | Macro-categoría / Tipo de ingreso | Subcategoría | Concepto | Nota | Monto | Moneda | Medio de pago | Día | Modo | Activo | Último mes`): una fila por plantilla. *Modo* es `Proponer` o `Automático`; *Último mes* (`AAAA-MM`) es el último mes ya registrado u omitido, y evita que otro dispositivo vuelva a proponerlo.
- Las pestañas se crean solas la primera vez que la app envía algo (o con *Preparar hoja*). Las columnas se ubican por encabezado, igual que en los registros, y funcionan como Tabla de Google Sheets.
- **Puedes editarlas a mano:** cambia un límite, pausa un recurrente (*Activo* = `No`) o agrega una fila; una fila sin ID recibe uno y, si no tiene *Último mes*, se propone desde el mes en curso. Borrar una fila borra ese recurrente en todos los dispositivos.
- **Regla de conflictos — lo último que llega a la hoja gana:** cada cambio hecho en la app se envía al momento (o queda pendiente sin conexión, como los movimientos). Al sincronizar, la hoja manda, salvo lo que el dispositivo aún no ha enviado. Los presupuestos viajan como un conjunto: el dispositivo que envía después deja los suyos. El *Último mes* nunca retrocede: si un dispositivo ya registró u omitió un mes más reciente, ese valor se conserva.
- **Primera sincronización con la v7:** si la pestaña Presupuestos está vacía, se suben los límites de la app (si ya tiene datos, se toman los de la hoja). Los recurrentes de cada dispositivo se **suman** a los de la hoja, así no se pierde ninguno; si quedó alguno repetido, bórralo en un dispositivo y desaparece en los demás.
- Si vacías a mano la pestaña Presupuestos, el siguiente dispositivo que sincronice la vuelve a llenar con sus límites.

### Presupuesto por concepto en la hoja (v9)

- La pestaña **Presupuestos** suma las columnas **Subcategoría** y **Concepto** (al final, si ya existía). Una fila con concepto es el límite de ese concepto; una sin concepto, el límite general de la macro-categoría.
- La primera vez que un celular sincroniza con la v9, si la hoja aún no tiene conceptos, sube los límites por concepto que tenga guardados; después la hoja manda, salvo un cambio aún sin enviar.
- Una app anterior que guarde presupuestos no borra las filas de conceptos.

### Cuentas y transferencias en la hoja (v8)

- **Cuentas** (`Cuenta | Tipo | Titular | Saldo inicial (CAD) | Fecha del saldo | Activa`): una fila por cuenta. *Tipo* es `Débito`, `Crédito` o `Efectivo`; el saldo inicial es al empezar el día de *Fecha del saldo* (en crédito, lo que se debe). Con *Activa* = `No` deja de aparecer al registrar. La primera vez que sincroniza un dispositivo con la v8 sube sus cuentas; después la hoja manda, salvo un cambio aún sin enviar (lo último que llega gana, como los presupuestos).
- **Transferencias** (`Fecha | Valor (CAD) | Cuenta origen | Cuenta destino | Nota | ID | …`): pagos de tarjeta y movimientos entre cuentas. No cuentan como gasto ni ingreso.
- **Cuenta** se agrega al final de *Registro de Gastos*, *Registro de Ingresos* y *Recurrentes*. Los nombres deben coincidir con la pestaña Cuentas.
- Con un script v7 la app guarda las transferencias y los saldos solo en el dispositivo y los envía al actualizar a la v8.

### Tiendas (v12 y v13)

- La lista de tiendas sale de los gastos registrados: una tienda nueva aparece al escribirla por primera vez en un gasto. También se puede crear antes con **Agregar** en *Ajustes → Tiendas*: con el script v13 se guarda en la pestaña **Tiendas** de la hoja y aparece en todos los dispositivos (con la v12, solo en ese dispositivo hasta su primera compra). Al instalar la v13, las tiendas creadas antes en cada dispositivo se envían a la hoja en su primera sincronización.
- **Tienda** se agrega al final de *Registro de Gastos* (solo gastos).
- *Ajustes → Tiendas*: cada tienda con sus compras, el total y su concepto habitual, ordenadas por gasto, por compras o de la A a la Z. Tocarla abre sus compras en Movimientos (la búsqueda también encuentra tiendas).
  - ✏️ **Renombrar** cambia la tienda en todos sus gastos, en la app y en la hoja; si el nombre nuevo ya existe, se combinan (sirve para unificar «Tim Horton» y «Tim Hortons»).
  - 🗑️ **Quitar** deja sin tienda sus gastos; los gastos no se borran.
- Con un script anterior a la v12 la tienda se guarda solo en el dispositivo.

### Catálogo editable desde la app (v10)

- *Ajustes → Categorías y conceptos de gastos* cambia la pestaña **BDGastos**: agregar, renombrar y eliminar macro-categorías, subcategorías y conceptos.
- Renombrar cambia también las filas de *Registro de Gastos* con ese nombre; si el nombre nuevo ya existe, se combinan y se quitan las filas repetidas de BDGastos. Los presupuestos y recurrentes los actualiza la app.
- El script no elimina nada que tenga gastos en la hoja: la app primero los mueve al destino que elijas.
- Sin conexión, los cambios quedan en cola y se envían en orden. Con un script anterior a la v10 el catálogo se sigue editando en la hoja.

Acciones del script (`POST`): `ping`, `list` (registros, transferencias, catálogo, presupuestos, recurrentes y cuentas), `catalog`, `addCatalog`, `upsert` (crea o actualiza por `id`; `type` gasto, ingreso o transferencia), `delete`, `renameCatalog`, `deleteCatalog`, `renameStore` (v12), `addStore` (v13), `setBudgets`, `upsertRecurring`, `deleteRecurring` y `setAccounts`. El `GET` no devuelve datos, y todas las acciones exigen la clave (`token`) desde la v11.

---

## 🛠️ Tecnologías

- **HTML5 y JavaScript** sin frameworks.
- **Tailwind CSS (CDN)** con la paleta del Design System de Stitch (verde esmeralda Material 3).
- **Manrope, JetBrains Mono y Material Symbols Outlined**.
- **Servidor estático en Node.js** sin dependencias.

---

## 🚀 Uso local

```bash
npm start
```

Luego abre [http://localhost:3000](http://localhost:3000). El servidor solo entrega archivos del proyecto (bloquea rutas fuera de la carpeta y archivos ocultos como `.git`).

---

## 📁 Estructura del proyecto

```text
├── assets/
│   ├── logo.svg                 # Logo vectorial
│   ├── icon-192.png             # Iconos PWA
│   └── icon-512.png
├── apps-script/
│   └── Code.gs                  # Script para Google Sheets (sincronización en ambos sentidos)
├── stitch_export/               # Pantallas originales de Stitch (referencia de diseño)
├── index.html                   # SPA: vistas, modales y configuración de Tailwind
├── app.js                       # Estado, cálculos, render, sincronización y conversor
├── styles.css                   # Animaciones y transiciones
├── sw.js                        # Service worker (red primero, caché de respaldo)
├── manifest.webmanifest         # Manifiesto PWA
├── server.js                    # Servidor HTTP estático
├── package.json
└── README.md
```

---

## 📄 Licencia

MIT © 2024
