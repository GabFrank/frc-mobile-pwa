# Plan: el kiosco de precios muestra guaraníes, reales y dólares a la vez

Rama: `feature/kiosco-precios-tres-monedas` (desde `develop` 0943411). Pieza: **mobile-pwa**. Sin backend, sin
migraciones, sin datos nuevos.

## Problema

`/kiosco` es una tablet **siempre vertical** que miran clientes paraguayos y brasileños. Hoy muestra una sola moneda y
las demás están detrás de un botón con bandera que nadie identifica como botón. La moneda elegida queda para el cliente
siguiente.

## Qué se va a ver

Maqueta vista con el usuario (2027-01-02): nombre, tira y foto como hoy; debajo, **₲ grande**, **R$** con bandera a algo
más de la mitad y **US$** con bandera, más chico; al pie, «Importes convertidos según la cotización del día», solo si
hay al menos una línea convertida (la maqueta decía «Reales y dólares…», que en farmacia es falso: ahí el convertido es
el ₲). Sin selector.

## Lo que se verificó antes

- **Bodega:** los precios activos están todos en guaraníes. **Farmacia:** todos en dólares (PRECIOS = USD) y el PDV de
  cuatro sucursales cobra en dólares. En farmacia el ₲ grande es, entonces, un importe **convertido**.
- **Misma cuenta que la caja:** última `Cambio.valorEnGs` en los dos lados. Desde USD, el central hace
  `monto × cot. origen ÷ cot. destino` con un redondeo al final; el escritorio (`factorABase`) usa el mismo cociente.
  Diferencias posibles: una filial atrasada en la réplica, y el redondeo por unidad frente al del total.
- `convertirPreciosDesdeMobile` está en el central de `develop`, `release/beta` y `master`.
- **Peso argentino:** no se usa en efectivo; no se muestra en esta pantalla.

## Reglas

1. **Tres líneas fijas y en este orden:** guaraní, real, dólar. Una moneda inactiva o sin cotización no viene del
   central y su línea no aparece. Cualquier otra moneda se ignora.
2. **La moneda en que está guardado el precio se muestra tal cual**, nunca ida y vuelta por la conversión.
3. **El guaraní manda la línea grande.** Si no se pudo obtener, la línea grande es el precio en su moneda, sin repetirlo
   abajo. Nunca se inventa un importe.
4. **Sin salto de moneda a la vista:**
   - Si **todas** las presentaciones están en guaraníes, el ₲ sale al instante; R$ y US$ llegan después. Su alto queda
     reservado hasta la respuesta y se suelta si alguna no viene.
   - Si **alguna** no lo está, sigue «Buscando…» hasta que respondan las conversiones, con un tope de 4 s **por grupo** de
     moneda: uno colgado no retiene a los demás.
   - Una respuesta posterior al tope se **descarta**: en pantalla no cambia nada hasta el próximo escaneo.
   - Un producto sin ningún precio no entra en la espera.
5. El cliente **no** calcula: todos los importes convertidos vienen del central (regla 6 del proyecto).

## Riesgo encontrado: un precio en dólares leído como guaraníes

`ConversionPrecioService.convertirDesde()` ante **cualquier** error repite con `convertir(montos)`, que trata los montos
como guaraníes: con un corte de un instante, US$ 27,26 vuelve como «₲ 27». Hoy solo se ve si alguien toca la bandera;
con el ₲ en grande pasaría solo, en toda farmacia. El respaldo era para un central sin esa consulta, que tampoco tiene
precios en otra moneda. **Se elimina:** ante un error devuelve lista vacía y aplica la regla 3.

Queda otro camino, **previo** y fuera de este cambio: si `preciosEnOtraMoneda` responde con error de GraphQL al entrar, la
sesión lo toma como central viejo y un US$ sale como ₲ hasta el refresco de 15 min. Se propone como issue aparte.

Supuesto: la moneda de la empresa es el guaraní (hoy en las dos). El central lee «sin moneda de origen» como guaraníes.

## Fase 1 · Los importes

- `domains/moneda/conversion-precio.service.ts`: `convertirDesde()` sin el respaldo; cada consulta con
  `queryDeduplication: false`, para que un escaneo nuevo no se enganche a una colgada. Corregir los comentarios de ese
  archivo y de `graphql-query.ts`.
- `domains/moneda/lineas-precio.ts` (nuevo): función pura `lineasDePrecio()`. Recibe importe, moneda propia, empresa y
  filas convertidas; devuelve las líneas ordenadas `{ texto, bandera }`. Reusa `esGuarani`, `mismaMoneda`,
  `referenciaDePrecio`, `formatearCantidad` y `banderaDeMoneda`.
- **Tests:** precio en ₲ (bodega) y en US$ (farmacia); el propio sin convertir; sin guaraní → el propio arriba; falta una
  cotización; AR$ ignorado; `convertirDesde` con error → vacío y **sin** segunda consulta (falla con el código viejo;
  reemplaza el caso «cae a la de hoy» del spec).

## Fase 2 · La pantalla

- `kiosco.page.ts`: la vitrina usa `lineasDePrecio()`. Se van `monedaId`, `monedaActual`, `elegirMoneda`, `filaPropia`,
  `convertido` y la consulta vacía al abrir (`convertir([])`): las monedas salen de cada conversión, así que apagar una
  moneda se ve en el próximo escaneo, sin reabrir la pantalla. Se agrega la espera de la regla 4, atada al número de
  escaneo para que una respuesta vieja no pise a la nueva.
