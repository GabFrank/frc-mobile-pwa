# Plan · El ícono y el nombre de la app alpha dicen «Alpha»

Pedido de Franco (2026-12-26): la app instalada desde `alpha.app` se confunde con la de beta.
Es lo que falta de la issue #115 en el canal alpha. Los nombres los definió Gabriel ahí el 30/10:
«(Alpha) Bodega Franco» y «(Alpha) Farmacia Franco».

## Causa

`core/marca/marca-empresa.ts` elige ícono, manifiesto y nombre solo por la **empresa**. El canal no
interviene: con la misma empresa, alpha instala una app idéntica a la de beta o producción.

## Cambio

- `marca-empresa.ts`: si la API del host es `alpha-api` (`apiParaHost`, el mismo criterio que ya usa
  `marcaInicial` para la farmacia), los recursos salen de un juego alpha de la misma empresa. Lo
  resuelve una sola función, que usan `aplicarMarca` y `tituloDeMarca`; las dos suman un `hostname` opcional al
  final, como ya tiene `marcaInicial`, para poder probarlas. Sus llamadores (`main.ts`,
  `MarcaEmpresaService`, login e Inicio) no cambian.
- Íconos nuevos en `public/icons/alpha/` y `public/icons/alpha/farmacia/`: el logo de cada empresa en
  blanco sobre azul oscuro (`#14306b`), con «ALPHA» abajo (lo eligió Franco entre cinco variantes; la
  franja amarilla del primer borrador se descartó). Solo 192 y 512, normal y maskable, más `favicon.ico`. La pestaña usa el de 512 y el iPhone el de 192.
- `manifest-alpha.webmanifest` y `manifest-alpha-farmacia.webmanifest`: copia de los actuales con el
  nombre y los íconos alpha.
- `ngsw-config.json` y `public/_headers`: los dos manifiestos (y los favicon) entran en las mismas
  listas que los actuales.

En alpha también cambian el título de la pestaña, el del login y el saludo de Inicio sin usuario,
porque salen del mismo nombre. Beta, farmacia y bodega no cambian: su host no apunta a `alpha-api`.

Sin backend, sin GraphQL, sin migraciones y sin datos nuevos.

## Fases

**Fase 1** (única). Tests en `marca-empresa.spec.ts`:

- con el host de alpha, íconos, manifiesto y nombre alpha de las dos empresas;
- con los hosts de beta, farmacia, bodega y `localhost`, los de siempre;
- cada archivo que nombran los recursos y los manifiestos existe en `public/` (`_redirects` devuelve
  `index.html` con 200 si falta uno, así que el error no se vería).

Prueba por pantalla: build de producción servido con el host de alpha resuelto a esta máquina;
pestaña, manifiesto en DevTools y login, con las dos empresas; y lo mismo con el host de beta.

Documentación: bloque nuevo en `docs/PLAN_TESTEO_MANUAL.md`.

## Límites conocidos

- Una app ya instalada probablemente no tome el ícono nuevo sola, ni en Android ni en iPhone: cambia la
  URL del manifiesto. El paso normal es, en este orden: Mi cuenta → Aplicación → Actualizar, desinstalar
  y volver a instalar. Si se reinstala antes de actualizar, puede volver el ícono viejo.
- El ícono de las **notificaciones** no cambia: lo manda el central.
- `localhost` y las previews de Pages no muestran «Alpha», aunque hablen con `alpha-api`.

## Volver atrás

Se revierte el código, pero **los dos manifiestos alpha y `icons/alpha/` se conservan**: si se borran,
`_redirects` responde `index.html` con 200 y las apps instaladas desde alpha quedan sin manifiesto.

## Auditoría (paso 5)

- Eje A: sin bloqueantes. Se aplicó: fijar el PNG de la pestaña, el `hostname` opcional y la
  reinstalación como paso normal. El test de archivos es viable (`dialogos-margen.spec.ts` ya lee del disco).
- Eje B: sin bloqueantes. Se aplicó: el orden para reinstalar y qué conservar al volver atrás. No se
  filtra a los otros canales: el mapa de hosts es exacto. No hace falta agregar `id` al manifiesto.

## Sin verificar

- El ícono en un teléfono: se ve recién con el deploy a `alpha.app`.

## Resultado (2026-12-26)

- Fase 1 hecha. `npm test` (1996) y `npm run build` en verde.
- Chrome, build de producción con cada dominio apuntado a esta máquina: alpha (bodega y farmacia), beta,
  farmacia y bodega con el ícono, el manifiesto y el nombre esperados, y sin errores de instalación.
- Auditoría del diff: fijos 1, 2 y 3 N/A porque no hay resolvers, rutas, migraciones ni operaciones
  GraphQL en el diff. Condicional A (toca `ngsw-config.json`): sin bloqueantes; un menor, la reinstalación,
  ya anotado en los límites.
