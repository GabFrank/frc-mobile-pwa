# Plan: la tarjeta de crédito propia muestra el mismo saldo que la caja

Rama `hotfix/mis-finanzas-saldo-de-caja`, desde `master`. Solo PWA.

## Qué pasa
El 01/01/2027 el central aprobó solo las liquidaciones de diciembre y la caja devolvió el crédito, pero la PWA siguió
mostrándolo usado. `resumirCredito()` hace `límite − suma de ventas ABIERTO`, y una venta sigue `ABIERTO` hasta que la
liquidación se **paga**. El central (`ClienteResolver.saldo`, el número que valida el POS) ya descuenta lo cobrado por
liquidaciones y finiquitos `APROBADA` o `PAGADA`, lo cobrado en banco y los descuentos de la red de convenios.

## Cambio
Una fase:
1. Query nueva `clienteCreditoPorPersonaId` (mismo campo `clientePorPersonaId`): `id credito limiteCreditoEfectivo saldo`.
   Va aparte de la que identifica al cliente: si falla el saldo, el detalle conserva la lista de compras.
2. `resumenDeCliente(cliente)`: `disponible = saldo`, `utilizado = límite − saldo`, con el mismo `limiteDeCliente`. Si
   `saldo` no vino es un error: no se inventa un cero.
3. Lo usan las tres pantallas: Inicio y el índice (`resumenCredito`) y el detalle propio (`mis-finanzas.page.ts`).
4. Se borra lo que queda sin uso: `resumirCredito`, `conveniosAbiertos`, `VentaCreditoPorClienteGQL` y su query.

No cambia: la lista de compras, las tarjetas de la red (`convenioRedMisCreditos`), el QR, el central.

## Compatibilidad
`saldo` está en el schema y con la misma cuenta en los centrales en producción: 4.27.0 (bodega) y 4.25.0-beta.2 (farmacia).

## Datos nuevos
Ninguno. `Cliente.saldo`: lo calcula `ClienteResolver` del central; lo lee `MisFinanzasService`.

## Tests
- `mis-finanzas.spec.ts`: con una compra abierta ya descontada, el disponible es el `saldo`; límite de grupo; crédito 0;
  si falla el saldo no hay resumen y la lista se ve igual.
- Servicio real con `DatosService` doblado: `resumenCredito` usa `saldo` y la query lo pide.
- Revertir el cambio y ver que fallan.

## Prueba por pantalla
Central local: cliente con compras abiertas y liquidación APROBADA que las descuenta. Inicio, índice y detalle muestran
el mismo disponible que el `saldo` del central; también cliente sin deuda y persona que no es cliente.

## Queda igual, a propósito
Las compras ya descontadas siguen con el chip «Abierto» en la lista hasta que se pague la liquidación.

## Despliegue
1. PR a `master`: publica bodega.
2. PR a `release/beta` con commit `fix(...)` propio: publica farmacia. Un merge de `master` solo no genera versión.
3. PR a `develop` por rama intermedia. Después, comprobar el disponible en las dos puertas.

## Rollback
Commit `fix(mis-finanzas): revertir ...` en cada canal (el revert de un merge puede no generar versión), o volver al
despliegue anterior en Cloudflare. Sin datos ni migraciones.

## Auditoría del plan (01/01/2027)
Aplicado: query aparte para el saldo (los dos ejes), canales, rollback, docs. No aplicado: un texto en pantalla que
explique por qué las compras siguen abiertas; lo decide Franco.