- **Temporizadores**, porque ahora hay una espera: `buscar()` cancela la limpieza de 20 s del producto anterior (si no,
  cortaría la conversión del nuevo y quedaría «Buscando…» fijo), y el rearme de la cámara cuenta sus 2,5 s desde que se
  ve el resultado o el error, no desde que se leyó el código (si no, el escáner taparía el precio).
- `kiosco-monedas.component.ts`: se borra.
- `_tokens.scss`: `--fs-kiosco-real` y `--fs-kiosco-dolar` nuevos; se va `--kiosco-moneda` con sus
  tres usos en `kiosco.page.ts` (líneas 230, 285 y 361, la última de la acostada) y la clase `con-monedas`: un `var()`
  inexistente anula el tope de la foto sin que falle el build.
- **Vertical:** `--vitrina-max` descuenta las líneas nuevas, y un renglón más si el nombre pasa de 40 caracteres, para que la foto
  ceda y los tres precios entren sin scroll.
- **Acostada:** no es un caso de uso. Conserva su disposición actual (precio al costado), con las líneas apiladas.
- **No cambia:** foco del lector, duración de la limpieza (20 s), tira de presentaciones, fotos ni los avisos de #139 y
  #178.
- **Tests** (`pruebas/kiosco-tres-monedas.spec.ts`): las tres líneas en los dos casos; tocar otra presentación cambia las
  tres; conversión colgada → a los 4 s sale el precio propio y la respuesta tardía no lo cambia; presentaciones en monedas
  distintas, con un grupo colgado; escanear otro producto a los 17 s; la cámara no reabre antes de ver el precio; la
  conversión de un escaneo viejo no pisa al nuevo (regresión). `kiosco-moneda-precio-nuevo`, `kiosco-moneda-sin-respuesta`
  y `precio-escogido` suman `convertirDesde` a sus simulaciones, sin perder ningún caso.

## Fase 3 · Documentación

`docs/PLAN_TESTEO_MANUAL.md`: bloque nuevo; actualizar los bloques 73, 74, 101 (101.3, 101.7 y 101.8) y 120
(120.1 y 120.3), la fila «Kiosco:
selector de moneda» de lo no portado y la tabla de totales. También `docs/modulos/producto.md`, la mención
en `CLAUDE.md` y los comentarios de cabecera del kiosco.

## Verificación

`npm test`, `npm run build` y por pantalla en 800×1280, 360×740 y 1280×800, tema claro y oscuro, con: precio en ₲, precio en
US$, varias presentaciones, nombre de tres renglones, importe de siete cifras, moneda sin cotización, conversión cortada y
conversión demorada.

## Despliegue

`develop` → alpha; `release/beta` → **farmacia, que factura**; `master` → bodega. No queda estado guardado. Cada tablet
busca versión nueva cada 30 min y alguien tiene que tocar «Actualizar»: al publicar hay que pasar por las tablets.

**Volver atrás** es un commit de reversión por PR (el release corre por push) y de nuevo actualizar cada tablet. Revertir
trae de vuelta el respaldo que lee US$ como ₲.

## Sin verificar

La tablet real con lector HID y la distancia de lectura; la prueba final la hace el usuario en el canal alpha. En un teléfono de 360×640 puede hacer falta scroll; no es la tablet del kiosco. Con la red caída, buscar el
producto no tiene tope propio (ya era así).

## Auditoría del plan

- **Eje A** (aceptar con reservas, 7 menores): contrato idéntico en los tres canales y misma cuenta que la caja. Aplicado:
  el segundo camino a «US$ como ₲» y el supuesto de la empresa, las simulaciones de los specs, los usos de
  `--kiosco-moneda`, la documentación que faltaba. La fila de cotización del guaraní en farmacia existe y vale 1
  (consultado 2027-01-02).
- **Eje B** (revisar; 4 mayores y 6 menores): aplicados los cuatro mayores —limpieza que corta la espera, cámara que tapa el
  precio, respuesta tardía, presentaciones en monedas distintas— y los menores del pie, el alto reservado, el umbral del
  nombre y la vuelta atrás. Sin aplicar: un tope para la búsqueda del producto, previo a este cambio.

## Registro de la implementación

- Las fases 1 y 2 van en un commit: sin el método `convertir()`, la pantalla vieja no compila.
- `kiosco-precios.component.ts` no estaba en el plan: los estilos pasaban el presupuesto de 4 kB del componente.
- No hizo falta cancelar la limpieza en `buscar()`: la espera no usa la suscripción que la limpieza corta. El test queda.
- El umbral de 40 letras se reemplazó por renglones estimados (20 letras cada uno) y el nombre usa todo el ancho: con 64
  letras ocupaba cinco renglones y empujaba los precios.
- El rearme de la cámara tiene un tope de 20 s, para que una búsqueda colgada no la deje cerrada, y abrir la configuración
  durante la espera lo cancela.
- La auditoría del diff encontró, y se corrigió con pruebas: dos pases del mismo producto durante la espera juntaban los
  códigos; el botón de escanear en medio de la espera dejaba dos cámaras en cadena; y la cámara podía tapar reales y
  dólares todavía en camino.
- Pedido de Franco al probarlo: dólares del mismo tamaño que reales, sin el texto de la cotización, y una línea que se
  agota en los 20 s que el producto queda en pantalla.
