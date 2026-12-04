# marcacion

**Ubicación:** `src/app/pages/marcacion/`
**Tamaño:** 18 archivos TS, ~1.763 LOC
**Ruta base:** `/marcacion`

## Qué resuelve

**Control de asistencia**: el funcionario marca entrada y salida desde su celular, y el sistema valida que esté **físicamente en la sucursal** (GPS) y que **sea quien dice ser** (reconocimiento facial).

Es el módulo con más integración de hardware del repo: cámara, GPS y motor de inferencia on-device.

## Rutas

| Ruta | Componente |
|---|---|
| `''` | `TipoMarcacionComponent` |
| `ingreso-persona` | `IngresoPersonaComponent` |
| `localizacion/:arg` | `LocalizacionMarcacionComponent` |
| `localizacion/:arg/identificacion/:sucId` | `IdentificacionMarcacionComponent` |
| `localizacion/:arg/ingreso-persona/:sucId` | `IngresoPersonaComponent` |

**El flujo es una cascada de rutas anidadas:** elegir tipo → validar ubicación → identificar rostro. Cada paso agrega un parámetro a la URL, así que el estado del flujo vive en la ruta y sobrevive a un refresh.

> ⚠️ **Gotcha — la ruta de entrada depende del usuario.** `AppComponent` calcula `marcacionRoute`: si el nickname es literalmente `'ADMIN'` va a `/marcacion/ingreso-persona`, si no a `/marcacion`. Detecta admin **por nickname, no por rol** — ver [`../arquitectura/routing-navegacion.md`](../arquitectura/routing-navegacion.md).

`AdminIngresoPersonaGuard` protege el alta de personas.

## Modelo — `Marcacion`

| Campo | Para qué |
|---|---|
| `tipo` | `ENTRADA` / `SALIDA` |
| `latitud`, `longitud` | **Dónde se marcó** |
| `precisionGps` | Precisión reportada por el dispositivo |
| `distanciaSucursalMetros` | **Distancia calculada a la sucursal** |
| `deviceId`, `deviceInfo` | Dispositivo usado |
| `sucursalEntrada` / `fechaEntrada` | |
| `sucursalSalida` / `fechaSalida` | |
| `presencial` | Si fue presencial |
| `autorizacion` | Autorización especial |
| `codigo` | Código alternativo de marcación |
| `esSalidaAlmuerzo` | **Distingue salida de almuerzo de salida de jornada** |

> **Regla clave — se guarda la evidencia, no solo el veredicto.** `latitud`, `longitud`, `precisionGps` y `distanciaSucursalMetros` quedan registrados en cada marcación. Permite auditar después: una marcación a 300 m con precisión de 500 m es distinta de una a 300 m con precisión de 5 m. **No descartes estos campos al guardar.**

> ⚠️ **Gotcha — `distanciaSucursalMetros` es `Int` en el esquema del central**, y `precisionGps` es `Float`. La distancia sale de un cálculo de Haversine, que da decimales: mandarla cruda hace que graphql-java rechace la mutation entera con «Variable 'entity' has an invalid value: Expected type 'Int' but was 'Double'» y **la marcación no se registra**. `frc-mobile` nunca lo vio porque mandaba `distanciaSucursalMetros: 0` fijo — no calculaba la distancia. En la PWA el redondeo vive en `MarcacionService.guardar()`, que es el único punto por el que pasan todas las marcaciones.

> ⚠️ **Gotcha — `accionPendiente` es ambigua a propósito, y el cliente la desambigua.** Con la entrada marcada y el almuerzo sin marcar, `JornadaMarcacionRules.construirEstado()` devuelve `accionPendiente = SALIDA` y habilita **`puedeMarcarSalida` y `puedeMarcarSalidaAlmuerzo` al mismo tiempo**: el central acepta las dos y espera que el funcionario elija con `esSalidaAlmuerzo`. `AlmuerzoProcessor.handleSalida()` es donde pesa — `true` la manda a `marcacionSalidaAlmuerzo`, `false` a `marcacionSalida` y cierra la jornada (`EstadoJornada.NORMAL`). **Deducir el flag de `accionPendiente` es un bug**: en ese estado la acción siempre vale `SALIDA`, así que toda primera salida del día quedaba como almuerzo y el retorno pasaba a ser obligatorio. Hay que leer los dos flags.

> **En una entrada el flag no se usa.** `AlmuerzoProcessor.handleEntrada()` lo ignora y decide por posición: si ya hay entrada y hay salida de almuerzo sin retorno, esa entrada **es** el retorno. `frc-mobile` mandaba `esSalidaAlmuerzo: true` en «Entrada Almuerzo», y era inocuo pero no significaba nada.

> **Regla clave — `esSalidaAlmuerzo` cambia el cálculo de horas.** Una salida de almuerzo no cierra la jornada. Tratarla como salida normal parte la jornada en dos y descuadra las horas trabajadas.

> ⚠️ **Gotcha — la hora de una salida no está necesariamente en `fechaSalida`.** Cada marcación es un evento con **una sola** fecha, y cuál de los dos campos la lleva depende de quién la escribió. La PWA no manda fecha: `MarcacionService.prepararMarcacion()` del central completa `fechaEntrada = now()` **para cualquier tipo**, así que una SALIDA de la PWA tiene la hora en `fecha_entrada` y `fecha_salida` nula. frc-mobile, en cambio, mandaba `fechaSalida` en las salidas. La regla de lectura es **`fechaSalida ?? fechaEntrada`** —la de `HorasTrabajadasCalculator` y `TardanzaCalculator` del central— y en la PWA vive en `momentoDeMarcacion()`: leer el campo por el tipo muestra «—». **No la aplican todavía** el desktop (`marcar-horario.component.ts`, que toma una salida así como entrada, y `resumen-marcaciones`, que la muestra «En Curso») ni frc-mobile. Lo que las arregla a todas es que el central complete `fecha_salida` en las SALIDA sin fecha: pendiente, en un PR aparte del central.

