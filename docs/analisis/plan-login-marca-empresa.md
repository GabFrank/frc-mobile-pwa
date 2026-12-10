# Plan · El login de la farmacia dice «Bodega Franco»

Pedido de Franco (2026-12-07): en `farmacia.app` el login muestra «Bodega Franco»
en lugar de «Farmacia Franco».

## Causa

`core/marca/marca-empresa.ts` ya elige la marca (`marcaInicial()`: la guardada
en el dispositivo o, si no hay, la del host; `farmacia.app` y `beta.app` →
farmacia) y `aplicarMarca()` cambia íconos, manifiesto y el meta
`apple-mobile-web-app-title`. Pero tres textos quedaron fijos en «Bodega Franco»
y no pasan por ahí:

| Dónde | Qué se ve |
|---|---|
| `pages/login/login.page.ts:41` `<h1>` | el título del login (lo reportado) |
| `src/index.html:5` `<title>` | el nombre de la pestaña / historial |
| `pages/inicio/inicio.page.ts:164` | el saludo de Inicio mientras no hay nombre de usuario |

## Cambio

- `marca-empresa.ts`: exportar `tituloDeMarca(marca)` que devuelve
  `RECURSOS[marca].titulo` (ya existe, no se duplica el texto), y que
  `aplicarMarca()` también ponga `doc.title`.
- Login: `<h1>{{ titulo }}</h1>` con `titulo = tituloDeMarca(marcaInicial())`.
- Inicio: el fallback del saludo usa lo mismo.

Sin backend, sin GraphQL, sin datos nuevos.

## Tabla de datos nuevos

Ninguno: se lee `frc.marcaEmpresa` (localStorage), que ya escribe
`MarcaEmpresaService.cargar()` y ya lee `main.ts`.

## Fases

**Fase 1** (única) — el cambio de arriba. Tests:

- `marca-empresa.spec.ts`: `aplicarMarca('farmacia')` deja `doc.title` en
  «Farmacia Franco»; `tituloDeMarca` de las dos marcas.
- `sesion-y-roles.spec.ts` ya fija el saludo «Bodega Franco» sin usuario en
  `localhost` (sin marca guardada → bodega): sigue valiendo.
- Prueba por pantalla: `npm start` en local; con `frc.marcaEmpresa=farmacia`
  en localStorage el login, la pestaña y el saludo dicen «Farmacia Franco»; sin
  la clave, «Bodega Franco».

## Límite conocido

El título sigue a `marcaInicial()`, igual que el logo: la marca guardada del
último ingreso o, si no hay, la del host. No sigue al servidor configurado, así
que estos casos muestran la empresa anterior hasta el próximo ingreso, cuando
`cargar()` la corrige y la guarda:

- cambiar el servidor desde el login a la otra empresa;
- un host sin mapear (localhost, alpha, preview) apuntado a farmacia-api;
- un `cargar()` que falla en silencio (`marca-empresa.service.ts:33`).

En `farmacia.app`, `beta.app` y `bodega.app` con su servidor por defecto (el
uso real) el título sale bien desde el primer arranque. El `<h1>` se calcula al
abrir el login y no cambia mientras está en pantalla. El `<title>` estático de
`index.html` sigue diciendo «Bodega Franco» para lo que no ejecuta JS (vista
previa de un link en WhatsApp): arreglarlo pide un build por host, que
`api-por-host.ts` descarta a propósito.

## Auditoría (paso 5)

- Eje A: sin bloqueantes. No hay otros lugares con la marca fija en `src/` ni
  en `public/` (la galería usa «Bodega» como dato de ejemplo). `doc.title` no
  choca con nada: no hay `Title`/`TitleStrategy` ni `title:` en las rutas.
  Ningún test se rompe. Riesgos menores: la marca sale del host y no del
  servidor, y el `<h1>` no es reactivo. **Se anotan arriba y no se cambian.**
- Eje B: sin bloqueantes. No hay estado nuevo, y revertir deja la app como hoy.
  Riesgo menor: la marca guardada es pegajosa hasta el próximo ingreso, y es
  algo que ya pasaba con el logo. Se descartó borrar `frc.marcaEmpresa` en
  `cambiarServidor`: haría ganar al host, que da el mismo error en `beta.app`
  apuntado a bodega.

## Sin verificar

- En `farmacia.app` real: llega con el deploy de `release/beta`.
