# producto

**Ubicación:** `src/app/pages/producto/`
**Tamaño:** 16 archivos TS, ~4.105 LOC (incluye la edición, `pages/producto/editar/`)
**Ruta base:** `/producto`

## Qué resuelve

Consulta y edición de productos, y **el modo consulta de precios** — una pantalla pensada para funcionar como terminal fija en el salón, donde el cliente escanea un producto y ve su precio.

## Rutas

| Ruta | Componente | Nota |
|---|---|---|
| `''` | `ProductoDashboardComponent` | Hub |
| `buscar/:mostrarPrecio` | `SearchProductoDialogComponent` | Búsqueda; el parámetro controla si muestra precio |
| `edit/:id` | `EditProductoComponent` | Edición |
| `consultar-precio` | `ConsultarPrecioDashboardComponent` | Consulta de precio |
| `mostrar-precio` | `MostrarPrecioComponent` | **Modo kiosco** |
| `precio-config` | `PrecioConfigComponent` | **Configuración del kiosco** |
| `productos-vencidos` | `ProductosVencidosComponent` | Reporte |

> ⚠️ **Gotcha — `mostrar-precio` y `precio-config` ocultan el footer.** `AppComponent` los excluye explícitamente (`app.component.ts:392-394`) porque son pantallas de kiosco. Si agregás otra pantalla de este tipo, sumala a esa condición.

## Búsqueda de productos — `ProductoBusquedaService`

**El servicio más importante del módulo.** Centraliza toda la lógica de resolver un texto o escaneo a un producto, apoyándose en `barcodeUtils` (ver [`../infraestructura/generic-utils.md`](../infraestructura/generic-utils.md)).

| Método | Qué hace |
|---|---|
| `buscarPorCodigoOTexto(texto, offset?)` | Búsqueda general: prueba códigos y, si no, busca por descripción |
| `buscarProductoPorEscaneo(textoEscaneado)` | Resuelve un escaneo a un producto |
| `buscarProductoPesable(codigoCompleto)` | **Producto pesable: devuelve producto + peso** |
| `esBusquedaPesable(texto)` | Detecta código de balanza |

> **Regla clave — un escaneo produce varios códigos candidatos, no uno.** `codigosParaBuscar()` devuelve una lista ordenada por prioridad y el servicio los prueba en orden hasta encontrar producto. Un GS1 trae el GTIN embebido, un EAN-14 con cero inicial equivale a su EAN-13. **No busques con el texto crudo del scanner.**

> **Regla clave — los pesables devuelven producto Y cantidad.** `buscarProductoPesable` retorna `ResultadoBusquedaPesable` con el producto y el peso en kilos extraído del código (prefijo `20`, gramos en las posiciones 7-12 divididos por 1000). Si lo tratás como un código normal, perdés la cantidad y el operador la tiene que cargar a mano.

## `producto-presentacion.util.ts`

- `resolverPresentacionPorCodigo(...)` — qué presentación corresponde al código escaneado.
- `productoTienePresentaciones(...)` — si el producto tiene presentaciones cargadas.

> **Regla clave — el código escaneado identifica la presentación, no solo el producto.** Un mismo producto tiene códigos distintos para unidad y para caja. Resolver la presentación es lo que determina el precio y la cantidad correctos. Ver [`../infraestructura/domains-modelos.md`](../infraestructura/domains-modelos.md).

## Modo kiosco — consulta de precios

`MostrarPrecioComponent` está pensado para una tablet o celular fijo en el salón con un lector conectado:

- Mantiene el **foco permanente en el input** (varios `setTimeout(() => this.inputEl.setFocus(), …)`), para que el lector siempre escriba ahí.
- Sin footer ni navegación.
- Auto-scroll al resultado.

> ⚠️ **Gotcha — el foco se re-fuerza con `setTimeout` en cuatro lugares.** Es frágil pero necesario: sin eso, cualquier interacción táctil roba el foco y el lector deja de funcionar. Si tocás este componente, verificá el foco en device real, no en navegador.

**En la PWA (`kiosco.page.ts`) cada presentación muestra su foto.** Hay una tira de miniaturas al costado, la elegida se ve en grande y su precio va debajo; arranca en la presentación escaneada. Seis cosas que no se ven en el código a primera vista:

- **Las fotos se piden aparte**, con `presentacionesPorProductoId { id imagenPrincipal imagenPrincipalMediana }`, después de mostrar el precio. No van en `productoPorCodigo` porque esa query la usan también recepción y transferencias, y cada foto es un data URI de varios KB.
- **`Presentacion.imagenPrincipal` nunca es `null`.** Sin foto, el central devuelve un PNG genérico; las fotos reales vienen como `data:image/jpg`. `imagenDePresentacion()` descarta el PNG.
- **Guaraníes, reales y dólares a la vez, y ninguno se calcula en el cliente.** `convertirPreciosMobile` y, para un precio en otra moneda, `convertirPreciosDesdeMobile` devuelven los importes convertidos y redondeados con `Moneda.decimales`. `lineasDePrecio()` decide el orden: el guaraní va en grande aunque el precio esté en dólares (farmacia), y la moneda propia sale tal cual está cargada. Un precio que no está en guaraníes espera su conversión hasta 4 s; si no llega, sale solo en su moneda. Una moneda inactiva o sin cotización no aparece.
- **Una conversión que falla no se reintenta como guaraníes.** Se hacía, para un central viejo, y un corte de red convertía US$ 27,26 como ₲ 27.
- **La moneda de un precio se confirma al escanear** (#178). La lista de la sesión (`PrecioMonedaService`) se refresca cada 15 minutos y al volver al primer plano, pero un precio que no está en ella puede ser uno recién creado en dólares: el kiosco lee la moneda de ese producto (`monedasDeProducto()`) antes de mostrarlo. Sin respuesta, «No se pudo confirmar el precio», sin importe. Contra un central sin precios en moneda no pregunta.
- **Dos tamaños, cada uno para lo suyo.** La tira usa `imagenPrincipal`, la miniatura de 250 px; la foto grande usa `imagenPrincipalMediana`, de hasta 800 px, para que no se vea blanda en una tablet. La mediana sí llega `null` sin foto. Si el central todavía no generó la mediana de una foto manda el original: se ve bien, pero pesa. Contra un central sin el campo, la consulta de fotos falla en silencio y el kiosco queda sin fotos.

### `PrecioConfigComponent` — configuración del kiosco

Permite apuntar el kiosco a un servidor concreto. Escribe `serverIp`, `serverPort` y **borra la sesión** (`usuarioId`, `token`), igual que `ChangeServerIpDialogComponent`.

> ⚠️ **Gotcha — hay IPs hardcodeadas también acá.** `precio-config.component.ts:35-36` fija `159.203.86.103:8081`. Es la **segunda** copia de esos valores (la otra está en `change-server-ip-dialog`). Si cambia la infraestructura, hay que actualizar los dos lugares. Anotado en [`../TODO_TECNICO.md`](../TODO_TECNICO.md).

> ⚠️ **Gotcha — repite el problema del string `"null"`.** Usa `localStorage.setItem('token', null)`, que persiste la cadena `"null"`. Ver ítem 4 del TODO.

## Otros componentes

| Componente | Rol |
|---|---|
| `ProductoDashboardComponent` | Hub del módulo |
| `SearchProductoDialogComponent` | Buscador reutilizable (también lo usa `operaciones/devolucion`) |
| `EditProductoComponent` | Edición y alta; el escritorio usa el rol `EDITAR PRODUCTOS` (`list-producto.component.ts:494`), no `NUEVO-PRODUCTO` |
| `AjustarStockDialogComponent` | Ajuste manual de existencias |
| `ProductoVerificacionDialogComponent` | Verificación de producto |
| `ConsultarPrecioDashboardComponent` | Consulta con más contexto que el kiosco |
| `ProductosVencidosComponent` | Reporte de vencidos |

> ⚠️ **`SearchProductoDialogComponent` es consumido desde fuera del módulo.** `operaciones/devolucion` lo usa para agregar productos. Cambiar su API de entrada/salida rompe ese flujo.

## Operaciones GraphQL

| Archivo | Uso |
|---|---|
| `productoPorId.ts` | Detalle |
| `productoPorCodigo.ts` | **Resolución de código escaneado** |
| `productoSearchForPdv.ts` | Búsqueda para punto de venta |
| `allProductos.ts` | Listado |
| `stockBySucursalAndProductoId.ts` | Stock por sucursal |
| `productosVencidos.ts` | Reporte |
| `saveProducto.ts` | Alta/edición |
| `saveImagenProducto.ts` | Imagen |

Doce operaciones nuevas de la edición en la PWA, todas en `src/app/graphql/productos/`:

| Archivo | Uso |
|---|---|
| `saveProducto.ts` | Guardar datos generales, familia/subfamilia — **reemplazo completo**, ver «La edición» |
| `savePresentacion.ts` · `deletePresentacion.ts` | Alta/edición y baja de una presentación |
| `saveCodigo.ts` · `deleteCodigo.ts` | Alta/edición y baja de un código — cuelga de la presentación |
| `savePrecioPorSucursal.ts` · `deletePrecioPorSucursal.ts` | Alta/edición y baja de un precio — cuelga de la presentación |
| `generarCodigoInterno.ts` | Próximo EAN-13 interno (prefijo `2199`), sin persistir |
| `familiaSearch.ts` · `subfamiliaSearch.ts` | Catálogos del selector de categoría |
| `tiposPresentacion.ts` | Catálogo del selector de presentación |
| `tipoPrecios.ts` | Catálogo del selector de precio |

> `saveProducto.ts` **no estaba portado** antes de esta entrega, aunque una
> versión anterior de este documento lo daba por hecho.

## Permisos

`EDITAR PRODUCTOS` habilita la edición; `EDITAR PRECIOS`, la sección de precios. `NUEVO-PRODUCTO`, que este documento nombraba, **no existe en `personas.role`**.

## Al trabajar en este módulo

1. Toda búsqueda por código pasa por `ProductoBusquedaService`. No llames `productoPorCodigo` con texto crudo.
2. Los pesables traen cantidad además de producto.
3. El código resuelve **presentación**, no solo producto.
4. `SearchProductoDialogComponent` tiene consumidores externos.
5. En las pantallas de kiosco, verificá el foco en device real.

---

# Qué cambió en la PWA

> **Estado:** implementados la **búsqueda**, la **ficha** (`/producto/:id`),
> el **modo kiosco** (`/kiosco`), el **reporte de vencidos**
> (`/producto/vencidos`) y la **edición** (`/producto/:id/editar`), detrás del
> rol `EDITAR PRODUCTOS`, y el **alta** (`/producto/nuevo`), con el mismo rol —
> no `NUEVO-PRODUCTO`, que no existe en `personas.role`.

## Pantallas

| Ruta | Componente | Estado |
|---|---|---|
| `/buscar` | `BuscarPage` | ✅ búsqueda por texto, por código y de balanza |

**Dejó de ser un diálogo.** En `frc-mobile`, `SearchProductoDialogComponent`
se abría desde adentro de otros flujos. Acá es la pestaña **Buscar** de la
barra inferior: buscar un producto se hace todo el día, no es un paso dentro
de otra cosa.

## Las tres reglas se conservan enteras

`ProductoBusquedaService` se portó con su lógica intacta, porque es la parte
más cargada de negocio de toda la búsqueda:

1. **Un escaneo produce varios códigos candidatos**, que se prueban en orden
   con `concatMap` —no `mergeMap`—: el orden *es* la prioridad, y lanzarlos en
   paralelo devolvería el que conteste primero, no el más específico.
2. **Los pesables traen la cantidad.** El escaneo de un código de balanza no
   entra por la búsqueda común: iría a `productoSearch` y el peso se perdería.
3. **El código resuelve la presentación.** Está en `presentacion.util.ts` con
   sus tests: escanear la caja y cobrar la unidad es el bug que evita.

El escaneo usa el [escáner compartido](../arquitectura/escaner.md) con
`FORMATOS_PRODUCTO` — los ocho del retail paraguayo, balanza incluida.

## Detalles que salieron de probar contra el central real

> ⚠️ **El tamaño de tanda no lo elige el cliente: son 10, escritos a mano en
> el backend.** `ProductoRepository.java:53` tiene `limit 10` en la consulta
> nativa de `productoSearch`. La constante `LOTE` de la pantalla existe solo
> para detectar «hay más» comparando la cantidad recibida; con otro valor, el
> botón «Cargar más» no aparece nunca. Si el backend cambia el límite, hay que
> cambiarla.

> ⚠️ **El peso no se formatea con el pipe `number` de Angular.** La app no
> registra `LOCALE_ID`, así que el pipe usa `en-US` y 1,5 kg sale como
> `1.500 kg` — que acá se lee «mil quinientos». Va por `formatearCantidad()`
> de `moneda.util.ts`, que usa `es-PY`. El bug se coló en la primera versión y
> lo encontró un test.

## La lista de productos

La card es `frc-producto-card` y el buscador entero, `frc-buscador-producto`
— los dos en `shared/producto/`, genéricos por la regla de tres.

| Decisión | Por qué |
|---|---|
| **La cantidad lidera la presentación**: `Cantidad: 12 (Caja)` | Es lo que decide el precio y lo que se compara entre filas. El nombre es contexto. `frc-mobile` mostraba solo `Presentación: {{cantidad}}`, sin nombre |
| **Sin sucursal no se muestra stock** | La existencia siempre es de un local. Sin sucursal no hay nada que mostrar, y **el servidor no es un local** (`sucursal_id = 0`) |
| **El menú `⋮` se arma por contexto** | «Ver stock por sucursal» siempre; el resto lo declara quien abrió el buscador |
| **En modo `devuelve: 'producto'` la card no se expande** | Los filtros de control de inventario y productos vencidos solo querían el producto, pero obligaban a expandir y tocar una presentación que después descartaban |
| **El stock por sucursal se pide en una sola consulta** | `stockPorSucursales` agrupa en la base. La alternativa —una llamada por sucursal— son 18 requests y el navegador da 6 conexiones por origen: ocupan todo el pool mientras duran. Medido: **32 ms contra 83 ms** |
| **Un producto abierto a la vez** (Franco, 2026-09-22) | La card no decide si está abierta: emite `(alternada)` y el buscador guarda `abiertoId`, como la lista del conteo. ⚠️ **Una búsqueda nueva y el pesable lo limpian**: recrean las cards, y con la marca vieja una nacía abierta sin que nadie pidiera su detalle —«Cargando…» para siempre—. «Cargar más» no la toca: agrega filas y la abierta sigue abierta |
| **«No hay» no es «no pude»** | El «cargando» y el fallo del detalle van **por producto**; un fallo muestra «No se pudieron cargar las presentaciones» con Reintentar, no «no tiene presentaciones» |
| **La búsqueda anterior se cancela en vuelo** | `frc-mobile` solo limpiaba el timer del debounce: si dos búsquedas salían, ganaba la que contestara última, no la que se pidió última |

> ⚠️ **`stockPorSucursales` es nueva en el central.** Se agregó en esta ola
> porque no existía: `productoPorSucursalStock` es por sucursal, y tanto el
> desktop como `frc-mobile` la llamaban en bucle. En `gestion-compras` del
> desktop eso llegó a requerir espaciar los pedidos con `setTimeout` «para no
> saturar el servidor» — ver
> [issue #208 del desktop](https://github.com/GabFrank/frc-sistemas-integrados-angular/issues/208).
> Una sucursal sin movimientos **no vuelve** en el resultado: se muestra en cero.

## Lo que falta, y cuándo se hace

El buscador está **terminado para consultar**. Lo que queda no está olvidado:
se implementa **cuando aparezca el consumidor que lo necesita**. Adelantarlo
sería adivinar la forma sin el caso de uso, que es lo que llevó al componente
original a 442 líneas y a que transferencias lo copiara.

El inventario completo, función por función, está en
[`../analisis/buscador-producto-inventario.md`](../analisis/buscador-producto-inventario.md) §6 y §7.

| Qué | Cuándo |
|---|---|
| **Abrirlo como diálogo selector** — `(seleccion)` ya emite, falta el envoltorio | Con **devolución**, el primer consumidor real |
| **Foco automático en el campo** | Con el modo diálogo. En una pestaña, robar el foco levanta el teclado sin que nadie lo pida |
| ~~**Ver imagen del producto**~~ | ✅ La card muestra `imagenPrincipalMiniatura` —un `data:` base64 que arma el central, no una URL— y cae al ícono cuando el producto no tiene foto. Es la miniatura de 250×250 (~9 KB); `Producto.imagenPrincipal` es el original de cientos de KB y no se pide desde ninguna lista (issue #263 del central). **Necesita el central con ese campo desplegado** |
| **FAB «subir»** | Si las listas se vuelven largas. Con 10 por tanda no hace falta |
| **Stock de origen y destino** en la card | Con **transferencias** |
| **Modo inventario** — cantidad, vencimiento, estado | Con **inventario**, en su propia pantalla: es un formulario, no un selector |
| ~~**Detalle de producto**~~ | ✅ `/producto/:id`. Todos los códigos y todos los tipos de precio |
| ~~**Modo kiosco**~~ | ✅ `/kiosco`, fuera del shell |
| ~~**Edición**~~ | ✅ `/producto/:id/editar`, rol `EDITAR PRODUCTOS` (+ `EDITAR PRECIOS` para la sección de precios). Ver «La edición» |
| ~~**Alta**~~ | ✅ `/producto/nuevo`, rol `EDITAR PRODUCTOS`. Ver «El alta» |


---

# La ficha, el kiosco y los vencidos

## Ficha — `/producto/:id`

Lo que la card del buscador no puede mostrar: **todos** los códigos de cada
presentación —los inactivos tachados, porque siguen pegados a cajas viejas— y
**todos** los tipos de precio, no solo el principal. Es la pantalla a la que
se va a resolver una discusión sobre cuál precio corresponde.

Se llega desde el menú `⋮` del buscador. Es una acción **propia del
buscador**, como «ver stock», y no una que declare el llamador.

> ⚠️ **Una acción declarada por el llamador no se puede distinguir de otra.**
> Todas emiten `seleccion` con el producto y nada más. Con una sola alcanzaba;
> con dos, ya no. Por eso las genéricas viven adentro del buscador.

> ⚠️ **La existencia por sucursal necesita `stockPorSucursales`**, que es una
> consulta nueva del central. Contra una instancia vieja la sección dice «No
> se pudo consultar». Lo que **no** puede hacer es listar las sucursales en
> cero: eso afirmaría que no hay mercadería.

> ⚠️ **Cada precio sale en su moneda** (#148). La consulta de la ficha no trae
> la moneda: se lee aparte con `MonedaDePreciosDeProducto` (activos e
> inactivos) y, mientras no llega, de la lista de la sesión. Decide
> `monedaGuardadaDePrecio()` (`domains/moneda/precio-moneda.ts`), la misma regla
> que Precios. Si la moneda no se sabe —la lista de la sesión todavía no llegó
> o no respondió, o un inactivo sin la lectura por producto— el importe sale
> **sin símbolo** con «Moneda sin confirmar»: nunca ₲ por descarte. Contra un
> central sin `PrecioPorSucursal.moneda` todo sale en ₲, como siempre.

> ⚠️ **La card del buscador y el pesable, igual** (#152), pero solo con la
> lista de la sesión: `monedaDePrecioEscogido()` (`presentacion.util.ts`), sin
> consulta por producto. El id del precio sale de `precioConIdEscogido()`:
> `precioPrincipal` trae **el id de la presentación** (#142) y nunca se busca
> la moneda con él; por eso `codigoPorCodigoQuery` (el pesable) pide también
> `precios`. El total del pesable no se redondea a entero: en USD lleva centavos.

## Kiosco — `/kiosco`

Tablet o teléfono fijo en la góndola con un lector HID conectado. El cliente
pasa el producto y ve el precio; nadie toca la pantalla.

**Vive fuera del shell**, así que no tiene barra inferior ni botón flotante.
`frc-mobile` lograba lo mismo listando la ruta en una condición que escondía
el footer, que había que acordarse de actualizar cada vez que se agregaba una
pantalla de kiosco.

Tres cosas definen el modo, y las tres se prueban en el bloque 26:

1. **El foco vuelve al campo pase lo que pase** — un lector HID escribe donde
   esté el foco, así que un toque perdido lo deja mudo hasta que alguien se dé
   cuenta. Excepción: los clicks dentro de un overlay de Material, o el
   diálogo del escáner se quedaría sin su propio campo.
2. **La presentación del código escaneado se resalta** — un producto con
   unidad y caja tiene dos precios y los dos son correctos.
3. **El precio se borra solo a los 20 segundos** — si no, el próximo cliente
   lee un precio que no es el suyo.

> **El selector de moneda no existe, y es una decisión.** La pantalla muestra
> las tres monedas a la vez: el cliente no toca nada. Las conversiones las hace
> el central, no el cliente como en `frc-mobile`.

## Productos vencidos — `/producto/vencidos`

Qué hay que sacar de la góndola. Cada fila dice de dónde salió la fecha —nota
de compra, transferencia o inventario— y, cuando el conteo contradice a esa
fuente, lo muestra: es la razón por la que alguien discute una fila.

Del reporte de escritorio quedaron fuera los filtros por sector, zona y
usuario. Son de la pantalla grande, donde se audita; acá el caso es caminar el
pasillo con el teléfono.

> ⚠️ **Abre en «Ya vencidos» porque el central ordena al revés para este
> caso.** `ProductosVencidosService.java:62` pagina con `ORDER BY vencimiento
> DESC` y el schema **no acepta parámetro de orden**, así que sin acotar la
> ventana encabezan lotes que vencen en 2030. Acotarla es una mitigación del
> cliente; el arreglo va en el central y, como lo usa el desktop, con sufijo
> `Mobile` (regla 5).

> El tono de cada fila sale de la **clasificación** que ya calcula el central
> (`vencido` / `por-vencer` / `vigente`), no de su `vencimientoColor`, que es
> un hex crudo. Así el umbral de «por vencer» —hoy siete días— queda del lado
> del backend.

---

# La edición

**Ruta:** `/producto/:id/editar` — un hub con una fila por sección
(datos generales, familia/subfamilia, presentaciones, códigos y precios),
cada una con su propia pantalla que guarda al confirmar. Se llega desde el
menú `⋮` de la ficha, detrás del rol `EDITAR PRODUCTOS`, con guard de ruta
además de ocultar el botón — ocultarlo no es control de acceso.

**No hay port posible.** `edit-producto` de `frc-mobile` es un scaffold vacío
del CLI. La referencia es el formulario del escritorio,
`frc-sistemas-integrados-angular/src/app/modules/productos/producto/edit-producto/`.

Cuatro cosas cuestan caro no saberlas:

1. **`saveProducto` reemplaza el registro entero, no lo parchea**
   (`ProductoService.java:297-325` del central: mapea el input a un `Producto`
   nuevo y lo guarda). Por eso la pantalla **siempre** manda un `ProductoInput`
   completo, hidratado con `productoPorIdQuery` y con solo los campos tocados
   cambiados encima —`construirProductoInput()` en
   `producto-editar.reglas.ts`—, aunque el formulario visible edite un
   subconjunto. Corregir solo la descripción de un producto con vencimiento y
   lote activos **no** puede apagar esas dos banderas, y la mutation
   respondería OK si lo hiciera: es la regresión silenciosa que este módulo
   existe para evitar, y el caso 1 del bloque de testeo manual la ejercita.
   `saveCodigo` tiene el mismo patrón de reemplazo
   (`CodigoService.java:93-115`).

2. **Códigos y precios cuelgan de la presentación, no del producto.**
   `CodigoInput` lleva `presentacionId` y `PrecioPorSucursalInput` lleva
   `presentacionId + tipoPrecioId + sucursalId`. Por eso se editan desde
   `presentacion-editar.page.ts`, no desde el hub — el hub solo **cuenta**
   cuántos hay en total, sumando todas las presentaciones.

3. **Solo se editan los precios generales, los de la sucursal del central**
   (#135). El central guarda todo precio en **su** sucursal: pisa el
   `sucursalId` del input con su property `sucursalId`
   (`PrecioPorSucursalGraphQL.savePrecioPorSucursal`), que vale 0 = SERVIDOR.
   Esos precios son los de toda la red: el PDV de cada sucursal los lee por
   presentación, sin filtrar sucursal. La pantalla le pregunta al central cuál
   es su sucursal con `sucursalActual` (lee la misma property), sin un `0`
   fijo; mientras no responde o si falla, **nada es editable** y «Agregar»
   está bloqueado.
   - Un precio de **una sucursal concreta** se muestra de solo lectura, aunque
     sea la de la sesión: guardarlo desde acá lo mudaría a la sucursal del
     central, es decir a todas.
   - Al **editar** se manda el `sucursalId` del propio precio; al **agregar**,
     el de la sesión, como el escritorio. Hoy da lo mismo porque el central lo
     pisa; si un día lo respeta, editar no muda el precio.
   - **La moneda de cada precio** (#137) sale de una lectura aparte de
     `producto(id) { presentaciones { precios { id moneda } } }`, sin caché,
     solo si el central maneja precios en moneda: `preciosEnOtraMoneda` trae
     solo los **activos**, y un inactivo en dólares quedaba como de la moneda
     de la empresa. Si esa lectura no respondió o no trae el precio, un
     **inactivo** no tiene moneda conocida: se muestra «Moneda sin confirmar»
     y no se edita su importe (activar, desactivar, marcar principal y
     eliminar sí, sin mandar `monedaId`, y el central conserva la guardada).
     Nunca se manda la moneda de la empresa por descarte: la borraría.
   - **Si la lista de la sesión no tuvo respuesta** (#139 y #209: red, timeout
     de 8 s, 5xx, 401 o una excepción del central; `MonedasSesion.preciosMonedaSinRespuesta`), no se confía en ella:
     la moneda sale solo de la consulta por producto; si tampoco responde,
     ningún importe se edita. «Agregar» queda bloqueado mientras tanto (un
     precio nuevo sin `monedaId` cae en la moneda del módulo PRECIOS). Un
     central viejo sigue todo en la moneda de la empresa, y lo es **solo** si
     rechazó la consulta por esquema (`esCampoDesconocido`, `FieldUndefined`).
     El kiosco reintenta la lista, después pregunta por el producto escaneado
     y, si tampoco responde, no muestra el importe.
   - Al marcar un precio como principal, la pantalla degrada primero —en
     orden, nunca en paralelo— a los demás principales **entre los
     editables** en esa presentación (`preciosADegradar()`/`codigosADegradar()`
     en `producto-editar.reglas.ts`); nunca toca precios de una sucursal
     concreta.

   El escritorio tiene acá un defecto destructivo que esta app **decide no
   replicar**: al degradar el principal de OTRA sucursal, reescribe el
   `sucursalId` de esa fila a la sucursal actual —mueve el registro— y la otra
   sucursal se queda sin precio principal. Queda anotado para que nadie
   «corrija» el comportamiento más acotado de esta app pensando que es un bug.

4. **El rol es `EDITAR PRODUCTOS`** (32 usuarios de 492), no `NUEVO-PRODUCTO`
   —que no existe en `personas.role`, ver «Permisos» arriba—. La sección de
   precios pide además `EDITAR PRECIOS` (26 usuarios): quien tiene el primero
   y no el segundo ve la fila «Precios» del hub deshabilitada con el motivo
   escrito, y escribir la URL a mano tampoco entra.

**Otras reglas replicadas del escritorio**, con test:

- `isEnvase` apaga en cascada balanza, garantía, ingrediente, promoción,
  vencimiento y lote —seis, no siete: el escritorio también apaga
  `esAlcoholico`, que no existe ni en `ProductoInput` ni en la entidad del
  central, así que acá no hay nada que apagar—. No apaga `combo`.
- La descripción **no puede ir vacía**: `ProductoService.java:312` hace
  `.toUpperCase()` sin guard y tira `NullPointerException` en el central. La
  pantalla valida antes de llamar.
- La descripción **vuelve en mayúsculas** porque la pone el central, no el
  cliente; la pantalla muestra el valor que volvió, no el que se tipeó.

**Qué NO entra en esta entrega:** el alta de producto y vencimiento/lote como
sección editable —se hidratan y se reenvían para no perderse, pero no hay
pantalla para cambiarlos—.

**Dos campos que el central pierde en cada `saveProducto`, y no es nuevo de
esta entrega:** `observacion` y `creadoEn`. Ver el hallazgo #66 de
[`../TODO_TECNICO.md`](../TODO_TECNICO.md) — afecta también al escritorio, y
el arreglo va en el central.

**El central no necesitó ningún cambio.** Todas las mutations y queries ya
existían en el schema (`productos.graphqls`, `presentacion.graphqls`,
`codigo.graphqls`, `precio-por-sucursal.graphqls`). Es la primera entrega de
este repo que no depende de promover el central.

---

## La foto de cada presentación

La foto cuelga de la **presentación**: se guarda como `{presentacionId}.jpg`
con `saveImagenPresentacion`. Se carga desde `presentacion-editar.page.ts`
(cámara, galería o internet), exista ya una foto o no.

- **Necesita el id.** Por eso una presentación nueva se guarda primero, y al
  crearla se abre ahí mismo.
- **Buscar y bajar lo hace el central**, con las operaciones del escritorio.
  Solo baja direcciones que él mismo devolvió en una búsqueda reciente.
- **Se guarda cuadrada, sobre blanco, hasta 1200 px**, como el escritorio. El
  encuadre arranca con la foto entera (`core/dispositivo/encuadre.ts`).
- **Las pantallas de edición piden solo la miniatura**
  (`presentacionesMiniaturasQuery`). Si falla, dicen que no se pudo consultar,
  nunca «Sin foto».

---

# La configuración del kiosco

Un engranaje en la barra del kiosco elige **cómo lee los códigos**, y la
elección queda **por dispositivo** en `localStorage` (`frc.kioscoModo`).

⚠️ **Es de la tablet, no del usuario.** El kiosco es un equipo fijo a la
góndola: lo configura quien lo instala y no se vuelve a tocar. El mismo usuario
abre la app en su teléfono mañana, donde no hay ningún lector conectado.

| Modo | Qué hace |
|---|---|
| **Lector** (default) | hay un lector HID. El campo queda enfocado y el teclado en pantalla se suprime |
| **Cámara** | no hay lector. El escáner **se vuelve a abrir solo** después de cada consulta |

## Por qué el modo cámara se rearma

Sin eso, una tablet sin lector obliga a **tocar el ícono de la cámara antes de
cada consulta**: eso no es un kiosco, es un teléfono prestado. La pantalla la
mira un cliente.

⚠️ **El rearme es en cadena, no en bucle.** Se encadena al cierre del diálogo
anterior; un `setInterval` abriría escáneres encima del que ya está abierto.
Salir del kiosco corta la cadena, o la cámara se reabre sobre Inicio.

`frc-mobile` abre el escáner **una sola vez**, al entrar en modo `cam`, y
después queda mudo hasta que alguien vuelva a tocar.

## El servidor se muestra, no se edita

`frc-mobile` repite acá el formulario de IP y puerto, con la IP de producción
escrita a mano en el componente (`precio-config.component.ts`). Eso deja dos
lugares que hay que mantener sincronizados.

Cambiar de servidor **cierra la sesión**, así que no es algo que se haga con un
kiosco abierto: se hace desde *Mi cuenta → Servidor*. Acá se dice cuál está
activo, que es la pregunta real de quien instala la tablet.

## Sin cámara no se puede elegir cámara

La opción se deshabilita y explica por qué. Elegirla dejaría el kiosco **mudo**:
sin lector no entra nada por el campo, y no habría de dónde leer.


---

# El alta

`/producto/nuevo` pide **solo tres cosas** —descripción, familia y subfamilia— y
manda al hub de la edición, donde las pantallas que ya existen cargan
presentaciones, códigos y precios. No hay un formulario largo que junte todo: el
central guarda en mutations separadas y **sin transacción**, así que un «guardar
todo» dejaría el producto a medias igual, pero además haciéndole creer al
operador que no se guardó nada.

**Se entra desde Buscar**, no desde el estado vacío del buscador compartido: ese
componente lo usan devolución, inventario y transferencias, donde ofrecer «creá
un producto» en medio del flujo no tiene sentido.

## Los tres campos son obligatorios, y no por prolijidad

| Campo | Por qué |
|---|---|
| Descripción | Sin ella el central **revienta**: `ProductoService.java:312` hace `.toUpperCase()` sin guard |
| Familia | Es el paso previo a la subfamilia; sin ella no hay lista que mostrar |
| Subfamilia | De ella cuelga la notificación de producto creado que el central dispara al dar de alta (`ProductoGraphQL.java:370`). Sin subfamilia, **nadie se entera de que el producto existe** |

## Nace inactivo

Un producto nuevo se crea con `activo = false`, `iva = 10` y `stock = true`. El
hub muestra qué le falta y ofrece **«Activar producto»** solo cuando ya se puede
vender: **una presentación que tenga a la vez un código y un precio**, ambos
activos. Ver `faltaParaActivar()`.

> ⚠️ **Las tres cosas van en la MISMA presentación.** Un código en la unidad y
> un precio en la caja no alcanzan: el código escaneado resuelve la
> presentación, y es esa la que tiene que tener precio.

La alternativa —nacer activo y aceptar productos incompletos, como el borrador
de transferencia— se descartó: un producto sin precio ni código aparece en el
buscador y en la caja, donde no se puede cobrar. Un alta abandonada deja basura
invisible en vez de algo roto que alguien intenta vender.

## Detalles que salieron de usarlo

> **La descripción se escribe en MAYÚSCULAS, no se convierte al guardar.** El
> central la convierte igual; mostrarla en minúsculas era enseñarle al operador
> un texto distinto del que iba a quedar guardado.

> **La descripción de factura acompaña a la descripción hasta que alguien la
> edita.** En la enorme mayoría de los productos es el mismo texto. Al abrir un
> producto cuya descripción de factura **ya difiere**, la pantalla asume que se
> eligió a propósito y no vuelve a pisarla.

> **El duplicado avisa, no bloquea.** `productoDescripcionExists` estaba en el
> central sin usar. Se consulta **en mayúsculas**, porque así queda guardada y
> la comparación es exacta. No bloquea porque hay homónimos legítimos, y un
> bloqueo duro empuja a inventar variantes del nombre para esquivarlo.

> ⚠️ **El selector de tipo de precio solo ofrece los `activo = true`.** En la
> base local se activaron los seis el 2026-09-04, pero **en alpha, beta y
> producción `UNITARIO`, `FRIO`, `NATURAL` y `FUNCIONARIOS` siguen inactivos**
> —y son los que usan 10.844 de los 11.415 precios cargados—. Ahí el selector
> ofrece solo `EXPO` y `EXPO-DEPOSITO`, y un producto nuevo no puede recibir su
> precio normal desde el teléfono. **No es una falla de la pantalla: es el
> dato.** El escritorio no filtra, así que no lo nota.

> ⚠️ **`precioPrincipal` llega con el id de la presentación** (#142, central #605): el central lo arma con un
> `select *` sobre presentación join precio. El importe está bien; el id no. `precioEscogido`
> (`shared/producto/presentacion.util.ts`) busca en `precios` el principal **con el mismo importe** para tener el id
> real (el kiosco lo usa para saber la moneda). No el primer principal: hay presentaciones con dos principales de
> importes distintos.