> ⚠️ **Gotcha — las salidas viejas de frc-mobile tienen la hora del teléfono.** La mandaba el cliente, así que en alpha hay jornadas (7, 9, 11, 13) con la salida ~1 h **antes** que la entrada, que sí puso el servidor. Por eso no conviene que la PWA mande la fecha: el reloj del teléfono lo controla el funcionario.

> ⚠️ **Gotcha — `sucursalId`, `sucursalEntrada` y `sucursalSalida` coexisten.** Entrada y salida pueden ser en sucursales distintas (un funcionario que se traslada). `sucursalId` es la de la marcación puntual.

## Sucursal persistida

`MarcacionService` mantiene la última sucursal elegida en `localStorage['sucursalPersistida']`, expuesta como `sucursalPersistida$`.

| Método | Qué hace |
|---|---|
| `obtenerSucursalPersistida()` | Valor actual |
| `guardarSucursalPersistida(sucursal)` | Guarda o borra si es `null` |
| `limpiarSucursalPersistida()` | Borra |

**Existe para que el funcionario no tenga que elegir su sucursal cada vez.**

> ⚠️ **Gotcha — `logOut()` la limpia.** `login.service.ts:242` llama `limpiarSucursalPersistida()`: la sucursal es del funcionario, no del dispositivo, y no debe filtrarse al siguiente usuario.

> **Nota de calidad — este servicio maneja bien el storage**, a diferencia del resto del repo: usa `removeItem` (no `setItem(clave, null)`) y envuelve el `JSON.parse` en `try/catch` limpiando la clave si está corrupta. **Es el patrón a copiar** — compará con el ítem 4 del [`../TODO_TECNICO.md`](../TODO_TECNICO.md).

## Validación de ubicación

`LocalizacionMarcacionComponent` + `GeoLocationService`:

| Método de `GeoLocationService` | Uso |
|---|---|
| `getCurrentLocation(...)` | Posición, con progreso (`GeoProgress`) |
| `checkIfLocationMatches(...)` | Si está dentro del radio |
| `calculateDistanceMeters(...)` | Distancia que se guarda en la marcación |

El servicio reporta progreso porque obtener una posición precisa en interiores puede tardar: la UI muestra el avance en vez de quedarse colgada.

## Reconocimiento facial

`IdentificacionMarcacionComponent` usa `ReconocimientoFacialHelperService` (ver [`../infraestructura/services.md`](../infraestructura/services.md)).

Flujo:
1. `inicializarMotorFacial()` — carga los modelos
2. `capturarFrameConScore(...)` — captura frames evaluando calidad
3. `evaluarFrameBusqueda(video)` o `evaluarFrameVerificacion(...)`
4. `confirmarVerificacionFinal(...)` — exige **3 frames válidos** y **3 aciertos consecutivos**
5. `buscarYValidarUsuario(embedding)` — resuelve la identidad contra el backend

> **Regla clave — la identificación exige múltiples frames coincidentes.** `FRAMES_MINIMOS_VERIFICACION = 3` y `HITS_CONSECUTIVOS_VERIFICACION = 3` evitan que un frame borroso o una foto sostenida frente a la cámara valide una identidad. **No bajes estos umbrales para "agilizar" el flujo.**

> **Regla clave — verificación (`0.75`) es más estricta que búsqueda.** Esto describe `frc-mobile`, que usaba `0.55` en búsqueda. La PWA y el desktop usan `0.70` en búsqueda desde el issue #144: el `0.55` estaba por debajo de la mediana entre dos personas distintas.

`IngresoPersonaComponent` registra rostros nuevos: captura varias imágenes y llama `onIncorporarEmbeddingMarcacion` (ver `IncorporarEmbeddingResult`). Solo capturas con score ≥ `SCORE_MINIMO_GALERIA` (0.7) entran a la galería.

> ⚠️ **Gotcha — la galería facial viaja como JSON en un campo de texto del usuario.** `parsearGaleriaFacial` la deserializa. No es una tabla relacional: cargar embeddings sin control hace crecer ese campo indefinidamente.

## Servicio — `MarcacionService`

| Método | Qué hace |
|---|---|
| `onSaveMarcacion(input)` | Registra la marcación |
| `onGetMarcacionesPorUsuario(usuarioId, fechaInicio?, fechaFin?, page?, size?)` | Historial |
| `onGetJornadasPorUsuario(usuarioId, fechaInicio?, fechaFin?)` | **Jornadas armadas** |
| `onGetEstadoMarcacionUsuario(usuarioId)` | **Estado actual: ¿entró? ¿salió?** |

> **Regla clave — `Jornada` la arma el backend.** El cliente no empareja entradas con salidas: pide `onGetJornadasPorUsuario` y recibe las jornadas ya calculadas, con el manejo de salidas de almuerzo, jornadas partidas y marcaciones huérfanas. **No repliques ese cálculo.**

**Consultá `onGetEstadoMarcacionUsuario` antes de ofrecer marcar**: define si corresponde ENTRADA o SALIDA. Ofrecer ambas sin consultar permite dos entradas seguidas.

> **Nota de estilo — este servicio usa `inject()` en vez de constructor injection**, más moderno que el resto del repo.

## Operaciones GraphQL

`saveMarcacion`, `getMarcacionesPorUsuario`, `getJornadasPorUsuario`, `getEstadoMarcacionUsuario`.

## Integración con RRHH

El historial de marcaciones también aparece en [`mis-rrhh`](mis-rrhh-y-finanzas.md) como segmento del dashboard del funcionario.

## Al trabajar en este módulo

