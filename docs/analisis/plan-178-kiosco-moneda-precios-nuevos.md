# Plan #178 — el kiosco muestra en guaraníes un precio en US$ cargado después del login

Repo: solo mobile-pwa. El central no cambia: las dos consultas ya existen y se usan.

## Causa

`PrecioMonedaService.cargar()` pide `preciosEnOtraMoneda` al entrar y tras guardar un precio en ese mismo
dispositivo. El kiosco queda días con la sesión abierta: un precio en dólares creado después no está en la
lista, y `KioscoPage.monedaPropiaDe()` lee «no está» como «moneda de la empresa».

## Fase única

### 1 · `PrecioMonedaService`

- **Refresco.** Cada 15 minutos y al volver la app al primer plano (`visibilitychange`), se vuelve a pedir la
  lista si la sesión sigue abierta (`preciosMonedaListos`, que `limpiar()` apaga al salir), la app está visible
  y no hay una carga en curso.
- **El refresco solo aplica si respondió bien.** `cargar()` ante un error de GraphQL vacía la lista y apaga
  `soportado` (central viejo), y ante un corte marca `sinRespuesta`. En un refresco de fondo, un error pasajero
  pondría todo en guaraníes: el mismo bug. Si falla, queda la lista que había.
- Una respuesta que llega después de salir, o después de un `cargar()` más nuevo, se descarta.
- **`monedasDeProducto(id)`**: `MonedaDePreciosDeProductoGQL` con el tope de 8 s; `null` si no respondió.

### 2 · `KioscoPage`

Al escanear, con la lista resuelta y un central que maneja monedas (`preciosMonedaSoportado`): si el precio de
alguna presentación que se va a mostrar no está en la lista, pide `monedasDeProducto` antes de mostrar.

- Respondió: esa lectura manda sobre la lista de la sesión para el producto en pantalla.
- No respondió, o no trae alguno de los precios: «No se pudo confirmar el precio. Probá de nuevo.», sin importe.
- Todos en la lista, producto no encontrado, o central viejo: sin consulta, como hoy.
- Un escaneo nuevo, o salir, descarta la respuesta del anterior.

Costo: una consulta chica más por escaneo de un producto en guaraníes. Es lo que pide la issue: «no está en la
lista» no distingue un precio en guaraníes de uno nuevo en dólares.

## Datos nuevos

| Dato | Lo escribe | Lo lee |
|---|---|---|
| `KioscoPage.monedasDelProducto` | el escaneo | `monedaPropiaDe()` |

## Tests

- Servicio: refresca a los 15 min y al volver al primer plano; no con la sesión cerrada ni oculta; un refresco
  fallido (corte y GraphQL) conserva lista y banderas; respuesta después de salir, descartada.
- Kiosco: precio fuera de la lista en dólares → se muestra en dólares; en guaraníes → igual que hoy; sin
  respuesta → aviso sin importe; todos en la lista → sin consulta; central viejo → sin consulta; escaneo viejo
  que responde tarde no pisa al nuevo.
- Revertir el arreglo y comprobar que fallan.

## Prueba por pantalla

PWA en 4300 contra un central local: entrar al kiosco, crear después un precio en US$ por SQL, escanear.
Además cortar la consulta, el refresco de 15 minutos y la vuelta al primer plano. Los datos se restauran.

## Sin verificar

La tablet real de farmacia y el lector físico.
