# mis-rrhh, mis-finanzas y financiero

Módulos de **autoservicio del funcionario**: consultar lo suyo y hacer solicitudes sin pasar por administración.

> **Estado en `frc-mobile-pwa`:** `mis-rrhh` implementado como **«Mi trabajo»** (`/mi-trabajo`) y `mis-finanzas` implementado (`/mis-finanzas`). Los dos con paginación en el servidor. Ver [«Qué cambió en la PWA»](#qué-cambió-en-la-pwa) al final.

---

# mis-rrhh

**Ubicación:** `src/app/pages/mis-rrhh/` + `src/app/graphql/rrhh/`
**Tamaño:** 4 archivos TS (~236 LOC) + 13 en `graphql/rrhh/`
**Ruta base:** `/mis-rrhh`

## Qué resuelve

Portal de **autoservicio de Recursos Humanos**: el funcionario ve sus recibos, vales, vacaciones y marcaciones, y solicita vales y vacaciones desde el celular. Los directivos aprueban desde la bandeja.

Es la contraparte mobile del módulo RRHH del backend `central` (ver la skill `rrhh-expert` para las reglas completas de liquidación).

## Rutas

| Ruta | Componente |
|---|---|
| `''` | `MisRrhhDashboardComponent` |
| `aprobaciones` | `AprobacionesRrhhComponent` |

## Dashboard — cuatro segmentos

`MisRrhhDashboardComponent` usa un `ion-segment` con carga perezosa: **solo consulta el segmento activo**.

| Segmento | Carga | Acción |
|---|---|---|
| `recibos` | `onGetRecibos(usuarioId)` | Ver recibo en PDF |
| `vales` | `onGetVales(usuarioId)` | Solicitar vale |
| `vacaciones` | `onGetVacaciones(usuarioId)` | Solicitar vacaciones |
| `marcaciones` | `onGetMarcaciones(usuarioId)` | Solo consulta |

> **Patrón útil — carga por segmento, no todo junto.** `cargarSegmento()` despacha según `this.segmento`. Evita cuatro queries al abrir la pantalla. Copialo en dashboards con pestañas.

### Recibos en PDF

`verRecibo(recibo)` → `onImprimirRecibo(id)` devuelve base64, se limpia el prefijo y se abre con `PdfViewerService` como `recibo-{periodo}.pdf`.

> ⚠️ **Gotcha — hay que limpiar el prefijo del base64.** El componente hace `limpio` antes de pasar el string a `openPdfFromBase64`, que espera el contenido **sin** `data:application/pdf;base64,`. Ver [`../infraestructura/services.md`](../infraestructura/services.md).

## Solicitudes

| Método | Parámetros |
|---|---|
| `onSolicitarVale(usuarioId, monto, motivoId?)` | |
| `onSolicitarVacacion(usuarioId, desde, hasta)` | |

> **En la app todo se llama «vale»** (diálogo, aviso, lista y aprobaciones). Por dentro, todo vale pedido desde la app va con `esAdelanto: true`, que es como RRHH carga casi todos: solo cambia el nombre del descuento en el recibo («ADELANTO DE SUELDO»), no el descuento, que es entero en la próxima liquidación o en cuotas si RRHH lo arma así. La casilla que lo elegía repetía el motivo y se sacó (Franco, 18/12/2026).

## Bandeja de aprobaciones

`AprobacionesRrhhComponent`, dos segmentos: `vacaciones` y `vales`.

| Método | Qué hace |
|---|---|
| `onGetVacacionesPendientes()` | Pendientes de aprobación |
| `onGetValesPendientes()` | Ídem |
| `onAprobarVacacion(periodoId, aprobadorUsuarioId)` | Aprueba |

> ⚠️ **Gotcha — se aprueba por `periodoId`, no por id de solicitud.** Las vacaciones se aprueban a nivel del **período vacacional**, no de la solicitud individual.

> ⚠️ **Gotcha — hay `onAprobarVacacion` pero no `onAprobarVale`.** El segmento de vales lista pendientes pero **no tiene mutation de aprobación** en el servicio. La aprobación de vales no está implementada en mobile. Anotado en [`../TODO_TECNICO.md`](../TODO_TECNICO.md).

> ⚠️ **Seguridad — no hay guard en la bandeja de aprobaciones.** La ruta `/mis-rrhh/aprobaciones` no declara `canActivate`. El control real depende del backend. Ver el issue de roles en GraphQL del proyecto (`RrhhSecurityService` en el central).

## Operaciones GraphQL

Todas en `src/app/graphql/rrhh/`, **con sufijo `Mobile`** — la regla del proyecto para no tocar métodos que usa el desktop (ver [`../REGLAS_DESARROLLO.md`](../REGLAS_DESARROLLO.md)):

`MiResumenRrhhMobile` · `MisRecibosMobile` · `MisValesMobile` · `MisVacacionesMobile` · `MisMarcacionesMobile` · `SolicitarValeMobile` · `SolicitarVacacionMobile` · `ValesPendientesAprobacionMobile` · `VacacionesPendientesAprobacionMobile` · `AprobarVacacionMobile` · `ImprimirReciboLiquidacion`

> ⚠️ **Gotcha — `RrhhMobileService` devuelve `any` en todos sus métodos.** No hay modelos tipados para recibos, vales ni vacaciones: los componentes usan `any[]`. Es el módulo con menos tipado del repo. Anotado en el TODO.

## Estado

Desarrollado el **2026-07-08**, integrado vía PR #89. Testing manual pendiente.

---

# mis-finanzas

**Ubicación:** `src/app/pages/mis-finanzas/`
**Tamaño:** 6 archivos TS, ~310 LOC
**Ruta base:** `/mis-finanzas`

| Ruta | Componente |
|---|---|
| `''` | `MisFinanzasDashboardComponent` |
| `list-convenio` | `ListConvenioComponent` |
| `list-convenio/:id/:sucId` | `ListConvenioComponent` |

## Qué resuelve

**Compras a crédito del funcionario por convenio**: el empleado compra en la empresa y se le descuenta de la liquidación mensual.

`ListConvenioComponent` está registrado con y sin parámetros: sirve como lista general y como detalle de un convenio en una sucursal.

> **Conexión con RRHH — el crédito por convenio se cobra en la liquidación.** Lo que se ve acá termina descontado del sueldo mensual o del finiquito. La lógica de cobro vive en el backend `central` (módulo RRHH).

> ⚠️ **Gotcha — `list-convenio` necesita `sucId` además de `id`.** El convenio se resuelve por convenio **y** sucursal, igual que `PreGasto` en [solicitud de gastos](operaciones-solicitud-gastos.md).

Se accede desde "Mi cuenta → Mis finanzas" en el menú lateral.

---

# financiero

**Ubicación:** `src/app/pages/financiero/`
**Tamaño:** 1 archivo, 27 LOC. **Sin rutas, sin módulo, sin servicio.**

Contiene solo `documento/documento.model.ts`, el modelo `Documento` que consume [`operaciones/pedidos`](operaciones-pedidos.md) (`NotaRecepcion.documento`).

> ⚠️ **Gotcha — `pages/financiero/` no es un módulo de páginas.** Es una carpeta con un solo modelo, ubicada bajo `pages/` por razones históricas. No busques pantallas ahí. Su lugar natural sería `domains/`. Anotado en el TODO.

---

# Qué cambió en la PWA

## Pantallas

| Ruta | Componente | Estado |
|---|---|---|
| `/mi-trabajo` | `MiTrabajoPage` | ✅ |
| `/mi-trabajo/aprobaciones` | `AprobacionesPage` | ⚠️ el backend no dice de quién es la solicitud |
| `/mis-finanzas` | `MisFinanzasPage` | ✅ |

**«Mis RRHH» pasó a llamarse «Mi trabajo».** El nombre viejo era la sigla del
módulo del backend, no algo que el empleado reconozca como suyo.

**El dashboard de dos tarjetas de `mis-finanzas` desapareció.** Una de las dos
llevaba a la lista de convenios y la otra abría el escáner; con el escáner
todavía sin portar, quedaba una pantalla intermedia con un solo destino. La
lista **es** la pantalla.

## Mis datos, y pedir un vale

`DatosDialogComponent` tiene dos usos: al pedir un vale muestra **solo lo que
falta** y todo es obligatorio; desde Mi cuenta deja corregir sexo, dirección,
ciudad, contacto de emergencia y ubicación. Qué falta lo dice el central
(`misDatosMobile.faltantes`); la PWA lo traduce con `faltantesLegibles()` y
omite un código que no conoce. Inicio (`frc-aviso-datos`) y Mi cuenta avisan
mientras falte algo.

- **Se abre aunque el central no lo exija** (`VALE_EXIGIR_DATOS` apagado): así
  los datos se completan antes de activarlo.
- **El documento no se carga acá**: identifica a la persona en todo el sistema
  y lo carga RRHH. Teléfono y nacimiento, solo si están vacíos.
- **Foto y correo, una sola vez.** La foto se saca con la cámara frontal, se
  achica a 800 px y va como JPEG; si ya hay una, el central la ignora. El correo
  sirve para recuperar la contraseña: se carga solo si la cuenta no tiene, y
  después lo cambia RRHH.
- **La ubicación** es el GPS (estando en la casa, con su margen: más de 80 m se
  rechaza) o un punto marcado en el mapa (`mapa-casa-dialog`: Leaflet con
  las capas del desktop —Google Maps por defecto, satelital y OpenStreetMap—, la
  coordenada a la vista y el buscador Nominatim, una búsqueda por segundo y solo al
  confirmar). Viaja `origenUbicacion` (`GPS`/`MAPA`); el enlace lo arma el
  central. Leaflet se carga con `import()`, así que no pesa en el arranque.
- **Repetir un pedido que no se sabe si llegó** usa la misma clave de
  idempotencia: el central devuelve el vale que ya creó.
- **Rechazado no es un estado del central**: es `ANULADO` con `motivoRechazo`.
- **`monto` es lo aprobado**, que puede ser menos que `montoSolicitado` (lo que pidió desde la app; nulo en los del escritorio).
  Sin motivo, se anuló. Al pagarse o rechazarse llega un aviso de tipo
  `RRHH_VALE_RESULTADO`, solo al dueño del vale.

**El central se despliega antes que la PWA**: contra uno sin `misDatosMobile`
no se pueden pedir vales.

## Otras solicitudes

La quinta pestaña de Mi trabajo, **Solicitudes**, junta lo que se le pide a
RRHH y no es vale ni vacaciones: uniforme, constancia de trabajo, permiso,
cambio de horario, reclamo de marcación u otro (`pedido-dialog`, tipos en
`TIPOS_SOLICITUD`).

- **Cada tipo pide solo sus fechas**: el permiso, desde y hasta; el cambio de
  horario, desde cuándo; el reclamo, el día, que no puede ser futuro. El central
  rechaza una fecha que el tipo no lleva. El detalle es obligatorio, hasta 500.
- **No lleva usuario**: `crearSolicitudMobile` toma al funcionario de la sesión.
  Un pedido igual que sigue pendiente devuelve el que ya existe, así que un
  doble toque o un reintento no lo duplican.
- **Punto de novedades** (`RrhhService.respuestaNueva`). Inicio la consulta en
  silencio a la par del número de notificaciones y pone un punto en el acceso
  Mi trabajo. Al entrar a Mi trabajo se vuelve a consultar la
  primera página: si hay un pedido respondido que no estaba entre los vistos, la
  pantalla abre directo en Solicitudes (en el teléfono la quinta pestaña no
  entra en la barra); si ya tocaron otra pestaña, no salta y queda un punto rojo. Los vistos (ids de respondidos) se guardan en el
  teléfono por usuario al abrir la pestaña; la hora de respuesta llega al minuto
  y no sirve para comparar. Solo mira los 10 más nuevos.
- **Aprobar solo contesta.** El horario, la marcación o el justificativo los
  carga RRHH aparte, en el escritorio (RRHH → Pedidos de funcionarios).
- El aviso `RRHH_SOLICITUD_RESULTADO` no dice qué se pidió ni la respuesta: un
  permiso puede ser médico y el aviso se ve con el teléfono bloqueado.
- **Vacaciones** muestra también los pedidos con su estado
  (`misVacacionPeriodosMobile`), en una consulta aparte que no avisa si falla:
  contra un central viejo se ve el saldo igual.

## El crédito en la otra empresa

Un funcionario puede tener convenio en la bodega y en la farmacia, que son dos
centrales con bases distintas. Mis finanzas muestra, debajo del crédito propio,
el de la otra empresa: `convenioOtraEmpresa` le pide al central que pregunte al
otro central por el **CI exacto** de la persona en sesión. Los ids no sirven,
porque son de cada instancia.

- **No lleva argumentos.** El CI sale de la sesión: si lo mandara la app,
  cualquiera podría leer el crédito de cualquier CI.
- `null` = no hay nada que mostrar (no es cliente allá, o la integración no
  está configurada). Si no se pudo preguntar, la query falla y la tarjeta lo
  dice. Las dos cosas no se confunden.
- Un CI con puntos en una base y sin puntos en la otra no se encuentra. Es a
  propósito: normalizarlo puede cruzar a dos personas.
- **En Inicio**, la tarjeta «Crédito disponible» suma un botón de intercambio
  que alterna entre las dos empresas (no se guarda la elección). Si acá no es
  cliente pero allá sí, muestra la otra sin botón. Un fallo de la otra empresa
  no se muestra en Inicio: solo desaparece el botón.

El plan, con la configuración y el orden de despliegue, está en el central:
`docs/manuales-implementacion/financiero/plan-convenio-otra-empresa.md`.
**El central se despliega antes que la PWA**: contra un central sin el campo,
la tarjeta muestra el error.

## Todo lo que crece se pagina en el servidor

Las cuatro listas del repo anterior traían la tabla entera. La de marcaciones
crece una fila por día trabajado para siempre: abrir la pestaña costaba más
cuanta más antigüedad tuviera el empleado.

| Lista | Página | Por qué ese tamaño |
|---|---|---|
| Marcación | 30 | Un mes son ~22 jornadas |
| Recibos | 12 | Un año son 12 sueldos |
| Vales | 10 | |
| Convenios | 10 | |

El tamaño se elige para que **el caso habitual entre en la primera página** y
nadie tenga que pedir más.

Las tres listas de RRHH usan un botón **«Cargar más»** y los convenios,
**páginas numeradas**. No es inconsistencia: `ventaCreditoPorClientePage`
devuelve una `Page` de Spring con el total de elementos, y las operaciones
`*Mobile` de RRHH devuelven una lista pelada. Sin total no se puede dibujar
«3 / 12», así que se muestra lo único que se sabe: si vino una página
completa, puede haber más.

> ⚠️ **Filtrar después de paginar es un bug silencioso.** `misRecibos` traía
> todas las liquidaciones y filtraba las `PAGADA` en Java. Paginar así
> devuelve páginas de menos de `size` filas —o vacías— sin que el cliente
> pueda distinguirlo del fin de la lista. El filtro se movió **a la
> consulta**.

## Operaciones nuevas en el central

Todas con parámetros **opcionales**: sin `page`/`size` se comportan como
antes, así que el desktop y cualquier cliente viejo siguen andando.

`misRecibosMobile(page, size)` · `misValesMobile(page, size)` · `misMarcacionesMobile(page, size)` · `misSolicitudesMobile(page, size)`

## Bugs corregidos al portar

| Qué | Consecuencia |
|---|---|
| `ventaCreditoPorClientePage` se tipaba `VentaCredito[]` | Devuelve una `Page`. El tipo decía array donde llega un objeto: cualquier `.map()` reventaba en runtime sin que el compilador avisara |
| `ventaCreditoPorClientePage` con `estado` nulo devolvía cero filas | La consulta derivada `…AndEstado…` traduce el nulo a `estado IS NULL`. El schema declara el argumento opcional, pero esa opcionalidad no existía. Se agregó la variante sin estado en el repositorio |
| `vacacionesPendientesAprobacionMobile` pedía el campo `vacacion` | `VacacionPeriodo` no lo expone: la query entera fallaba y la bandeja de aprobaciones **nunca pudo haber funcionado** |
| `fechaLegible` exigía hora | Las fechas sin hora —vales, jornadas— mostraban «Sin fecha» |
| `countByClienteIdAndEstado` no existe en el schema del central | El `CountVentaCreditoByClienteAndEstadoGQL` del repo anterior no podía resolver. No se portó |

## Confirmar la compra por QR

El botón de acción de `/mis-finanzas` abre el
[escáner](../arquitectura/escaner.md), lee el QR que muestra la caja y llama a
`ventaCreditoQrAuth`. El central publica la autorización por suscripción y el
desktop, que está esperando, cierra la venta.

El QR lo genera el desktop al armar el convenio
(`add-venta-credito-dialog.component.ts`) y lleva la persona del cliente, la
sucursal, una clave de un solo uso y el momento en que se creó.

> ⚠️ **En `frc-mobile` el resultado terminaba en un `console.log`.** El
> empleado escaneaba y la pantalla no decía nada, ni al salir bien ni al salir
> mal. Tampoco se validaba el contenido: escanear el QR de otra persona —o el
> código de barras de un producto— disparaba igual una llamada al servidor que
> no podía prosperar.

Ahora se valida antes de llamar: que sea un QR de esta app, que su
`tipoEntidad` sea `VENTA_CREDITO`, que el `idOrigen` sea la persona en sesión
y que traiga sucursal. Cada rechazo dice cuál falló. Un `false` del central
—QR vencido o ya usado— también se avisa.

## Lo que falta

- **La bandeja de aprobaciones no puede decir de quién es la solicitud.**
  `rrhh.vacacion_periodo.vacacion_id` existe en la base; falta exponerlo en
  el tipo `VacacionPeriodo`. Es un campo de schema.