1. Guardá siempre la evidencia de GPS (`precisionGps`, `distanciaSucursalMetros`), no solo el veredicto.
2. No bajes los umbrales faciales ni la exigencia de frames.
3. Consultá el estado antes de ofrecer marcar.
4. Las jornadas las calcula el backend.
5. `esSalidaAlmuerzo` no cierra la jornada.
6. El manejo de `localStorage` de este módulo es el patrón correcto: copialo.


---

# Qué cambió en la PWA

> **Estado:** portado el **marcado con validación de ubicación**. El
> **reconocimiento facial no**.

| Ruta | Componente |
|---|---|
| `/marcacion` | `MarcacionPage` |

La cascada de rutas anidadas del repo anterior —tipo → ubicación →
identificación— desaparece: queda **una sola pantalla** que muestra el estado
del día, la sucursal detectada y el botón que corresponda.

## El GPS se reimplementó, no se perdió

`GeoService` en `core/dispositivo/` reemplaza al `NativeLocationPlugin`, un
plugin Java de 155 líneas sobre `FusedLocationProvider`. La web no ofrece el
fusionado de sensores, pero **el patrón que lo hacía útil sí**: calentar,
exigir varias lecturas, filtrar por precisión y promediar. Se conservan sus
constantes (`±33 m`, 700 ms de calentamiento, 6,3 s de tope, 2 lecturas).

⚠️ **Una lectura peor que ±80 m no se usa nunca** (`PRECISION_DESCARTE_M`), ni
cuando no hay otra. Es el tope que tenía el plugin (`accuracy <= 80`) y que el
port había perdido: al agotarse el tiempo se usaba **cualquier** lectura. En
bodega, el 06/10/2026, alguien parado en el depósito vio en pantalla una
sucursal a más de un kilómetro — la primera lectura había salido por red.

Qué pasa con cada lectura:

| Precisión | Qué se hace |
|---|---|
| hasta ±33 m | Buena. Con dos, se promedian y termina |
| de ±33 a ±80 m | Aproximada. Se usa si al agotarse el tiempo no hubo buenas |
| peor que ±80 m | Se descarta. Solo se anota para decirla en pantalla |

**Si solo llegaron descartadas, se espera una ventana más**, una sola: el
teléfono está informando, pero todavía mal. Es el segundo intento que hacía
`frc-mobile` cuando el plugin rechazaba. Sin ninguna usable después, no hay
posición, y el mensaje dice «poco precisa (±N m)» y nombra el ajuste de
«Ubicación precisa» — que es la causa que no se arregla esperando.

**«Revisá el permiso» queda solo para el permiso negado.** El tiempo agotado
y la posición no disponible que informa el navegador no cierran la búsqueda:
decide el reloj propio, que sabe si hubo lecturas descartadas.

El tope se eligió mirando `administrativo.marcacion` de bodega desde el
01/09/2026: en 272 filas con precisión, la peor es de ±46 m (kiosco: ±25 m).
⚠️ Ese dato solo tiene lo que se guardó: prueba que quien marcó consiguió una
lectura buena, no que las malas no ocurran. **Quien no baje nunca de ±80 m no
puede marcar desde la PWA**, y ese rechazo no queda registrado en ningún
lado; su salida es la marcación cargada por RRHH. Si aparece el caso, el
número a revisar es este.

> ⚠️ **Es la pérdida técnica más concreta de la migración.** Sin fusionado
> nativo la precisión empeora en interiores, que es justo donde se marca.

**Desde el 29/10/2026, más de 80 m no se marca.** (`DISTANCIA_MAXIMA_M`, en
`deteccion-sucursal.util.ts`.) Antes era un aviso a 110 m con «Marcar igual»;
se cambió a prohibición después de corregir la coordenada del depósito Aquario,
que era lo que dejaba a gente de adentro a 80–117 m.

- **La pantalla personal** ofrece solo «Volver a ubicar»; el rostro ya
  verificado no se pierde.
- **El kiosco** no manda la marcación y pide «Recalcular».
- **El central valida lo mismo** (`DistanciaMarcacion`, en
  `MarcacionGraphQL.saveMarcacion`): recalcula la distancia con la latitud y
  longitud recibidas contra `sucursal.localizacion`, sin creerle al
  `distanciaSucursalMetros` del cliente, y la guarda él. Compara la distancia
  redondeada, igual que la app.
- **Quién queda afuera de la regla:** el desktop, que no manda GPS ni
  `metodoRegistro`, y la edición de una marcación existente (con `id`), que es
  de RRHH. Una marcación con `metodoRegistro` —todas las de la PWA— sin
  ubicación se rechaza: si no, alcanzaba con no mandarla.
- **Los dos números van juntos**: si se cambia el de la app hay que cambiar el
  del central.

Con qué datos se eligió (producción, 15 al 29/10/2026, ya con Aquario
corregido): de ~770 marcaciones, 10 pasaron los 80 m, casi todas a 160–400 m,
hechas desde afuera.

**`DISTANCIA_MAXIMA_M` no es la precisión del GPS**: los ±33 m de
`PRECISION_MAXIMA_M` filtran qué lecturas son confiables, no qué tan lejos
quedó la persona.

Historia (02 al 05/10/2026, con la coordenada vieja de Aquario):

- 18 de las 46 hechas con iPhone quedaron a más de 33 m; ninguna de las 29 de
  Android pasó de 25 m.
- El mismo usuario caía entre días en la misma coordenada, al metro: adentro,
  el iPhone se ubica por las redes Wi-Fi que ve.
- La más lejana quedó a 100 m.

> ⚠️ **Si vuelve a pasar que alguien de adentro da más de 80 m**, lo primero
> es revisar la coordenada de esa sucursal (`empresarial.sucursal.localizacion`)
> contra donde caen sus marcaciones, no subir el límite.

