# Un error del central al leer las monedas no es un central viejo (issue #209)

## Problema

`PrecioMonedaService.pedir()` clasifica el fallo de `preciosEnOtraMoneda` en dos: de transporte (`sinRespuesta`, #139) y
**todo lo demás**, que toma por un central sin la consulta (`sinConsulta`): lista vacía, `preciosMonedaSoportado` en
`false` y todo en la moneda de la empresa. Una excepción del resolver (HTTP 200 con `errors`), un 401 o un 403 caen en el
segundo grupo, y un precio de US$ 27,26 sale como «₲ 27». Con `soportado` en `false`, el kiosco además se saltea la
confirmación por producto (#178).

Dura hasta el próximo refresco bueno (15 min, o al volver al primer plano). Los refrescos no lo provocan: si fallan, la
lista queda como estaba. Lo provocan la carga al entrar y la que sigue a guardar un precio.

## Cambio

Invertir la regla: es un central viejo **solo** si rechazó la consulta por esquema. Lo demás es «no se sabe».

1. `core/graphql/datos.service.ts`: `esCampoDesconocido(err, campo?)`, con el criterio que ya usa
   `esCentralSinConsultasResumen()` (`FieldUndefined`, `UnknownType`, `Cannot query field`, en el mensaje o en la causa).
   Esa función pasa a llamarla con `/[Rr]esumen/`: un solo lugar sabe cómo rechaza graphql-java.
2. `domains/moneda/precio-moneda.service.ts`: `resultado = esCampoDesconocido(err) ? 'sinConsulta' : 'sinRespuesta'`. Sin
   filtro de campo: si falta la consulta o uno de sus campos, el central no la soporta, como hoy.

3. `producto-detalle.page.ts` y `editar/precios.page.ts`: la lectura de monedas **por producto** confunde los mismos
   errores. Solo `esCampoDesconocido(err)` prende `productoSinConsulta`; en Precios, lo demás va a
   `errorMonedasDelProducto`. Sin esto, si fallan las dos lecturas el precio sigue saliendo en guaraníes.
4. `kiosco.page.ts`: con la lista sin respuesta, **pregunta por el producto escaneado** (`monedasDeProducto()`, lo que ya
   hace en cada escaneo cuando un precio no está en la lista) antes de negar el precio. Si esa lectura tampoco responde, o
   falta el id de algún precio, avisa como hoy.

Sin cambios en el central, sin datos nuevos, sin migraciones.

## Comportamiento que cambia

| Fallo al entrar | Hoy | Después |
|---|---|---|
| Campo inexistente (central viejo) | todo en la moneda de la empresa | igual |
| Excepción del resolver | todo en la moneda de la empresa | no se sabe: reintenta; el kiosco pregunta por producto |
| 401 / 403 | todo en la moneda de la empresa | no se sabe |
| Red, timeout, 5xx | no se sabe | igual |

**Si la lista falla siempre**, el kiosco sigue mostrando precios en las dos empresas mientras responda la lectura por
producto. Sin ella, avisa sin importe. El buscador y «Agregar precio» quedan en «Moneda sin confirmar» / «Reintentar», que
es lo que ya hacen con un 5xx. Con la red colgada, el aviso del kiosco puede tardar hasta 16 s en vez de 8.

## Fases

1. Código y pruebas. Un commit `fix(precios)`.
2. Documentación: bloque nuevo en `docs/PLAN_TESTEO_MANUAL.md`, `docs/modulos/producto.md` (~374) y resultados acá.

## Pruebas

- `esCampoDesconocido`, con Apollo real (`fallo-de-transporte.spec.ts`): los dos formatos de graphql-java dan `true`;
  excepción del resolver, 401, 504 y status 0 dan `false`.
- `PrecioMonedaService`: excepción del resolver al entrar → `sinRespuesta`, y `listo()` la vuelve a pedir; tras guardar,
  conserva la lista; central viejo → igual que hoy. Las pruebas que simulan un central viejo con textos inventados
  («Field undefined») pasan al texto real.
- Kiosco: lista caída y producto bien, en guaraníes y en dólares → el precio correcto; las dos caídas → aviso sin importe;
  precio sin id → aviso.
- Ficha y Precios: lista y producto con excepción → «Moneda sin confirmar», y en Precios no se edita. La prueba de la ficha
  que esperaba ₲ con «campo desconocido» pasa al texto real.
- `sinRespuesta` se recupera con el refresco de 15 min y al volver al primer plano.
- Comprobar que las nuevas fallan sin el arreglo.
- Por pantalla, alterando la respuesta de `preciosEnOtraMoneda`: kiosco, ficha, buscador y Precios; recuperación; y central
  viejo con el texto **real** del rechazo, tomado del central.

## Fuera de alcance

`MonedaModuloService.monedaDe()` tiene la misma confusión con `monedaModulo` (un error pasajero apaga la consulta por el
resto de la sesión). Afecta la moneda propuesta, no el precio mostrado. Y una carga que termina después
de cerrar sesión vuelve a marcar la lista como lista; el próximo login lo corrige.

## Auditoría del plan

Dos auditores sin verse. Los dos encontraron el punto 3; el segundo, además, que negar todos los precios era evitable (punto
4). Ninguno encontró bucles ni estados pegados.

Comprobado contra el central alpha: el rechazo llega con **HTTP 200** y «Validation error of type FieldUndefined: Field '…'
in type '…' is undefined», falte la consulta o un campo. `develop`, `release/beta` y `master` usan graphql-java 18.5.

## Resultado

- Las 8 pruebas que describen el error fallaban antes del arreglo. Por pantalla: bloque 104 de la guía, más el buscador y la
  recuperación sin recargar.
- La auditoría del diff no encontró defectos del cambio; se corrigieron comentarios y dos pruebas.
- **Queda aparte, ya existía:** con la lista cargada, si después fallan sus refrescos **y** la lectura por producto, un
  precio en dólares recién creado sale en guaraníes en la ficha y en Precios. El buscador no pregunta por producto, así que
  lo muestra mal hasta el próximo refresco bueno. El kiosco no: avisa.
- Al juntarse con `feature/kiosco-precios-tres-monedas` chocan dos specs del kiosco (`vitrina().precio` pasa a
  `lineas[0].texto`, `convertir` a `convertirDesde`). Resueltos en una copia, pasan las 2075 pruebas.