`frc-mobile` no sirve de referencia para este número: tiene su propio radio de
33 m en la pantalla de ubicación y manda `distanciaSucursalMetros: 0` fijo.

## La sucursal sale del GPS, no de una lista

`deteccion-sucursal.util.ts` toma la posición y devuelve la **operable más
cercana** con coordenadas cargadas, y a cuántos metros quedó. Corre sola al
abrir la pantalla, y de nuevo con **Recalcular**. No hay selección manual.

⚠️ **Hubo un desplegable, y era el agujero.** Mientras la sucursal se elegía a
mano —la persistida, si no la de la sesión, si no la primera de la lista—, la
distancia no medía nada: alcanzaba con seleccionar la sucursal donde uno
*dice* estar y el aviso de «estás lejos» no aparecía nunca. Verificado en un
Android real contra alpha el 2026-08-15. Ver la issue #15.

**Sin posición no se marca**, y esto es deliberado: caer en silencio a la
sucursal de la sesión reabriría el mismo agujero por la puerta de atrás —
bastaría con negar el permiso de ubicación—. Los botones quedan
deshabilitados y la pantalla dice por qué.

⚠️ **«No pude preguntar» y «no hay contra qué comparar» son dos respuestas
distintas**, y se dicen distinto:

| Estado | Qué pasó | Qué hay que hacer |
|---|---|---|
| `sin-posicion` | No hubo posición: permiso negado, GPS apagado, tiempo agotado, o solo lecturas peores que ±80 m | Es del teléfono: lo que diga el mensaje, y **Recalcular** |
| `sin-coordenadas` | Hubo posición, pero ninguna sucursal operable tiene `localizacion` | Es del central: cargar las coordenadas |

Juntarlas en un «no se pudo» genérico manda a revisar el permiso del teléfono
cuando el que falta es un dato del central.

⚠️ **El filtro por `soloOperables()` vive dentro de la util, no en quien la
llama.** `SERVIDOR` y `COMPRAS` son virtuales y llevan las coordenadas del
central: dejarlas competir les daría todas las marcaciones de quien esté cerca
de la casa central. Que el filtro sea interno hace imposible olvidarlo.

⚠️ **`detectarSucursal` no aplica ningún radio.** Devuelve la más cercana
aunque queden kilómetros; la pantalla avisa con `estaLejos()` y deja marcar.
Recortar ahí convertiría un GPS malo —lo normal en un interior— en «no podés
marcar».

Lo que sí se recorta es **antes**, en `GeoService`: una lectura peor que
±80 m no llega hasta acá. No es lo mismo. Un radio rechaza a quien está donde
dice estar pero lejos; el tope de precisión rechaza una lectura que no dice
dónde está nadie.

### El GPS queda encendido mientras la pantalla está abierta

`GeoService.mantenerEncendido()` deja un `watchPosition` abierto desde que se
abre Marcación (o el kiosco) y guarda las lecturas de los últimos 20 s
(`VENTANA_RECIENTE_MS`). Se apaga al pasar a segundo plano —iOS puede dejar el
watch muerto sin avisar— y al salir de la pantalla, y se vuelve a prender al
volver.

Antes, la toma del momento de marcar abría el GPS **de cero justo después de
la verificación facial**: descartaba el calentamiento y tenía 6,3 s para
juntar dos lecturas buenas, así que muchas marcaciones terminaban en
«Ubicación aproximada». Ahora `posicionActual()`, con el GPS encendido:

- usa las lecturas que llegaron en los últimos 20 s —típicamente, mientras la
  persona mostraba la cara—; con dos buenas resuelve al instante;
- no repite el calentamiento: se cuenta desde que se encendió;
- pide además un `getCurrentPosition` en el momento, porque iOS puede no
  avisarle nada al watch mientras el teléfono está quieto;
- si con todo eso no alcanza, sigue rigiendo la tabla de arriba y el mismo
  tope.

Las reglas de precisión, el tope de 80 m y la evidencia que viaja no cambian.
Una lectura de hace más de 20 s no cuenta como «del momento de marcar».

## La posición se toma dos veces, y es a propósito

La de la **apertura** sirve para decir dónde estás y habilitar el botón. La
del **momento de marcar** es la que viaja en `latitud`, `longitud`,
`precisionGps` y `distanciaSucursalMetros`.

Entre una y otra pueden pasar minutos. Guardar la de la apertura sería
registrar como evidencia un lugar donde la persona ya no está.

Si entre las dos la más cercana **cambió**, nunca se marca contra la de la
apertura: afirmaría un lugar equivocado.

### Lo que sale mal al marcar se dice en un diálogo

La segunda toma ocurre **después** de la verificación facial. Mientras lo que
salía mal se avisaba con un cartel pasajero, la persona veía que «cargaba
normal», no se guardaba nada, y al reintentar tenía que mostrar la cara otra
vez. Ahora (`tomarPosicion()` en `marcacion.page.ts`):

| Qué pasó | Qué se ofrece |
|---|---|
| No hay posición | **Reintentar**: vuelve a tomarla sin repetir el rostro |
| Cambió la sucursal y la nueva queda cerca | **Marcar en** la nueva, con la posición del momento |
| Cambió y la nueva queda lejos (`estaLejos`) | **Volver a ubicar**. No se ofrece marcar ahí |
| Faltan las coordenadas de las sucursales | Nada: se avisa y se corta. Reintentar no lo arregla |

- **Hasta 3 tomas** por marcación (`TOMAS_MAXIMAS`). Sin tope, «Reintentar»
  en un lugar sin señal es un bucle.
- **Lejos de la nueva no se marca en ese toque**: «cambió» y «estás lejos»
  encadenados guardarían con dos toques seguidos una sucursal de la que hay
  motivos para dudar. Cancelando, la pantalla queda mostrando la nueva con su
  distancia; quien toca marcar de nuevo ya la vio, y ahí vale la regla de
  siempre —la distancia avisa, no bloquea—.
- **Al agotar las tomas el cierre es un cartel**, no un diálogo: no queda nada
  que ofrecer. Lo que pasó sigue escrito en «Dónde estás».
- **El rostro verificado vale 2 minutos** (`VIGENCIA_ROSTRO_MS`). Un diálogo
  puede quedar abierto lo que el usuario quiera, y la marcación se guarda
  como facial.
- ⚠️ **Esto no es elegir la sucursal.** La nueva sale del GPS del momento,
  igual que siempre: el diálogo deja aceptarla o no marcar, nunca otra.

El kiosco no tiene este paso: toma la posición una sola vez, al abrir.

## Una sola acción a la vez

El backend dice qué corresponde (`accionPendiente`) y la pantalla ofrece
**solo eso**. Mostrar entrada y salida juntas permite dos entradas seguidas.

`esSalidaAlmuerzo` viaja aparte del `tipo`: una salida de almuerzo es
`SALIDA` pero **no cierra la jornada**.

### El estado se vuelve a pedir: tras un error y al volver a la app

⚠️ **Un error al guardar no quiere decir que no se guardó.** El 28/10 una
entrada entró al central a las 08:04 y la respuesta no llegó: la pantalla
siguió ofreciendo *Marcar entrada* y el central rechazó la segunda («Ya
registró entrada…»). Por eso, tras un error de `enviar()`, la pantalla vuelve a
pedir el estado.

⚠️ **iOS deja la pantalla viva en segundo plano, a veces por días.** Al volver
(`visibilitychange` → `visible`) se vuelven a pedir el estado y la ubicación.
No con una marcación en curso (`detectar()` borra la posición que `marcar()`
va a leer), ni sobre una detección que ya está buscando, ni sobre una carga
normal que todavía no respondió.

Estas recargas son **silenciosas** (`cargar(true)`): sin aviso ni carga global,
y si fallan queda lo que había. Volver con la red todavía caída es lo normal en
iOS, y un aviso de la recarga taparía el del central (se ve uno solo a la vez).
Solo se aplica la respuesta del último pedido.

## La sucursal persistida se retiró

`MarcacionService` guardaba la última sucursal elegida en
`localStorage['frc.marcacion.sucursal']`. Se fue entera con la issue #15: la
sucursal ahora sale del GPS en cada marcación, y un valor guardado volvería a
ganarle a lo que dice la posición.

⚠️ **De paso apareció que nunca se limpiaba.** El comentario decía «se borra
al cerrar sesión», pero `limpiarSucursal()` no lo llamaba nadie: la clave
quedaba en el teléfono para siempre, así que el próximo usuario de ese aparato
heredaba la sucursal del anterior. Dejó de importar al no haber más clave.

## Lo que falta

| Qué | Espera a |
|---|---|
| Alta de rostros de **otra** persona (`ingreso-persona`) | cada uno registra el suyo desde Mi cuenta; dar de alta a un tercero es otra pantalla |
| Historial propio | ya está en «Mi trabajo» → Marcación |

---

# El rostro en la PWA

Se registra desde **Mi cuenta → Mi rostro** (`/cuenta/rostro`) y se usa al
marcar. Todo ocurre **en el dispositivo**: no se manda una foto a ningún lado
ni se le pregunta al servidor quién es la persona. Lo único que sale es el
embedding consolidado, y solo si pasó.

## En el teléfono 1:1; el 1:N vive en el kiosco

`frc-mobile` **busca** contra todas las galerías (`buscarYValidarUsuario`).
En el teléfono personal la pregunta es otra —*¿sos vos?*, no *¿quién sos?*—,
así que se compara contra la galería propia.

**El 1:N entra como segunda opinión, después del 1:1 y no en su lugar.**

⚠️ **El orden es lo que preserva la privacidad.** Primero corre el 1:1 contra
la galería propia; recién cuando pasó se le manda al central el embedding
consolidado para preguntarle quién es. Así, en un intento fallido **no sale
ningún rostro del dispositivo** — que era la propiedad que la #16 pedía no
perder. Hacer el 1:N primero, como se lee literalmente el alcance A de #17,
mandaría el rostro en cada intento.

**Qué agrega, entonces.** Justo el caso que el 1:1 no puede ver: un rostro que
se parece lo suficiente a *tu* galería pero que el central reconoce como de
otra persona. El 1:1 solo sabe decir «se parece a la galería con la que
comparé»; no sabe si se parece más a la de otro. Si el central identifica a
alguien distinto del de la sesión, **no se verifica**.

⚠️ **No se dice de quién era el rostro.** Nombrarlo revelaría quién más está
enrolado a cualquiera que apunte la cámara a una foto.

⚠️ **Si el central no contesta, no bloquea.** El 1:1 ya pasó; quedarse sin
poder marcar por un problema de red sería peor que perder una segunda opinión.

El 1:N que **sí marca por otra persona** vive solo en el kiosco, que es el
dispositivo compartido donde hace falta.

## El motor corre en wasm, no en WebGL *(issue #144)*

Human corre con el backend **wasm** (en la CPU, float32 exacto), igual que el
desktop y `frc-mobile`. WebGL queda solo de respaldo si wasm no arranca.

⚠️ **En WebGL, la GPU de algunos celulares calcula con precisión reducida y
`faceres` devuelve casi el mismo vector para cualquier cara.** Medido sobre las
galerías de producción el 2026-11-12: 26 personas enroladas desde la PWA en
Android quedaron con galerías que se parecen entre sí al 95 %, y con más de un
tercio de las dimensiones en cero (las sanas, como mucho un cuarto). En sus
marcaciones, el margen sobre el segundo candidato era 0,01–0,05 (lo sano es
0,18): entre ellas, una podía marcar por otra. Una foto mala —borrosa, oscura,
lejos— **no** produce esa firma; es una falla numérica de la red.

Los `.wasm` salen de `@tensorflow/tfjs-backend-wasm` y los copia
`scripts/face-models.mjs` a `public/face-models/tfjs-wasm/`, en el mismo grupo
lazy del service worker que los modelos. ⚠️ **Tienen que ser de la versión de
tfjs que Human trae adentro** (hoy 4.22.0): si no coinciden, el build falla.

`detector.rotation` está en `true`, como en el desktop: endereza la cara antes
de describirla.

El central además **rechaza un enrolamiento roto** venga de donde venga —una
PWA vieja en caché sigue en WebGL hasta actualizarse—: si el promedio de las
fotos tiene 35 % o más de dimensiones en cero, o se parece 0,90 o más al de otra
persona enrolada. Ver `EmbeddingGaleriaService.motivoEnrolamientoNoConfiable`.

## Poca luz y contraluz

Con poca luz o una ventana detrás, Human **sí encuentra la cara**, pero el
embedding sale degradado y la prueba de vida se cae: el kiosco rechazaba a
gente enrolada. Ahora `ReconocimientoFacialService.detectar` mide la luz **de
la caja de la cara** (o del centro del frame, si no vio ninguna) y, si está por
debajo de 80/255, aclara el frame hasta ~130 (ganancia con tope ×4) y vuelve a
detectar. Si el aclarado pierde la cara, se queda con el original. Con luz
normal no entra. Lógica y números en `core/dispositivo/luz-facial.ts`.

Medido el 2026-11-21 sobre una captura real del kiosco, oscurecida y con ruido:

| Frame | similitud propia | vida |
|---|---|---|
| 12 % de luz | 0,71 → 0,83 | 0,59 → 0,95 |
| 8 % de luz | 0,52 → 0,77 | 0,48 → 0,93 |
| contraluz | 0,79 → 0,79 | **0,16 → 1,00** |
| luz normal | 1,000 (no se toca) | — |

⚠️ **No se usa `filter.equalization` de Human**: estira el histograma de la
imagen entera, con una ventana quemada no hace nada y con mucho ruido perdió la
cara.

⚠️ **No se elige «el mejor» de los dos frames.** Cara oscura → aclarado, siempre.
Quedarse con el que dé más `real`/`live` le daría a una foto dos oportunidades
contra el anti-spoofing.

⚠️ **El tope ×4 está medido**: con ×8 el ruido amplificado perdía la cara en los
frames más oscuros.

## Los umbrales: los del desktop, calibrados con datos

`confirmarVerificacionFinal` exige **tres controles independientes**. Los
umbrales son los del desktop y salen de las galerías sanas de producción (58
personas, 650 capturas de marcación, en coseno):

| Umbral | Valor | Qué mide |
|---|---|---|
| `UMBRAL_SIMILITUD_FRAME_VERIFICACION` | `0.70` | Cada frame de la tanda, para contar como válido |
| `UMBRAL_SIMILITUD_VERIFICACION` | `0.75` | El embedding **promedio** de la tanda: la decisión final |
| `UMBRAL_SIMILITUD_FACIAL` | `0.70` | Lo que dice el central para el mejor candidato (1:N) |
| `MARGEN_MINIMO_IDENTIFICACION` | `0.05` | Lo que el mejor candidato le saca al segundo (kiosco) |

Un frame suelto de la persona correcta da mediana 0,84 y el promedio de la
tanda 0,89; dos personas distintas dan mediana 0,53. Con 0,75 sobre el promedio
un impostor pasa el 0,13 % de las veces y la persona correcta queda afuera el
1,4 %. El margen de 0,05 suma un 0,3 % de rechazos a la persona correcta.

⚠️ Si en la práctica cuesta pasar, el problema es el **enrolamiento** —pocas
poses, mala luz, o una galería hecha en WebGL—, no el umbral. Aflojarlo
convierte esto en un teatro.

⚠️ **Los frames salen de una sola foto, no de un rato frente a la cámara.**
Antes había un bucle a 12 fps que acumulaba aciertos consecutivos; ahora la
tanda entera dura ~320 ms y se acepta o se rechaza como un bloque. Insistir
tiene un costo visible —hay que tocar «Tomar otra foto»— y un límite.

## Cuenta regresiva, foto sola y reintento

El flujo es el de la PWA de gourmet, que ya estaba pedido: se abre el diálogo,
cuenta **3 segundos**, la foto **se toma sola**, y si no pasa se ofrece
**Tomar otra foto**. Ver la issue #16.

| Fase | Qué pasa |
|---|---|
| `preparando` | Se busca la galería y se enciende la cámara |
| `contando` | 3 · 2 · 1 sobre el video, en grande |
| `capturando` | La tanda de frames y la decisión |
| `fallo` | El motivo, con **Tomar otra foto** |
| `error` | Sin rostro enrolado, o la cámara no se pudo abrir |

⚠️ **La cuenta arranca con el evento `listo` de la cámara, no al abrir el
diálogo.** Si arrancara al abrir, correría mientras se bajan los 10 MB de
modelos y la foto saldría de una pantalla negra. Es lo mismo que hace gourmet
con su `onCaptureReady()`.

⚠️ **La cámara no se monta hasta saber que hay galería.** Pedir permiso de
cámara para después decir que no había con qué comparar gasta el permiso: una
vez denegado, el navegador no vuelve a preguntar.

⚠️ **Una foto sola no puede pasar `confirmarVerificacionFinal`**, que exige
`FRAMES_MINIMOS_VERIFICACION` = 3. Por eso «la foto» son **5 frames en ~320
ms**: para la persona es una foto, y la regla queda intacta. La alternativa
era relajar la regla, que es justo lo que la issue prohíbe.

**Los motivos de rechazo se distinguen** porque llevan a cosas distintas:

| Motivo | Qué hacer |
|---|---|
| No se detectó tu rostro | Acercarse, más luz |
| Tiene que ser tu rostro real, no una foto | No se arregla: es `antispoof`/`liveness` |
| No te reconocimos | Luz, de frente — o el enrolamiento es pobre |

**Tres intentos.** Al tercero el diálogo cierra como cancelado y la marcación
sigue por el camino de «sin verificación facial», que pregunta si se quiere
marcar igual y lo deja registrado. Insistir para siempre dejaría a alguien sin
poder marcar por una cámara mala, que es un problema distinto.

### La GPU se prepara antes de la cuenta, y la foto tiene tope

⚠️ **Con `warmup: 'none'` la GPU se preparaba en la primera foto.** En Human
3.3.6, `warmup()` con `'none'` vuelve sin hacer nada, así que la compilación de
shaders caía justo al terminar la cuenta y la pantalla se quedaba congelada en
el «1» (reportado en un iPhone 11, 2026-11-10). Ahora `ReconocimientoFacialService`
llama `warmup({ warmup: 'face' })` después de cargar, mientras se ve
«Preparando el reconocimiento…». Solo usa la imagen embebida de Human y no toca
el embedding.

⚠️ **El `detect` y el `warmup` de Human pueden no resolver nunca**: son
executors async sin `try`, así que si algo tira adentro —contexto WebGL
perdido— la promesa queda pendiente. Por eso los dos tienen tope:

| Qué | Tope | Si se pasa |
|---|---|---|
| Precalentamiento | 15 s | Se sigue sin él |
| Detección, precalentado | 5 s | `DeteccionFallidaError` |
| Detección, sin precalentar | 15 s | `DeteccionFallidaError` |

`capturarTanda` convierte ese error en una **tanda vacía**, no en una a medias:
con uno o dos frames el llamador diría «no es un rostro real» por un cuelgue.
Vacía dice «no se detectó» y cuenta el intento. Un `error` con el que Human
**resuelve** (video sin frame todavía) no es eso: sigue volviendo `null` y se
pierde ese frame solo — el kiosco arranca la cuenta sin esperar a la cámara.

El tope no rescata un bloqueo sincrónico del hilo (el timer no puede
dispararse mientras tanto): eso lo evita el precalentamiento. El tope cubre la
promesa colgada, que se ve como «Verificando…» sin fin.

## `captura-facial.component.ts`, la cámara sin criterio

Enciende la cámara, carga los modelos y saca tandas de frames. **No decide
nada**: no compara contra ninguna galería, no habla con el central y no guarda
nada. El `overlay` es el número grande de la cuenta.

Es el `face-capture` de `frc-gourmet` portado, incluido su `overlayText`.

⚠️ **Vive en `pages/marcacion/`, no en `shared/`.** Lo usan dos pantallas del
mismo módulo, y la regla de tres del repo pide tres pantallas de módulos
distintos.

## Cinco capturas libres, como `frc-gourmet`

El usuario saca cinco seguidas en los ángulos que quiera, con sugerencias
rotativas en vez de pasos con nombre: el ángulo lo elige la persona, y
etiquetarlos «izquierda/derecha» mentiría sobre lo que hace falta.

Se verificó que `construirGaleriaDesdeCapturas` acepta N capturas antes de
fijar el número en cinco.

## La ubicación sigue siendo un chequeo aparte

El diálogo facial **no valida dónde está la persona**. Eso sigue en
`MarcacionPage` con `GeoService`. Son dos preguntas distintas —quién sos y
dónde estás— y mezclarlas haría que aflojar una afloje la otra.

⚠️ **El orden es: dónde estás, después quién sos, y de nuevo dónde estás.** La
sucursal se detecta al abrir porque sin ella no hay nada que marcar; el rostro
se pide al tocar el botón, antes del GPS del momento, porque es el paso que
puede fallar por gusto del usuario —cancelar, no tener rostro cargado— y no
tiene sentido esperar al GPS para descubrirlo.

## Los modelos no se commitean

`@vladmandic/human` con `HUMAN-FACERES-1024` (1024 dimensiones). Los cinco
pares de archivos se copian desde `node_modules` en cada build
(`scripts/face-models.mjs`) y están en `.gitignore`.

⚠️ **No es solo por peso** —10 MB, que además hicieron fallar un push—: los
modelos tienen que corresponder a la versión de Human instalada. Un modelo
viejo contra una librería nueva produce embeddings que **no se alinean con la
galería** y no da ningún error: simplemente deja de reconocer a la gente.

Se sirven desde `/face-models` y `ngsw-config.json` los declara como asset
group **lazy**: quien nunca marca con rostro no los descarga.


---

# El kiosco de marcación

`/marcacion/kiosco` — `KioscoMarcacionPage`. Un dispositivo compartido en la
puerta: la persona toca **Marcar**, cuenta de 3 s, la foto se toma sola, el
central dice quién es y la marcación queda **a nombre de quien la cámara
reconoció**. Es el flujo del `fichaje-facial` de `frc-gourmet`.

`inicio` → `contando` → `capturando` → (`eligiendo`) → `exito` → vuelve solo a
`inicio` a los 5 s, que es lo que hace falta con una fila en la puerta.

## Lleva rol, y la marcación propia no

`permisos.ts` dice que Marcación **no** lleva rol porque es autoservicio: el
filtro es la persona en sesión. **El kiosco rompe esa premisa** —marca por
otros—, así que pide `kioscoMarcacion` = `[ADMIN, RRHH GESTIONAR]`.

`frc-mobile` protege la pantalla equivalente comparando
`nickname === 'ADMIN'` (`AdminIngresoPersonaGuard`), que además de frágil no
se puede delegar a nadie. De hecho ese guard **redirige** `/marcacion` a
`ingreso-persona` cuando el usuario es ADMIN: en el repo viejo, la tablet
logueada como ADMIN *era* el kiosco. Acá es una pantalla aparte con su ruta.

## El doble control, y por qué hace falta

`usuarioPorEmbedding` resuelve el 1:N contra la caché en memoria del central.
Devolvía **el mejor match y nada más**: `findBestMatch()` calculaba el máximo y
descartaba el resto.

⚠️ **Hasta `V216.5` un `0.71` contra un segundo candidato de `0.69` llegaba
indistinguible de un `0.71` contra un `0.45`**, y el primero es una moneda al
aire. Ahora `usuarioPorEmbedding` devuelve también `similitudSegundo` y
`margen`. `validarIdentificacion()` exige las tres:

| Control | Umbral | Por qué ese |
|---|---|---|
| Central | `0.70` (`UMBRAL_SIMILITUD_FACIAL`) | El `0.55` anterior estaba por debajo de la mediana entre dos personas distintas (`0.53`) |
| Local | `0.75` (`UMBRAL_SIMILITUD_VERIFICACION`) | Recalculado en el dispositivo contra la galería que vino |
| Margen | `0.05` (`MARGEN_MINIMO_IDENTIFICACION`) | Si el central lo informa; contra uno sin el campo no se exige |

`frc-mobile` acepta con `0.55` en las dos puntas, pero lo usa para **elegir** a
quién marcar en una pantalla donde después hay una verificación 1:1. Acá el
1:N es la única puerta: un rechazo de más cuesta un reintento, un falso
positivo deja una marcación a nombre de otra persona en el registro de
asistencia.

⚠️ **Sin galería en la respuesta no se marca.** No se cae al veredicto del
central: quedarse con un solo control es justamente lo que la función existe
para evitar.

## El riesgo asumido, y con qué se mide

Un falso positivo en el kiosco **marca por otra persona**, y eso queda en el
registro de asistencia como un hecho. En 1:1 el peor caso era que alguien no
pudiera marcar.

**Ahora queda registrado.** `administrativo.marcacion` guarda desde `V216.5`:

| Columna | Qué es |
|---|---|
| `metodo_registro` | `MANUAL` · `FACIAL_1A1` · `FACIAL_1AN_KIOSCO` |
| `similitud_facial` | La que informó **el central**, 0..1 |
| `margen_segundo_candidato` | Cuánto le sacó al segundo |

⚠️ **`similitud_facial` es siempre la del central, nunca la calculada en el
dispositivo.** Son medidas distintas —una contra la caché del central, otra
contra la galería propia— y mezclarlas en la misma columna la vuelve
inservible: nadie sabría después cuál está mirando. Si el central no contestó,
queda vacía.

⚠️ **El margen decide desde el issue #144.** Hasta entonces solo se
registraba, a la espera de datos; con las marcaciones reales de producción se
fijó en `0.05` en `validarIdentificacion()`.

⚠️ **Son tres mitades, no dos.** Hay una migración por repositorio y el orden
importa:

| Repo | Migración | Cuándo |
|---|---|---|
| `franco-system-backend-filial` | `V91.5` | **Primero**, en todas las filiales |
| `franco-system-backend-servidor` | `V216.5` | Después |
| `frc-mobile-pwa` | — | Con el central, o después |

Contra un central sin `V216.5` los campos nuevos hacen fallar la mutation
entera y **la marcación deja de funcionar**, no solo los campos nuevos.

Y la de la filial va **antes** que el deploy del central, no después. La
replicación lógica **no propaga DDL**, y `administrativo.marcacion` viaja en
las dos direcciones: las publicaciones `central_filialN_pub` no llevan lista
de columnas, así que el publisher manda todas. Si el central gana una columna
que una filial no tiene, en cuanto alguien marque el apply worker de esa
filial muere con `is missing replicated column`, entra en crash-loop y **la
bajada central→filial queda cortada** con el WAL creciendo.

No es hipotético: es el mismo modo de falla del incidente del 2026-08-20 con
el enum `tipo_dispositivo` (`V90.7` de la filial), cambiando el enum por una
columna. Sin `out-of-order`, además, una filial que ya pasó ese
`installed_rank` **saltea la migración en silencio**: hay que confirmar
`flyway_schema_history` filial por filial.

## Dos cosas que se apartan de gourmet, a propósito

**No se ofrece ENTRADA/SALIDA al principio.** Gourmet arranca preguntando; acá
lo decide el central con `estadoMarcacionUsuario(usuarioId)` **de la persona
identificada**. Ofrecer las dos permite dos entradas seguidas, que es
justamente lo que el estado del backend existe para impedir. La única
pregunta que queda es la ambigua a propósito —salida de almuerzo o cierre del
día—, cuando el central habilita las dos.

**No hay cola offline.** Gourmet encola en `localStorage` y reintenta al
reconectar. Este repo no tiene ese patrón en ningún módulo y agregarlo acá es
un subsistema entero —conflictos, reintentos, orden—; queda fuera y dicho.

## Cada marcación refresca la posición, sin demorar la fila

Hasta 2026-12 el kiosco usaba la posición con la que detectó la sucursal al
abrir: volver a tomar el GPS de cero por persona agregaba hasta 6 s a cada una
de una fila. Con el GPS encendido (ver «El GPS queda encendido mientras la
pantalla está abierta») esa toma sale de las lecturas recientes, así que
`empezar()` llama a `DeteccionSucursalService.actualizar()` **sin esperarla**:
la cuenta de 3 s y la foto duran más que la toma.

`actualizar()` **no borra la detección mientras busca** —la pantalla nunca
pasa a «buscando» con alguien marcando— y, si la toma nueva no sirve, queda la
anterior, que es lo que se usaba siempre. Si la nueva da la tablet a más de
80 m, la marcación se rechaza como antes.
