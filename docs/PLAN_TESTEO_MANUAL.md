# Plan de testeo manual

Para validar lo implementado hasta ahora en `frc-mobile-pwa`. **No arrancar hasta dar la orden de inicio.**

---

## Estado de la ejecución — 2026-08-04

Dos pasadas. La **primera automatizada**, sin navegador. La **segunda con la extensión de Chrome conectada y el central real en `http://localhost:8081`**, con sesión iniciada por el usuario.

### Verificado contra el central real (segunda pasada)

| Casos | Cómo se verificó | Resultado |
|---|---|---|
| 1.1 · Saludo con el nombre | Login real: "Hola, FRANCO" | ✅ |
| 1.2 · Accesos según rol | 4 accesos visibles para el usuario 1 | ✅ |
| 1.3 · **Sesión sobrevive a recargar** | Recarga completa, la sesión se restaura | ✅ |
| 2.1 · Barra inferior | 4 destinos, con el activo marcado | ✅ |
| 2.5 · Ruta inexistente | `/no-existe` redirige a `/inicio` | ✅ |
| 3.2 · Lista con cajas | 6 cajas abiertas reales, de 6 sucursales | ✅ |
| 3.4 · Detalle con datos | Caja 19 de SUC. CENTRAL, balance y diferencia | ✅ |
| 3.6 · La diferencia salta a la vista | −5.000 en rojo, con el aviso de verificación | ✅ |
| 3.7 · Volver | Vuelve a la lista sin apilar historial | ✅ |
| 4.1 · Tema oscuro y claro | Galería completa en ambos | ✅ |
| 4.7 · Diálogos | Confirmación destructiva: el foco arranca en "Cancelar" | ✅ |
| 4.8 · Buscador | Filtra y devuelve el elegido | ✅ |
| Cuenta | Usuario, persona y sucursal reales | ✅ |

### Verificado por test automatizado (primera pasada)

| Casos | Cómo se verificó | Resultado |
|---|---|---|
| 1.4 / 1.5 · Mensajes de credenciales vs. servidor caído | Test de `AuthService` | ✅ |
| 1.6 · Cambiar servidor invalida la sesión | Test de `ServerConfigService` | ✅ |
| 1.8 · Cerrar sesión borra las claves | Test | ✅ |
| 2.4 · Ruta protegida redirige al login | Test del guard | ✅ |
| 3.1 · Estado vacío de la lista | Test de integración | ✅ |
| 3.3 · Skeleton de carga | Test de integración | ✅ |
| 3.5 · Guaraníes sin decimales | Test de integración | ✅ |
| 3.8 · Error de red con reintento | Test de integración | ✅ |
| 4.4 / 4.5 · Formato y parseo de importes | 25 tests de `moneda.util` y del campo | ✅ |
| 5.1 · Service worker generado | Build de producción — 49 assets precacheados | ✅ |
| 5.2 · Marca en título y `theme-color` | Build de producción | ✅ |
| 5.4 · Update no bloqueante | `registerWhenStable` | ✅ |

### Fallos encontrados y corregidos

**Primera pasada:**

1. **`index.html` cargaba fuentes desde el CDN de Google.** El schematic de Angular Material insertó Roboto y Material Icons. Rompía la regla del proyecto y dejaba la app dependiendo de internet para tipografía e íconos, en un sistema pensado para operar en LAN. **Quitados**: la tipografía es `system-ui` y los íconos son SVG inline.
2. **El título de la página era `MobilePwa`** y el idioma `en`. Ahora `Bodega Franco` y `es-PY`.
3. **Faltaban `theme-color` y los metadatos de instalación en iOS.** Agregados, con variante para tema claro y oscuro.
4. **No había garantía contra scroll horizontal.** Agregada.

**Segunda pasada, contra el central real:**

5. **El login entraba pero no cargaba el usuario.** La query pedía `Usuario.sucursal`, un campo que el schema del central no tiene, y GraphQL rechazaba la operación entera. La sucursal viene de `inicioSesion.sucursal`. El error además se tragaba en silencio: ahora se muestra el motivo.
6. **Toda la app renderizaba a media pantalla**, comprimida contra la derecha. Dos causas apiladas en el shell: `router-outlet` es *hermano* de la pantalla ruteada y competía por el ancho como flex item; y la pantalla ruteada, creada por el router, no lleva el atributo de encapsulación del shell, así que la regla `.area > *` nunca la alcanzaba. Ahora estira el contenedor (grid de una celda) y el outlet sale del flujo.
7. **El balance de caja mostraba ₲ 0 en todo.** La pantalla leía seis totales que la query nunca pedía. La Caja 19 abrió con ₲ 1.000 y vendió ₲ 4.000.
8. **El detalle podía abrir la caja de otra sucursal.** El id de caja no es único: cada filial numera desde 1 y la lista mostraba cuatro "Caja 1". La sucursal ahora viaja en la URL.
9. **Los toasts nunca tomaban su color semántico.** Las reglas usaban tokens `--mdc-snackbar-*`, que Material 21 ya no lee; salían todos grises.
10. **Texto blanco sobre los tonos en tema oscuro.** 1,94:1 sobre `--warn` — un aviso prácticamente invisible sobre su propio fondo. Nuevo token `--on-tono`, que cambia con el tema, y el caso "tono como relleno" incorporado a la suite de contraste.
11. **El chip de estado de la lista mostraba un guión en cada fila.** La query no pedía `estado`, y en las cajas replicadas viejas viene null igual. Donde no hay estado, la card muestra la fecha de apertura.
12. **El buscador abría sin foco en el campo.** En el teléfono eso significa que no aparece el teclado, en un componente cuyo único propósito es escribir.
13. **El detalle de inventario no abría contra el central real.** La consulta pedía tres campos que el central no expone —`producto` y `creadoEn` sobre `InventarioProducto`, `copiedFromItemId` sobre el ítem— y con uno solo que sobre, rechaza la consulta **entera**: la pantalla mostraba «No se pudieron cargar los datos» con el `FieldUndefined` crudo. `InventarioProducto` es **una zona**, no un producto: el central le sacó `producto_id` a esa tabla (migración `V61.1`) y el producto sale de `presentacion.producto`. `copiedFromItemId` nunca existió del lado del servidor: en `frc-mobile` es una marca de memoria del diálogo de edición que `toInput()` no manda.
14. **Bugs latentes en abrir/cerrar caja** (todavía sin pantalla): se mandaba `cajaInput` donde la mutation declara `$input`; el cierre omitía `$input` y mandaba un `sucursalId` no declarado; el resultado es un objeto `{ exito, cajaId }`, así que el aviso de éxito salía también con `exito: false`. Más un `$susId` inexistente en `cajasPorFecha` y un `imprimirBalance` sin alias `data:`.

### Lo que queda para vos

- **1.7** · Mostrar/ocultar contraseña
- **2.2** · Riel lateral en tablet *(no se pudo: el navegador quedó fijo en emulación de teléfono)*
- **2.3** · Barra de progreso
- ~~**4.5 en el teléfono** · escribir `10.50` con el teclado del sistema~~ — ✅ validado el 2026-08-05
- **5.1 / 5.3** · Instalar la PWA y rotar
- **6.1 a 6.5** · Teclado, texto grande, pantalla angosta, doble toque, sesión caducada

---

## Antes de empezar

### Qué necesitás

- [ ] Node 20.19+ y el repo clonado en `frc-comercial/mobile-pwa`
- [ ] `npm install` corrido
- [ ] Un usuario válido del central con roles conocidos (idealmente uno con `ADMIN` o `VENTA_TOUCH`, y otro sin ellos)
- [ ] Un celular Android con cable USB, para las pruebas en dispositivo
- [ ] La instancia **alpha** del central accesible en **`https://alpha-api.frcsuite.com`**

> ⚠️ **La dirección cambió el 2026-08-14.** El alpha del central **no está** en
> `159.203.86.103:8083`: ahí había una instancia vieja que se apagó. El alpha
> real corre en `mauro` y se alcanza por `https://alpha-api.frcsuite.com`, que
> es un túnel de Cloudflare. Si alguna guía todavía dice la IP con puerto, está
> vieja.

### Qué NO hace falta

- Cloudflare ni HTTPS. `localhost` es contexto seguro: todo funciona en desarrollo sin tocar infraestructura.
- Ningún cambio en el central. Solo se leen datos, salvo donde se indique.

### Levantar la app

```bash
cd frc-comercial/mobile-pwa
npm start
# → http://localhost:4300
```

Para probar en un Android real, con el teléfono conectado por USB y depuración activada:

```bash
adb reverse tcp:4300 tcp:4300
```

Y abrir `http://localhost:4300` **en el teléfono**. Así el navegador lo trata como origen seguro y habilita cámara, GPS y service worker.

### Cómo reportar

Para cada caso: ✅ pasa · ⚠️ pasa con observaciones · ❌ falla.
En ❌ y ⚠️, anotá **qué esperabas**, **qué pasó** y **cómo reproducirlo**.

---

## Bloque 1 — Arranque y sesión

Lo más importante de esta ronda: la revisión encontró que la sesión no cargaba el usuario, y se corrigió. **Estos casos verifican esa corrección.**

### 1.1 · Login correcto
1. Abrir `http://localhost:4300`
2. Verificar que redirige a `/login`
3. Comprobar que abajo del título se ve la URL del servidor
4. Ingresar usuario y contraseña válidos
5. Entrar

**Esperado:** entra a Inicio. El título dice **"Hola, {tu nombre}"**, no "Bodega Franco".

> Si dice "Bodega Franco", el usuario no se cargó y el bug volvió.

### 1.2 · Los accesos rápidos respetan el rol
1. Con un usuario que tenga `ADMIN` o `VENTA_TOUCH`, mirar los accesos de Inicio

**Esperado:** aparece **Caja**.

2. Cerrar sesión, entrar con un usuario sin esos roles

**Esperado:** **no** aparece Caja. Los demás accesos sí.

> Ambos casos importan: si Caja no aparece nunca, los roles no llegan; si aparece siempre, no se filtran.

### 1.2.1 · Orden de los accesos rápidos
1. Con un usuario `ADMIN`, mirar los accesos de Inicio

**Esperado:** los seis primeros son **Marcación, Transferencias, Inventario, Mis finanzas, Caja, Operaciones**, en ese orden. Después: Buscar producto, Productos vencidos, Consultar precio, Control inventario, Lugares del depósito, Notificaciones, Kiosco de marcación, Mi trabajo, Mi cuenta.

2. Con un usuario sin roles de caja, inventario ni transferencias

**Esperado:** arranca con **Marcación, Mis finanzas, Operaciones**. Los botones sin permiso no aparecen ni dejan hueco.

### 1.3 · Restauración de sesión al recargar
1. Ya logueado, apretar F5 (o recargar en el teléfono)

**Esperado:** sigue adentro, **sin volver al login**, y el saludo sigue mostrando tu nombre.

> Esto valida el `provideAppInitializer`. Antes de la corrección, recargar dejaba pasar pero sin identidad ni roles.

### 1.4 · Credenciales incorrectas
1. Cerrar sesión. Ingresar usuario válido con contraseña incorrecta

**Esperado:** mensaje **"Usuario o contraseña incorrectos…"** debajo del formulario. No un error genérico.

### 1.5 · Servidor inaccesible
1. Cerrar sesión
2. Tocar "Configuración del servidor" y poner `http://10.255.255.1:9999`
3. Intentar entrar

**Esperado:** **"No se pudo conectar con el servidor…"** — distinto del mensaje de credenciales.

> La distinción importa: en sucursal, una lleva a revisar la clave y la otra a avisar a sistemas.

### 1.6 · Cambiar de servidor invalida la sesión
1. Entrar normalmente
2. Cerrar sesión, ir a "Configuración del servidor" y cambiar la URL
3. Abrir DevTools → Application → Local Storage

**Esperado:** `frc.token` y `frc.usuarioId` **ya no están**.

### 1.7 · Mostrar/ocultar contraseña
1. En login, escribir algo en Contraseña y tocar el ojo

**Esperado:** alterna entre puntos y texto. El ícono cambia.

### 1.8 · Cerrar sesión
1. Ir a Cuenta → Cerrar sesión
2. Confirmar en el diálogo

**Esperado:** vuelve al login. Recargar **no** te devuelve adentro.

3. Repetir y cancelar el diálogo → **sigue la sesión**.

### 1.9 · Entrar sin «Mantenerme conectado»
1. Cerrar sesión. En el login, **apagar** «Mantenerme conectado»
2. Ingresar usuario y contraseña válidos y entrar

**Esperado:** entra a Inicio con el saludo por nombre, igual que en 1.1. **No** queda en el login con un error que termine en `status code 401`.

3. DevTools → Application: `frc.token` está en **Session Storage** y **no** en Local Storage
4. Navegar a dos o tres pantallas que consulten al central (Notificaciones, Mi trabajo)

**Esperado:** cargan normalmente.

5. Recargar con F5

**Esperado:** sigue adentro.

6. Cerrar la pestaña y abrir la app en una pestaña nueva, escribiendo la dirección (no «reabrir pestaña cerrada» ni «duplicar»: esas dos restauran Session Storage)

**Esperado:** pide login: es lo que promete apagar la casilla.

> Este modo estuvo roto desde que existe la casilla: el token se guardaba en Session Storage y se leía de Local Storage, así que toda consulta salía sin credencial. La casilla queda recordada apagada entre visitas, así que a quien la destildó una vez le fallaba siempre.

### 1.10 · El central no contesta al arrancar
1. Entrar normalmente
2. DevTools → Network → clic derecho sobre una petición a `graphql` → **Block request URL**
3. Recargar con F5, con la pestaña Network a la vista

**Esperado:** se ven **tres** intentos a `graphql`, separados por menos de dos segundos en total, y recién después aparece el login. No uno solo.

4. Quitar el bloqueo y entrar de nuevo

**Esperado:** entra normalmente.

> Antes, un 502/503 del central —un deploy, un reinicio— se trataba como credencial rechazada: la sesión se cerraba al primer intento. Dos cosas **no** se pueden probar así: un 5xx real (bloquear la petición da «sin respuesta»; hace falta un proxy delante del central) y el mensaje del login ante un fallo al cargar el usuario (con el central apagado falla antes, en el login mismo). Las dos están cubiertas por test.

---

## Bloque 2 — Navegación y shell

### 2.1 · Barra inferior en teléfono
1. En una ventana angosta (o en el celular), mirar abajo

**Esperado:** cuatro destinos — Inicio, Operaciones, Buscar, Cuenta. El activo en rojo.

### 2.2 · Riel lateral en tablet
1. Ensanchar la ventana a más de 960 px (o rotar la tablet)

**Esperado:** la barra inferior desaparece y aparece un riel a la izquierda, con los mismos destinos. **Sin recargar.**

### 2.3 · Barra de progreso
1. Entrar a Operaciones → Caja y observar la parte superior

**Esperado:** una barra naranja fina mientras carga, que desaparece al terminar.

### 2.4 · Ruta protegida sin sesión
1. Cerrar sesión
2. Pegar `http://localhost:4300/operaciones/caja` en la barra de direcciones

**Esperado:** redirige a `/login`. **No** muestra la pantalla.

> En `frc-mobile` esto no estaba bloqueado.

### 2.5 · Ruta inexistente
1. Ir a `http://localhost:4300/no-existe`

**Esperado:** redirige a Inicio, sin pantalla en blanco ni error.

---

## Bloque 3 — Caja

### 3.1 · Lista sin cajas abiertas
1. Con un usuario sin cajas abiertas, ir a Operaciones → Caja

**Esperado:** estado vacío: **"No tenés cajas abiertas"** con una explicación. **No** una lista en blanco ni un spinner infinito.

### 3.2 · Lista con cajas
1. Con un usuario que tenga al menos una caja abierta

**Esperado:** una card por caja, con descripción, sucursal y **chip de estado con color** (naranja "En proceso", verde "Concluido", rojo "Necesita verificación").

### 3.3 · Skeleton de carga
1. DevTools → Network → throttling "Slow 3G"
2. Recargar la lista

**Esperado:** cards grises con animación, **con la forma de las cards reales**. No un spinner suelto.

### 3.4 · Detalle de caja
1. Tocar una caja de la lista

**Esperado:** abre el detalle **con los datos de esa caja**.

> ⚠️ **Caso crítico.** Antes de la corrección, esta pantalla mostraba siempre "La caja indicada no es válida". Si ves ese mensaje, el bug volvió.

### 3.5 · Los importes se leen en columna
1. En el detalle, mirar la sección de balance

**Esperado:**
- Guaraníes **sin decimales** y con puntos de miles (`₲ 1.500.000`)
- Todas las cifras **alineadas a la derecha y verticalmente**, comparables de un vistazo
- Reales y dólares **con dos decimales**

### 3.6 · La diferencia salta a la vista
1. Buscar una caja cerrada con diferencia

**Esperado:** el importe de la diferencia **en rojo, con signo**, y debajo el aviso de que la resuelve un supervisor. Si la diferencia es cero, **no** debe verse `-0`.

### 3.7 · Volver
1. Desde el detalle, tocar la flecha de la barra superior

**Esperado:** vuelve a la lista. El botón del navegador también funciona.

### 3.8 · Error de red
1. Con el detalle abierto, cortar la red (DevTools → Network → Offline)
2. Recargar la página

**Esperado:** pantalla de error con **"Reintentar"**. Al restablecer la red y tocar Reintentar, carga.

> No debe quedarse cargando para siempre ni mostrar "Ups!! Algo salió mal".

---

## Bloque 4 — Sistema de diseño

Todo este bloque en `http://localhost:4300/design-system` (solo en desarrollo).

### 4.1 · Tema oscuro
1. Tocar "Cambiar a oscuro"

**Esperado:** toda la galería cambia. **Ningún texto queda ilegible** ni ningún elemento invisible. Los chips de estado siguen distinguiéndose entre sí.

2. Recargar → **conserva** el tema elegido.
3. Cambiar el tema del sistema operativo con la app en modo "sistema" → la app acompaña.

### 4.2 · Botones
**Esperado:** primaria roja llena, secundaria contorneada, terciaria solo texto, destructiva roja. El deshabilitado se ve claramente deshabilitado.

### 4.3 · Chips de estado
**Esperado:** los ocho de devolución y los seis de caja, cada uno con su color. Pendiente/Separado naranja, Colectado/Retirado azul, Canjeado/Acreditado verde, Descartado/Cancelada rojo.

### 4.4 · Importes
**Esperado:** guaraníes sin decimales, dólares con dos, la diferencia negativa en rojo, todo alineado.

### 4.5 · Campo de importe — **el caso más importante**
1. Escribir `1234,56` y salir del campo (tocar afuera)

**Esperado:** se redondea a `1.235` — el guaraní no lleva decimales.

2. En un campo en **dólares** (Gastos → nueva solicitud, moneda dólar),
   escribir `10.50` y salir

**Esperado:** se interpreta como **diez con cincuenta**, no como mil cincuenta.

3. En guaraníes, escribir `1500000` sin puntos

**Esperado:** mientras se escribe se ve `1.500.000`, con el cursor al final, y
el teclado del teléfono es el numérico, sin punto. Escribir o borrar un dígito
en el medio deja el cursor en su lugar. En dólares no se reformatea hasta salir.

> ⚠️ **Probalo también en el teléfono**, con el teclado numérico del sistema. Es donde el bug aparecía: los teclados insertan `.` según el idioma del sistema, no el de la app. **Si el teléfono está en inglés, mejor** — es el caso que fallaba.

### 4.6 · Estados de lista
**Esperado:** skeleton animado con forma de card; vacío con ícono, explicación y botón; error en rojo con Reintentar. Los botones responden.

### 4.7 · Avisos y diálogos
1. Tocar cada botón de la sección

**Esperado:** los toasts salen abajo con el color de su tono y duran distinto (el error, más). El diálogo de confirmación abre **con el foco puesto en un botón** — verificalo apretando Tab y Enter sin usar el mouse.

### 4.8 · Buscador
1. Tocar "Buscador"
2. Escribir "lact"

**Esperado:** filtra a "Lácteos del Sur". Elegirlo cierra el diálogo y avisa. "Cancelar" no elige nada.

3. Escribir algo sin resultados → estado vacío, no lista en blanco.

### 4.9 · Cards
**Esperado:** las dos primeras responden al toque; la de la persona **no** (no tiene acción). Con Tab, solo las interactivas reciben foco.

### 4.10 · Íconos
**Esperado:** todos se ven. **Ninguno vacío ni cortado.**

---

## Bloque 5 — PWA — ⚠️ **6 de 7** (Android real, 2026-08-07)

> **Falta un solo caso: la segunda mitad de 5.5.** 5.1, 5.2, 5.3, 5.4, 5.6 y
> 5.7 pasaron contra el teléfono.

> Corrido en un Motorola edge 60 pro por adb, con el build de producción
> servido estático.
>
> **5.4 falló y se arregló el mismo día.** La causa era
> `registrationStrategy: 'registerWhenStable:30000'`: en una app zoneless el
> service worker quedaba registrado pero **sin adoptar nunca una versión**. Con
> `registerImmediately` adopta versión al arrancar, y encima se sumó el aviso
> con postergación y el control manual en Mi cuenta. Los casos 5.4 a 5.7
> describen el comportamiento nuevo.
>
> Queda abierto **5.2**: el ícono sigue siendo el de Angular.

### 5.1 · Instalación
1. Compilar y servir producción:
```bash
npm run build
npx http-server dist/mobile-pwa/browser -p 4300
```
2. Abrir `http://localhost:4300` en Chrome
3. Menú → "Instalar aplicación"

**Esperado:** se instala. El ícono aparece en el sistema. Al abrirla, **sin barra de direcciones**.

> El service worker solo se activa en producción, no con `npm start`.

✅ **Pasó.** Chrome ofrece *Instalar* —no solo «crear acceso directo»—, o sea
que cumple los criterios de instalabilidad. Queda como WebAPK
(`org.chromium.webapk.…`) y abre en modo standalone, sin barra de direcciones.
La sesión se comparte con Chrome: entró ya logueada.

### 5.2 · Marca
**Esperado:** el nombre es **"Bodega Franco"**. La barra de estado toma el color
del tema: **el rojo de marca en tema claro** y `#2a2523` en oscuro — son dos
`<meta name="theme-color">` con `prefers-color-scheme`, así que en oscuro **no**
tiene que verse roja.

✅ **Pasó** (2026-08-07), después de reemplazar los íconos: eran los del
andamiaje de Angular. Ahora salen de `resources/icon.png` de `frc-mobile` —el
mismo que usa la app Android en producción— redimensionados con `sips`.

> ⚠️ **Son dos familias, no una.** El logo llena el cuadro hasta los bordes, así
> que declararlo `maskable` haría que Android le corte las letras al aplicar la
> máscara circular. Por eso hay dos juegos:
> `icon-{n}.png` con `purpose: any` —el logo completo— e
> `icon-maskable-{n}.png` con el logo al **66 %** centrado sobre su propio rojo
> (`#b40000`), que es el margen que pide el recorte. Antes los ocho íconos
> estaban declarados `"maskable any"`, que es pedirle a la misma imagen dos
> cosas incompatibles.
>
> Verificado en el diálogo de instalación del teléfono: se lee **BODEGA
> FRANCO** entero, sin recorte.

### 5.3 · Orientación
1. Rotar el teléfono con la PWA instalada

**Esperado:** se mantiene en vertical (`orientation: portrait`).

✅ **Pasó.** Forzando la rotación del sistema a horizontal, la app siguió
vertical (`mLastNonFullscreenOrientation=1`).

### 5.4 · Actualización *(el que importa)*
1. Con la PWA instalada y abierta, compilar una versión nueva y servirla
2. Esperar, o entrar a **Mi cuenta → Aplicación** y tocar *Buscar*

**Esperado:** aparece un diálogo **«Hay una versión nueva»** que nombra la
versión y avisa que actualizar recarga la app, con dos salidas: **Actualizar** y
**Ahora no**.

3. Tocar *Actualizar*

**Esperado:** la app se recarga sola y queda en la versión nueva. En
*Mi cuenta → Aplicación*, **Versión** pasa a ser la que ofrecía el diálogo.

> ⚠️ **Cerrar y reabrir la app no alcanza y no es un fallo**: el WebAPK
> restaura la página en vez de re-navegar. Por eso existe el aviso.

✅ **Pasó** (2026-08-07). El diálogo apareció solo, sin forzar nada.

### 5.5 · Postergar, y que vuelva a preguntar
1. Con una versión esperando, tocar **Ahora no**
2. Seguir usando la app

**Esperado:** el diálogo se cierra y **no vuelve a molestar**. La app sigue
funcionando con la versión vieja, sin recargar nada.

3. Ir a *Mi cuenta → Aplicación*

**Esperado:** el botón dice **Actualizar a {{versión}}** — postergar no esconde
la actualización, la corre de lugar.

4. Dejar pasar **2 horas**, o compilar y servir **otra** versión

**Esperado:** vuelve a ofrecerla. Con una versión distinta pregunta enseguida,
sin esperar las 2 horas: postergar la de ayer no cubre la de hoy.

> Es el caso que motiva todo el diseño: el operador está en medio de una
> recepción y dice «ahora no». Si nadie le vuelve a preguntar, se queda en una
> versión vieja para siempre y no se entera.

✅ **Pasó lo verificable sin esperar:** el aviso aparece, *Ahora no* guarda la
postergación con su hash y su momento, una segunda consulta **dentro** de la
ventana no vuelve a molestar, y el botón queda en Mi cuenta.

❌ **Falta la reaparición pasada la espera**, y probarla necesita instrumentar,
porque nadie va a esperar dos horas mirando el teléfono. El procedimiento, que
ya se usó una vez y funciona:

```bash
# 1. Acortar los dos tiempos, que están en dos archivos distintos
#    ESPERA_MS  → src/app/core/actualizacion/actualizacion-reglas.ts
#    setInterval → src/app/core/actualizacion/actualizacion.service.ts
#    10 * 1000 y 15 * 1000 alcanzan.
npm run build
# 2. Aplicar esa build en el teléfono (el aviso la va a ofrecer sola).
# 3. Compilar otra versión cualquiera para tener algo pendiente.
# 4. Cuando aparezca el aviso: "Ahora no", y esperar ~30 segundos sin tocar nada.
```

**Esperado:** el aviso **reaparece solo**, sin que nadie toque nada.

⚠️ **Revertir los dos tiempos antes de commitear.** Y ojo con el atajo fácil:
recargar la página **aplica** la versión pendiente, así que un `location.reload()`
destruye el escenario en vez de probarlo.

### 5.6 · Actualizar a mano desde Mi cuenta
1. Sin ninguna versión esperando, ir a *Mi cuenta → Aplicación*

**Esperado:** el botón dice **Buscar**. Al tocarlo, si no hay nada, avisa
«Ya estás en la última versión».

2. Con una versión esperando, tocar **Actualizar a {{versión}}**

**Esperado:** aplica y recarga, igual que desde el diálogo.

✅ **Pasó** (2026-08-07).

### 5.7 · Qué versión estoy usando
1. *Mi cuenta → Aplicación*

**Esperado:** **Versión** y **Compilación**. Mientras el repo no tenga
versionado, la versión es la fecha de compilación **con la aclaración
«(sin versionar)»**, para que nadie lea una fecha creyendo que es una versión
publicada. Cuando `semantic-release` empiece a numerar, ahí va a decir
`v1.10.0-alpha.11` y la fecha se corre a *Compilación*.

⚠️ **Sin verificar en pantalla**: el cambio se hizo después de la última pasada.

---

## Bloque 6 — Accesibilidad y robustez

### 6.1 · Navegación por teclado
1. Desde el login, recorrer toda la app **solo con Tab, Enter y Espacio**

**Esperado:** todo lo interactivo se alcanza y **muestra un contorno rojo visible** al recibir foco. Nada queda inalcanzable ni atrapado.

### 6.2 · Texto grande
1. Poner el zoom del navegador en 200% (o el tamaño de fuente del sistema al máximo)

**Esperado:** nada se corta ni se superpone. **La página no scrollea horizontalmente.**

### 6.3 · Pantalla angosta
1. DevTools → dispositivo de 320 px de ancho

**Esperado:** todo legible, la barra inferior entra completa, sin scroll horizontal.

### 6.4 · Doble toque
1. Tocar dos veces rápido "Entrar" en el login, y "Guardar" donde haya

**Esperado:** una sola petición. El botón se deshabilita mientras trabaja.

### 6.5 · Sesión caducada
1. Logueado, borrar `frc.token` desde DevTools → Application → Local Storage (o Session Storage, si entraste sin «Mantenerme conectado»)
2. Navegar a otra pantalla

**Esperado:** el backend rechaza, se ve un error claro. **No** una pantalla en blanco ni un spinner infinito.

---

## Bloque 7 — Abrir y cerrar caja *(nuevo, sin probar)*

⚠️ **Nada de este bloque se probó contra el central real.** La apertura se
proxea a la filial y necesita que la sucursal tenga IP configurada. Desde el
2026-10-06 **la sucursal se elige en la pantalla** (bloque 76): en los casos
de abajo, «elegir maletín» supone haber elegido antes la sucursal.

### 7.1 · La pantalla carga
1. Operaciones → Caja → **Abrir caja**

**Esperado:** un tab por moneda, con las denominaciones que manda el servidor.
Las monedas inactivas o sin denominaciones **no** aparecen. El selector de
maletín solo ofrece los que no están en uso por otra caja.

### 7.2 · El campo de cantidad no se mueve
1. Escribir `2` en una denominación y `250` en otra

**Esperado:** los campos quedan alineados. El total de la moneda, arriba,
sube en vivo. Ningún campo se desplaza mientras escribís.

### 7.3 · Cantidades inválidas
1. Escribir `-2` en una denominación
2. Escribir `2.7` en otra

**Esperado:** `-2` no suma nada; `2.7` cuenta como 2. Una cantidad negativa
restaría del arqueo sin verse en el total.

### 7.4 · Abrir sin maletín
1. Sin elegir maletín, tocar **Abrir caja**

**Esperado:** avisa que falta el maletín. No llama al servidor.

### 7.5 · Abrir con arqueo en cero
1. Elegir maletín, no contar nada, **Abrir caja**

**Esperado:** pregunta si querés abrir sin efectivo. **No lo bloquea** —una
caja nueva sin fondo inicial es legítima—.

### 7.6 · **Apertura real**
1. Elegir maletín, cargar un arqueo, **Abrir caja**, confirmar

**Esperado:** aviso de éxito y vuelta a la lista, con la caja nueva. Si el
central rechaza, un aviso rojo con el motivo — **nunca** "Caja abierta" sobre
una operación fallida.

> Si falla, mirá los logs del central: busca `ABRIR CAJA`. Los motivos
> habituales son sucursal sin IP o filial inaccesible.

### 7.7 · El maletín queda tomado
1. Volver a **Abrir caja**

**Esperado:** el maletín recién usado **ya no aparece** en la lista.

### 7.8 · Cierre con diferencia
1. Detalle de la caja abierta → **Cerrar caja**
2. Cargar un arqueo distinto al esperado

**Esperado:** mientras cargás se ve **Esperado** y **Diferencia**, la
diferencia en rojo cuando no es cero. Al confirmar, la diferencia que queda
registrada es la del backend, no la de la pantalla.

### 7.9 · Cerrar sin cargar nada
1. En el cierre, tocar **Cerrar caja** sin contar

**Esperado:** avisa que falta el arqueo. A diferencia de la apertura, acá sí
se bloquea: cerrar sin contar haría la diferencia incalculable.

---

## Bloque 8 — Mi trabajo *(nuevo)*

### 8.1 · Las cinco pestañas
1. Inicio → **Mi trabajo**

**Esperado:** el orden es Marcación · Vales · Recibos · Vacaciones ·
Solicitudes, y abrir la pantalla dispara **una** consulta, no cinco: solo se
carga la pestaña activa. A 360 px de ancho las cinco se pueden alcanzar.
El resumen de arriba muestra saldo de vacaciones, vales pendientes y último
recibo.

### 8.2 · Cargar más
1. Ir a Marcación con un funcionario con más de 30 jornadas
2. Bajar hasta el final y tocar **Cargar más**

**Esperado:** se agregan filas al final, sin repetir las que ya estaban y sin
volver a cargar la lista desde arriba. Cuando ya no hay más, el botón
desaparece. Con menos filas que el tamaño de página el botón **no aparece**:
es lo correcto, no un bug.

### 8.3 · Solicitar un vale
1. Vales → **Solicitar vale** (ocupa todo el ancho)
2. Cargar monto y motivo, confirmar

**Esperado:** el diálogo se llama **Pedir vale**, sin casilla de adelanto; avisa
**Vale solicitado** y aparece en la lista como **Vale**, **Solicitado**.
El campo de importe muestra `₲` sin pisar la etiqueta, sin texto de ayuda. Sin motivo,
**Solicitar** queda deshabilitado.

### 8.4 · Solicitar vacaciones
1. Vacaciones → **Solicitar vacaciones**, elegir un rango

**Esperado:** un rango invertido se rechaza **antes** de ir al servidor.

### 8.5 · Ver un recibo
1. Recibos → tocar un recibo pagado

**Esperado:** abre el PDF. Solo se listan los **pagados**.

### 8.6 · Pedir un vale con datos sin cargar
1. Con un funcionario sin contacto de emergencia ni ubicación, Vales → **Solicitar vale**
2. Completar y guardar

**Esperado:** antes del pedido se abre **Completá tus datos**, solo con lo que
falta (lo ya cargado viene puesto). **Guardar** se habilita recién con todo
cargado, y al guardar sigue con el pedido del vale. Cancelar no pide nada.
Pasa aunque el central tenga `VALE_EXIGIR_DATOS` apagado. Los obligatorios son
documento, teléfono, nacimiento, sexo, dirección, ciudad, nombre y teléfono de
emergencia, foto de perfil y ubicación; el correo es opcional.

### 8.7 · La ubicación con el GPS (también en iPhone)
1. Tocar **Estoy en mi casa: usar mi ubicación** y aceptar el permiso
2. Repetir con el permiso negado
3. Repetir lejos de una ventana, con el GPS marcando más de 80 m

**Esperado:** 1, mientras busca muestra un recuadro con el avance (aunque
tardes en aceptar el permiso, no se agota); al tomarla, un snack **Ubicación
detectada correctamente**, y **Ver en el mapa** abre el punto.
2, dice que revises el permiso y ofrece marcarla en el mapa. 3, el central la
rechaza y pide esperar unos segundos o acercarse a una ventana.

### 8.8 · El vale pedido con la red cortada
1. Pedir un vale y cortar la red al tocar **Solicitar**
2. Volver la red, tocar **Solicitar vale** y mandar lo mismo

**Esperado:** el pedido vuelve cargado y en la lista queda **un solo** vale.

### 8.9 · Corregir mis datos
1. Mi cuenta → Mis datos → **Editar mis datos**

**Esperado:** deja cambiar sexo, dirección, ciudad (una lista para tocar, sin
escribir; abre con la guardada), contacto de emergencia y ubicación. Con la casa
ya guardada dice **Ubicación guardada** y los botones del GPS y del mapa
aparecen recién con **Cambiar mi ubicación**. Sin cambios, **Guardar**
queda deshabilitado. No ofrece **Sacar foto** si ya hay foto, ni el correo si ya hay uno:
los cambia RRHH. Tampoco el documento, ni el teléfono y el nacimiento ya
cargados. Un teléfono de emergencia de menos de 6 números avisa y no deja
guardar. Con un usuario que no es funcionario el botón no aparece.

### 8.10 · El aviso de datos incompletos
1. Con un funcionario al que le falta algo, abrir **Inicio**
2. Tocar **Completar mis datos**
3. Completar todo (foto con la cámara frontal, ciudad tocándola en la lista) y guardar

**Esperado:** 1, la tarjeta **Completá tus datos**, en amarillo de alerta, dice
qué falta, y **Cuenta** (barra de abajo o riel) lleva un punto rojo. 2, lleva a
Mi cuenta, con el mismo aviso y el botón. 3, la foto se ve redonda en Mi
cuenta y en el legajo del escritorio. En Mi cuenta arranca **siempre oculta**:
**Ver mi foto** la muestra y **Ocultar foto** la vuelve a esconder; la tarjeta de Inicio y el punto de Cuenta desaparecen apenas se guarda. Contra
un central sin estos datos la tarjeta no aparece.

### 8.11 · Marcar la casa en el mapa
1. Tocar **No estoy en mi casa: marcarla en el mapa**
2. Escribir el barrio o la ciudad, **sin** tocar buscar en el teclado, y elegir un resultado
3. Arrastrar el mapa (o tocar un punto) hasta dejar el pin sobre la casa
4. Tocar **Esta es mi casa** y guardar

**Esperado:** abre a pantalla completa. Con la casa ya cargada arranca ahí; sin
casa dice **Buscando dónde estás…** y se acerca solo a las calles de donde está
el teléfono (si ya moviste el mapa, no salta). Sin permiso de ubicación avisa
que escribas el barrio arriba. Los
resultados aparecen solos un par de segundos después de dejar de escribir. Lejos
(zoom bajo) **Esta es mi casa** está deshabilitado y pide acercar. El aviso
sale el snack **Ubicación marcada correctamente**, y el legajo
del escritorio dice **Marcada a mano en el mapa** con la fecha.

### 8.11b · Las capas y la coordenada del mapa
1. Abrir el mapa de la casa y mirar con qué mapa arranca
2. Tocar el botón de capas (arriba a la derecha) y elegir **Satelital + Nombres**, después **OpenStreetMap**
3. Acercar hasta ver las casas y mover el mapa
4. Tocar **Esta es mi casa**, y en el formulario tocar **Ver en el mapa**

**Esperado:** arranca en **Google Maps**. Cada capa se dibuja sin mover el punto, y la
satelital se sigue viendo al máximo acercamiento (nunca un cartel gris).
El pin lleva una casa. Abajo del mapa se ve la coordenada, que cambia al mover
el mapa. La misma coordenada queda en el formulario, y Google Maps abre
en ese punto.

### 8.12 · El vale rechazado o pagado
1. Pedir un vale; en el escritorio, RRHH → Vales → **Rechazar** con un motivo
2. Abrir Vales en la app, y Notificaciones
3. Pedir otro y pagarlo en el escritorio

**Esperado:** 1 y 2, el vale dice **Rechazado** debajo del monto, y abajo, a
todo el ancho de la tarjeta, **Motivo:** y el texto, y llega el aviso **Vale rechazado** con el monto y el motivo. 3, el vale queda
**Confirmado** y llega **Vale pagado**. Un vale anulado (sin motivo) sigue
diciendo **Anulado** y no avisa.

### 8.13 · RRHH aprueba menos de lo pedido
1. Pedir un vale; en el escritorio, RRHH → Vales → **Cambiar monto** y poner uno menor
2. Abrir Vales en la app
3. Pagar el vale y abrir Notificaciones

**Esperado:** 2, la tarjeta muestra el monto aprobado y debajo de la fecha
**Pediste** con el original; el cambio no avisa. 3, el aviso dice los dos montos.


### 8.14 · Otras solicitudes
1. Solicitudes → **Nueva solicitud**; elegir cada tipo
2. Enviar un **Permiso** con detalle; tocar **Enviar** dos veces seguidas
3. En el escritorio, RRHH → Pedidos de funcionarios: **Rechazar** con un motivo
4. Abrir Solicitudes en la app, y Notificaciones
5. Vacaciones, con un pedido de vacaciones hecho
6. Volver a Inicio; entrar a Mi trabajo; salir y volver a entrar

**Esperado:** 1, Uniforme, Constancia de trabajo y Otro no piden fechas;
Permiso pide desde y hasta; Cambio de horario, desde cuándo; Reclamo de
marcación, el día, que no puede ser futuro. Sin detalle, **Enviar** queda
deshabilitado. 2, queda **un** pedido, **Pendiente**. 3 y 4, la tarjeta dice
**Rechazado** y abajo, a todo el ancho, **Respuesta:** y el motivo; el aviso
dice solo **RRHH respondió tu pedido**, sin el tipo ni la respuesta, y no deja
comentar. 5, debajo del saldo, el pedido con sus fechas y su estado. 6, con
una respuesta que todavía no se vio, el acceso **Mi trabajo** de Inicio lleva
un punto rojo (aparece solo en menos de un minuto, sin recargar) y Mi trabajo
abre directo en
**Solicitudes**; al volver a entrar abre en Marcación, hasta que RRHH responda
otro pedido. Si se toca otra pestaña antes de que cargue, no salta: queda un
punto rojo en **Solicitudes**.

---

## Bloque 9 — Mis finanzas *(nuevo)*

### 9.1 · El resumen de crédito
1. Inicio → **Mis finanzas**

**Esperado:** Límite, Utilizado y Disponible. `Disponible = Límite −
Utilizado`, y si es negativo sale en rojo. El **Disponible** es el mismo saldo
que ve la caja. Una compra ya descontada en una liquidación **aprobada** no
cuenta como utilizada, aunque en la lista siga **Abierto** hasta que se pague.

### 9.1.1 · El crédito vuelve al aprobar la liquidación *(el que importa)*
1. Con un funcionario con compras a crédito, anotar el disponible en Inicio, en
   la tarjeta de Mis finanzas y en su detalle
2. En el desktop, aprobar su liquidación del mes y recargar la app
3. Volver la liquidación a borrador y recargar

**Esperado:** en 2 el disponible sube en los tres lugares lo que se descontó,
igual que el saldo que ve la caja. En 3 vuelve al valor de 1. Las compras
siguen **Abierto** todo el tiempo.

### 9.2 · Páginas numeradas
1. Con más de 10 convenios abiertos, ir al pie de la lista

**Esperado:** `1 / N · X items` y las flechas. Avanzar trae convenios
distintos; la flecha de atrás está deshabilitada en la primera página.

### 9.3 · Historial
1. Tocar la pestaña **Historial**

**Esperado:** aparecen **todos** los convenios, no solo los abiertos —también
finalizados y cancelados—, y la paginación vuelve a la página 1.

> ⚠️ Requiere el central con el fix de `estado` nulo en
> `ventaCreditoPorClientePage`. Sin él, el Historial sale vacío.

### 9.4 · Detalle de la venta
1. En cualquier convenio, **Ver detalle**

**Esperado:** los ítems de la venta con cantidad, precio y total. Abre la
venta de **esa** sucursal: el id de venta se repite entre filiales.

### 9.5 · Confirmar por QR — **en el teléfono**
1. `adb reverse tcp:4300 tcp:4300`, abrir `http://localhost:4300` en el Android
2. Mis finanzas → **Confirmar compra por QR**, dar permiso a la cámara
3. Que alguien genere el QR del convenio desde el desktop y apuntar

**Esperado:** marco de guía, botón de linterna si el teléfono la tiene, y al
leer el código la pantalla vuelve con «Compra confirmada». En el desktop la
venta se cierra sola.

Probar también los rechazos: escanear el código de barras de un producto
(«no es de esta aplicación»), y el QR generado para otra persona («fue
generado para otra persona»). **Ninguno de los dos debe llamar al servidor.**

> Sin `adb reverse` no funciona: `getUserMedia` exige HTTPS o `localhost`.
> Servir por IP de red no alcanza.

### 9.6 · Cargar el código a mano
1. En el escáner, tocar **Ingresar a mano**

**Esperado:** el campo abre **con el teclado desplegado**. El código escrito
pasa por las mismas validaciones que el escaneado.

### 9.7 · Funcionario sin convenio
1. Entrar con un usuario cuya persona no sea cliente

**Esperado:** «No tenés convenio» explicando por qué, no un error ni una
lista en blanco.

---

## Bloque 10 — Escáner: la vía de ZXing — ✅ **PASÓ** (Safari en Mac, 2026-08-05)

> Los 6 casos en verde. **Queda verificado que ZXing carga, arranca y lee en un
> navegador sin `BarcodeDetector`** — que era el riesgo abierto del soporte de
> iOS. Lo que resta es lo propio del dispositivo: bloque 11.

**Safari de escritorio tampoco tiene `BarcodeDetector`.** Es el mismo motor de
render que iOS y toma exactamente la misma rama del código. Así que la vía que
en Android nunca corre —la única sin verificar en un navegador real— **se
puede ejercitar sin un iPhone**.

Lo que esto **sí** cubre: que ZXing cargue, que arranque, que lea un código
real, que corte bien al cerrar, y que la Mac **no** se confunda con iOS.
Lo que **no** cubre: nada de lo específico de iOS —pantalla táctil, cámara
trasera, PWA instalada sin barra de direcciones, visor de PDF de iOS—. Eso es
el bloque 11 y queda pendiente.

Con `npm start` andando, abrir `http://localhost:4300` **en Safari**.

### 10.1 · ZXing arranca y lee
1. Mis finanzas → **Confirmar compra por QR**
2. Dar permiso a la cámara de la Mac
3. Mostrarle un QR de convenio a la webcam — sirve el generado desde el
   desktop, o la pantalla del teléfono con el QR

**Esperado:** se ve la imagen de la webcam con el marco de guía, y al mostrar
el código **lo lee**.

> Si queda en «Abriendo la cámara…» o cae en la carga manual, **la vía de
> ZXing no arrancó** y ningún iPhone va a poder escanear. Es el fallo que más
> importa encontrar de todo el bloque, y por eso vale hacerlo hoy.

### 10.2 · La cámara se suelta
1. Después de leer el código, mirar el led verde de la webcam

**Esperado:** se apaga solo. Si queda prendido, ZXing sigue leyendo con el
diálogo ya cerrado.

### 10.3 · Sin linterna, sin botón
1. Volver a abrir el escáner y mirar la barra de arriba

**Esperado:** **no** hay ícono de linterna. Una webcam no tiene flash: el
botón tiene que no existir, no aparecer apagado ni sin efecto.

### 10.4 · Los rechazos del QR
1. En el escáner, **Ingresar a mano**
2. Escribir `7840001234567` y confirmar
3. Repetir con `frc-3-VENTA_CREDITO-99-0--clave-1770000000000`

**Esperado:** «Ese código no es de esta aplicación» y «Ese QR fue generado
para otra persona». *(Verificado ya en Chrome; acá se confirma que el camino
manual de Safari llega al mismo lugar.)*

### 10.5 · La Mac no es iOS
1. En Mi trabajo → Recibos, abrir un recibo pagado

**Esperado:** abre en **pestaña nueva**, como en Chrome. Si en cambio navega
en la misma pestaña, la Mac se está detectando como iOS y el `maxTouchPoints`
que distingue un iPad de un Mac no está funcionando.

### 10.6 · Que no se haya roto Chrome
1. Repetir 10.1 y 10.5 en Chrome

**Esperado:** igual que siempre. Chrome usa `BarcodeDetector`, no ZXing: es el
caso de regresión de todo este cambio.

---

## Bloque 11 — iOS real *(pendiente: hace falta un iPhone o iPad)*

Requiere el dispositivo y la app por **HTTPS** — `adb reverse` es solo
Android—. Sirve un túnel: `cloudflared tunnel --url http://localhost:4300`.

### 11.1 · Escanear en Safari de iOS
Igual que 10.1, en el iPhone.
**Esperado:** además de leer, usa la **cámara trasera**, no la frontal.

### 11.2 · Escanear con la PWA instalada
1. **Compartir → Añadir a inicio**, abrir desde el ícono, repetir 11.1

**Esperado:** igual. La app instalada es el caso más restrictivo: si algo se
rompe, se rompe acá.

### 11.3 · Un recibo en PDF desde la PWA instalada
1. Mi trabajo → Recibos → tocar un recibo pagado

**Esperado:** el PDF abre **dentro de la app**, no salta a Safari, y el gesto
de volver regresa a la lista.

> Es el caso que motivó todo el camino aparte del PDF. Si salta a Safari y
> deja la app, o si al volver la app arranca de cero, hay que ir a un visor
> propio con el PDF embebido: reportalo así.

### 11.4 · El mismo recibo en Safari de iOS sin instalar
**Esperado:** pestaña nueva. Si Safari bloquea el popup, navega en la misma
con un aviso, y el botón de atrás vuelve.

### 11.5 · Linterna
1. Con poca luz, tocar el ícono del rayo

**Esperado:** prende el flash y el ícono queda marcado.

### 11.6 · Códigos de balanza *(el que decide si el escaneo por cámara sirve)*
1. Apuntar a una **etiqueta térmica de balanza** de prefijo `20`, de las
   gastadas que están en circulación

**Esperado:** lee el EAN-13 completo. La lógica de peso (`barcodeUtils.ts`) no
cambió; lo que se prueba es que el motor lea la etiqueta real.

> Probarlo en un **equipo viejo de sucursal**, no en un teléfono bueno. Si no
> rinde, la salida conocida son los lectores Bluetooth HID, que se comportan
> como teclado y funcionan igual en el navegador.

### 11.7 · Regresión en Android
1. Repetir 11.3 y 11.4 en el Android

**Esperado:** igual que antes — pestaña nueva, descarga si está bloqueada.

---

## Bloque 12 — Buscar producto — ⚠️ **REPASAR**

> Los 6 casos pasaron en Android el 2026-08-05, **pero la pantalla cambió
> después**: la lista ahora usa cards expandibles con menú `⋮`, el stock sale
> de una sola consulta y la presentación se rotula `Cantidad: N (Nombre)`.
> Hay que correr 12.1 a 12.6 de nuevo, más 12.7 a 12.9.

Verificado por mí contra tu base: búsqueda por texto (10 resultados de
«coca»), por código (`7840058000750` → un solo resultado), paginación
(10 → 20 sin repetidos), stock, y un pesable real
(`2010007015003` → CHORTI PUNTA DE PECHO, 1,500 kg × ₲ 67.000 = ₲ 100.500).
Lo que sigue es lo que no pude cubrir.

### 12.1 · Escanear un producto de verdad
1. En el Android con `adb reverse tcp:4300 tcp:4300`, ir a **Buscar**
2. Tocar el ícono de escanear y apuntar a un código de barras real

**Esperado:** encuentra el producto y lo muestra solo. El texto del campo
queda con el código escaneado.

### 12.2 · Escanear una etiqueta de balanza
1. Escanear una etiqueta térmica de balanza (prefijo `20`)

**Esperado:** aparece el panel **Producto pesado** con el peso en kilos, el
precio por kilo y el total. El peso lleva **coma** decimal —`1,500 kg`—, no
punto.

> Si el producto no aparece, fijate si el código interno de 5 dígitos está
> cargado en el sistema: el código completo de balanza casi nunca lo está, y
> la búsqueda cae al interno.

### 12.3 · Un código que no existe
1. Escribir un código inventado, por ejemplo `9999999999999`, y buscar

**Esperado:** «Sin resultados» diciendo qué se buscó — no una lista vacía ni
un error.

### 12.4 · Buscar por descripción con varias palabras
1. Escribir algo como `coca 2l` y buscar

**Esperado:** trae resultados por descripción. Un texto con espacios **no** se
trata como código.

### 12.5 · Cargar más
1. Buscar algo con muchos resultados y bajar al final

**Esperado:** el botón trae 10 más, sin repetir los de arriba y sin volver al
principio de la lista. Con menos de 10 resultados el botón **no aparece**.

### 12.6 · Expandir un producto
1. Tocar la card de un resultado

**Esperado:** se abre mostrando sus presentaciones, cada una como
**`Cantidad: 1 (UNIDAD)`** con su código y su precio. El chevron gira. Las
presentaciones se piden recién al abrir, no antes.

### 12.7 · Stock por sucursal *(nuevo)*
1. Tocar el `⋮` de cualquier producto → **Ver stock por sucursal**

**Esperado:** la lista de sucursales con su existencia, **de una sola vez**.
`SERVIDOR` **no** aparece: no es un local. Una sucursal sin movimientos sale
en `0`. Las negativas van en rojo — así están en la base, no es un error. La
cantidad va **sin decimales**, salvo que el producto sea de balanza, donde van
tres (`7,500` kg).

### 12.8 · El stock en la card *(necesita un usuario de sucursal real)*
1. Entrar con un usuario cuya sesión **no** esté en el SERVIDOR
2. Buscar y expandir un producto

**Esperado:** la card muestra `Stock N` de esa sucursal, y cada presentación
el suyo convertido —una caja de 12 muestra la doceava parte—. Con el usuario
de siempre, que está en el SERVIDOR, **no debe aparecer stock en ningún
lado**.

> Es el caso que no pude verificar: mi sesión está en la sucursal `0`.

### 12.9 · Buscar mientras carga *(nuevo)*
1. Buscar algo, y **antes de que termine**, escribir otra cosa y buscar

**Esperado:** gana la última búsqueda. La primera no debe pisar los
resultados aunque conteste después.

---

## Bloque 13 — Devoluciones *(nuevo)*

### 13.1 · Cargar una devolución
1. Operaciones → **Devoluciones** → *Nueva devolución*
2. Elegir la sucursal de origen
3. **Agregar producto**, buscar uno, expandirlo y tocar una presentación
4. Cargar cantidad y motivo, **Agregar**

**Esperado:** la fila aparece con su cantidad y su motivo. El resumen de
arriba suma productos y unidades.

> El selector de sucursal **no ofrece SERVIDOR ni COMPRAS**: no tienen
> depósito. Tampoco las sucursales cerradas.

### 13.1.1 · A quién va: con proveedor *(nuevo)*
1. En *Nueva devolución*, sin tocar «A quién va», agregar un producto

**Esperado:** **Guardar** sigue deshabilitado y debajo dice «Elegí si la
devolución va a un proveedor o sin proveedor». No hay opción elegida de
entrada.

2. En «A quién va» elegir **Con proveedor**
3. Escribir parte del nombre de un proveedor y **Buscar** (o Enter)
4. Tocar uno de la lista

**Esperado:** al elegir «Con proveedor» aparece el buscador y el texto de
abajo pasa a «Elegí el proveedor al que se le devuelve». Tras tocar uno, queda
el nombre con **Cambiar** al lado, el texto desaparece y **Guardar** se
habilita. Con un nombre que no existe: aviso «Ningún proveedor con ese nombre».

### 13.1.2 · A quién va: sin proveedor *(nuevo)*
1. Con un proveedor ya elegido, cambiar «A quién va» a **Sin proveedor**
2. Volver a **Con proveedor**

**Esperado:** en «Sin proveedor» el buscador desaparece y se puede guardar sin
más. Al volver a «Con proveedor» el proveedor de antes **no** está: hay que
elegirlo de nuevo.

### 13.1.3 · Lo elegido queda a la vista *(nuevo)*
1. Guardar una devolución con proveedor y otra sin proveedor
2. Mirar el detalle de cada una y después la lista de Devoluciones

**Esperado:** el detalle muestra **Tipo** («Con proveedor» / «Sin proveedor»)
y, en la primera, el nombre del proveedor. En la lista, cada fila dice el
proveedor o «Sin proveedor» entre la sucursal y la fecha. En el escritorio, la
primera aparece con ese proveedor y tipo CON PROVEEDOR.

> Si se eligió mal, se corrige **desde el escritorio y mientras siga
> Pendiente**: el teléfono no edita una devolución ya guardada.

### 13.1.4 · Elegir el lote de un producto con control de lote *(nuevo)*
> Necesita un central con la migración `V249.3`. Contra uno anterior, guardar
> un ítem **con lote elegido** falla; sin elegir lote, guarda igual.

1. En *Nueva devolución*, agregar un producto **con control de lote**
2. En el diálogo del ítem, tocar **Elegir lote**

**Esperado:** en lugar del campo de texto «Lote» hay un botón. Abre el
buscador de lotes del producto («Lote que se devuelve»), con el saldo de cada
uno en la sucursal de origen; lista también los lotes sin saldo y los
bloqueados.

3. Tocar un lote

**Esperado:** el diálogo muestra «Lote <número>» con **Quitar**, el botón pasa
a «Cambiar lote» y el vencimiento se completa con el del lote si estaba vacío.

4. Agregar, guardar la devolución y **separarla**

**Esperado:** en el detalle, el ítem dice el lote. En el escritorio, *Stock por
lotes* de ese producto muestra el saldo de **ese** lote bajado en la cantidad
devuelta (en unidades).

5. Repetir con otro ítem del mismo producto **sin** elegir lote

**Esperado:** debajo del botón dice «Sin lote elegido, la baja sale del que
vence primero», y al separar baja el saldo del lote de vencimiento más próximo.

6. Agregar un producto **sin** control de lote

**Esperado:** el campo «Lote» sigue siendo de texto libre, como antes.

### 13.2 · El motivo dice a dónde va la pérdida
1. En el diálogo del ítem, cambiar entre motivos

**Esperado:** debajo del selector cambia el texto entre «se le puede reclamar
al proveedor» y «la pérdida es de la empresa», según el motivo.

### 13.3 · Escanear en vez de buscar
1. En **Agregar producto**, tocar el ícono de escanear y leer un código

**Esperado:** encuentra el producto. Con una **etiqueta de balanza**, la
cantidad viene cargada con el peso y no hay que escribirla.

### 13.4 · Salir sin guardar
1. Con productos cargados, tocar el botón de volver

**Esperado:** pregunta antes de salir. Sin productos, sale directo.

### 13.5 · Guardar
1. **Guardar**

**Esperado:** aviso de éxito y va al detalle de la devolución recién creada,
en estado **Pendiente**. Volver desde ahí **no** debe regresar al formulario.

### 13.6 · Separar e imprimir etiqueta
1. En el detalle de una devolución **Pendiente**, *Separar e imprimir etiqueta*
2. Confirmar

**Esperado:** pasa a **Separado** y se abre el PDF de etiquetas. Si el PDF
falla, la devolución igual quedó separada y se avisa aparte.

> El botón **solo aparece en Pendiente**. En cualquier otro estado no está:
> el resto de las transiciones las hacen otras pantallas que no están
> portadas.

### 13.7 · Historial y filtros
1. Volver a Devoluciones y recorrer las pestañas Pendientes / Separadas / Todas

**Esperado:** cada una trae lo suyo, con «Cargar más» de a 10. Tocar una
abre su detalle.

---

## Bloque 14 — Venta con tarjeta *(nuevo)*

> Requiere la función **habilitada en el central** y una **caja abierta**.
> Sin caja, la pantalla lo dice y no deja escanear.

### 14.1 · El guard
1. Operaciones → **Venta con tarjeta**

**Esperado:** entra. Volver y entrar de nuevo debe ser **instantáneo** — el
flag queda cacheado 5 minutos.

### 14.2 · Sin caja abierta
1. Entrar sin tener caja abierta

**Esperado:** «Sin caja abierta» explicando por qué, y **no** aparece el
botón de escanear.

### 14.3 · Escanear el cupón
1. Con caja abierta, **Escanear cupón** y leer el QR del punto de venta

**Esperado:** va al registro con la venta y el monto ya cargados.

### 14.4 · El QR de otra caja se rechaza *(el más importante)*
1. Escanear un QR generado desde **otra** caja

**Esperado:** «Este QR pertenece a otra caja…» y **no** navega. Es lo que
impide que un cupón se impute a la caja equivocada y descuadre dos arqueos.

### 14.5 · Registrar
1. Cargar código de autorización y número de boleta, **Guardar**

**Esperado:** vuelve a la lista y el cupón figura como **Registrado**. El
contador de «Sin registrar» baja en uno. El monto **no se puede editar**.

### 14.6 · Los dos campos son obligatorios
1. Dejar uno vacío

**Esperado:** el botón de guardar queda deshabilitado.

---

## Bloque 15 — Marcación *(nuevo)* — ⚠️ **5 de 9** (Claude en Chrome, `localhost` contra alpha, usuario MAURO, 2026-08-27)

> Necesita **HTTPS o `localhost`**: sin contexto seguro no hay GPS. En
> Android, `adb reverse tcp:4300 tcp:4300`.

> Corrido con automatización de navegador de escritorio, no un teléfono real.
> **Sin ejecutar: 15.5, 15.6, 15.7** (piden cambiar de sucursal o de usuario a
> mitad de sesión) **y 15.4** (no se pudo forzar "lejos": el navegador dio una
> ubicación real de escritorio, no simulable desde acá). El diálogo de
> verificación facial ("No tenés rostro registrado") intercepta cada marcación
> porque MAURO no tiene rostro cargado — se resolvió con "Marcar igual" en las
> dos veces que apareció, así que ese camino de faceless-fallback también
> quedó cubierto de paso.

### 15.1 · Estado del día — ✅ PASÓ
1. Inicio → **Marcación**

**Esperado:** muestra si estás en jornada y **un solo botón**, el de la
acción que corresponde. Nunca entrada y salida a la vez.

Con la jornada en "Fuera de jornada" apareció un solo botón, "Marcar
entrada".

### 15.2 · Permiso de ubicación — ✅ PASÓ (camino sin GPS)
1. Tocar el botón de marcar y aceptar el permiso

**Esperado:** el panel de ubicación muestra el avance y la precisión
(`±N m`). Si negás el permiso, ofrece marcar igual avisando que queda sin
GPS.

La primera marcación no consiguió ubicación ("No se pudo obtener la
ubicación") y ofreció el diálogo "Sin ubicación — ¿Marcar igual? Va a quedar
registrado sin GPS", que no bloquea. **No se probó** el camino con permiso
concedido y precisión mostrada en el primer intento — sí se vio en 15.8.

### 15.3 · Marcar entrada — ✅ PASÓ
1. Estando **en la sucursal**, marcar

**Esperado:** se registra, aparece la hora de entrada y el botón pasa a la
siguiente acción.

Registró «Entrada 27/08/2026 10:32», estado pasó a «En jornada» y la barra
inferior ofreció «Salir a almorzar» / «Marcar salida».

### 15.4 · Marcar lejos — sin probar
1. Marcar desde más de 80 m de la sucursal

**Esperado:** dice «Estás fuera de la sucursal» con la distancia y la
precisión, y ofrece solo **Volver a ubicar**. No hay «Marcar igual»: no se
marca nada. Desde el 29/10/2026 el límite es de **80 m**
(`DISTANCIA_MAXIMA_M`) y lo valida también el central. Ver el bloque 95.

No se pudo forzar una ubicación lejana desde el navegador de escritorio;
necesita un dispositivo real o GPS simulado.

### 15.5 · La sucursal se recuerda — sin probar
1. Elegir otra sucursal, salir de la pantalla y volver

**Esperado:** queda la última elegida.

### 15.6 · Y se borra al cerrar sesión — sin probar
1. Cerrar sesión, entrar con **otro usuario** e ir a Marcación

**Esperado:** **no** aparece la sucursal del usuario anterior.

### 15.7 · Salida de almuerzo — sin probar
1. Con la jornada abierta, tocar **«Salir a almorzar»** y después el retorno

**Esperado:** la jornada **no se cierra** con la salida de almuerzo; las
horas trabajadas siguen contando bien al volver.

### 15.9 · El almuerzo es opcional *(el que importa de esta tanda)* — ✅ PASÓ
1. Marcar entrada
2. Sin salir a almorzar, mirar la barra de abajo
3. Tocar **«Marcar salida»** (el rojo, no el de contorno)

**Esperado:** con la jornada abierta y el almuerzo sin marcar aparecen **dos
botones**: «Salir a almorzar» (contorno) y «Marcar salida» (relleno). Al tocar
el segundo la jornada **cierra**, y al volver a la pantalla ofrece «Marcar
entrada» — **no** «Volver del almuerzo».

El estado de arriba dice **«En jornada»** a secas mientras haya dos opciones,
no «falta marcar salida».

Confirmado tal cual: aparecieron los dos botones, se tocó «Marcar salida»
directo (sin pasar por «Salir a almorzar»), la jornada cerró («Fuera de
jornada», «Salida —» quedó con hora) y al recargar la pantalla ofreció
«Marcar entrada», nunca «Volver del almuerzo». Esta vez el navegador sí dio
ubicación real (±101.888 m) y la mutation se guardó **sin** el error
`Variable 'entity' has an invalid value: Expected type 'Int' but was
'Double'` — no se inspeccionó el payload de red crudo, pero el guardado
exitoso con una distancia real (no cero) es evidencia fuerte de que el fix
del ítem 1 de PR #25 funciona contra alpha.

> Antes de este cambio la primera salida del día se registraba siempre como
> salida de almuerzo, así que el retorno era obligatorio. Si volvés a ver
> «Volver del almuerzo» sin haber tocado «Salir a almorzar», es la regresión.

### 15.8 · Marcar con el GPS activo *(la regresión del tipo `Int`)* — ✅ PASÓ
1. Con permiso de ubicación **concedido**, esperar a que el panel muestre una
   distancia distinta de cero —alcanza con estar a unos metros— y marcar
2. Si aparece el aviso de «Estás lejos de la sucursal», confirmar

**Esperado:** la marcación **se registra**. No puede aparecer
`Variable 'entity' has an invalid value: Expected type 'Int' but was 'Double'`,
que es lo que salía cuando la distancia calculada viajaba con decimales.

> El caso solo se reproduce con GPS: negando el permiso la distancia no se
> manda y el error no aparece nunca. Por eso hay que **conceder** el permiso y
> esperar a ver los metros en pantalla antes de tocar el botón.

Se dio junto con 15.9: al marcar salida el navegador consiguió ubicación real
(±101.888 m, no cero) y la marcación se guardó sin el error de tipo. No se
inspeccionó el payload GraphQL crudo para confirmar el valor exacto que viajó
como `distanciaSucursalMetros`, solo el resultado observable (guardado
exitoso, sin diálogo de error).

---

## Bloque 16 — Notificaciones *(nuevo)* — ⚠️ **4 de 9** (Claude en Chrome, `localhost` contra alpha, usuario MAURO, 2026-08-27)

> Para que haya algo que ver hace falta un evento real: un retiro, una venta
> con stock negativo, una diferencia de maletín, o una solicitud de RRHH —
> esas ya notifican a los aprobadores.

> MAURO no tenía ninguna notificación (ni leída ni sin leer) en el momento de
> la prueba: **16.2, 16.3, 16.4 y 16.5 sin probar** por falta de datos, no por
> un defecto — hace falta un usuario con notificaciones reales o generar un
> evento que dispare una.

### 16.1 · Bandeja — ✅ PASÓ
1. Inicio → **Notificaciones**

**Esperado:** arranca en **Sin leer**. Cada fila muestra el mensaje y la
fecha, y las no leídas están marcadas.

Arrancó en «Sin leer» con el estado vacío correcto («Nada sin leer»). La
pestaña «Todas» también mostró su propio estado vacío («Sin notificaciones»)
en vez de quedar en blanco.

### 16.2 · Abrir marca como leída — sin probar (sin datos)
1. Tocar una notificación sin leer

**Esperado:** abre **Notificación** con el título, la fecha y el mensaje
entero, y el hilo de comentarios debajo. Al volver, esa fila ya no está en
«Sin leer». En un aviso de **vale pagado o rechazado** no hay comentarios.

### 16.3 · Comentar — sin probar (sin datos)
1. En el hilo, escribir un comentario y **Enviar**

**Esperado:** aparece en la lista con tu nombre y la hora.

### 16.4 · Responder — sin probar (sin datos)
1. Tocar **Responder** en un comentario, escribir y enviar

**Esperado:** la respuesta queda **indentada bajo ese comentario**.

2. Responder a una respuesta

**Esperado:** queda al mismo nivel que la anterior, **no más adentro**.

### 16.5 · Marcar todas — sin probar (sin datos)
1. Volver a la bandeja y **Marcar todas como leídas**

**Esperado:** «Sin leer» queda vacío.

### 16.6 · Preferencias — ✅ PASÓ
1. **Preferencias** desde la barra superior

**Esperado:** una fila por tipo. Las obligatorias —diferencia de maletín, por
ejemplo— aparecen **con el interruptor deshabilitado** y el texto «Siempre se
envía». No están escondidas. Ni ahí, ni en
la lista, ni en el mensaje aparece el botón flotante de escanear.

Confirmado: «Alerta de seguridad por nuevo dispositivo» y «Notificación de
compra a crédito propia» aparecen con el interruptor deshabilitado (gris,
marcado) y el texto «Siempre se envía» debajo, mezcladas en la lista — no
separadas ni ocultas.

### 16.7 · Apagar una opcional — ✅ PASÓ
1. Apagar un tipo opcional, salir y volver

**Esperado:** queda apagado. Si el servidor rechaza el cambio, el interruptor
vuelve a su posición y avisa.

Se probó al revés (prendiendo una que estaba apagada, «Alerta de diferencia
detectada en maletín») porque no había ninguna encendida a mano para apagar:
tocar el interruptor, navegar a Inicio y volver a Preferencias — el cambio
persistió. Se revirtió al terminar para no dejar la preferencia real de
MAURO modificada. **No se probó** el camino de rechazo del servidor (el
interruptor debe volver solo y avisar).

### 16.8 · El orden no cambia entre entradas — ✅ PASÓ
1. Anotar el orden de las filas
2. Volver atrás y entrar de nuevo a **Preferencias**, tres o cuatro veces

**Esperado:** **el mismo orden siempre**, alfabético por la etiqueta. El
central devuelve esta lista sin ordenar —la arma recorriendo un `HashMap`—, y
sin el orden del cliente los interruptores saltan de lugar entre una entrada y
la siguiente. Es el caso que más importa del bloque: apagar el interruptor
equivocado se hace justamente así.

Capturado el árbol de accesibilidad de la pantalla tres veces, navegando a
Inicio y volviendo entre cada captura: **las 15 filas salieron en el mismo
orden alfabético exacto las tres veces** (Alerta de diferencia… · Alerta de
factura… · Alerta de seguridad… · Alerta de venta… · Aviso de cambio… ·
Notificación de actualización… … Notificación de venta con pago por
transferencia).

### 16.9 · Ninguna fila queda sin texto — ✅ PASÓ
1. Recorrer toda la lista

**Esperado:** **cada fila dice qué avisa**, en castellano y sin guiones bajos.
No puede aparecer un `PRODUCTO_CREADO` crudo ni una fila vacía: cuando el
central no manda `descripcion`, la app usa su propia tabla de tipos.

Las 15 filas visibles para MAURO tienen texto legible en castellano, ninguna
en mayúsculas con guion bajo ni vacía.

> ⚠️ **Qué tipos aparecen lo decide el central, no la app.** La lista sale de
> cruzar los roles del usuario contra `notificacion_tipo_role`. Si falta un
> tipo que sí te llega como aviso —«producto creado», por ejemplo—, **no es un
> fallo de esta pantalla**: es el mapa de roles del central, que se corrige por
> migración. Reportarlo igual, indicando con qué usuario.

---

## Bloque 17 — Caja chica *(nuevo)*

> El alta de la solicitud está en el bloque 53
> (`/operaciones/gastos/nueva`). Para los casos de acá alcanza con al menos
> una solicitud existente, creada desde ahí o desde el desktop.

### 17.1 · Lista
1. Operaciones → **Caja chica**

**Esperado:** las solicitudes con su monto y su estado. La etiqueta y el color
del estado los manda el backend — si ves un estado que la app no conoce, está
bien que se muestre igual.

### 17.2 · Detalle
1. Tocar una solicitud

**Esperado:** montos solicitado, retirado, rendido y **a devolver**. Si tiene
rendición, aparece su propio estado aparte del estado de la solicitud.

### 17.3 · Escanear una solicitud
1. **Escanear solicitud** y leer el QR que muestra el funcionario

**Esperado:** abre el detalle de esa solicitud.

### 17.4 · Confirmar retiro *(el que mueve plata)*
1. En una solicitud sin retiro confirmado, **Confirmar retiro** y aceptar

**Esperado:** queda registrado con la fecha de retiro y el botón desaparece.

> El botón **solo aparece** si la solicitud no tiene retiro confirmado y hay
> token. Sin token no se puede confirmar: es lo que ata el retiro a esa
> solicitud y no a otra.

### 17.5 · Un código que no es de la app
1. En **Escanear solicitud**, cargar a mano `123456`

**Esperado:** «Ese código no es de esta aplicación», sin navegar.

---

## Bloque 18 — Transferencias *(nuevo)*

> Necesita el rol **`VER TRANSFERENCIA`** y transferencias existentes. Crear
> una es el bloque 51, y pide además `CREAR TRANSFERENCIA`.

### 18.1 · Los puntos de vista
1. Inicio → **Transferencias**

**Esperado:** pestañas **Mías · Salen · Llegan · Todas**, y se entra por
«Mías» (bloque 81). «Salen» trae las que todavía están del lado del origen;
«Llegan», las que ya están del lado del destino.

### 18.2 · Detalle con las cuatro etapas *(lo que importa)*
1. Abrir una transferencia que ya haya avanzado

**Esperado:** por cada producto, una línea por etapa: **Pedido · Preparado ·
Despachado · Recibido**, con su cantidad.

> Si se pidieron 10 y llegaron 7, tenés que poder ver **en qué etapa** se
> perdieron. Si ves una sola cifra, el port perdió la trazabilidad y hay que
> reportarlo.

### 18.3 · Las etapas que no pasaron no aparecen
1. Abrir una transferencia recién creada

**Esperado:** solo la línea **Pedido**. Las otras tres **no** deben figurar
en cero: todavía no ocurrieron.

### 18.4 · La presentación de cada etapa
1. Buscar un ítem pedido en cajas y despachado en unidades

**Esperado:** cada línea muestra su propio `× N`. Sin eso, 2 cajas y 24
unidades parecen una diferencia y no lo son.

### 18.5 · Tu rol
1. Mirar «Tu rol» en el detalle

**Esperado:** dice si estás en origen, en destino, en los dos, o si es solo
consulta — y coincide con lo que la transferencia realmente es para tu
sucursal.

---

## Bloque 19 — Inventario *(nuevo)* — ❌ **19.2 sigue roto contra alpha** (Claude en Chrome, MAURO, 2026-08-27)

> Necesita el rol **`VER INVENTARIO`** y una toma existente: la PWA todavía
> no crea inventarios.

### 19.1 · Lista — ✅ PASÓ
1. Inicio → **Inventario**

**Esperado:** tus inventarios, del más reciente al más viejo, con su estado.

Mostró la toma abierta `SUC. CENTRAL · ZONA #2334` (26/08/2026) con su
estado «Abierto».

### 19.2 · El detalle abre *(el que importa)* — ✅ **PASÓ tras el fix** (retest 2026-08-27, más tarde el mismo día)
1. Abrir cualquier inventario de la lista

**Esperado:** carga el resumen. **No** aparece «No se pudieron cargar los
datos» con un texto de `Validation error of type FieldUndefined`.

> Es la regresión de esta corrección: la consulta pedía `producto` y
> `creadoEn` sobre `InventarioProducto` y `copiedFromItemId` sobre el ítem,
> tres campos que el central no tiene. Con uno solo que sobre, el central
> rechaza la consulta **entera** y la pantalla no muestra nada.

**Reproducido tal cual primero**, el 2026-08-27 por la mañana, al abrir la
toma #2334: pantalla completa de error, `Validation error of type
FieldUndefined: Field 'lote' in type 'InventarioProductoItem' is undefined @
'inventario/inventarioProductoList/inventarioProductoItemList/lote'`.

No era un campo viejo sin limpiar — era el campo **nuevo** de PR #26 (conteo
por lote, `inventarioPorIdQuery` en
`src/app/graphql/inventario/graphql-query.ts:43`), pedido sin chequear si el
central de destino tenía la migración `V203.5`
(`V203.5__add_lote_to_inventario_producto_item.sql`). El branch de backend
pareado, `claude/recepcion-numero-lote-3tfwat`, no estaba mergeado a
`develop` del central en ese momento — verificado con
`git merge-base --is-ancestor`.

**Se mergeó esa mitad de backend a `develop` del central el mismo día**, y al
reabrir la toma #2334 el detalle **cargó sin error**: estado «Concluido»,
sucursal SUC. CENTRAL, 1 zona concluida, 2 ítems contados, 2 revisados, 2 con
diferencia. Confirmado también con `git merge-base --is-ancestor` sobre
`origin/develop` del central tras el merge.

### 19.3 · Resumen del conteo — ✅ PASÓ (retest)
1. Abrir uno con ítems contados

**Esperado:** zonas, concluidas, ítems contados, revisados, con diferencia y
**diferencia total con signo** — `+` sobrante, `−` faltante. Ya no hay línea
«Arrastrados»: el central no guarda de dónde se copió un ítem.

La toma #2334 mostró Zonas: 1, Concluidas: 1, Ítems contados: 2, Revisados:
2, Con diferencia: 2, Diferencia total: **+11** (con signo). Sin línea
«Arrastrados».

### 19.4 · Una card por zona — ✅ PASÓ (retest)
1. Mirar la lista de abajo

**Esperado:** el título de cada card es la **zona** y abajo el sector — no un
nombre de producto ni la palabra «Producto» repetida. Cada una con su
diferencia al costado, en rojo si es negativa, y al pie `N de M contados`.

La card mostró título «b1» (zona), subtítulo «estante b» (sector), `+11` al
costado y «2 de 2 contados · Concluido» al pie. Al ser diferencia positiva no
se pudo confirmar el color rojo para el caso negativo.

⚠️ **Bloques 39-47 siguen sin poder probarse en su mayoría**: la toma #2334
—la única alcanzable en alpha— quedó **Concluida** (`Fin: 27/08/2026 13:51`)
antes de este retest, probablemente por trabajo real de otra persona o del
propio usuario. Los bloques que necesitan una toma **abierta** con zonas
activas (conteo por lote, agregar producto, concluir zona, etc.) siguen
necesitando que alguien abra una toma nueva de prueba.

### 19.5 · Finalizar
1. En un inventario **Abierto**, *Finalizar inventario*

**Esperado:** la confirmación **dice cuántos ítems tienen diferencia y cuánto
suma** antes de aplicar. Al confirmar, el inventario pasa a Concluido.

> Finalizar **aplica las diferencias al stock**. Lo que quedó sin contar entra
> como diferencia: no es solo cerrar la toma.

---

## Bloque 20 — Recepción de mercadería *(nuevo)*

> Necesita una **nota de recepción cargada desde el desktop** para un
> proveedor, y una sucursal **con depósito**. Sin nota no hay nada que
> recibir: la PWA no crea notas.

### 20.1 · Sucursal por escaneo
1. Operaciones → **Recepción de mercadería** → *Nueva recepción*
2. *Escanear el cartel* y leer el QR de una sucursal

**Esperado:** queda elegida esa sucursal. Con un QR que no sea del sistema
avisa que no es de una sucursal.

### 20.2 · Una sucursal sin depósito se rechaza
1. Abrir el selector *O elegila de la lista*

**Esperado:** **no aparecen** `SERVIDOR` ni `COMPRAS`. Si se escanea el QR de
una virtual, avisa que no tiene depósito y no la toma.

### 20.3 · Nota ya recibida *(el que importa)*
1. Elegir sucursal y proveedor
2. Cargar el número de una nota **ya recibida y finalizada** en esa sucursal

**Esperado:** avisa que ya se recibió, **con el número de recepción**, y dice
que hay que reabrir esa en vez de crear otra. La nota **no** se agrega.

> Crear una segunda recepción de la misma nota duplica movimientos de stock y
> costos. Es el chequeo más caro de este circuito.

### 20.4 · La misma nota dos veces
1. Agregar una nota válida y volver a cargar el mismo número

**Esperado:** avisa que ya está en la lista y no la duplica.

### 20.5 · Moneda y cotización
1. Con las notas cargadas, mirar la sección **Moneda**

**Esperado:** viene la moneda de la nota. Si es **guaraníes**, no pide
cotización. Si se elige una moneda extranjera, **aparece el campo cotización y
el botón de iniciar queda deshabilitado** hasta completarlo.

> En la app Android esto era `1.0` fijo y sin preguntar: una nota en dólares
> se cargaba como si fueran guaraníes.

### 20.6 · Iniciar
1. *Iniciar recepción* y confirmar

**Esperado:** dice cuántas notas y en qué sucursal, y al confirmar abre el
detalle con los productos a verificar.

### 20.7 · Verificar un producto completo
1. Tocar un producto → cargar la cantidad esperada → *Agregar* → *Guardar*

**Esperado:** el resumen de arriba muestra **A recibir / Recibido / Rechazado
/ Falta** en la presentación elegida. Al guardar, el producto queda
**Recibido**.

### 20.8 · Cambiar de presentación
1. En el diálogo, cambiar la presentación

**Esperado:** los cuatro números se recalculan. Con **caja x12**, 48 unidades
se ven como **4**.

### 20.9 · Recibir de menos sin rechazar *(el que importa)*
1. Cargar **menos** de lo pendiente y *Guardar* sin agregar rechazo

**Esperado:** **no deja guardar**. Avisa cuánto falta y que hay que agregar un
rechazo por la diferencia.

> Es lo que sostiene el reclamo al proveedor: sin rechazo, la falta desaparece
> del sistema.

### 20.10 · Rechazar con motivo
1. Cargar lo recibido, activar *Esta cantidad se rechaza*, elegir motivo,
   *Agregar* → *Guardar*

**Esperado:** la línea rechazada se ve con borde rojo y su motivo. Al guardar,
el producto queda **Parcial**.

### 20.11 · Producto en varias notas *(el que importa)*
1. Rechazar un producto que venga en **más de una nota** de la recepción

**Esperado:** antes de guardar pregunta **a qué nota se imputa el rechazo**,
mostrando cuánto queda pendiente en cada una. Las notas que no alcanzan
aparecen **deshabilitadas**.

> Sin esa línea el backend responde éxito y **no registra el rechazo**. Si
> este diálogo no aparece, el rechazo se está perdiendo.

### 20.12 · Pasarse de lo pendiente
1. Cargar más de lo que falta

**Esperado:** avisa que la suma de recibido y rechazado no puede superar lo
pendiente, y no agrega la línea.

### 20.13 · Verificar escaneando
1. En el detalle, *Escanear* y leer el código de un producto de la recepción

**Esperado:** abre el diálogo de ese producto directamente. Con un producto
que **no** está en la recepción, avisa.

### 20.14 · Deshacer con la recepción en proceso
1. En un producto ya verificado, *Deshacer*

**Esperado:** confirma avisando que se borran las cantidades **en todas las
notas**, y al aceptar el producto vuelve a Pendiente.

### 20.15 · Filtros
1. Alternar Todos / Pendientes / Recibidos / Parciales

**Esperado:** la lista responde a cada filtro.

### 20.16 · Finalizar con pendientes *(el que importa)*
1. Con productos sin verificar, *Finalizar*

**Esperado:** dice **cuántos productos se van a rechazar** y los nombra, y
**exige un motivo** antes de dejar finalizar.

> Finalizar no deja lo pendiente pendiente: lo rechaza.

### 20.17 · Finalizar completo
1. Con todo verificado, *Finalizar*

**Esperado:** confirma que las cantidades entran al stock. La recepción queda
**Finalizada**.

### 20.18 · Reabrir
1. En una recepción finalizada, *Reabrir*

**Esperado:** vuelve a **En proceso** y se pueden corregir cantidades. En una
que ya está en proceso, el botón no aparece.

### 20.19 · Constancia en PDF
1. En una recepción finalizada, *Constancia*

**Esperado:** se abre el PDF. En iPhone con la PWA instalada se abre **dentro**
de la app y el gesto de volver regresa.

### 20.20 · La barra de acciones cambia con el estado
1. Abrir una recepción **en proceso** y mirar la barra de arriba
2. Abrir una **finalizada** y mirar la misma barra

**Esperado:** en proceso hay exactamente dos botones, *Escanear* y *Finalizar*;
finalizada, *Reabrir* y *Constancia*. Siempre dos, **mitad y mitad del ancho**,
sin menú ⋮. Los botones se ven **en la barra de arriba**, nunca sueltos sobre
el contenido de la pantalla.

Con la recepción **finalizada** aparece además, más abajo en la pantalla, el
bloque **«Pago al proveedor»** con el botón *Solicitar pago*. En proceso ese
bloque no está.

> La constancia de una recepción a medio verificar no dice nada: por eso no
> está mientras está en proceso. Y el pago tampoco: el servidor solo acepta
> notas ya recibidas por completo.
>
> El botón de pago va abajo y no en la barra porque tres botones en una fila
> no entran en la pantalla de un teléfono.

### 20.21 · Deshacer sobre una recepción finalizada *(el que importa)*
1. En una recepción **recién finalizada**, *Deshacer* en un producto verificado
2. Leer el texto de la confirmación **antes** de aceptar
3. Aceptar

**Esperado:** el aviso dice, además de las cantidades, que la recepción **vuelve
a quedar en proceso**, que se **revierte el stock** que entró por ese producto,
y que el servidor solo lo permite **dentro de las 24 horas** de finalizada. Al
aceptar, el estado de la cabecera pasa a **En proceso** solo (sin recargar a
mano) y la barra de arriba cambia a *Escanear* / *Finalizar*.

4. Repetir sobre una recepción finalizada hace **más de 24 horas**

**Esperado:** el servidor la rechaza y sale el error; nada cambia.

> Deshacer no es solo borrar un número: mueve stock. Si el aviso se quedó en
> «se borran las cantidades», el operador está aceptando algo que no leyó.

### 20.22 · Un producto con lote pide el número *(el que importa)*

> Hace falta una nota que traiga un producto marcado con **control de lote**
> (`Producto → lote` en el desktop). Sin ese producto este caso no se puede
> correr, y no correrlo es dejar la trazabilidad sin probar.

1. Tocar ese producto en la lista

**Esperado:** debajo de las líneas cargadas aparece el bloque **Trazabilidad**
con *Número de lote*, *Vencimiento* y *Fecha de retiro*. El número dice que es
obligatorio.

2. Cargar la cantidad, *Agregar*, y **Guardar sin escribir el lote**

**Esperado:** avisa que el producto se mueve por lote y **no guarda**. El
diálogo queda abierto con la carga intacta.

3. Escribir un número nuevo —por ejemplo `L-PRUEBA-1`— en minúsculas

**Esperado:** el campo lo pasa a **mayúsculas** solo.

4. *Guardar*

**Esperado:** guarda, el producto queda verificado y la lista se recarga.

### 20.23 · Un producto sin lote no lo pide
1. Tocar un producto **sin** control de lote ni vencimiento

**Esperado:** **no aparece** el bloque Trazabilidad. La verificación funciona
igual que antes.

> Un producto marcado solo con **vencimiento** sí muestra el bloque, pero con
> el campo de vencimiento nada más: sin lote no hay fecha de retiro que cargar.

### 20.24 · Un lote ya registrado se reconoce y trae sus fechas
1. Verificar un producto con lote usando un número **nuevo**, con vencimiento
   y fecha de retiro cargados a mano
2. **Finalizar** la recepción (así el central crea el lote en el maestro)
3. En **otra** recepción del mismo producto, empezar a tipear ese número

**Esperado:** mientras se tipea aparecen los lotes del producto como opciones
tocables, con su vencimiento y retiro. Al completar el número, un aviso dice
**«Lote ya registrado»** con sus fechas, ésas se cargan solas y **los campos de
fecha quedan deshabilitados**.

4. Cambiar el número por uno que no exista

**Esperado:** el aviso desaparece, los campos se **habilitan** y las fechas que
había traído el lote se borran.

> Las fechas se deshabilitan porque el central **nunca pisa** la fecha de un
> lote que ya existe (`LoteService.obtenerOCrear`). Dejarlas editables mostraría
> una fecha distinta de la que se va a guardar.

### 20.25 · Un lote bloqueado se avisa, no se esconde
1. Desde el desktop, poner un lote del producto en **BLOQUEADO** o **CUARENTENA**
2. Tipear ese número al verificar

**Esperado:** el aviso sale **en rojo** y dice el estado. **No** impide guardar:
la decisión es del operador, el sistema avisa.

### 20.26 · Dos lotes del mismo producto en la misma recepción
1. Verificar **parte** de la cantidad de un producto con lote `A`
2. Volver a entrar al mismo producto y verificar el resto con lote `B`
3. Finalizar la recepción
4. Desde el desktop, mirar el **stock por lotes** de ese producto en la sucursal

**Esperado:** aparecen **los dos lotes**, cada uno con su cantidad. No puede
pasar que todo el stock quede en el último número tipeado.

> Es el caso que obliga a guardar el lote por pasada y no solo en el ítem.
> Necesita el central con la migración **`V202.5`** para que la fecha de retiro
> de la segunda pasada no se pierda.

### 20.27 · Un rechazo total no pide lote
1. En un producto con lote, cargar **toda** la cantidad como rechazo con motivo
2. *Guardar*

**Esperado:** guarda sin pedir el número de lote. No hay mercadería que trazar.

### 20.28 · La fecha de retiro es opcional
1. Verificar un producto con lote **sin** cargar fecha de retiro
2. Finalizar y mirar el lote desde el desktop

**Esperado:** guarda igual. El lote queda con la fecha de retiro que **calcula
el central** a partir de los días de vencimiento del producto (o vacía si el
producto no los tiene configurados).

### 20.29 · Los lotes aparecen mientras se tipea, no antes *(el que importa)*

> Hace falta un producto con **varios lotes ya registrados** — cuantos más,
> mejor: el caso existe justamente para los productos que juntan cientos.

1. Abrir la verificación de ese producto

**Esperado:** debajo de *Número de lote* **no hay ninguna lista**. La ayuda
del campo dice que al escribir el número aparecen los lotes registrados, y
enseguida están *Vencimiento* y *Fecha de retiro*, **a la vista sin
scrollear**.

2. Escribir el **primer carácter** del número

**Esperado:** aparecen las opciones que coinciden, como máximo **seis**, con
su vencimiento, su retiro y su estado. Tocar una completa el campo.

3. Seguir escribiendo hasta que ninguna coincida

**Esperado:** la lista desaparece y avisa que **ningún lote registrado
coincide: se va a crear uno nuevo** con ese número. No es un error — se puede
guardar igual.

4. Borrar todo el campo

**Esperado:** vuelve al estado del paso 1. La lista no reaparece.

5. Con un producto que tenga **más de seis** lotes, escribir un carácter que
   coincida con muchos

**Esperado:** debajo de las seis opciones dice **cuántas quedaron afuera** y
que hay que seguir escribiendo. Nunca corta en silencio.

---

## Bloque 21 — Solicitud de pago a proveedor *(nuevo)*

> **Estado de ejecución: 18 de 20 corridos** contra el central real. 21.17 se
> corrió en un Android real, con el toque de verdad.
>
> **Faltan dos, los dos por falta de datos, no por la app:**
>
> - **21.10, monedas mezcladas** — las 12 notas elegibles están todas en
>   guaraníes.
> - **21.16, con pago vigente** — el único pago que existe está cancelado, y
>   uno nuevo se crea desde el escritorio.
>
> Sobre **21.9**: el descuento por rechazos está verificado contra la base —el
> backend guardó 1.014.720 en una nota que vale 1.159.680 en bruto— pero no en
> pantalla, porque la única nota con rechazos que queda libre está rechazada al
> 100% y crear esa solicitud dejaría un documento en cero.
>
> ⚠️ **Ojo al verificar 21.9 contra solicitudes viejas:** las anteriores al
> 25/02/2026 guardaron el bruto, porque la lógica de rechazos entró en el
> central entre el 23 y el 25. Ahí estimado y definitivo dan iguales y no es
> un fallo.

> Necesita **una recepción finalizada** cuyas notas no estén ya en otra
> solicitud. Lo más cómodo es encadenarlo con el bloque 20: finalizar una
> recepción y seguir de ahí.
>
> El **pago** en sí no se prueba acá: no se carga desde esta app. Lo único que
> se verifica del pago es que el detalle lo muestre cuando existe.

### 21.1 · Entrar desde el menú
1. Operaciones → **Solicitudes de pago**

**Esperado:** la lista abre con los filtros *Todas / Borradores / Solicitadas /
Parciales / Concluidas / Canceladas* y el botón *Nueva solicitud* a lo ancho.

> Dice **Borradores**, no «Pendientes». `PENDIENTE` dejó de significar
> «esperando el pago» cuando el central sumó `SOLICITADO`. Cada tarjeta
muestra proveedor, número `SP-…`, fecha, cantidad de notas, forma de pago, el
chip de estado y el monto a la derecha.

### 21.2 · Los tres estados de la lista
1. Abrirla con la red cortada
2. Reconectar y reintentar
3. Filtrar por un estado sin ninguna solicitud

**Esperado:** primero el esqueleto de carga, después el error con *Reintentar*
—que funciona—, y con el filtro sin resultados el vacío «Sin solicitudes».

### 21.3 · Filtrar por estado
1. Alternar entre los cinco filtros

**Esperado:** la lista se recarga desde la página 0 en cada cambio. Tocar el
filtro que ya está activo no dispara otra consulta.

### 21.4 · Crear desde una recepción *(el que importa)*
1. Abrir una recepción **finalizada** → bloque *Pago al proveedor* → *Solicitar pago*

**Esperado:** se abre *Nueva solicitud de pago* con el proveedor **ya puesto y
con su nombre** —no un id—, las notas de esa recepción cargadas, y moneda,
forma de pago y fecha propuesta completas. Debajo del proveedor dice de qué
recepción viene. **No pregunta nada antes de abrir el formulario**: todavía no
se creó nada.

> El proveedor no se puede cambiar en este camino: las notas ya cargadas son
> suyas y el servidor rechaza la solicitud si se mezclan proveedores.

### 21.5 · Recepción sin notas pendientes de pago
1. Repetir 21.4 sobre una recepción **cuyas notas ya estén en otra solicitud**

**Esperado:** el formulario abre **vacío de notas** y avisa que no hay notas
pendientes de pago: o ya están en otra solicitud, o no quedaron recibidas por
completo. No se queda cargando ni muestra un error rojo.

> ⚠️ **Hay que entrar navegando desde la recepción**, no pegando la URL en la
> barra ni recargando la página. Con recarga dura el aviso no llegó a verse en
> las pruebas; el texto de ayuda del bloque de notas sí queda, así que la
> pantalla no miente, pero el toast se pierde. Si vas a verificar este caso,
> hacelo por el camino del operador.

### 21.6 · Crear desde cero
1. *Nueva solicitud* → buscar un proveedor por nombre → elegirlo
2. Cargar el **número** de una nota recibida por completo → *Agregar nota*

**Esperado:** la nota aparece con fecha, moneda, valor y estado. Al agregar la
primera, la moneda de la solicitud se completa con la de la nota.

### 21.7 · Nota que no se puede pagar *(el que importa)*
1. Probar con: un número que no existe; una nota **a medio recibir**; una nota
   ya incluida en otra solicitud

**Esperado:** en los tres casos el mismo aviso, que nombra las cuatro causas
posibles —no existe, no está recibida por completo, ya está pagada, o ya
pertenece a otra solicitud—. La nota **no** se agrega.

> El servidor devuelve vacío sin decir cuál de las cuatro es. Un aviso que
> afirme una sola causa estaría adivinando.

### 21.8 · Nota repetida
1. Agregar dos veces el mismo número

**Esperado:** avisa que ya está en la lista y no la duplica.

### 21.9 · El total es una estimación *(el que importa)*
1. Cargar notas y mirar el pie del bloque de notas

**Esperado:** dice **«Total estimado»**, no «Total», y debajo aclara que el
monto definitivo lo calcula el servidor descontando lo rechazado en la
recepción.

2. Usar una recepción **con rechazos** y comparar ese estimado con el monto que
   queda en el detalle después de guardar

**Esperado:** el del detalle es **menor**. Esa diferencia es exactamente lo
rechazado, y es la razón por la que el número de la pantalla anterior se
rotula «estimado».

> `frc-mobile` mostraba esta suma como si fuera el total. Es la regla 6 del
> repo: el dinero lo calcula el backend.

### 21.10 · Notas en monedas distintas
1. Cargar dos notas de monedas diferentes, si hay

**Esperado:** además de la aclaración de siempre, avisa que las notas no están
todas en la misma moneda y que el servidor las convierte a la de la solicitud.

### 21.11 · Cambiar de proveedor con notas cargadas
1. Con notas ya agregadas, *Cambiar* en el proveedor

**Esperado:** pregunta antes, avisando que las notas se van a quitar. Al
aceptar, la lista queda vacía.

> Sin esto el servidor rechaza la solicitud entera: todas las notas tienen que
> ser del mismo proveedor.

### 21.12 · Lo que falta para guardar
1. Intentar *Crear solicitud* sin proveedor, después sin notas, después sin
   moneda y sin forma de pago

**Esperado:** un aviso distinto por cada faltante, y el primero que reclama es
el proveedor.

### 21.13 · Crear
1. Con todo cargado, *Crear solicitud* → confirmar

**Esperado:** el diálogo dice cuántas notas y de qué proveedor, y aclara que el
monto final lo calcula el servidor. Al aceptar, avisa **«creada y enviada a
pagos»** con el número `SP-…` que asignó el backend, y abre el detalle.

El detalle tiene que quedar en **Solicitado**, no en Borrador.

> Son dos llamadas al servidor: crear y solicitar. Si la segunda falla, el
> aviso lo dice —«se creó, pero quedó como borrador»— y hay que entrar y tocar
> *Solicitar*. Lo que **no** puede pasar es que diga que se creó y quede en
> borrador sin avisar: eso es un pago que nadie va a ver.

### 21.14 · Detalle
1. Mirar el detalle recién creado

**Esperado:** estado *Solicitado*, número, proveedor, fechas, forma de pago,
monto —el del servidor—, quién la cargó, y la lista de notas incluidas **con
el monto de cada una**. Al pie aclara que ese monto es el valor de la nota
menos lo rechazado, convertido.

### 21.15 · Sin pago asociado
1. En una solicitud recién creada, mirar el bloque *Pago*

**Esperado:** dice que todavía no hay pago asociado y que se registra desde el
sistema de escritorio, autorizado por un usuario distinto del que lo carga. No
aparece como error ni como pendiente de la solicitud.

### 21.16 · Con pago asociado
1. Abrir una solicitud que **ya tenga pago** (hay que crearlo desde el desktop)

**Esperado:** el bloque *Pago* muestra el número, su estado, si es programado y
quién lo autorizó.

> Es lo único que esta app sabe del pago: se lee, no se toca.

### 21.17 · Constancia en PDF
1. En el detalle, *Constancia*

**Esperado:** el botón pasa a «Generando…» y después se abre el PDF. En iPhone
con la PWA instalada se abre **dentro** de la app y el gesto de volver regresa.

### 21.18 · Paginación
1. Con más de 10 solicitudes, *Cargar más*

**Esperado:** suma la página siguiente sin perder las anteriores, y el botón
desaparece al llegar al final.

### 21.19 · Un borrador se reconoce y se puede enviar *(el que importa)*
1. Abrir una solicitud en estado **Borrador** —filtro *Borradores*—

**Esperado:** el chip dice **Borrador** en gris, aparece un bloque **«Todavía es
un borrador»** avisando que **no la ve quien paga**, el bloque de pago dice que
no puede haber pago mientras lo sea, y la barra de abajo tiene **dos** botones:
*Solicitar* y *Constancia*.

2. Tocar *Solicitar* y leer la confirmación

**Esperado:** avisa que pasa a la cola de pagos y que **deja de ser corregible
desde el teléfono**. Al aceptar: «Enviada a pagos», el chip pasa a
**Solicitado**, desaparece el bloque de borrador y la barra queda solo con
*Constancia*.

> Es la diferencia entre pedir un pago y no pedirlo. El diálogo con el que
> tesorería paga solo mira `SOLICITADO` y `PARCIAL`.

### 21.20 · Una solicitada no se puede volver a solicitar
1. En una solicitud ya **Solicitada**, mirar la barra

**Esperado:** *Solicitar* no está. Solo *Constancia*.

> Reabrir —volver a borrador— es del sistema de escritorio, no de acá.

---

---

## Bloque 22 — Crédito en Inicio *(nuevo)*

> **Sin ejecutar.** Necesita un usuario cuya persona esté registrada como
> cliente con convenio. Un usuario sin convenio prueba 22.4, que también hay
> que correr.

### 22.1 · Los valores arrancan tapados
1. Entrar a la app.

**Esperado:** arriba de los accesos rápidos hay una tarjeta *Crédito
disponible* que muestra `₲ ••••••` en los tres importes. **No** el saldo.

> Es a propósito: la pantalla se abre en el salón y el saldo de una persona no
> es para leerse por encima del hombro.

### 22.2 · Destapar y que quede destapado
1. Tocar el ojo de la tarjeta.
2. Cerrar la app por completo y volver a abrirla.

**Esperado:** al tocar aparecen disponible, gastado y límite. Al volver a
entrar (con «Mantenerme conectado») siguen visibles: la preferencia se guarda. Pero si se **cierra sesión**
y entra otra persona (o la misma), arrancan tapados de nuevo: el saldo de uno
no queda a la vista del siguiente.

### 22.3 · La barra sigue al gasto
1. Con los valores visibles, mirar la barra.

**Esperado:** verde mientras sobra crédito, ámbar a partir del 75 % gastado,
roja si el disponible quedó negativo. Con los valores tapados la barra queda
**vacía** — si no, filtraría de un vistazo lo que el ojo acaba de tapar.

### 22.4 · Sin convenio no hay tarjeta
1. Entrar con un usuario cuya persona no sea cliente ni acá ni en la otra empresa.

**Esperado:** no aparece ninguna tarjeta de crédito. **No** una tarjeta en
cero: eso diría que agotó su crédito. (Si es cliente en la otra empresa, ver
22.9.)

### 22.5 · Lleva al detalle
1. Tocar la tarjeta (no el ojo).

**Esperado:** abre *Mis finanzas*. Tocar el ojo **no** navega.

### 22.6 · Con el central caído
1. Apagar el central y entrar a la app.

**Esperado:** la tarjeta dice que no se pudo cargar y ofrece *Reintentar*. El
resto de Inicio se ve normal y **no** aparece un toast rojo tapando la
bienvenida.

> Del 22.7 al 22.11 necesitan el central con `convenioOtraEmpresa` y las
> variables `CONVENIO_REMOTO_*` cargadas (ver el bloque 107). *(nuevo, sin probar)*

### 22.7 · Intercambiar con la otra empresa *(el que importa)*
1. Con un usuario que tenga convenio en las dos empresas y los valores visibles, entrar a la app
2. Tocar el ícono de intercambio (las dos flechas, abajo a la derecha, en la línea de los montos)
3. Tocarlo de nuevo

**Esperado:** en el paso 2 la etiqueta pasa a «Crédito disponible en
Farmacia» (o «en Bodega») con los números de la otra empresa, y **no** se
abre Mis finanzas. En el paso 3 vuelve a «Crédito disponible» con los
propios. Estado: pendiente.

### 22.8 · Con los valores tapados
1. Con el ojo cerrado, tocar el intercambio

**Esperado:** cambia la etiqueta, pero los importes siguen `₲ ••••••` y la
barra vacía y sin color. Estado: pendiente.

### 22.9 · Cliente solo en la otra empresa
1. Entrar con alguien que no es cliente acá pero sí allá

**Esperado:** aparece la tarjeta «Crédito disponible en …» con los números de
la otra empresa, **sin** botón de intercambio. Estado: pendiente.

### 22.10 · La otra empresa no responde
1. Con el central de la otra empresa caído, o contra un central sin la query, entrar a la app

**Esperado:** la tarjeta propia se ve como siempre, sin botón de intercambio y
sin ningún error ni toast. Estado: pendiente.

### 22.11 · Con teclado
1. Con un teclado (o Chrome de escritorio), llegar con Tab al ojo y apretar Enter; después al intercambio y apretar Enter
2. Con el foco en la tarjeta (no en un botón), apretar Enter

**Esperado:** en el paso 1 cada botón hace lo suyo y **no** se abre Mis
finanzas. En el paso 2 se abre Mis finanzas. Estado: pendiente.

---

## Bloque 23 — Escáner universal *(nuevo)*

> **Ruteo verificado** por carga manual contra alpha: transferencia, código de
> barras y QR de sucursal. **Falta con la cámara real** y falta el resto de
> los tipos, que necesitan un QR de cada uno.

### 23.1 · El botón está en las pantallas de navegación
1. Recorrer Inicio, Operaciones, Cuenta, una lista y un detalle de solo
   lectura.

**Esperado:** el botón redondo de escaneo está abajo a la derecha en todas.
En las pantallas con barra de acciones fija —el detalle de una transferencia
o de un inventario— queda **encima** de la barra, sin taparla.

> No está en todas partes, y es a propósito: se apaga en Buscar (bloque 53) y
> en formularios, pantallas con escanear propio y el kiosco de marcación
> (bloque 80).

### 23.2 · Lee un producto y lo abre
1. Tocar el botón y escanear el código de barras de un producto.

**Esperado:** cae en *Buscar* con el producto ya resuelto, sin pedir la cámara
de nuevo. La URL lleva `?codigo=…`, así que recargar lo vuelve a resolver.

### 23.3 · Lee un QR de transferencia
1. Escanear el QR que comparte una transferencia.

**Esperado:** abre esa transferencia.

### 23.4 · Lee un QR de inventario
1. Escanear el QR que comparte un inventario.

**Esperado:** abre ese inventario. ⚠️ El generador **no escribe `idOrigen`**
en este tipo: si abre el inventario equivocado o el número 0, es este caso.

### 23.5 · Lee un QR de recepción
1. Escanear el QR de una recepción de mercadería.

**Esperado:** abre esa recepción.

### 23.6 · El cupón de tarjeta sigue exigiendo la caja
1. Sin caja abierta, escanear un QR de venta con tarjeta desde **cualquier**
   pantalla.

**Esperado:** avisa que no hay caja abierta. **No** llega al formulario de
registro. El control tiene que ser el mismo que tocando *Escanear cupón*
dentro del módulo.

### 23.7 · El QR de sucursal explica en vez de fallar
1. Escanear el QR del cartel de un depósito.

**Esperado:** avisa que ese QR identifica una sucursal y hay que escanearlo
desde la pantalla donde se la necesita. No navega.

### 23.8 · Un QR ajeno
1. Escanear cualquier QR que no sea del sistema (una URL, un wifi).

**Esperado:** lo trata como código de producto y termina en *Buscar* sin
resultados. No rompe.

### 23.9 · En iPhone
1. Repetir 23.2 en Safari de iOS.

**Esperado:** la cámara abre igual (por ZXing) y el ruteo es el mismo.

---

## Bloque 24 — Configuración en Mi cuenta *(nuevo)*

### 24.1 · Los datos de la persona
1. Cuenta → *Mis datos*.

**Esperado:** documento, apodo, teléfono, email, nacimiento y ciudad, de solo
lectura. Los que no estén cargados dicen `—`.

> ⚠️ **Si el nacimiento dice `01/01/1970`, es un fallo.** El central manda la
> época cuando la fecha no está cargada y la app tiene que leerla como
> ausente.

### 24.2 · Tema con tres estados
1. Cuenta → *Preferencias* → Tema.

**Esperado:** ofrece *Del sistema*, *Claro* y *Oscuro*. Elegir *Del sistema* y
cambiar el tema del teléfono cambia la app sola.

### 24.3 · Cambiar de servidor avisa antes
1. Cuenta → *Aplicación* → tocar la URL del servidor.
2. Escribir otra y confirmar.

**Esperado:** primero pide la URL; después avisa que **va a cerrar la sesión**
y pide confirmar. Al aceptar, termina en el login.

### 24.4 · Cancelar no cambia nada
1. Repetir 24.3 y cancelar en el segundo diálogo.

**Esperado:** sigue con la sesión abierta y contra el servidor viejo.

### 24.5 · Preferencias de notificación
1. Cuenta → *Preferencias* → Notificaciones → *Configurar*.

**Esperado:** abre la pantalla de preferencias de notificaciones.

### 24.6 · El badge de no leídas
1. Con notificaciones sin leer, entrar a la app y mirar Inicio.

**Esperado:** el acceso *Notificaciones* muestra el número. Con más de 99 dice
`99+`. Al marcar todas como leídas, desaparece.

2. Con Inicio abierto, que llegue un aviso nuevo.

**Esperado:** el número sube solo: en el momento si el push está activo, y si
no, en un minuto como mucho, o al volver a Inicio o a la app.

---

## Bloque 25 — Productos vencidos *(nuevo)*

### 25.1 · Abre en lo ya vencido
1. Inicio → *Productos vencidos*.

**Esperado:** el filtro *Qué mostrar* está en **Ya vencidos** y las primeras
filas dicen *Vencido hace N días* en rojo.

> ⚠️ Si encabeza con *«1500 días restantes»*, el filtro no se aplicó. El
> central pagina con `ORDER BY vencimiento DESC` y sin acotar la ventana lo
> menos urgente queda arriba.

### 25.2 · Los próximos 30 días
1. Cambiar *Qué mostrar* a *Vencen en 30 días*.

**Esperado:** trae lo que vence dentro del mes. Vuelve a la primera página.

### 25.3 · Filtrar por sucursal
1. Elegir una sucursal.

**Esperado:** solo filas de esa sucursal, desde la página 1. En la lista
**no** aparecen SERVIDOR ni COMPRAS: no tienen depósito.

### 25.4 · De dónde salió la fecha
1. Mirar el pie de una fila.

**Esperado:** dice el origen — *Nota de compra #…*, *Transferencia #…* o
*Inventario #…* — con su fecha.

### 25.5 · Cuando el conteo contradice
1. Buscar una fila con la línea ámbar *Según inventario: …*

**Esperado:** aparece **solo** donde el inventario dice otra cosa que la
fuente elegida. Es la razón por la que alguien discute una fila.

---

## Bloque 26 — Modo kiosco *(nuevo)*

> **Corrido contra alpha** con un código real: autofoco, no encontrado y
> producto con precio. **Falta con un lector HID físico** y en una tablet.

### 26.1 · Abre listo para leer
1. Inicio → *Consultar precio*.

**Esperado:** pantalla completa, **sin** barra inferior y **sin** botón de
escaneo flotante. El campo ya tiene el foco sin tocar nada.

### 26.2 · El lector escribe y enter resuelve
1. Con un lector HID conectado, pasar un producto.

**Esperado:** aparece la descripción grande y el precio por presentación. El
campo queda vacío y enfocado para el siguiente.

### 26.3 · El foco vuelve solo
1. Tocar en cualquier parte de la pantalla.
2. Pasar otro producto por el lector.

**Esperado:** lo lee igual. **Es el caso más importante del bloque**: si el
foco se pierde, el kiosco queda mudo sin que nadie se dé cuenta.

### 26.4 · Marca la presentación del código
1. Pasar el código de la **caja** de un producto que también se vende por
   unidad.

**Esperado:** se muestran las dos presentaciones con su precio, y la de la
caja queda resaltada con borde rojo.

### 26.5 · Producto inexistente
1. Escribir un código cualquiera y enter.

**Esperado:** *Producto no encontrado*, campo vacío, foco conservado.

### 26.6 · El precio no se queda para siempre
1. Consultar un producto y esperar sin tocar nada.

**Esperado:** a los ~20 segundos vuelve a *Pasá el producto por el lector*.
Sin esto, el próximo cliente lee un precio que no es el suyo.

### 26.7 · El escáner de la cámara no pierde el foco
1. En el kiosco, tocar el ícono de cámara.
2. En el diálogo, tocar *Ingresar a mano* y escribir un código.

**Esperado:** el texto entra en el campo del diálogo. Si las teclas no
aparecen en ningún lado, el foco se lo llevó el campo del kiosco que quedó
detrás del overlay.

### 26.8 · Salir
1. Tocar la X.

**Esperado:** vuelve a Inicio con la sesión intacta.

---

## Bloque 27 — Ficha de producto *(nuevo)*

### 27.1 · Llegar a la ficha
1. Buscar un producto → menú `⋮` → *Ver ficha del producto*.

**Esperado:** abre la ficha con la descripción como título.

### 27.2 · Todos los precios, no solo el principal
1. Mirar una presentación con más de un tipo de precio.

**Esperado:** los lista todos, con el principal marcado y primero.

### 27.3 · Los códigos, incluidos los de baja
1. Mirar los códigos de una presentación.

**Esperado:** se ven todos. Los inactivos aparecen **tachados**, no ocultos:
siguen pegados a cajas viejas.

### 27.4 · Características
1. Abrir un producto de balanza y uno que controle vencimiento.

**Esperado:** chips *De balanza*, *Controla vencimiento (N días)*,
*Cambiable* o *Envase* según corresponda.

### 27.5 · Existencia por sucursal
1. Mirar la última sección con un producto **por unidad** (sin el chip *De
   balanza*).

**Esperado:** una línea por sucursal operable, con la cantidad **sin
decimales** —`12`, no `12,00`— y `0` donde no hay movimientos. Un `12,00` en
un producto que se cuenta por unidad es un hallazgo: sugiere una fracción de
unidad que no existe.

> ⚠️ **Si dice *No se pudo consultar*, el central no tiene
> `stockPorSucursales`.** Contra **alpha eso ya no debería pasar**: la consulta
> está desde `4.7.0-alpha.40` (verificado 2026-08-15), así que acá la existencia
> se prueba de verdad y un «No se pudo consultar» **es un hallazgo**.
>
> Contra **beta o producción sí es lo esperado** por ahora —farmacia corre
> `4.7.0-beta.2` y bodega `4.8.0`, sin la consulta— hasta que el central se
> promueva.
>
> Lo que **no** puede pasar en ningún caso es que muestre todas las sucursales
> en cero: eso afirmaría que no hay mercadería.

### 27.6 · Existencia de un pesable *(nuevo)*
1. Abrir la ficha de un producto **de balanza** —el que tiene el chip *De
   balanza*— y mirar la existencia por sucursal.

**Esperado:** acá **sí** hay decimales: `7,500` son siete kilos y medio. Es la
única excepción a 27.5, porque en un pesable la fracción significa algo.

> Si la existencia de un producto por unidad llega igual fraccionada —`7,5`—
> se muestra tal cual, con decimales, y **es un hallazgo de inventario**: hay
> un ajuste mal cargado en el central. No se redondea justamente para que se
> vea.

---

## Bloque 28 — Rendición de caja chica *(nuevo)*

> **Sin ejecutar.** Necesita una solicitud **autorizada y con el retiro ya
> confirmado**, cuya rendición esté pendiente.

### 28.1 · El botón aparece cuando corresponde
1. Abrir una solicitud con el retiro confirmado y sin rendir.

**Esperado:** al pie dice *Rendir gasto*. En una sin retirar aparece
*Confirmar retiro*; en una ya rendida, ninguno de los dos.

> Se mira `estadoRendicion`, que es una máquina **separada** de `estado`: una
> solicitud puede estar retirada con la rendición pendiente.

### 28.2 · Sin comprobante no se rinde
1. Escribir el monto y no adjuntar nada.

**Esperado:** *Registrar rendición* queda deshabilitado. Es regla del
negocio, no del formulario: sin comprobante no hay rendición.

### 28.3 · Sacar la foto con la cámara
1. Tocar *Agregar* en *Factura o comprobante*.

**Esperado:** el teléfono abre la cámara directamente. La foto queda como
miniatura con una X para quitarla.

### 28.4 · Elegir una foto de la galería
1. En el mismo selector, elegir una foto ya sacada.

**Esperado:** entra igual. Es el caso de quien rinde al día siguiente.

### 28.5 · La foto llega derecha
1. Sacar una foto **vertical** con un Android.

**Esperado:** la miniatura se ve vertical, no acostada. Si sale rotada, es la
orientación EXIF.

### 28.6 · Campos de combustible
1. Rendir un gasto cuyo tipo sea combustible o de vehículo.

**Esperado:** además del monto pide kilómetros, litros y precio por litro.

### 28.7 · Campos de alimentación
1. Rendir un gasto de alimentación.

**Esperado:** pide el establecimiento.

### 28.8 · Guardar
1. Con monto y al menos una factura, tocar *Registrar rendición*.

**Esperado:** avisa que se registró y vuelve al detalle, donde la rendición
aparece en la lista con su monto.

### 28.9 · Una sola moneda
1. Mirar el formulario.

**Esperado:** pide **un** importe, no una lista con monedas.

> Es a propósito. `GastoRendicionInput.montoTotal` es un solo `Float` sin
> moneda: `frc-mobile` ofrecía varias filas y al guardar mandaba solo la de
> guaraníes, descartando el resto sin avisar.

---

## Bloque 29 — Carga del conteo de inventario *(nuevo)*

> **Sin ejecutar.** Necesita un inventario **abierto** con productos cargados.

### 29.1 · El botón solo en inventarios abiertos
1. Abrir un inventario abierto y uno concluido.

**Esperado:** en el abierto cada zona tiene *Contar*. En el concluido, no:
escribir encima cambiaría el resultado de una toma cerrada.

### 29.2 · Un renglón por presentación, con su producto
1. Entrar a contar una zona que tenga varios productos, alguno con unidad y
   caja.

**Esperado:** el título de la pantalla es la **zona**. Un bloque por
presentación, titulado con la **descripción del producto**, y adentro
`Cantidad: N · Sistema: …`, el campo *Contado*, vencimiento y estado.

> Si todos los bloques se llaman igual —«Producto», o solo `Cantidad: 1`— no
> se sabe qué se está contando: el producto se lee de `presentacion.producto`,
> no de `InventarioProducto`.

### 29.3 · La diferencia se calcula mientras escribís
1. Escribir una cantidad distinta a la del sistema.

**Esperado:** al lado aparece la diferencia con signo — roja si falta, ámbar
si sobra— y cambia con cada tecla.

### 29.4 · Lo del sistema no se pisa
1. Guardar y volver a entrar.

**Esperado:** *Sistema* sigue mostrando el número original y *Contado* el que
se cargó. **La diferencia entre los dos es el resultado del inventario**: si
al volver son iguales, se perdió.

### 29.5 · Guarda solo lo tocado
1. Editar dos presentaciones de cinco y guardar.

**Esperado:** el botón dice *Guardar conteo (2)* y al terminar avisa. Si
alguna falla, lo dice y recarga igual para que se vea lo que sí entró.

### 29.6 · Estado de la mercadería
1. Marcar una presentación como *Averiado* y guardar.

**Esperado:** queda guardado. Averiados y vencidos alimentan devoluciones.

---

---

## Bloque 30 — Permisos por rol *(nuevo)*

> **Ejecutado completo el 2026-08-14 contra el central local**, con un
> usuario `test.roles` creado para esto y siete pasadas sumando y sacando
> roles. **Los 6 casos: ✅.**
>
> | Pasada | Roles | Resultado |
> |---|---|---|
> | 1 | *(ninguno)* | Inicio sin Caja/Inventario/Transferencias; Operaciones con las 3 abiertas; **las 4 rutas rebotan** |
> | 2 | `VENTA TOUCH` | Aparecen Caja y Venta con tarjeta; `/operaciones/caja` entra |
> | 3 | `+ VER INVENTARIO` | Aparece Inventario; su ruta entra |
> | 4 | `+ VER TRANSFERENCIA` | Aparece Transferencias; su ruta entra |
> | 5 | `+ RECIBIR PEDIDOS` | Aparece Recepción; su ruta entra |
> | 6 | `+ RRHH APROBAR`, sin ADMIN | Aparece Aprobaciones en Mi trabajo — **con el código viejo, que pedía `DIRECTIVO`, no habría aparecido nunca** |
> | 7 | **solo** `ADMIN` | 12 accesos, 6 cards y las 5 rutas entran |
>
> En cada pasada, lo que **no** correspondía siguió rebotando a Inicio. Los
> accesos de autoservicio y consulta —Buscar, Vencidos, Consultar precio,
> Notificaciones, Marcación, Mi trabajo, Mis finanzas, Mi cuenta— estuvieron
> visibles en las cinco, que es lo esperado.

> ⚠️ **Los roles se toman al iniciar sesión.** Cambiarlos en la base no se
> refleja hasta recargar la app. Si al probar «no cambió nada», es esto.

> ⚠️ **Para asignar un rol por SQL: `usuario_role.user_id`, no
> `usuario_id`.** La tabla tiene **dos** FK a `usuario`: `user_id` es quien
> **tiene** el rol y `usuario_id` es la auditoría de quién lo asignó. Escribir
> en la segunda no da error y el rol simplemente no aplica.

> Para repetirlo hace falta un usuario **sin** `VER INVENTARIO`,
> `VER TRANSFERENCIA` ni `VENTA TOUCH`. Con un ADMIN este bloque no prueba
> nada: ADMIN entra a todo, que es lo correcto.

### 30.1 · El menú esconde lo que no corresponde
1. Entrar con el usuario restringido.

**Esperado:** en Inicio **no** aparecen Caja, Inventario ni Transferencias.
Sí aparecen Buscar, Productos vencidos, Consultar precio, Notificaciones,
Marcación, Mi trabajo, Mis finanzas y Mi cuenta.

### 30.2 · La URL escrita a mano tampoco entra
1. Con ese mismo usuario, escribir `/inventario` en la barra de direcciones.

**Esperado:** vuelve a Inicio y avisa *«No tenés permiso para entrar a esa
sección»*. **Es el caso que más importa del bloque**: si entra, esconder el
ítem del menú era decorativo.

2. Repetir con `/transferencias`, `/operaciones/caja` y
   `/operaciones/recepcion`.

### 30.3 · ADMIN entra a todo
1. Entrar con el usuario ADMIN.

**Esperado:** ve las 12 opciones y entra a todas. No es un permiso más: es con
el que soporte revisa cuando alguien reporta algo.

### 30.4 · Operaciones esconde sus cards
1. Con el usuario restringido, abrir **Operaciones**.

**Esperado:** no se ven Caja, Venta con tarjeta, Recepción de mercadería ni
Solicitudes de pago. Sí se ven Caja chica y Devoluciones — que quedan abiertas
a propósito, ver `permisos.ts`. Solicitudes de pago pide rol desde el
2026-10-19: ver el bloque 84.

### 30.5 · Recepción de mercadería, el caso a mirar de cerca
1. Con un usuario de depósito que **no** sea ADMIN, abrir Operaciones.

**Esperado:** ve *Recepción de mercadería* **solo si tiene `RECIBIR PEDIDOS`**.

> ⚠️ **Al 2026-08-14 solo 2 usuarios de 404 tienen ese rol.** Es el rol
> correcto, pero está muy poco repartido. Si el personal de depósito reporta
> que la opción desapareció, el arreglo es **asignarles el rol**, no sacar el
> guard.

> 🐛 **La pasada 6 encontró un hueco y se arregló acá mismo.** Al sacar
> `RRHH APROBAR`, el botón de Aprobaciones desaparecía pero
> `/mi-trabajo/aprobaciones` **seguía entrando**: el área estaba declarada en
> `PERMISOS` y la ruta no tenía su `rolGuard`. Es exactamente el defecto que
> este bloque busca. Hoy las 6 áreas de `PERMISOS` tienen guard; **si se
> agrega una séptima, hay que poner las dos mitades**.

### 30.6 · Aprobaciones de RRHH
1. Entrar con un usuario con `RRHH APROBAR` y sin `ADMIN`, a Mi trabajo.

**Esperado:** ve el acceso a la bandeja de aprobaciones.

> Antes se pedía `DIRECTIVO`, **que no existe en la base**: el chequeo daba
> siempre falso y solo entraba ADMIN. Hoy `RRHH APROBAR` tampoco lo tiene
> nadie asignado, así que hasta que se reparta el comportamiento visible es el
> mismo — la diferencia es que ahora **se puede delegar**.

---

---

## Bloque 31 — Registro del rostro *(nuevo)*

> **Parcialmente ejecutado el 2026-08-14** contra el central local: la cámara
> abre, los modelos cargan y **una captura real pasó** los umbrales de calidad
> y de anti-spoofing. Falta completar las tres y guardar contra el central.

### 31.1 · Abre y prepara
1. Mi cuenta → **Mi rostro** → *Registrar*.

**Esperado:** pide permiso de cámara, se ve el video **espejado**, y mientras
carga dice que la primera vez descarga los modelos. Son ~10 MB: en una
conexión lenta tarda, y por eso lo avisa.

### 31.2 · Las cinco capturas
1. Tocar *Capturar* cinco veces, variando el ángulo según la sugerencia.

**Esperado:** cada captura enciende un punto y el contador avanza («3 de 5»).
El ángulo lo elige el usuario: la sugerencia orienta, no obliga.

> `frc-mobile` fuerza tres pasos en orden fijo; `frc-gourmet` deja capturar
> libremente hasta cinco. Se tomó el enfoque de gourmet con cinco
> obligatorias: más muestras hacen una galería mejor y es más rápido de
> completar que obedecer pasos.

### 31.3 · Rechaza una captura pobre
1. Taparse parte de la cara, alejarse mucho o buscar contraluz.

**Esperado:** avisa —«No se detectó un rostro» o «no quedó lo bastante
nítida»— y **no** avanza de paso.

> El umbral es `SCORE_MINIMO_GALERIA` (0,7) del sistema, no uno inventado
> acá: una captura pobre envenena la galería y hace fallar la marcación
> después, que es un problema mucho más difícil de diagnosticar.

### 31.4 · Rechaza una foto de una pantalla
1. Apuntar la cámara a una foto del rostro en otro teléfono.

**Esperado:** avisa que parece una foto de una pantalla. Es el anti-spoofing
de Human, activo igual que en `frc-mobile`.

### 31.5 · Guarda contra el central
1. Completar las tres capturas.

**Esperado:** avisa «Rostro registrado» y vuelve a Mi cuenta. En la base, el
usuario queda con su `embedding` y su `embeddingGaleriaJson`.

> ⚠️ **Verificar que la marcación por rostro siga reconociendo a alguien
> enrolado desde el Android.** El formato de galería se portó verbatim
> justamente para eso; es lo que hay que probar de punta a punta.

### 31.7 · Marcar con verificación facial
1. Marcación → *Marcar entrada* (o salida).

**Esperado:** antes de pedir la ubicación abre *Verificá tu rostro*, con la
cámara y tres indicadores de acierto. Al reconocerte, cierra solo y sigue con
el GPS.

> El orden es a propósito: **quién sos antes de dónde estás**. La cara puede
> fallar por decisión del usuario —cancelar, no tener rostro cargado— y no
> tiene sentido esperar el GPS para descubrirlo.

### 31.8 · No reconoce a cualquiera
1. Abrir la verificación y **no** ponerse frente a la cámara. Esperar.

**Esperado:** los tres indicadores quedan apagados y dice «Acercate y buscá
mejor luz». **Nunca** verifica solo. Verificado el 2026-08-14: cero aciertos
sin rostro.

2. Probar con la foto de la persona en otra pantalla.

**Esperado:** avisa que tiene que ser el rostro real. Es el anti-spoofing.

### 31.9 · Los aciertos tienen que ser consecutivos
1. Ponerse frente a la cámara, salir del cuadro a mitad de camino, volver.

**Esperado:** al salir, los indicadores vuelven a cero. No se acumulan
aciertos sueltos: si se pudiera, alcanzaría con insistir un rato con la foto
de otro.

### 31.10 · Sin rostro registrado se puede marcar igual
1. Con un usuario sin enrolar, marcar.

**Esperado:** dice que no hay rostro registrado y ofrece *Marcar igual*. Al
aceptar, la marcación se registra.

> No se bloquea a quien no enroló: hacerlo obligatorio de golpe dejaría sin
> marcar a casi todos. Cuando el enrolamiento esté repartido, esto pasa a
> exigirse.

### 31.11 · La galería mejora con el uso
1. Marcar con verificación facial varias veces.

**Esperado:** cada marcación verificada manda su embedding al central
(`incorporarEmbeddingMarcacion`), que decide si lo suma. **No** avisa nada al
usuario: la marcación ya quedó registrada y esto es una mejora, no un paso.

> Es lo que evita que el reconocimiento se quede con las cinco fotos del día
> del enrolamiento mientras la persona cambia de peinado, anteojos o luz.

### 31.12 · La cuenta regresiva no se traba en el «1»
1. Con un usuario con rostro registrado, *Marcar entrada* varias veces
   seguidas (cancelando al final), en un teléfono de gama baja o en un iPhone.
2. Mirar la cuenta 3-2-1.

**Esperado:** «Preparando el reconocimiento…» puede tardar unos segundos más
que antes —ahí se prepara la GPU—, pero la cuenta corre pareja y al llegar a 0
pasa enseguida a «Verificando…». Nunca queda clavada en el «1».

3. Si la foto no sale (la GPU del teléfono no responde).

**Esperado:** a los 5 s como mucho (15 s si el teléfono no llegó a prepararse)
dice «No se detectó tu rostro…» y ofrece **Tomar otra foto**. Al tercer intento
fallido cierra y ofrece *Marcar igual*. **Nunca** queda solo *Cancelar* como
salida. Lo mismo en el kiosco («No te reconocimos…» con *Intentar de nuevo*) y
en *Registrar mi rostro* («No se pudo analizar la imagen», con *Capturar*
habilitado).

> El cuelgue de la GPU no se puede provocar a mano en un teléfono. Verificado
> el 2026-11-10 en Chromium con cámara simulada y la detección colgada a
> propósito: diálogo, kiosco y registro del rostro salen solos. Verificado el
> mismo día en el **iPhone 11** donde se reportó: la cuenta corre y pasa a
> «Verificando…» sin clavarse.
>
> 🐛 **Aparte, sin resolver:** en ese iPhone la cámara arranca dibujándose chica
> y al segundo llena el marco. No es la caja (mide bien desde el inicio) ni la
> orientación del stream; no es de esta corrección.

---

### 31.6 · Funciona sin internet
1. Registrar una vez con internet. Después cortar la salida a internet
   —dejando el central accesible— y volver a entrar a la pantalla.

**Esperado:** funciona igual. Los modelos quedaron cacheados por el service
worker.

> Es la diferencia con `frc-mobile`, que los baja de `cdn.jsdelivr.net`: allá,
> una sucursal sin salida a internet **no puede usar reconocimiento facial**.

---

---

## Bloque 32 — Compartir por QR *(nuevo)*

> **Verificado el 2026-08-14** en recepción: el QR se dibuja y el escáner de
> la app lo lee y abre el registro correcto. Falta probarlo **entre dos
> teléfonos**, que es el caso real.

### 32.1 · Compartir una recepción
1. Abrir una recepción → botón de código en la barra superior.

**Esperado:** un QR sobre **fondo claro**, con «Recepción #N» debajo.

> El fondo es claro en los dos temas y tiene token propio: un QR sobre fondo
> oscuro no lo lee ningún lector.

### 32.2 · El otro lo escanea y llega al mismo lugar
1. Con **otro teléfono**, tocar el botón flotante y escanear ese QR.

**Esperado:** abre la misma recepción. **Es el caso que importa**: la
generación y la lectura tienen que coincidir campo por campo.

### 32.3 · Lo mismo con inventario y transferencia
1. Repetir desde el detalle de un inventario y de una transferencia.

**Esperado:** cada uno abre el suyo.

> ⚠️ **El id no va en el mismo campo para los tres.** Inventario lo pone en
> `idCentral` y no escribe `idOrigen`; transferencia usa los dos. Si un QR
> abre el registro equivocado —o el número 0— es esto. Ver
> `docs/arquitectura/qr-del-sistema.md`.

### 32.4 · Copiar el código
1. Tocar *Copiar código* y pegarlo en la carga manual del escáner del otro.

**Esperado:** llega al mismo lugar que escaneando. Sirve cuando no se puede
apuntar la cámara — dos personas por teléfono, o una pantalla rota.

> Mandar el QR por WhatsApp —para cuando el otro **no** está enfrente— es el
> bloque 48.

---

---

## Bloque 33 — Instalar la app y filtros por URL *(nuevo)*

### 33.1 · Ofrece instalar en Android
1. Abrir la app en Chrome de Android, sin tenerla instalada.
2. Mi cuenta → *Aplicación*.

**Esperado:** aparece *Instalar la app*. Al tocarlo sale el diálogo del
navegador; si se acepta, la opción desaparece.

> El botón solo aparece si el navegador avisó que se puede instalar. No se
> muestra uno «por las dudas»: un botón que no hace nada es peor que ninguno.

### 33.2 · En iPhone explica, no ofrece
1. Abrir en Safari de iOS y mirar la misma sección.

**Esperado:** dice *Compartir → Añadir a inicio*. **No** hay botón: iOS no
tiene prompt de instalación y no hay forma de dispararlo.

> ⚠️ Si esa instrucción aparece en **Chrome de escritorio**, es la detección
> de iPadOS dando falso positivo — pasa con la emulación de dispositivo
> activada, que también reporta pantalla táctil.

### 33.3 · Instalada, no ofrece nada
1. Abrir la app ya instalada.

**Esperado:** la fila de instalar no está.

### 33.4 · Transferencias acotadas por URL
1. Abrir `/transferencias?etapa=TRANSPORTE_EN_CAMINO`.

**Esperado:** solo transferencias en esa etapa, con el aviso «Lista acotada
por el filtro con el que llegaste». Las pestañas son **Salen · Llegan · Todas**
—sin «Mías»— y se entra por **Todas**.

2. Probar `/transferencias?sucursal=3` y las dos juntas.

**Esperado:** acota por sucursal de **destino** — el caso es «qué viene en
camino para acá».

### 33.5 · Una etapa inventada no rompe
1. Abrir `/transferencias?etapa=CUALQUIERA`.

**Esperado:** se comporta como `/transferencias` a secas: entra por «Mías», con
las cuatro pestañas y **sin** el aviso de lista acotada, y sin error. La etapa
se valida contra el enum antes de mandarla; una cadena libre haría que el central rechace la
consulta entera.

---

---

## Bloque 34 — Control de inventario *(nuevo)*

> **Verificado el 2026-08-14** contra el central local: «Saldo negativo» sin
> filtrar devolvió 16.263 productos y la lista paginó.

### 34.1 · Los tres reportes
1. Inicio → *Control inventario*. Cambiar *Qué mirar* entre las tres opciones.

**Esperado:**

| Reporte | Qué trae |
|---|---|
| Saldo negativo | se sacó más de lo que había — casi siempre falta cargar una entrada |
| Saldo positivo | sobra contra el sistema |
| Sin movimiento | no se movió en los últimos 30 días |

> `frc-mobile` los esconde detrás de un menú de acciones. Acá son un selector,
> porque cuál está activo **es** la pregunta de la pantalla.

### 34.2 · «Sin movimiento» exige sucursal
1. Elegir *Sin movimiento* sin sucursal.

**Esperado:** pide elegir una y explica que se calcula sobre los últimos 30
días de una sucursal. Los otros dos reportes sí aceptan «Todas».

> No es un capricho: un faltante solo significa algo dentro de un período,
> mientras que un saldo es un estado actual. El schema del central lo refleja
> — `productosFaltantes` declara sucursal y fechas obligatorias.

### 34.3 · El saldo se lee de un vistazo
1. Mirar la columna derecha.

**Esperado:** los negativos en rojo con signo, los positivos en ámbar con `+`.

### 34.4 · Lleva a la ficha
1. Tocar un producto.

**Esperado:** abre su ficha, que es la pregunta que sigue: qué códigos y qué
precios tiene el producto cuyo saldo no cierra.

### 34.5 · Solo sucursales operables
1. Abrir el selector de sucursal.

**Esperado:** no aparecen SERVIDOR ni COMPRAS: sin depósito no hay saldo que
controlar.

---

## Qué no está implementado todavía

Para que no se reporte como falla:

| Área | Estado |
|---|---|
| Pagos | El **pago** en sí: alta, cuotas y autorización son del sistema de escritorio. Acá solo se lee el pago de una solicitud |
| Solicitud de pago: editar, reabrir, cancelar y borrar | No portados. Crear, enviar a pagos y consultar sí. Reabrir —volver de Solicitado a borrador— y editar son del escritorio |
| Inventario: agregar un producto que la toma no incluye | No portado. Abrir la toma (bloque 39), agregarle zonas (bloque 40), contar (bloque 29), revisar (35) y finalizar sí. Sumar a una zona una presentación que no está necesita el buscador paginado y el alta de ítem |
| Histórico de recepción | **No hace falta**: la lista de recepciones de la PWA ya usa la misma consulta que el histórico del Android (`delUsuario`), paginada y con todos los estados |
| Transferencias: **elegir el lote en la preparación** | No portado. Elegir el lote al **cargar** el producto sí (bloque 52). El escritorio deja reasignarlo también mientras se prepara la mercadería (`etapaAsignacionLote: PREPARACION`); acá esa etapa sigue resolviéndose por FEFO o por lo que se eligió al cargar |
| Transferencias: **repartir un renglón entre varios lotes** | No portado, y el escritorio tampoco lo hace. El central lo acepta; acá se carga el producto dos veces |
| Producto: **alta** | No portada. Detalle, modo kiosco, vencidos y **edición** ya están (bloques 25 a 27 y 56) |
| Kiosco: selector de moneda | **No hace falta**: se ven guaraníes, reales y dólares a la vez, convertidos por el central (bloque 125) |
| Recibir push (FCM) | No portado — la bandeja sí |
| Aprobar vales desde la bandeja | El mobile nunca tuvo la mutation |
| Escáner de códigos | Implementado — falta probarlo en dispositivos de sucursal |
| Suscripciones GraphQL | Falta configurar el transporte WebSocket |
| Reconocimiento facial | No portado |
| Versionado | `package.json` está en `0.0.0` y no hay tags. La app muestra la fecha de compilación **con la aclaración «(sin versionar)»** hasta que `semantic-release` empiece a numerar |

---

## Bloque 35 — Revisión de inventario *(nuevo)*

> **Verificado el 2026-08-14** contra el central local: el inventario 6579
> mostró su único ítem con estado `Modificado`, sistema 80 · contado 82,
> anterior 82 y diferencia `+2` — que es exactamente lo que tiene la base.

### 35.1 · Se llega desde el inventario
1. Operaciones → *Inventario* → abrir uno → botón **Revisar**.

**Esperado:** abre «Revisión de inventario» con los ítems de esa toma.

> El botón está también con el inventario **cerrado**: revisar es leer lo que
> quedó, y esa pregunta no caduca al finalizarlo.

### 35.2 · El selector ordena, no filtra
1. Cambiar *Orden* a «Modificados primero».

**Esperado:** los modificados suben al principio, y **el resto sigue en la
lista**. El total no cambia.

> ⚠️ Acá `frc-mobile` confunde: al cambiar el criterio avisa «no se
> encontraron productos con el criterio seleccionado», que hace leer como
> filtro algo que el central resuelve con un `ORDER BY CASE`. Si en esta
> pantalla la lista se recorta al cambiar el orden, **eso es el bug**.

### 35.3 · Los tres estados dicen cosas distintas
1. Mirar el chip de cada ítem.

**Esperado:**

| Chip | Qué pasó |
|---|---|
| Cantidad exacta | se contó y coincidió con el sistema |
| Modificado | se contó y hubo que corregirlo |
| Sin revisar | nadie lo tocó todavía |

> No son una escalera de tres pasos: `verificado` y `revisado` son dos
> resultados del **mismo** paso, y nunca vienen los dos juntos.

### 35.4 · La diferencia solo aparece si se contó
1. Buscar un ítem sin contar.

**Esperado:** dice «sin contar» y **no** muestra diferencia. Un cero real y un
«nadie lo miró» no son lo mismo.

### 35.5 · Paginado
1. Abrir un inventario con más de 15 ítems y tocar *Cargar más*.

**Esperado:** agrega la página siguiente sin perder lo ya cargado ni repetir.

### 35.6 · El selector no queda en blanco
1. Entrar a la pantalla sin tocar nada.

**Esperado:** *Orden* muestra «Los últimos primero», no un campo vacío.

> ⚠️ Esto se rompió una vez y vale para **toda** la app: `mat-select` trata un
> valor `null` como «sin selección» y deja el campo en blanco aunque la opción
> exista y esté elegida. Lo mismo pasaba en *Control de inventario* con «Todas
> las sucursales». Si aparece un selector vacío que igual está consultando,
> el sospechoso es una opción cuyo valor es `null`.

---

## Bloque 36 — Lugares del depósito: sectores y zonas *(nuevo)*

> **Verificado el 2026-08-14** contra el central local: se creó la zona
> «ZONA DE PRUEBA PWA» en el sector 41 (quedó en la base con id 234,
> `activo = true`, `usuario_id` del que la creó) y se la eliminó desde la
> misma pantalla; la base volvió a cero filas.

### 36.1 · Se llega desde Inicio, con su propio rol
1. Entrar con un usuario que tenga `VER INVENTARIO` pero **no** `CREAR
   INVENTARIO`.

**Esperado:** *Lugares del depósito* **no** aparece en Inicio, y escribir
`/inventario/lugares` a mano tampoco entra.

> Es más restrictivo que el resto de inventario a propósito: acá se borra la
> geografía sobre la que se cuenta. `frc-mobile` no pide ningún rol —la
> pantalla cuelga de la toma, y cualquiera que llegue al inventario puede
> borrar zonas—.

### 36.2 · Solo sucursales operables
1. Abrir el selector de sucursal.

**Esperado:** no están SERVIDOR ni COMPRAS. Arranca en la sucursal propia.

### 36.3 · Alta de una zona
1. Abrir un sector → *Nueva zona* → escribir un nombre en minúsculas →
   *Guardar*.

**Esperado:** la lista suma una zona y el contador del encabezado sube. En la
base el nombre quedó **en mayúsculas**.

> Mayúsculas al guardar, titlecase al mostrar: es el par que usa
> `frc-mobile`, y hay que tomarlo entero. En la base conviven 35 sectores en
> minúscula con 6 en mayúscula; mostrar el texto crudo dejaría la lista
> pareciendo dos cargas distintas.

### 36.4 · Baja de una zona
1. Tocar una zona recién creada → *Eliminar* → confirmar.

**Esperado:** desaparece de la lista **y de la base**.

> ⚠️ Mirar las dos cosas. Antes de este bloque, `deleteZona` no aliaseaba su
> campo raíz a `data`, así que la baja se ejecutaba en el central y la app la
> reportaba como fallida. Si el cartel dice «el central no eliminó la zona»
> pero la fila ya no está, es exactamente ese bug de vuelta.

### 36.5 · Una zona con conteo encima no se borra
1. Intentar eliminar una zona que ya participó de un inventario.

**Esperado:** el central rechaza la baja y la app muestra el error. La salida
es **desactivarla**, no borrarla.

### 36.6 · Desactivar en vez de borrar
1. Editar una zona y apagar *Activo* → *Guardar*.

**Esperado:** queda en la lista con el chip *Inactiva*, y el diálogo avisa que
no se va a poder asignar en un conteo nuevo.

### 36.7 · Un sector con zonas no se borra
1. Abrir un sector con zonas → *Editar sector* → *Eliminar*.

**Esperado:** la confirmación **dice cuántas zonas tiene** y sugiere
desactivarlo. Si se confirma igual, el central rechaza la baja por integridad
referencial.

---

## Bloque 37 — Configuración del kiosco *(nuevo)*

> **Verificado el 2026-08-14** en Chrome: se cambió a *Cámara*, la preferencia
> quedó en `localStorage` (`frc.kioscoModo`), el escáner abrió solo al cerrar
> la configuración, y al cancelarlo volvió a abrirse a los 2,5 s. Salir del
> kiosco cortó el rearme: tres segundos y medio después, en Inicio, no había
> ningún diálogo abierto.

### 37.1 · Modo lector (el de las góndolas)
1. Kiosco → ícono de engranaje → *Lector*.

**Esperado:** el campo queda enfocado, **no** sale el teclado en pantalla y el
texto de espera dice «pasá el producto por el lector». Pasar un código con el
lector muestra el precio sin tocar nada.

### 37.2 · Modo cámara
1. Elegir *Cámara* y cerrar la configuración.

**Esperado:** el escáner se abre **solo**. El texto de espera y el placeholder
cambian a la versión de cámara.

> `frc-mobile` abre el escáner una única vez, al entrar en modo `cam`, y
> después queda mudo hasta que alguien toque. En un kiosco eso no alcanza: la
> pantalla la mira un cliente.

### 37.3 · La cámara se vuelve a armar sola
1. En modo cámara, cerrar el escáner sin leer nada. Esperar.

**Esperado:** vuelve a abrirse a los pocos segundos. **No** se abren dos
escáneres encima: el rearme se encadena al cierre del anterior.

### 37.4 · Salir corta el rearme
1. En modo cámara, cerrar el escáner y tocar la X del kiosco.

**Esperado:** vuelve a Inicio y la cámara **no** se reabre encima.

### 37.5 · La preferencia es del dispositivo
1. Configurar *Cámara*, cerrar la app y volver a entrar. Después entrar con el
   mismo usuario desde otro dispositivo.

**Esperado:** la tablet sigue en cámara; el otro dispositivo arranca en
*Lector*. Es configuración de la tablet de la góndola, no del usuario.

### 37.6 · Sin cámara, no se puede elegir cámara
1. Abrir la configuración en un equipo sin cámara.

**Esperado:** la opción está deshabilitada y explica por qué. Elegirla dejaría
el kiosco mudo: sin lector no entra nada por el campo.

### 37.7 · El servidor se muestra, no se edita
1. Mirar la sección *Servidor*.

**Esperado:** dice contra qué instancia está hablando y remite a *Mi cuenta →
Servidor*.

> `frc-mobile` repite acá el formulario de IP y puerto, con la IP de
> producción escrita a mano en el componente. Cambiar de servidor cierra la
> sesión, así que no es algo que se haga con un kiosco abierto.

---

## Bloque 38 — Notificaciones push *(nuevo)*

> **Verificado el 2026-08-14** contra el central local, sobre un build servido
> en `localhost:4400`: la sesión del dispositivo quedó registrada (fila 15981,
> `WEB_MOBILE`), el token de FCM se acuñó con la VAPID del proyecto y quedó
> escrito **en esa misma fila**, dejando intacta la sesión `IOS` del mismo
> usuario.
>
> **38.4 también se ejecutó**: se disparó
> `enviarNotificacionPersonalizada` desde el central local y el aviso apareció
> con su título y su cuerpo. El central lo registró como «enviada
> exitosamente, Destinatarios: 1» y ningún token se tocó.
>
> Quedan sin ejecutar **38.6/38.7** (iPhone) y el caso nuevo **38.8**, que
> falla hoy.
>
> ⚠️ **`ng serve` no sirve para este bloque.** El service worker está en
> `enabled: !isDevMode()`, y sin service worker no hay dónde recibir el aviso.
> Hay que servir un build; el detalle está en
> [`docs/arquitectura/web-push.md`](arquitectura/web-push.md).

### 38.1 · La sesión del dispositivo se registra al entrar
1. Entrar y mirar `configuraciones.inicio_sesion` para el `frc.idDispositivo`
   que está en `localStorage`.

**Esperado:** hay una fila con ese id y `tipo_dispositivo` `WEB` o
`WEB_MOBILE`.

> ⚠️ **Este caso va primero y no es opcional.** El central escribe el token
> buscando la sesión activa por `(usuario, idDispositivo)`; si no la
> encuentra **no falla**, escribe el token en *la primera sesión abierta del
> usuario, sea del dispositivo que sea*. Sin esta fila, el token de esta
> computadora se escribe sobre la sesión de otro aparato — y si esa sesión es
> la del iPhone de la persona, el iPhone deja de recibir avisos.

### 38.2 · Activar
1. Con las claves cargadas, tocar *Activar*.

**Esperado:** el navegador pide permiso; al conceder, la fila pasa a
«Activados en este dispositivo».

### 38.3 · El token llega, y a la fila correcta
1. Después de activar, mirar todas las sesiones abiertas del usuario.

**Esperado:** el token quedó en la fila **de este dispositivo**, y las demás
—en particular una `IOS`— conservan el suyo.

> ⚠️ Verificar **esto**, no solo que la mutación devuelva `true`. Dos cosas
> se ven en verde y no entregan nada: un `PushSubscription` guardado donde va
> un token de FCM, y un token correcto escrito en la sesión de otro aparato.

### 38.4 · Llega con la app cerrada
1. Cerrar la app por completo y disparar una notificación desde el central.

**Esperado:** aparece en la bandeja del sistema. Tocarla abre la app.

### 38.8 · Tocar la notificación abre la pantalla del aviso
1. Con la app **cerrada**, tocar un aviso de inventario.
2. Repetir con la app abierta en otra pantalla.

**Esperado:** abre —o lleva— a la pantalla de ese inventario. Con la app ya
abierta **reusa la pestaña**, no abre otra.

> Necesitó las dos mitades. El central ahora manda el destino **dentro** del
> `notification` como `onActionClick`, además del `data` del mensaje: el
> service worker arma la notificación copiando campos de
> `payload.notification`, y el `data` del mensaje es **hermano** de
> `notification`, no hijo. Sin eso la notificación aparecía y tocarla no hacía
> nada — con la app cerrada, ni la abría.

### 38.9 · El destino se traduce a rutas de esta app
1. Provocar avisos de distinto tipo y tocarlos.

**Esperado:**

| El central manda | Abre |
|---|---|
| `/inventario/6579` | el inventario 6579 |
| `/operaciones/transferencias/431` | `/transferencias/431` |
| `/productos/1234` | la ficha `/producto/1234` |
| `/financiero/gastos/9` | caja chica |
| `/mis-compras/credito/…` | Mis finanzas |
| `/configuracion/seguridad` | Mi cuenta |
| `/operaciones/ventas/…`, `list-cotizacion` | la lista de notificaciones |

> ⚠️ **Los destinos del central son rutas del escritorio**, no de la PWA, y
> viajan sin cambios a los tres clientes. Traducirlos acá y no allá es
> deliberado: hacer que el central conozca las rutas de cada cliente lo obliga
> a cambiar cada vez que uno mueve una pantalla.
>
> Lo que no tiene equivalente cae en **la lista de notificaciones**, no en
> Inicio: el toque vino de un aviso, y su lista es lo único que dice algo
> sobre él.
>
> ⚠️ Si aparece un **bucle de redirección**, el sospechoso es la lista de
> rutas propias de `destino-notificacion.ts`: si acepta por prefijo en vez de
> exacto, devuelve una ruta que no existe y el comodín la vuelve a atrapar.

### 38.5 · Permiso denegado
1. Denegar el permiso y volver a Mi cuenta.

**Esperado:** dice que están bloqueados por el navegador y que se habilitan
desde sus ajustes de sitio. **No** vuelve a mostrar el botón: el navegador ya
no va a preguntar.

### 38.6 · iPhone sin instalar
1. Abrir la app en Safari de iPhone, sin instalarla.

**Esperado:** dice que hace falta instalar la app primero. No hay botón.

> No es una limitación de la app: Safari expone `PushManager` recién cuando la
> PWA corre desde la pantalla de inicio (iOS 16.4+).

### 38.7 · iPhone instalado
1. Instalar la PWA desde Compartir → Añadir a inicio y repetir 38.2 a 38.4.

**Esperado:** funciona igual que en Android.

### 38.10 · El aviso lleva la marca, no la campanita
1. Antes de probar, confirmar que el badge está publicado **como imagen**:
   `curl -sI https://<puerta>/icons/badge-96x96.png` tiene que responder
   `content-type: image/png`.
2. En un Android real, con la app **cerrada**, disparar una notificación desde
   el central.
3. Mirar la barra de estado y después desplegar la bandeja.

**Esperado:** en la barra de estado aparece la **silueta de la botella**, no la
campanita genérica. En la bandeja, el ícono grande es el logo de Bodega Franco,
no un círculo con la inicial. Tocarla sigue abriendo la pantalla del aviso
(38.8).

> ⚠️ **Un 200 no alcanza para el paso 1.** El `_redirects` devuelve
> `index.html` con 200 para todo archivo que no existe, así que un badge sin
> publicar responde `200 text/html` y el navegador vuelve a la campanita sin
> error. Hay que mirar el `content-type`.
>
> ⚠️ **Necesita las dos mitades, y en orden: primero la PWA, después el
> central.** El central manda `icon` y `badge` como rutas relativas
> (central #218); si llega antes que el archivo, el cambio parece no haber
> funcionado.

---

## Bloque 39 — Abrir una toma de inventario *(nuevo)*

**Necesita:** un usuario con rol `CREAR INVENTARIO` (o `ADMIN`) y **una sucursal
sin ninguna toma abierta**. Si todas las que ves tienen una abierta, finalizá o
cancelá esa primero desde el escritorio.

### 39.1 · El botón aparece solo con el rol

1. Entrá con un usuario **sin** `CREAR INVENTARIO` pero **con** `VER INVENTARIO`.
2. Andá a Inicio → Inventario.
3. Escribí a mano `/inventario/nuevo` en la barra del navegador.

**Esperado:** en el paso 2 **no** hay botón *Nuevo inventario*. En el paso 3 la
app avisa «No tenés permiso para entrar a esa sección» y vuelve a Inicio. Que el
botón no esté no alcanza: la URL escrita a mano tiene que rebotar igual.

### 39.2 · Con el rol, el botón lleva al alta

1. Entrá con un usuario **con** `CREAR INVENTARIO`.
2. Inicio → Inventario → *Nuevo inventario*.

**Esperado:** pantalla «Nuevo inventario» con el selector de sucursal ya puesto
en **tu** sucursal, tu nombre en *Responsable*, tipo *Por zona*, y el aviso
sobre sectores y zonas.

### 39.3 · Solo sucursales que pueden contar

1. Abrí el selector de sucursal.

**Esperado:** **no** están `SERVIDOR` ni `COMPRAS`. Son sucursales sin depósito:
no mueven stock, así que no hay nada que inventariar. Tampoco están las
inactivas.

### 39.4 · Las tomas abiertas se listan todas

1. Elegí una sucursal que ya tenga inventarios abiertos — `SUC. CENTRAL` tiene
   **24** en la base de bodega.

**Esperado:** «Tomas abiertas en esta sucursal (N)» con **todas**, cada una con
su número, quién la abrió y **hace cuántos días está abierta**. Arriba, una
línea que dice cuántas son y cuál es la más vieja. **El botón *Iniciar
inventario* sigue disponible.**

⚠️ Lo que no puede pasar es que muestre una sola: con 24 abiertas, ver una hace
pensar «la cierro y sigo».

### 39.4b · Cancelar una toma abandonada

1. En una toma vieja de la lista, tocá **Cancelar** y confirmá.
2. Verificá que desaparece de la lista.
3. Consultá el stock de algún producto que esa toma tuviera contado.

**Esperado:** desaparece de las abiertas y **el stock no se movió**. Cancelar
pone la toma en `CANCELADO` y desactiva sus ajustes; no aplica nada.

⚠️ Tocar *Cancelar* **no** tiene que abrir el detalle de la toma: la card
entera navega, y el botón tiene que frenar ese click.

### 39.4c · Iniciar igual, avisado

1. Con tomas abiertas en la lista, tocá *Iniciar inventario*.

**Esperado:** la confirmación **dice cuántas tomas abiertas hay** y cuál es la
más vieja, antes de preguntar. Confirmando, la toma nueva se crea igual.

### 39.5 · Cancelar la confirmación no crea nada

1. Elegí una sucursal libre y tocá *Iniciar inventario*.
2. En el diálogo, tocá **Cancelar**.
3. Volvé a la lista de inventarios y refrescá.

**Esperado:** no se creó ninguna toma. En `frc-mobile` sí se crea — su
confirmación compara mal y siempre sigue de largo.

### 39.6 · Iniciar de verdad

1. Elegí una sucursal libre, tocá *Iniciar inventario* y confirmá.

**Esperado:** aparece el detalle del inventario recién creado, con estado
**ABIERTO**, tu nombre, tipo `ZONA`, y **«Sin zonas»** con el texto «Agregá la
primera para empezar». El botón *Volver* no debería regresar al formulario de
alta.

### 39.7 · El aviso push le llega a los demás

1. Con otro dispositivo o usuario que tenga rol de inventario y las
   notificaciones activadas, mirá si llega el aviso de «inventario iniciado».

**Esperado:** llega. Lo manda el central al detectar que es un alta. Si no
llega, revisá primero las notificaciones push (bloque 38) antes de culpar a esta
pantalla.

### 39.8 · Sin conexión al central, no deja crear a ciegas

1. Elegí una sucursal y, antes de que responda, cortá la conexión (modo avión o
   apagando el túnel al central).
2. Cambiá de sucursal en el selector.

**Esperado:** un aviso de que **no se pudo verificar** si hay tomas abiertas.
La lista queda vacía pero **sin decir que no hay ninguna**: eso sería afirmar
algo que nadie comprobó.

---

## Bloque 40 — Zonas de la toma *(nuevo)*

**Necesita:** el inventario abierto del bloque 39 y una sucursal con sectores y
zonas cargadas (si no hay, creálas en Lugares del depósito — bloque 36).

### 40.1 · Agregar la primera zona

1. En el detalle del inventario abierto, tocá *Agregar zona*.
2. Elegí una zona de la lista.

**Esperado:** el diálogo lista las zonas con su sector abajo y tiene un campo
para buscar por nombre. Al elegir una, el detalle recarga y muestra una card de
esa zona, con «0 de 0 contados».

### 40.2 · Una zona ya agregada no se vuelve a ofrecer

1. Tocá *Agregar zona* de nuevo.

**Esperado:** la zona del paso anterior **no está** en la lista. Si apareciera y
la eligieras, el central rechazaría el duplicado con un error.

### 40.3 · Las zonas inactivas tampoco

1. Desactivá una zona desde Lugares del depósito (bloque 36).
2. Volvé al inventario y tocá *Agregar zona*.

**Esperado:** esa zona no aparece. Desactivar es exactamente eso: sacarla de las
tomas nuevas sin tocar el histórico de las viejas.

### 40.4 · Buscar por nombre

1. Con varias zonas disponibles, escribí parte del nombre de una en el campo de
   búsqueda.

**Esperado:** la lista se recorta. Buscando por el nombre del **sector** también
filtra. Con un texto que no coincide con nada, dice «Ninguna zona coincide con
eso» en vez de quedar en blanco.

### 40.5 · Sin zonas para agregar

1. Agregá **todas** las zonas de la sucursal a la toma y tocá *Agregar zona*.

**Esperado:** el diálogo explica que no quedan zonas y ofrece **Crear una
zona**. No un diálogo vacío.

### 40.5b · Crear la zona que falta, en un sector que ya existe

1. En *Agregar zona*, tocá **No está la zona**.
2. Elegí un sector, escribí el nombre de la zona y tocá **Crear**.

**Esperado:** la zona se crea y **queda agregada a la toma en un solo paso**,
sin volver a la lista a elegirla. Aparece su card en el detalle.

**Verificá también** que en Lugares del depósito la zona nueva figura dentro
del sector elegido, **en mayúsculas** en la base y mostrada con inicial
mayúscula en pantalla.

### 40.5c · Crear también el sector

1. En el formulario de zona nueva, tocá **El sector tampoco está**.
2. Escribí el nombre del sector y el de la zona, y tocá **Crear**.

**Esperado:** se crean los dos y la zona entra a la toma. En Lugares del
depósito aparece el sector nuevo con esa única zona.

### 40.5d · Si la zona falla, el sector no se pierde

1. Repetí 40.5b usando el nombre de una zona **que ya exista en ese sector**.

**Esperado:** avisa el error del central. Al volver a abrir *Agregar zona* →
*No está la zona*, el sector que hayas creado **sigue estando en el selector**:
no hay que crearlo de nuevo.

### 40.6 · Concluir una zona

1. En la card de una zona, tocá *Concluir* y confirmá.

**Esperado:** la card queda marcada «Concluido» y el botón pasa a *Reabrir*. El
contador «Concluidas» del resumen sube en uno.

### 40.7 · Una sola zona abierta a la vez

1. Con una zona **sin concluir**, tocá *Reabrir* en otra que sí está concluida.

**Esperado:** avisa «Ya tenés otra zona abierta. Concluila antes de reabrir
esta» y **no** la reabre. Concluí la abierta y repetí: ahora sí reabre.

### 40.8 · Con la toma cerrada no se tocan las zonas

1. Finalizá el inventario y volvé al detalle.

**Esperado:** desaparecen *Agregar zona*, *Concluir*, *Reabrir* y *Contar*. Solo
queda *Revisar*: un conteo cerrado es un hecho histórico.

---

## Bloque 42 — Agregar un producto al conteo *(nuevo)*

**Necesita:** una toma abierta con al menos una zona, y productos con código de
barras a mano.

### 42.1 · El botón está incluso con la zona vacía

1. Agregá una zona nueva a la toma y tocá *Contar*.

**Esperado:** la pantalla dice que la zona todavía no tiene productos e invita
a agregar el primero. El botón **Agregar producto** está en la barra de abajo.

### 42.2 · Buscar por descripción

1. Tocá *Agregar producto* y escribí parte del nombre de un producto.
2. Elegí una presentación.

**Esperado:** el ítem aparece en la lista con **Sistema** ya cargado con el
stock de esa sucursal y el campo **Contado en blanco**. Escribí una cantidad y
guardá.

### 42.3 · Buscar por código de barras

1. Tocá *Agregar producto* y escribí el código de barras completo.

**Esperado:** encuentra el producto igual que por descripción.

### 42.4 · Escanear con la cámara

1. Tocá *Agregar producto* y después el ícono de la cámara.
2. Escaneá un producto de la góndola.

**Esperado:** lo encuentra y lo suma al conteo. **Probalo en el teléfono
real**, no solo en Chrome.

### 42.5 · Un código de balanza trae el peso como conteo

1. Pesá un producto en la balanza, y escaneá la etiqueta que imprime.

**Esperado:** el ítem entra con **Contado ya cargado con los kilos** del
código, y *Sistema* con el stock. La diferencia se ve enseguida.

### 42.6 · No se duplica una presentación

1. Agregá un producto y, sin salir, volvé a *Agregar producto* y elegí **la
   misma presentación**.

**Esperado:** avisa que ya está en esta zona y **no la agrega de nuevo**. Dos
renglones de lo mismo se suman los dos al finalizar.

### 42.7 · Otra presentación del mismo producto sí entra

1. Con un producto que tenga «unidad» y «caja», agregá las dos.

**Esperado:** entran las dos como ítems separados. Es correcto: el conteo es
por presentación.

### 42.8 · Con la toma cerrada no aparece

1. Finalizá o cancelá la toma y entrá a una zona.

**Esperado:** no está el botón *Agregar producto*. El alcance de una toma
cerrada ya es un hecho histórico.

### 42.9 · Contando un renglón, el botón no está

1. Con la toma abierta, entrá a una zona con productos y **desplegá una card**.

**Esperado:** desaparece *Agregar producto* y abajo queda solo *Guardar
conteo*. Al **colapsar** la card vuelve a aparecer. Con la card abierta el
botón compite con el de guardar y se lee como si fuera el paso siguiente del
conteo.

### 42.10 · Sin conexión no agrega con un cero inventado

1. Cortá la conexión y tocá *Agregar producto*, eligiendo algo.

**Esperado:** avisa el error y **no crea el ítem**. Lo que no puede pasar es
que lo agregue con Sistema en 0: eso afirmaría que no hay stock de ese
producto.

---

## Bloque 43 — Vencimiento sugerido y transferencias pendientes *(nuevo)*

### 43.1 · El vencimiento viene cargado

1. Entrá a contar una zona con productos que hayan entrado por compra o
   transferencia.

**Esperado:** el campo *Vencimiento* llega **con fecha**, y debajo dice de
dónde salió: «Sugerido de Nota de compra #…», «Sugerido de el último
inventario», «Sugerido de una transferencia».

### 43.2 · Es el más próximo a vencer

1. Buscá un producto que tenga **dos lotes** con vencimientos distintos
   (mirá Control de inventario → productos vencidos para encontrar uno).

**Esperado:** el campo trae **el que vence primero**, no el más lejano ni el
último que entró.

### 43.3 · Una fecha ya vencida se avisa

1. Buscá una presentación cuyo único vencimiento conocido ya pasó.

**Esperado:** trae esa fecha igual, pero la pista dice **«ya vencido»** y se ve
en rojo. Lo que no puede pasar es que aparezca una fecha pasada sin ninguna
señal.

### 43.4 · Lo cargado a mano no se pisa

1. Contá un ítem, escribile un vencimiento y guardá.
2. Salí de la pantalla y volvé a entrar.

**Esperado:** conserva **tu** fecha, sin la pista de «sugerido». Una sugerencia
no corrige lo que alguien escribió mirando el envase.

### 43.5 · La sugerencia se guarda con el conteo

1. En un ítem con fecha sugerida, escribí solo la cantidad y guardá.
2. Volvé a entrar.

**Esperado:** el vencimiento quedó guardado junto con el conteo.

### 43.6 · Si no se puede consultar, lo dice

1. Cortá la conexión y entrá a contar una zona.

**Esperado:** los campos quedan vacíos **y aparece el aviso** de que no se
pudieron traer los vencimientos. Un campo vacío en silencio diría que no hay
vencimiento conocido, que es otra cosa.

### 43.7 · Aviso de transferencias sin recibir

1. Dejá una transferencia en camino a la sucursal de la toma, sin recibir.
2. Abrí el detalle del inventario.

**Esperado:** franja de aviso arriba: «N transferencias sin recibir. Continuar
el conteo dejará el stock mal en la sucursal». Con una sola dice
«1 transferencia», en singular. Tocarla lleva a transferencias.

### 43.8 · También ve las que ya llegaron

1. Avanzá esa transferencia hasta que esté **en destino**, sin recibirla.

**Esperado:** el aviso **sigue apareciendo**. ⚠️ Es el caso que `frc-mobile` no
cubre: filtra solo `TRANSPORTE_EN_CAMINO` y no ve las que están en destino
esperando recepción.

### 43.9 · Con la toma cerrada no aparece

1. Finalizá o cancelá la toma y volvé al detalle.

**Esperado:** sin aviso. El conteo ya ocurrió; avisarlo ahora no sirve de nada.

---

## Bloque 41 — Lo contado llega al stock *(nuevo, crítico)*

**Por qué está acá:** la app escribía el conteo en un campo que el central
**no mira** al finalizar el inventario, así que el ajuste de stock salía de un
número que nadie había contado. Es un defecto que no se puede ver mirando la
pantalla — hay que mirar el stock después de finalizar.

**Necesita:** un producto de prueba con stock conocido y permiso para consultar
el stock desde el escritorio o la ficha de producto.

### 41.1 · La diferencia en pantalla tiene el signo correcto

1. Abrí una toma, agregá una zona con productos y entrá a *Contar*.
2. En un ítem que el sistema dice **10**, escribí **7**.

**Esperado:** la diferencia se muestra **−3** (faltante) mientras escribís, no
+3. Con **12** tiene que decir **+3**.

### 41.2 · El stock queda como lo contado

1. Anotá el stock del sistema de un producto antes de empezar: **S**.
2. Contá ese producto con un número distinto: **C**.
3. Guardá el conteo, concluí la zona y **finalizá** el inventario.
4. Consultá el stock de ese producto.

**Esperado:** el stock pasa a ser **C**, lo contado. Si quedó en **S** —sin
moverse— el conteo no llegó al cálculo, que es exactamente el bug que este
bloque cuida.

### 41.3 · Lo que coincide queda «cantidad exacta»; lo que no, «modificado»

1. En una zona, contá un ítem **igual** al sistema y otro **distinto**.
2. Guardá y andá a *Revisar*.

**Esperado:** el que coincidió aparece con el chip **Cantidad exacta**; el que
no, con **Modificado**. Antes todos salían «Cantidad exacta», incluidos los que
tenían diferencia — que son justo los que el supervisor busca.

### 41.4 · Sin contar no es contado en cero

1. Dejá un ítem de la zona **sin escribir nada**.
2. Mirá el resumen del detalle y la pantalla de revisión.

**Esperado:** ese ítem cuenta como **no contado** —no suma a «Ítems contados» ni
a «Con diferencia»— y en revisión dice «sin contar», no «0».

⚠️ **Al finalizar NO entra en el ajuste: el central lo saltea.** Este plan decía
lo contrario y nunca fue cierto — el central reventaba con un
`NullPointerException` y la toma no se podía finalizar. Tomarlo como cero le
llevaría el stock a cero a un producto que nadie miró.

La confirmación de *Finalizar* dice cuántos quedan sin contar. Verificalo:
dejá un ítem sin contar y mirá que el diálogo lo mencione.

### 41.5 · Finalizar una toma vieja avisa lo que va a hacer

1. Abrí una toma con más de 180 días (las de 2023 de `SUC. CENTRAL` sirven) y
   tocá *Finalizar*.

**Esperado:** la confirmación dice **cuántos días lleva abierta** y que va a
ajustar el stock de **hoy** con lo que se contó entonces, y sugiere cancelarla.
El botón de confirmar se ve como destructivo.

⚠️ **No la finalices en producción para probar esto** — mirá el diálogo y
cancelá. Si la toma tiene ítems contados, finalizarla mueve stock de verdad.

### 41.6 · Cancelar desde el detalle

1. En una toma abierta, tocá *Cancelar toma* y confirmá.

**Esperado:** el estado pasa a **CANCELADO**, desaparece de las tomas abiertas
de la sucursal, y el stock queda igual.

---

## Bloque 44 — La lista del conteo y el campo de fecha *(nuevo)*

**Por qué está acá:** la pantalla de conteo pasó de tener los tres campos de
cada ítem siempre abiertos a una lista desplegable, y el vencimiento pasó de un
`<input type="date">` a un calendario propio. Lo que hay que probar es
justamente lo que un test no alcanza: que en el teléfono, de pie frente a la
góndola, no se pierda nada al colapsar y que el calendario se pueda usar con
el pulgar.

**Necesita:** una toma **abierta** con una zona de al menos **cinco** ítems, y
uno de ellos con vencimiento ya cargado de una compra o transferencia. El
teléfono real: en el escritorio el calendario se toca con el mouse y eso no
prueba nada del tamaño de los objetivos.

### 44.1 · La zona entra colapsada y se lee entera

1. Entrá a *Contar* en una zona con cinco o más ítems.

**Esperado:** los cinco productos se ven **sin scrollear** o casi, cada uno en
un renglón con su presentación, el stock del sistema y la diferencia. Ningún
campo de texto abierto. Arriba, la barra de avance con «0 de 5 contados».

### 44.2 · Se despliega uno a la vez

1. Tocá el primer renglón. Tocá el tercero.

**Esperado:** al abrir el tercero, el primero **se cierra solo**. Nunca hay dos
formularios abiertos.

### 44.3 · Lo escrito sobrevive al colapso

1. Abrí un ítem, escribí una cantidad y elegí un estado.
2. **Cerralo** tocando su cabecera. Abrí otro. Volvé al primero.

**Esperado:** la cantidad y el estado siguen ahí. El botón *Guardar conteo (n)*
sigue contando ese ítem.

⚠️ Es el caso que más importa del bloque: si esto falla, se pierde trabajo ya
hecho en medio de un pasillo y sin ningún aviso.

### 44.4 · La cabecera dice si vale la pena abrir

1. Contá un ítem con un número **mayor** al del sistema y otro **menor**.
   Dejá un tercero sin tocar.

**Esperado:** en las cabeceras colapsadas, el primero muestra la diferencia en
**+** (naranja), el segundo en **−** (rojo) y el tercero un **guion**. Los dos
contados muestran el **tilde** en la miniatura; el tercero, el ícono de
producto.

### 44.5 · El avance se mueve mientras se cuenta

1. Con la zona a medio contar, mirá la barra de arriba.

**Esperado:** dice cuántos de cuántos van y cuántos tienen diferencia, y cambia
**al escribir**, sin necesidad de guardar.

### 44.6 · El calendario se abre y se usa con el pulgar

1. Abrí un ítem y tocá el ícono de almanaque del campo *Vencimiento*.

**Esperado:** se abre el calendario de la app —**no** el selector del sistema
operativo—, los días son objetivos cómodos de tocar, y elegir uno lo escribe en
el campo como `dd/mm/aaaa`. El formulario **queda abierto** después de cerrar
el calendario.

### 44.7 · La fecha se puede escribir a mano

1. En el campo *Vencimiento*, escribí `15/03/2027` con el teclado.
2. Sacá el foco del campo y guardá.

**Esperado:** lo toma. Guardado y recargada la pantalla, sigue diciendo
`15/03/2027`.

⚠️ Escribí también algo que no es una fecha (`aaa`, `31/02/2027`) y salí del
campo: tiene que quedar **vacío**, no con la fecha anterior.

### 44.8 · El vencimiento anterior se ve y se puede copiar

1. Abrí el ítem que ya tenía vencimiento cargado.

**Esperado:** debajo del campo dice **«Anterior dd/mm/aaaa»** con la fuente
—«Nota de compra #123», «una transferencia», «el último inventario»— y un
botón **usar**. Tocarlo copia esa fecha al campo.

⚠️ Si el anterior **ya venció**, la línea se ve en rojo y aclara «ya vencido».

### 44.9 · Un vencimiento vencido se marca en la cabecera

1. Cargá en un ítem una fecha anterior a hoy y cerrá la tarjeta.

**Esperado:** en la cabecera colapsada aparece el ícono de vencido, en rojo,
al lado del nombre del producto.

### 44.10 · Dos renglones de la misma presentación ofrecen lotes distintos

1. En una zona con **dos renglones de la misma presentación** —dos lotes—,
   abrí los dos y mirá el campo *Vencimiento*.

**Esperado:** las fechas **ofrecidas** debajo de cada campo son **distintas**.
Si el central conoce dos lotes, cada renglón ofrece uno; si conoce uno solo, el
segundo no ofrece nada. Los dos campos arrancan vacíos.

⚠️ Es el defecto que reportó el operador: la sugerencia se pedía solo por
presentación, así que los dos renglones recibían la misma fecha y al guardar
quedaba escrita en los dos — «le puse la fecha a uno y me la puso en los dos».

### 44.11 · Cargarle la fecha a un renglón no toca la del otro

1. Con dos renglones de la misma presentación, escribí una fecha en uno.
2. Guardá y volvé a entrar.

**Esperado:** solo ese renglón cambió. El otro conserva la suya, y el central
no rechaza el guardado por renglón duplicado.

### 44.12 · Borrar la fecha la deja borrada

1. Borrá el contenido del campo *Vencimiento* de un renglón.

**Esperado:** queda **vacío**. No se vuelve a prellenar solo con la sugerencia
— borrar es una decisión, no un campo sin tocar.

### 44.13 · Guardar sigue guardando lo mismo

1. Contá tres ítems, guardá.
2. Volvé a entrar a la zona.

**Esperado:** los tres conservan cantidad, vencimiento y estado, y el toast dice
«Conteo guardado». La diferencia de cada uno coincide con la que se veía antes
de guardar.

### 44.14 · Zona vacía y sin conexión

1. Entrá a una zona **sin ítems**.
2. Con la zona cargada, cortá la conexión y tocá *Reintentar* del estado de
   error (o entrá con el central caído).

**Esperado:** la zona vacía invita a agregar el primer producto; el error dice
qué pasó y ofrece reintentar. En ninguno de los dos casos aparece una lista a
medio dibujar.

### 44.15 · Tema oscuro y tema claro

1. Cambiá el tema en *Mi cuenta → Aplicación* y volvé a la pantalla.

**Esperado:** en los dos temas se leen el título del producto, el stock del
sistema, la línea de «Anterior» y el calendario abierto. El tilde de contado y
la barra de avance se distinguen del fondo.

---

## Bloque 45 — Renglones repetidos en el conteo *(nuevo)*

**Por qué está acá:** la regla de qué es un renglón duplicado cambió **en el
central**, y pasó de `(inventario, producto, vencimiento)` a
`(zona, presentación, vencimiento)`. Es una relajación —nada que funcionaba
dejó de funcionar—, pero cuatro casos que antes fallaban ahora tienen que
entrar, y uno solo tiene que seguir fallando. La app ya no chequea nada de
esto: muestra lo que el central conteste.

**Necesita:** una toma **abierta** con **dos zonas**, y un producto con al
menos dos presentaciones («unidad» y «caja x12» o equivalente).

⚠️ **Probalo también desde el escritorio.** El cambio es del central y le llega
a los dos frentes; el escritorio estaba igual de roto y tiene que haber
mejorado igual.

### 45.1 · El mismo producto en dos zonas — antes fallaba

1. Contá un producto en la zona A y guardá.
2. Entrá a la zona B, *Agregar producto*, elegí **el mismo producto**.

**Esperado:** se agrega. Es el caso normal de un inventario por zona: hay stock
en góndola y en depósito, y los conteos se suman.

### 45.2 · Unidad y caja x12 del mismo producto — antes fallaba

1. En una zona, agregá «unidad» de un producto **sin cargarle vencimiento**.
2. Agregá «caja x12» del mismo producto.

**Esperado:** entran las dos. Son dos presentaciones y dos renglones.

### 45.3 · Guardar el mismo producto contado en dos zonas — antes fallaba

1. Contá el mismo producto en la zona A y en la zona B, dejando en las dos el
   **vencimiento sugerido** (que es la misma fecha, porque sale del mismo lote).
2. Guardá el conteo de las dos.

**Esperado:** guardan las dos. Antes el segundo fallaba, y era el caso más
probable de todos porque la sugerencia propone siempre la misma fecha.

### 45.4 · Dos lotes de la misma presentación — antes fallaba

1. En una zona, agregá «unidad» con vencimiento 20/11/2026.
2. Agregá «unidad» otra vez, con vencimiento 05/01/2027.

**Esperado:** entran las dos. Son dos lotes.

### 45.5 · El mismo renglón repetido — tiene que seguir fallando

1. En una zona, agregá «unidad» de un producto y **no le cargues vencimiento**.
2. Agregá «unidad» del mismo producto otra vez, también sin fecha.

**Esperado:** se rechaza, y el mensaje **nombra la zona** y dice que le cargues
la fecha a la que ya está o que las cuentes juntas en ese renglón. Nunca un
texto en inglés ni nombres de clases de Java.

⚠️ Es el único caso que produce un dato sin sentido: el central suma los dos
renglones al finalizar y el conteo sale doble.

### 45.6 · El mismo renglón con la misma fecha — también sigue fallando

1. Repetí 45.5 pero con la **misma fecha** cargada en los dos.

**Esperado:** se rechaza, y el mensaje dice que un lote distinto va con otra
fecha y que el mismo lote se cuenta en un solo renglón. Es un texto distinto
al de 45.5, porque el problema es otro.

---

## Bloque 46 — El vencimiento que el central conoce, y quitar un producto *(nuevo)*

**Por qué está acá:** el campo *Vencimiento* llegaba siempre vacío. No era que
faltaran datos: la consulta los descartaba. Se anclaba al último inventario de
la sucursal, y la toma que se está contando **es** el último inventario. Ahora
hay una consulta aparte, sin ancla. Y se agregó poder sacar un renglón del
conteo.

**Necesita:** una toma **abierta** en una sucursal con historial —compras o
transferencias recibidas de meses anteriores— y un producto que se haya
comprado alguna vez con vencimiento. El teléfono real.

⚠️ **El punto 46.3 conviene mirarlo también desde el escritorio**: el arreglo
del ancla es del central y le llega a los dos frentes.

### 46.1 · El campo arranca vacío y la fecha conocida se ofrece abajo

1. Abrí una zona y desplegá un producto que se compre con vencimiento.

**Esperado:** el campo *Vencimiento* está **vacío**, y debajo dice «Anterior
dd/mm/aaaa» con su origen —«Nota de compra #…», «una transferencia», «el último
inventario»— y un botón **usar**.

⚠️ Si esa fecha ya venció, la línea se ve en rojo y lo aclara. Pero el **campo
sigue vacío** y la cabecera del renglón **no** se marca como vencida: nadie
cargó nada todavía.

### 46.1b · «usar» adopta la fecha, y recién ahí se guarda

1. Tocá *usar*. Escribí una cantidad y guardá.
2. Volvé a entrar a la zona.

**Esperado:** al tocar *usar* la fecha pasa al campo y el botón desaparece —la
línea queda como constancia—. Después de guardar, la fecha sigue ahí.

⚠️ Ahora probá lo contrario: contá un producto **sin tocar** el vencimiento y
guardá. Al volver, el campo tiene que seguir **vacío**. Antes se guardaba la
fecha ofrecida sin que nadie la hubiera mirado, y el conteo afirmaba un
vencimiento que nadie confirmó.

### 46.2 · Un producto que el central no conoce no inventa nada

1. Desplegá un producto sin historial de compras con vencimiento.

**Esperado:** el campo queda **vacío**, sin cartel de «Sugerido de…». Vacío es
«no hay dato», y es distinto de una fecha inventada.

### 46.3 · El reporte de productos vencidos con una toma abierta

1. En una sucursal que tenga una toma **abierta**, entrá a *Productos vencidos*.

**Esperado:** muestra filas. Antes quedaba en blanco mientras hubiera una toma
abierta o cancelada como última de esa sucursal.

### 46.4 · Quitar un producto agregado por error

1. Agregá un producto a la zona. Tocá el menú `⋮` de su renglón.
2. Elegí *Quitar del conteo* y confirmá.

**Esperado:** el aviso nombra el producto **y su presentación** —«unidad»,
«caja x 6»—, porque dos renglones pueden ser del mismo producto. Al confirmar,
el renglón desaparece y el avance de arriba se recalcula.

### 46.5 · Cancelar no borra

1. Repetí 46.4 pero tocá *Cancelar*.

**Esperado:** no pasa nada. El renglón sigue con su cantidad y su fecha.

### 46.6 · Quitar un renglón con conteo escrito y sin guardar

1. Escribí una cantidad en un renglón, **sin guardar**.
2. Quitá ese mismo renglón.

**Esperado:** desaparece, y el contador de *Guardar conteo (n)* **baja**. Si
quedara contándolo, guardar fallaría contra un renglón que ya no existe.

⚠️ Lo contado en ese renglón se pierde: el borrado es de verdad. Por eso
confirma.

### 46.7 · Con la toma cerrada no se puede quitar

1. Entrá a contar una zona de una toma **concluida** o **cancelada**.

**Esperado:** el menú `⋮` **no aparece** en ningún renglón, igual que no
aparece *Agregar producto*.

### 46.8 · Sin conexión al quitar

1. Cortá la conexión y quitá un renglón.

**Esperado:** dice qué pasó y el renglón **sigue ahí**. No puede desaparecer de
la pantalla algo que el central no borró.

---

## Bloque 47 — Contar por lote y la fecha de retiro *(nuevo)* — ⚠️ **7/17, y un hallazgo crítico** (Claude en Chrome + DB directa, alpha, usuario MAURO, 2026-08-27)

**Por qué está acá:** un producto con control de lote entra al conteo **como
cualquier otro** —un renglón—, pero **no se puede contar hasta que tenga lote**:
el campo *Contado* queda bloqueado. El lote se elige, o se crea, desde el menú
**⋮**. Y las dos fechas del lote —vencimiento y retiro— viven en el maestro, que
es **uno solo en toda la red**: corregirlas reordena el FEFO en todas las
sucursales.

**Necesita:**
- Un central con la migración **`V203.5`** (`inventario_producto_item.lote_id`).
  ✅ **Resuelto el 2026-08-27**: la mitad de backend
  (`claude/recepcion-numero-lote-3tfwat`) ya está mergeada a `develop` del
  central, y el detalle de inventario contra alpha carga sin el error
  `FieldUndefined` (ver 19.2).
- Un producto con **`lote = true`**. En `bodega3` hay **3**; en la base de
  `alpha` (`localhost:5553`, consultada directo por SQL) hay exactamente
  **2**: `BANES FORTE` (id 5) y `ACTOCEF 500 10 COMPRIMIDO DE 500` (id 1). Se
  usó `BANES FORTE` para esta pasada.
- Una toma **abierta** en una sucursal con depósito. **La #2334 se concluyó**
  durante el día — se abrió una toma nueva de prueba (**#2335**, SUC. CENTRAL,
  zona B2) para este bloque y **se canceló al terminar** (39.4b: "Cancelar
  toma" desde el menú ⋮ del detalle — confirma que el stock no se toca).

⚠️ **Los puntos 47.11, 47.12 y 47.13 tocan datos que ve todo el mundo.** El lote
que se cree y la fecha que se corrija valen para todas las sucursales: se usó
un lote de prueba con nombre identificable (`CLAUDE-TEST-*`) para no chocar
con datos reales — aunque, como se ve abajo, ninguno llegó a crearse.

### 🔴 Hallazgo crítico: `crearLote` no existe en el schema de GraphQL — ✅ **arreglado el 2026-08-27, falta desplegar**

> **Causa y arreglo.** La mutation **sí estaba escrita** en el central
> (`MovimientoStockLoteGraphQL.crearLote` +
> `operaciones/movimiento-stock-lote.graphqls`), pero **compartía nombre** con el
> `crearLote()` de SIFEN. GraphQL fusiona los `extend type Mutation` por nombre
> de campo: ganaba el de SIFEN —sin argumentos y devolviendo `LoteDE`—, el
> central arrancaba sin quejarse y la app recibía un `UnknownArgument` por cada
> argumento. Se renombró a **`crearLoteProducto`** en el central y en la PWA, y
> se sumó `SchemaSinCamposDuplicadosTest` para que un choque así falle en el CI
> en vez de en el mostrador.
>
> ⚠️ **Los casos de abajo siguen sin probar hasta que alpha corra un central con
> el renombre.** La PWA con este cambio **no crea lotes contra un central
> viejo** —y tampoco los creaba antes—, así que hay que desplegar las dos
> mitades.

Bloquea **47.11, 47.12, 47.14, 47.15, 47.16, 47.17** enteros (todo lo que
depende de crear o corregir un lote desde la app).

El PR de backend (`ab0b0475`, "conteo por lote y alta/correccion de fechas
del lote") agregó `LoteService.crearLote()` y
`LoteService.actualizarFechasLote()` como métodos de servicio Java —pero
**nunca los expuso como mutation de GraphQL**. Verificado con:

```
grep -rn "crearLote\|actualizarFechasLote" src/main/java/com/franco/dev/graphql/
```

El único resultado es `LoteDEGraphQL.java:73`, un `crearLote()` **sin
argumentos**, completamente distinto: crea un lote de **Documento Electrónico
para SIFEN** (facturación electrónica), no un lote de producto. Como
GraphQL resuelve por nombre de campo, la mutation que manda la PWA
(`crearLote(productoId, numeroLote, fechaVencimiento, fechaRetiro,
observacion, usuarioId)`) choca contra ese mutation de SIFEN y el central
devuelve seis errores de validación, uno por argumento:

```json
{"errors":[
  {"message":"Validation error of type UnknownArgument: Unknown field argument productoId @ 'crearLote'"},
  {"message":"Validation error of type UnknownArgument: Unknown field argument numeroLote @ 'crearLote'"},
  {"message":"Validation error of type UnknownArgument: Unknown field argument fechaVencimiento @ 'crearLote'"},
  {"message":"Validation error of type UnknownArgument: Unknown field argument fechaRetiro @ 'crearLote'"},
  {"message":"Validation error of type UnknownArgument: Unknown field argument observacion @ 'crearLote'"},
  ...
]}
```

Capturado interceptando `XMLHttpRequest` en el navegador (Angular
`HttpClient` usa XHR, no `fetch` — un monkeypatch de `fetch` no lo detecta).
Confirmado también contra la base: después de tres intentos de "Crear nuevo
lote" (`CLAUDE-TEST-1/2/3/4`), `SELECT * FROM operaciones.lote WHERE
producto_id = 5` sigue mostrando solo el lote `5555` que ya existía — la
app responde con un toast de error pero ninguna fila nueva se crea.

**A diferencia de `crearLote`**, `buscarLotesDeProducto` y `stockPorLote` sí
funcionan (viven en `TransferenciaItemGraphQL.java` y
`MovimientoStockLoteGraphQL.java`, reusados de la función de transferencias)
— por eso 47.3-47.6 y 47.9 pasan sin problema: todo lo que **lee** lotes
anda, todo lo que **crea o corrige** un lote está roto.

### 47.1 · Un producto con lote entra como cualquier otro — ✅ PASÓ

1. Entrá a la zona, tocá **Agregar producto** y elegí el producto con lote.

**Esperado:** aparece **un solo renglón**, no uno por lote. La cabecera dice
**«Sin lote»** en ámbar antes de la presentación, y *Sistema* muestra la
existencia del producto.

Confirmado exacto: un renglón «BANES FORTE», cabecera «Sin lote» en ámbar,
`Sistema: -5,00` (la existencia real del producto, negativa en este caso).

### 47.2 · Sin lote no se puede contar — ✅ PASÓ

1. Desplegá ese renglón.

**Esperado:** el campo *Contado* está **deshabilitado**. Debajo hay un recuadro
punteado que explica por qué, con dos botones: **Buscar lote** y **Crear lote**.

Confirmado exacto, con el texto "...control de lote. Elegí o creá el lote
para poder contarlo."

### 47.3 · Elegir un lote existente completa el renglón — ✅ PASÓ

1. Menú **⋮ → Agregar lote** (o el botón *Buscar lote*).
2. Elegí uno de la lista.

**Esperado:** el renglón **sigue siendo uno** —no se agrega otro—, la cabecera
pasa a decir `Lote <número>` y el campo *Contado* se habilita.

Confirmado: cabecera pasó a «Lote 5555» y el campo *Contado* se habilitó.

### 47.4 · El «Sistema» pasa a ser el del lote — ✅ PASÓ

1. Mirá el número de *Sistema* antes y después de asignar el lote.

**Esperado:** cambia de la existencia del producto al **saldo de ese lote**. Si
sigue mostrando el total del producto, anotalo: el renglón mostraría un faltante
que no existe.

Confirmado: pasó de `Sistema: -5,00` (producto) a `Sistema: 0,00` (saldo del
lote 5555, que en la base tiene saldo cero).

### 47.5 · Buscar por parte del número, en minúsculas — ⚠️ PARCIAL

1. En el buscador de lotes escribí `l-20` (o el fragmento que corresponda).

**Esperado:** encuentra el lote aunque esté guardado en mayúsculas — la
normalización la hace el central. Los lotes que **ya están en la zona** salen en
gris diciendo «ya está», no desaparecen de la lista.

Se probó buscar `55` sobre el lote `5555` — encuentra por fragmento
numérico. **No se pudo probar la normalización de mayúsculas/minúsculas**:
el único lote de prueba disponible (`5555`) no tiene letras. Falta repetir
con un lote tipo `L-2026-88`.

### 47.6 · Un segundo lote abre un renglón nuevo — ⚠️ NO SE PUDO CONFIRMAR (bloqueado por el hallazgo crítico)

1. En un renglón que **ya tiene** lote, menú **⋮ → Agregar otro lote**.
2. Elegí un lote distinto.

**Esperado:** se agrega un **renglón nuevo** con ese lote, y el primero **queda
intacto con lo que ya se contó**. Es cómo se cuentan dos lotes del mismo
producto en la misma zona.

El menú **sí** ofrece «Agregar otro lote» además de «Crear nuevo lote» y
«Quitar del conteo» (correcto), pero como el único lote del producto ya
estaba asignado al renglón, no había un segundo lote *existente* para elegir
— y crear uno nuevo para probarlo cae en el hallazgo crítico de arriba.

### 47.7 · El menú no aparece en productos sin lote — sin probar

1. Abrí el menú ⋮ de un producto común.

**Esperado:** solo **Quitar del conteo**. Nada de lotes. **Es la regresión que
más importa**: son casi todos los productos.

### 47.8 · Un producto sin lote no cambia en nada — sin probar

1. Agregá y contá un producto común.

**Esperado:** el campo *Contado* está habilitado desde el principio, no hay
*Fecha de retiro*, y la caja **«Anterior … usar»** sigue apareciendo como
siempre.

### 47.9 · Con lote no se sugiere ningún vencimiento — ✅ PASÓ

1. Desplegá un renglón con lote de un producto con compras viejas.

**Esperado:** **no** aparece la caja «Anterior … usar». El campo *Vencimiento del
lote* trae la fecha del lote, no viene vacío.

Confirmado: al asignar el lote 5555, desapareció la caja «Anterior... usar»
y el campo *Vencimiento del lote* mostró `30/06/2027` (la fecha real del
lote), con *Fecha de retiro* en `28/06/2027` y el aviso "Las dos fechas son
del lote 5555 y valen para todas las sucursales."

### 47.10 · El lote bloqueado se cuenta igual — sin probar

1. Desde el escritorio, poné un lote en **CUARENTENA** o **BLOQUEADO** y
   asignalo a un renglón.

**Esperado:** se puede contar normalmente, y abajo aclara que no se vende.
Bloquear saca del mostrador, no de la góndola.

### 47.11 · Crear un lote que el sistema no tenía — ❌ **FALLÓ** (ver hallazgo crítico)

1. Menú **⋮ → Crear nuevo lote**.
2. Cargá el número y el vencimiento del envase. Dejá la fecha de retiro **vacía**.

**Esperado:** el diálogo **no pide cantidad** —el lote nace en cero y la cantidad
la pone el conteo— y avisa que sin cargar el retiro se calcula N días antes del
vencimiento. Al crear, el renglón queda con ese lote, `Sistema: 0` y el conteo
habilitado. Verificá en *Stock por lotes* del escritorio que el lote existe con
saldo cero.

El diálogo en sí es correcto (no pide cantidad, avisa "Sin cargarla, se
calcula 90 días antes del vencimiento"), pero al tocar **Crear** el central
rechaza la mutation con `Unknown field argument` para los seis argumentos —
no se crea ningún lote. Repetido 4 veces con nombres distintos
(`CLAUDE-TEST-1/2/3/4`), confirmado contra la base que ninguno persiste.

### 47.12 · Crear un lote con un número que ya existe — sin probar (bloqueado)

1. Repetí 47.11 con el número de un lote que ya está.

**Esperado:** **no falla**: el central devuelve ese mismo lote y el renglón queda
atado a él, con su saldo real. La unicidad es (producto, número) y ese lote es el
que está en la mano.

### 47.13 · Cargar y corregir la fecha de retiro — sin probar (bloqueado)

1. En un renglón con lote, cargá o cambiá la **Fecha de retiro** y tocá
   **Guardar conteo**. Volvé a entrar a la zona.

**Esperado:** la fecha quedó. Debajo de los campos avisa que las dos fechas son
del lote y valen para todas las sucursales. Confirmá desde el escritorio.

`actualizarFechasLote` se dio por bloqueada junto con `crearLote`, pero **no
comparte nombre con nada**: está declarada una sola vez en el schema, así que
debería resolver. Queda por probar contra un central desplegado. No se intentó ejecutar este caso para no
gastar otro ciclo contra un endpoint que ya se sabe que no existe.

### 47.14 · Corregir la fecha sin contar nada — sin probar (bloqueado, ver hallazgo crítico)

1. Cambiá **solo** la fecha de retiro, sin escribir cantidad, y guardá.

**Esperado:** guarda. **No** dice «Escribí al menos una cantidad contada».

### 47.15 · Retiro posterior al vencimiento — sin probar (bloqueado, ver hallazgo crítico)

1. Poné una fecha de retiro **posterior** al vencimiento y guardá.

**Esperado:** el central lo rechaza con «La fecha de retiro no puede ser
posterior al vencimiento del lote.» y ese texto se ve tal cual. El valor **queda
en el campo** para corregirlo.

### 47.16 · El mismo lote dos veces en la zona — sin probar (bloqueado, ver hallazgo crítico)

1. Intentá agregar un lote que la zona ya tiene, entrando por **Agregar
   producto** en vez de por el menú ⋮.

**Esperado:** el central lo rechaza nombrando el lote: «El lote L-… de esa
presentación ya está en la zona …».

### 47.17 · Dos lotes distintos con el mismo vencimiento — sin probar (bloqueado, ver hallazgo crítico)

1. Contá dos lotes del mismo producto que venzan el mismo día.

**Esperado:** conviven y se guardan los dos. Antes de este cambio la clave de
duplicado no miraba el lote y el segundo fallaba.

### 47.18 · Finalizar con un lote sin contar

1. Contá **solo uno** de los dos lotes con saldo del producto.
2. Finalizá la toma. Mirá el stock del producto antes y después.

**Esperado:** el stock de ese producto **no cambió**. Un lote sin contar no es un
lote en cero, y tomarlo como cero borraría mercadería que nadie miró. Los demás
productos sí se ajustan.

⚠️ **Esto pasa en silencio, a propósito.** Había un aviso previo en el detalle de
la toma y se sacó por pedido. La regla la sigue aplicando el central: si un
producto no se ajustó, la razón está acá.

### 47.19 · Finalizar con todos los lotes contados

1. Contá **todos** los lotes con saldo del producto y finalizá.
2. Abrí *Stock por lotes* del producto en esa sucursal, desde el escritorio.

**Esperado:** el saldo de cada lote es lo que se contó y el renglón **SIN LOTE**
quedó en cero o desapareció. Es lo que el cambio viene a lograr.

### 47.20 · Un renglón que quedó sin lote al finalizar

1. Dejá un renglón sin lote asignado (sin contar, porque no se puede) y
   finalizá.

**Esperado:** no rompe nada. Ese renglón se saltea igual que cualquier ítem sin
contar.

### 47.21 · Re-finalizar la toma

1. Reabrí, cambiá un conteo y volvé a finalizar.

**Esperado:** el desglose por lote **no se duplica**. Si en *Stock por lotes* los
movimientos aparecen dos veces, anotalo.

### 47.22 · Sin conexión

1. Cortá la conexión y probá: asignar un lote, crear un lote y guardar una
   fecha.

**Esperado:** en los tres casos dice qué pasó, y **nada se muestra como hecho**:
el renglón sigue sin lote y la fecha sigue escrita en el campo.

### 47.24 · No se concluye una zona con un renglón sin contar

1. En una zona, dejá un producto **sin cantidad** y contá el resto.
2. Volvé al detalle de la toma y tocá **Concluir** en esa zona.

**Esperado:** **no concluye**. Avisa cuántos productos quedan sin contar y
nombra unos pocos, y termina diciendo «Si no hay nada en la góndola, cargá 0».

**Por qué importa:** al finalizar, el central **saltea** los ítems sin cantidad,
así que ese producto no se ajusta. Concluir la zona igual firmaba un conteo que
no ocurrió.

### 47.25 · Contar cero sí deja concluir

1. Cargá **0** en el renglón que faltaba y concluí.

**Esperado:** concluye. El cero dice «no hay nada en la góndola» y **sí** ajusta
el stock; el vacío dice «nadie fue a mirar».

### 47.26 · El renglón sin lote lo dice distinto

1. Dejá un renglón de un producto con lote **sin lote asignado** —su campo
   *Contado* está bloqueado— e intentá concluir.

**Esperado:** el aviso dice que **falta elegir el lote**, no que falta contarlo.
Mandarlo a escribir una cantidad que la pantalla no le deja escribir lo dejaría
sin salida. Las dos salidas reales son asignarle el lote o sacar el renglón con
*Quitar del conteo*.

### 47.27 · Reabrir no exige nada

1. Reabrí una zona concluida que tenga renglones sin contar.

**Esperado:** reabre sin reclamar. Se reabre justamente para completarla.

### 47.28 · No se finaliza la toma con una zona sin concluir

1. Con al menos una zona **sin concluir**, tocá **Finalizar inventario**.

**Esperado:** **no finaliza**, y **ni siquiera abre el diálogo de confirmación**.
Avisa qué zonas faltan: «Falta concluir 1 zona: gondola 3. Finalizar ajusta el
stock y no se puede deshacer.»

**Por qué importa:** finalizar **escribe** los ajustes de stock, y reabrir la
toma después **no los deshace**. Con una zona abierta se ajusta contra un conteo
a medio hacer, sin vuelta atrás.

### 47.29 · Con todas concluidas finaliza como siempre

1. Concluí todas las zonas y finalizá.

**Esperado:** abre la confirmación de siempre —con las diferencias y el aviso de
ítems sin contar— y finaliza. La cadena queda cerrada: no se concluye una zona
sin contar todo, y no se finaliza sin concluir las zonas.

### 47.30 · «Agregar zona» al final de la lista

1. Abrí el detalle de una toma **abierta**. Bajá hasta el final de las zonas.

**Esperado:** **Agregar zona** aparece **debajo de la última zona**, centrado y
con el mismo aspecto que el botón *Cargar más* de *Revisar* y *Control de
inventario*. Abre el mismo diálogo de siempre, y **ya no está en el menú ⋮**.

⚠️ **En la barra fija de abajo tiene que haber UN solo botón: «Finalizar
inventario».** Si «Agregar zona» aparece apilado ahí arriba, está en el lugar
equivocado: le roba peso al único botón que cierra la toma.

### 47.30b · También con la toma sin zonas

1. Creá una toma nueva y entrá al detalle, sin agregarle nada.

**Esperado:** debajo del estado vacío está **Agregar zona**. Antes la única
forma de arrancar estaba escondida detrás de los tres puntitos y la pantalla no
ofrecía nada visible que tocar.

### 47.31 · Con la toma cerrada no se puede agregar zona

1. Abrí el detalle de una toma **concluida** o **cancelada**.

**Esperado:** no aparece **Agregar zona** ni **Finalizar**. El alcance de una
toma cerrada ya es un hecho histórico.

### 47.32 · Tema oscuro y tema claro

1. Mirá un renglón sin lote y uno con lote en los dos temas.

**Esperado:** el «Sin lote» en ámbar, el recuadro punteado, el aviso de «valen
para todas las sucursales» y los dos diálogos se leen en los dos. Nada en gris
sobre gris.

---

## Bloque 48 — Compartir el QR por WhatsApp *(nuevo)*

**Por qué está acá:** hasta ahora el QR solo servía **de pantalla a pantalla**
—los dos teléfonos en la misma mesa—. `frc-mobile` mandaba la imagen por
WhatsApp con `@capacitor/share`; esto lo devuelve, sin plugin, con la hoja del
sistema.

**Necesita:** un teléfono real con WhatsApp instalado **y** una pasada por la
computadora — son dos caminos distintos, no el mismo con menos suerte:

| Dónde | Qué hace | Qué recibe el otro |
|---|---|---|
| Teléfono (Android/iOS) | Hoja del sistema, como `frc-mobile` | La **imagen** del QR, para escanear |
| Computadora | WhatsApp Web con el mensaje escrito | Un **enlace** que abre el registro |

En la computadora no hay `navigator.share`, así que la hoja no existe y no va
a existir. Que ahí termine en WhatsApp igual es la mitad que este bloque
verifica.

⚠️ **Lo que más importa probar es iOS.** La imagen se prepara al abrir el
diálogo, no al tocar el botón, justamente porque Safari corta
`navigator.share` si el gesto ya venció. Si alguien mete un `await` de más,
Android sigue andando y iPhone deja de compartir. El caso 48.6 es ese.

### 48.1 · Compartir una transferencia por WhatsApp
1. Abrir una transferencia → botón de código de la barra superior.
2. Tocar **Compartir**.
3. Elegir WhatsApp y un contacto.

**Esperado:** se abre la hoja del sistema del teléfono, **igual que en
`frc-mobile`**. Llega **una imagen** —QR sobre fondo blanco, con
«Transferencia #N» debajo— y un texto con el enlace al registro y el código.
El diálogo del QR se cierra solo al volver.

### 48.2 · El que recibe lo escanea desde WhatsApp
1. En **otro teléfono**, abrir la imagen recibida en WhatsApp.
2. Con la app, botón flotante → escanear esa imagen en la pantalla del otro.

**Esperado:** abre la misma transferencia. **Es el caso que justifica todo
esto**: el QR tiene que seguir siendo legible después de que WhatsApp lo
recomprime.

### 48.3 · Lo mismo con inventario y recepción
1. Repetir desde el detalle de un inventario y de una recepción.

**Esperado:** cada uno abre el suyo, y el rótulo de la imagen dice
«Inventario #N» / «Recepción #N» — no el título del diálogo.

### 48.4 · El nombre del archivo identifica el registro
1. En WhatsApp, ver el nombre del archivo recibido (o guardarlo en la
   galería).

**Esperado:** `transferencia-54061.png`, no `image.png`. Con tres QR
compartidos el mismo día, es lo único que los distingue.

### 48.5 · El enlace del mensaje abre el registro
1. Del otro lado, **tocar el enlace** del mensaje (no escanear nada).

**Esperado:** se abre la app directo en esa transferencia. Es el camino que
sirve cuando el otro lee el mensaje desde la computadora, donde no hay cámara.

> ⚠️ **Desde `localhost:4300` el enlace no le va a servir a nadie**: sale del
> origen desde el que se comparte. Para probar esto hay que estar en alpha,
> beta o producción.

### 48.5b · El código en texto, para el que no puede tocar nada
1. Copiar el código del final del mensaje y pegarlo en la carga manual del
   escáner.

**Esperado:** llega al mismo lugar. Está a propósito para la pantalla rota o
la cámara sin permiso.

### 48.6 · iPhone *(necesita dispositivo)*
1. Repetir 48.1 en un iPhone, **con la PWA instalada** desde la pantalla de
   inicio.

**Esperado:** se abre la hoja de iOS **con la imagen**, no solo con el texto.
Si aparece sin imagen o no aparece nada, el gesto se perdió: es el bug que
este bloque existe para atrapar.

### 48.7 · Cancelar no es un error
1. Tocar **Compartir** y cerrar la hoja sin elegir nada.

**Esperado:** vuelve al diálogo del QR **sin ningún cartel rojo** y el botón
queda usable otra vez. Cerrar la hoja rechaza la promesa igual que un fallo;
si sale «no se pudo compartir», se está tratando `AbortError` como error.

### 48.8 · En el escritorio — ⚠️ **el caso que se rompió**
1. Abrir la app en la computadora (Chrome/Linux o Firefox), compartir un QR.

**Esperado:** **la misma pestaña** pasa a WhatsApp Web con el mensaje ya
escrito: rótulo, enlace al registro y código. Solo falta elegir el contacto.
El contador de pestañas del navegador **no cambia**. Con «atrás» se vuelve a
la app —recargada, que es el precio de no abrir pestaña—.

⚠️ **Lo que NO tiene que pasar (tres cosas, las tres ya vistas):**

1. Que baje un PNG y no abra nada. En el escritorio `navigator.share` no
   existe, y la primera versión de esto caía en una descarga — el usuario
   veía «genera una imagen» y ningún WhatsApp.
2. Que se abra una pestaña nueva. Se pidió expresamente que no.
3. Que se abran **dos** pestañas de WhatsApp y la app desaparezca. Pasaba
   porque `window.open(url, '_blank', 'noopener')` devuelve `null` aunque
   abra la pestaña: el servicio lo leía como popup bloqueado y encima
   navegaba la vista actual.

### 48.9 · Sin conexión
1. Modo avión, abrir un detalle ya cargado y compartir.

**Esperado:** el QR se dibuja y se comparte igual — no consulta al central
para nada. Lo que falle será WhatsApp, no la app.

### 48.10 · Tema oscuro y tema claro
1. Compartir con cada tema.

**Esperado:** la imagen que sale es **siempre** de fondo blanco con texto
oscuro, en los dos temas. Un QR claro sobre fondo oscuro no lo lee ningún
lector, y la imagen exportada no tiene tema que respetar.

---

---

## Bloque 49 — Avanzar de etapa una transferencia, hasta recepción concluida *(nuevo, sin probar)*

**Por qué está acá:** es lo último que faltaba del módulo. Hasta ahora la PWA
**leía** una transferencia y no la podía mover; el ciclo entero seguía
dependiendo de la APK.

⚠️ **Este bloque mueve stock de verdad.** El central da de **baja** en origen
al despachar y de **alta** en destino al concluir la recepción. Probalo con
una transferencia de prueba, entre dos sucursales que no estén facturando, y
anotá el stock del producto antes y después: es la única forma de saber que lo
que la pantalla dice coincide con lo que quedó en la base.

**Necesita:** dos usuarios distintos —uno en origen y otro en destino—, una
transferencia recién creada en `PRE_TRANSFERENCIA_ORIGEN`, y el QR de la
sucursal de destino a mano (caso 49.8).

⚠️ **Y un central con `desconfirmarTransferenciaItem`** —desde
`v4.7.0-alpha.42`, `v4.8.0-beta.3` o `v4.10.0`—. **Probalo en alpha, no en
farmacia ni en bodega.** Contra un central viejo el guardado de un ítem es un
reemplazo completo y **borra las otras tres etapas sin avisar**: se pierden las
cuatro cifras que este bloque verifica en el caso 49.13, y la operación
responde OK igual. Si no sabés qué versión corre la instancia, no ejecutes este
bloque.

**El recorrido completo, en orden:**

| Etapa | Botón | Quién |
|---|---|---|
| Pendiente en origen | Preparar productos | quien la pidió, o quien recibió su QR (bloque 64) |
| Preparando mercadería | Concluir preparación | quien la tomó |
| Preparación concluida | Verificar para transporte | el transportista, con el QR de quien preparó |
| Verificando para transporte | Concluir y despachar | quien la tomó |
| En camino | Iniciar recepción | quien recibe, con el QR del transportista |
| Verificando recepción | Concluir recepción | quien la tomó |

### 49.1 · La pantalla dice en qué etapa está y qué sigue
1. Abrir una transferencia en `PRE_TRANSFERENCIA_ORIGEN`.

**Esperado:** «Etapa» dice **Pendiente en origen** (no `PRE_TRANSFERENCIA_ORIGEN`
en mayúsculas), aparece «Responsable», y al pie hay **un solo** botón:
**Preparar productos**. No hay menú de etapas ni forma de saltear pasos.

### 49.2 · Tomar la preparación
1. Tocar **Preparar productos** → leer el aviso → **Preparar productos**.

**Esperado:** el diálogo avisa que empieza la preparación y que hay que
verificar cada ítem. Al aceptar, la etapa pasa a **Preparando mercadería**,
«Preparó» queda con tu nombre, y **cada ítem aparece con la cantidad que se
pidió ya copiada** (eso lo hace el central, no la app).

### 49.3 · Otro usuario no puede tocar la etapa ajena
1. Con **otro** usuario, abrir la misma transferencia.

**Esperado:** los ítems **no** muestran el menú de tres puntos, el botón
**Concluir preparación** está apagado, y debajo de la cabecera dice **«Esta
etapa la está trabajando <nombre>»**. Esto es nuevo: en `frc-mobile` el
permiso se prendía y no se apagaba más.

### 49.4 · Confirmar, modificar y rechazar un ítem
1. En el menú de tres puntos de un ítem: **Confirmar como viene**.
2. En otro: **Modificar** → cambiar la cantidad → **Guardar**.
3. En un tercero: **Rechazar** → elegir «Producto averiado».

**Esperado:** las etiquetas de la derecha pasan a **Verificado**, **Modificado**
(naranja) y **Rechazado** (rojo). En el modificado, la lista de abajo muestra
**las dos cifras**: lo pedido y lo preparado, cada una con su presentación.

### 49.5 · Deshacer una verificación *(el caso que `frc-mobile` no resuelve)*
1. En un ítem ya verificado: menú → **Deshacer**.
2. Recargar la pantalla (F5).

**Esperado:** el ítem vuelve a **Sin revisar** y **sigue así después de
recargar**. Es el caso importante: la app vieja «desconfirma» mandando nulos
en el guardado, y el central los ignora —para él un campo ausente significa
«no lo toques»—, así que la pantalla mostraba una cosa y la base tenía otra.

### 49.6 · Confirmar un ítem que estaba rechazado
1. Rechazar un ítem. Después, en el mismo ítem: **Confirmar como viene**.
2. Recargar.

**Esperado:** queda **Verificado**, sin rastro del rechazo, también después de
recargar. Por dentro son dos llamadas —primero vaciar la etapa, después
guardar—, justo por lo del caso anterior.

### 49.7 · No se concluye con ítems sin revisar
1. Dejar un ítem sin tocar e intentar **Concluir preparación**.

**Esperado:** el botón está apagado y arriba dice **«Falta revisar 1 producto
para poder continuar»**. Verificar el último y el botón se enciende.

> ⚠️ **Probalo con una transferencia de más de 50 ítems si tenés una.** La app
> vieja cuenta solo la página que estás mirando y habilita «Concluir» con
> ítems sin tocar en las páginas que nadie abrió.

### 49.8 · El QR de la sucursal al iniciar la recepción
1. Con la transferencia **En camino**, tocar **Iniciar recepción**.
2. Escanear el QR de **otra** sucursal.
3. Repetir y escanear el QR de la sucursal de destino correcta.
4. Repetir y **cancelar** el escaneo.

**Esperado:** con el QR equivocado dice «El QR no es de la sucursal de destino
de esta transferencia» y **no avanza**. Con el correcto, «Sucursal confirmada»
y sigue al diálogo. **Si cancelás la cámara, igual sigue** — es a propósito:
en varios teléfonos la cámara no abre y la recepción no puede quedar clavada
por eso.

### 49.9 · Verificar un producto con su código
1. En un ítem: menú → **Verificar con el código** → escanear ese producto.
2. Repetir escaneando **otro** producto.

**Esperado:** «Producto correcto» en el primero; en el segundo, «No
corresponde: ese código es de <descripción>». **No confirma nada**: es solo el
control de que estás mirando el producto que creés.

### 49.10 · Escanear para saltar al ítem
1. Con la lista abierta, tocar **Escanear producto** y leer uno de la lista.
2. Repetir con un producto que **no** esté en la transferencia.

**Esperado:** el primero abre directo el diálogo de modificar de ese ítem. El
segundo dice «Ese producto no está en esta transferencia».

### 49.11 · Despachar: el stock baja en origen *(crítico)*
1. Anotar el stock del producto en la **sucursal de origen**.
2. Recorrer hasta **Concluir y despachar** y aceptar.
3. Volver a mirar el stock en origen.

**Esperado:** el diálogo avisa que **se da de baja el stock en origen**, y el
stock efectivamente baja por la cantidad **despachada** (`cantidadTransporte`),
no por la pedida. Un ítem **rechazado no descuenta nada**.

### 49.12 · Concluir la recepción: el stock sube en destino *(crítico)*
1. Anotar el stock del producto en la **sucursal de destino**.
2. Verificar todos los ítems y tocar **Concluir recepción**.
3. Volver a mirar el stock en destino.

**Esperado:** el diálogo avisa que **la mercadería se carga en el stock de
destino**. El estado pasa a **Concluida**, la etapa a **Recepción concluida**,
y el stock sube por la cantidad **recibida**. Ya no aparece ningún botón al
pie: es el final del recorrido.

### 49.13 · Recibir menos de lo despachado queda registrado
1. En la recepción, **Modificar** un ítem y poner menos de lo que se despachó.
2. Concluir la recepción y volver a abrir el detalle.

**Esperado:** el ítem muestra **las cuatro cifras** —Pedido, Preparado,
Despachado, Recibido— y se ve dónde apareció la diferencia. **Esto es la razón
de ser del módulo**: 10→8 es falta de stock en origen; 8→7, un faltante en
tránsito.

### 49.14 · El aviso del rechazo le llega al de la etapa anterior
1. En la recepción, rechazar un ítem.
2. Mirar el teléfono del **transportista**.

**Esperado:** le llega un push «Ítem rechazado en la transferencia N» con el
producto y el motivo. ⚠️ **Cambió respecto de `frc-mobile`**, que se lo manda
al que acaba de rechazar —o sea, a sí mismo—. Si el negocio prefiere el
comportamiento viejo, decilo y se revierte.

### 49.15 · Una transferencia ya concluida no ofrece nada
1. Abrir una transferencia en **Recepción concluida**.

**Esperado:** no hay botón al pie, ni menú en los ítems. Las cuatro etapas de
cada ítem siguen a la vista: la pantalla sigue sirviendo como registro.

### 49.16 · Los tres estados
1. Abrir con el servidor caído; con una transferencia sin ítems; y mirar la
   carga.

**Esperado:** esqueleto mientras carga; «Sin productos» con su ícono cuando no
tiene ítems; y el error con **Reintentar** si falla la cabecera. Si fallan solo
los ítems, la cabecera igual se ve — en qué estado está la transferencia es lo
primero que se necesita saber.

---

## Bloque 50 — Mayúsculas en login y búsqueda de producto *(nuevo)* — **4/7 y dos parciales** (Franco + Claude en Chrome; alpha y central local, 2026-09-03)

**Por qué está acá:** `frc-mobile` mostraba en mayúsculas lo que se escribía en
el login y en el buscador de productos (`text-transform: uppercase` sobre el
`ion-input`), y la PWA no lo había portado. Es paridad, no una idea nueva.

**Qué es y qué no es:** es **presentación**. El valor que viaja al central
conserva lo que se tipeó — la app no transforma nada. Que dé igual lo decide el
backend: el usuario se resuelve con `findByNicknameIgnoreCase`, la contraseña se
compara con `toUpperCase()` de los dos lados, y la búsqueda de productos filtra
con `UPPER(...) like UPPER(...)`.

### 50.1 · El usuario se ve en mayúsculas — ✅ PASÓ
1. Abrir el login (si hay sesión, cerrarla).
2. Escribir el usuario en minúsculas.

**Esperado:** se ve en **MAYÚSCULAS** mientras se escribe. Entrar funciona
igual, sin importar cómo se tipeó.

### 50.2 · La contraseña también, con el ojo abierto — ✅ PASÓ
1. En el login, escribir la contraseña.
2. Tocar el ojo para mostrarla.

**Esperado:** con el ojo cerrado se ven los puntos de siempre; al abrirlo, el
texto aparece en mayúsculas. El login entra igual.

### 50.3 · Con usuario recordado — ✅ PASÓ
1. Entrar con «Recordar usuario» activo, salir y volver al login.

**Esperado:** el usuario precargado también se ve en mayúsculas, y el foco
sigue arrancando en la contraseña.

### 50.4 · El buscador de productos — ✅ PASÓ
1. Pestaña **Buscar** → escribir parte de una descripción en minúsculas.

**Esperado:** el campo se ve en mayúsculas y los resultados son los mismos que
antes del cambio.

### 50.5 · El código escaneado y el de balanza — sin probar
1. En **Buscar**, tocar el ícono y escanear un código de barras.
2. Repetir con una etiqueta de balanza.

**Esperado:** el código cargado en el campo se ve en mayúsculas, el producto
aparece y el bloque de producto pesado sigue calculando igual.

### 50.6 · El mismo buscador en las otras pantallas — parcial: ✅ inventario y devolución; transferencias sin probar

Verificado desde el conteo de inventario («algilem» → `ALGILEM`) y desde
**Nueva devolución** («banes forte» → `BANES FORTE`). En **transferencias** el
buscador solo aparece dentro de la etapa de preparación: llegar hasta él exige
avanzar de etapa una transferencia real, así que no se probó.
1. Abrir el buscador de producto desde devolución, desde el conteo de
   inventario y desde transferencias.

**Esperado:** en las tres se ve en mayúsculas — es el mismo componente
compartido, no tres campos distintos.

### 50.7 · Tema oscuro y tema claro — parcial: ✅ el buscador; el login sin probar

Verificado en la pestaña **Buscar** contra el central local, con los dos temas:
en claro «mandioca» → `MANDIOCA`, en oscuro «costilla» → `COSTILLA`, legible en
los dos. El **login** no se probó: verlo exige cerrar la sesión.
1. Repetir 50.1 y 50.4 con cada tema.

**Esperado:** solo cambia el color; el texto sigue en mayúsculas y legible.


---

## Bloque 51 — Crear una transferencia y cargarle productos *(nuevo, sin probar)*

**Por qué está acá:** cierra el ciclo. Hasta ahora la PWA leía y movía
transferencias que había creado la APK; con esto el documento **nace** en el
teléfono.

**Necesita:** el rol **`CREAR TRANSFERENCIA`** (además de `VER TRANSFERENCIA`
para la lista), y dos sucursales con depósito.

> ⚠️ **Confirmá primero cuánta gente tiene el rol.** Si en la base no lo tiene
> nadie, el botón «Nueva transferencia» solo lo van a ver los ADMIN. El arreglo
> es **asignar el rol**, no sacar el guard.

⚠️ **Este bloque no mueve stock.** Crear y cargar no descuentan nada: el
descuento ocurre al despachar (bloque 49). Lo que sí deja es un documento
`ABIERTA` en la lista si se abandona a la mitad.

### 51.1 · El botón aparece según el rol
1. Entrar a **Transferencias** con un usuario que tenga solo `VER
   TRANSFERENCIA`.
2. Repetir con uno que tenga `CREAR TRANSFERENCIA`.

**Esperado:** el botón **Nueva transferencia** al pie solo con el segundo.
Escribiendo `/transferencias/nueva` a mano, el primero rebota a Inicio.

### 51.2 · Solo sucursales que mueven stock
1. Tocar **Nueva transferencia** y abrir los dos selectores.

**Esperado:** no aparecen `SERVIDOR` ni `COMPRAS` —no tienen depósito—, y el
origen arranca en la sucursal de tu sesión.

### 51.3 · El destino no puede ser el origen
1. Elegir un destino.
2. Cambiar el **origen** a esa misma sucursal.

**Esperado:** la sucursal elegida como origen desaparece de la lista de
destinos, y el destino queda en blanco. El botón de crear se apaga hasta que
elijas otro.

### 51.4 · Crear el borrador
1. Con origen y destino elegidos, tocar **Crear y cargar productos**.

**Esperado:** se abre la pantalla de carga con `#número`, «Sale de» y «Llega
a», y **Responsable** con tu nombre. ⚠️ Tocar «atrás» vuelve a la lista, **no**
crea una segunda transferencia.

### 51.5 · El borrador queda en la lista y se retoma
1. Volver a la lista y buscar la transferencia recién creada.
2. Tocarla.

**Esperado:** figura como **Abierta / En creación**, y al tocarla se abre otra
vez la pantalla de carga —no el detalle de etapas, que no tendría nada que
ofrecer.

### 51.6 · Agregar un producto, con los dos stocks a la vista
1. Tocar **Agregar producto** y buscar uno por descripción.
2. Expandir la card.

**Esperado:** la card muestra **dos existencias**: `Origen` y `Destino`. Es lo
que evita mandar mercadería a una sucursal que ya la tiene.

### 51.7 · Cantidad, vencimiento y observación
1. Elegir una presentación.
2. Cargar cantidad 2, un vencimiento y una observación.

**Esperado:** el diálogo dice la presentación («Cantidad: 12 (Caja)») y, si se
pudo consultar, cuántas unidades hay en origen. Al aceptar, el renglón aparece
en la lista con su presentación y la observación abajo.

### 51.8 · El aviso de stock avisa, no bloquea
1. Cargar una cantidad que supere lo que hay en origen.

**Esperado:** el texto del stock se pone en color de advertencia y dice cuántas
unidades estás pidiendo. **El botón sigue habilitado**: pedir de más es un caso
real y el descuento recién ocurre al despachar.

### 51.9 · Un código de balanza trae los kilos
1. Escanear (o tipear) un código de balanza de un producto pesable.

**Esperado:** la cantidad viene cargada con los kilos del código; no hay que
volver a escribirla.

### 51.10 · Corregir un renglón
1. Tocar un producto ya cargado.
2. Cambiar la cantidad y aceptar.

**Esperado:** se reabre el mismo diálogo con lo que tenía, y al guardar la
lista muestra la cantidad nueva. El contador de **Unidades** de arriba se
actualiza.

### 51.11 · Quitar un renglón
1. Tocar **Quitar** en un producto.

**Esperado:** pide confirmación, lo saca de la lista y avisa «Ítem quitado».
⚠️ Tocar **Quitar** no abre la edición.

### 51.12 · Sin productos no se finaliza
1. Quitar todos los renglones.

**Esperado:** el botón **Finalizar** queda apagado. Una transferencia vacía
llegaría hasta preparación sin nada que preparar, y el central no lo impide.

### 51.13 · Finalizar
1. Con al menos un producto, tocar **Finalizar** y confirmar.

**Esperado:** la confirmación nombra cuántos productos, de qué sucursal y a
cuál. Al aceptar se abre el **detalle**, ya en **Pendiente en origen**, con el
botón «Preparar productos» — que es donde sigue el bloque 49.

### 51.14 · Lo finalizado ya no se edita acá
1. Volver atrás, o escribir a mano `/transferencias/<id>/borrador` de la que
   se acaba de finalizar.

**Esperado:** manda al detalle. Sus ítems son los que otra etapa va a
verificar; quitarlos desde acá dejaría a alguien preparando mercadería que ya
no figura.

### 51.15 · Las cuatro cifras nacen bien
1. Abrir el detalle de la transferencia recién finalizada.

**Esperado:** cada ítem muestra **solo** «Pedido», con su cantidad y
presentación. Las otras tres etapas **no** aparecen en cero: todavía no pasó
nada ahí. ⚠️ Este es el caso que prueba que el alta no pisó las otras etapas.

### 51.16 · Los tres estados
1. Abrir el alta con el servidor caído; el borrador sin productos; y mirar la
   carga.

**Esperado:** esqueleto mientras carga, error con **Reintentar** si fallan las
sucursales o la cabecera, y «Sin productos» con su botón cuando el borrador
está vacío. ⚠️ Si fallan **solo los ítems**, avisa «No se pudieron traer los
productos cargados»: un borrador cargado que se muestra vacío en silencio
termina cargándose dos veces.

---

## Bloque 52 — Elegir el lote al cargar un producto *(nuevo, sin probar)*

**Por qué está acá:** hasta ahora el central resolvía **siempre** por FEFO de
qué lote salía la mercadería. Este bloque prueba el caso en que el depósito
real no coincide con ese orden teórico y el operador elige a mano.

**Necesita:** el rol **`CREAR TRANSFERENCIA`**, y un producto con **control de
lote** (`producto.lote = true`) que tenga **al menos dos lotes con saldo** en
la sucursal de origen. Idealmente uno de ellos **bloqueado o en cuarentena**,
para el caso 52.5.

> ✅ **No hace falta promover el central.** `lotesAsignados`,
> `etapaAsignacionLote` y `stockPorLoteEnPresentacion` entraron en el commit
> `b88fc34a` del central y están desde `v4.7.0-alpha.26`, `v4.7.0-beta.2` y
> `v4.8.0`: farmacia y bodega ya los tienen. Es la diferencia con el bloque 49,
> que sí exige promover.

⚠️ **Elegir el lote NO mueve stock.** Lo que se guarda es la **intención**: de
qué lote sacar. El descuento real ocurre al despachar (bloque 49), y ahí es
donde hay que verificar que salió del lote elegido y no de otro.

⚠️ **El caso crítico es el 52.12**, el único que confirma que la elección se
respetó de verdad. Todo lo demás es pantalla.

### 52.1 · El lote solo se ofrece si el producto lo lleva
1. Crear un borrador y agregar un producto **sin** control de lote.
2. Agregar otro **con** control de lote.

**Esperado:** en el primero el diálogo es el de siempre —cantidad, vencimiento,
observación—. En el segundo aparece arriba una fila **Lote** que dice «Elegir
lote — Opcional. Sin elegir, se manda lo que vence antes».

### 52.2 · La lista muestra el saldo en la presentación del renglón
1. En el producto con lote, elegir una presentación de **más de una unidad**
   (una caja, un pack) y tocar la fila **Lote**.

**Esperado:** cada lote muestra su número, su vencimiento y el saldo **en
cajas**, no en unidades. Debajo, en letra chica, el total en unidades y cuántas
**sobran** fuera de las cajas completas: un lote de 20 unidades en cajas de 6
dice «3» arriba y «20 unid. · sobran 2» abajo.

⚠️ Si el saldo apareciera en unidades donde debería decir cajas, **pará**: es
la conversión, y el número que se manda al central saldría multiplicado.

### 52.3 · Buscar por número de lote
1. Con la lista abierta, escribir parte de un número de lote.

**Esperado:** la lista se filtra **contra el central** (hay una pausa corta al
tipear, no filtra letra por letra en memoria). Buscar «l-20» encuentra
«L-2026-88»: el central normaliza igual que al crear el lote.

### 52.4 · Ver más lotes
1. Usar un producto con más de diez lotes con saldo.

**Esperado:** aparece **Ver más lotes** al pie; al tocarlo la lista **se
agranda**, no se reemplaza. Los lotes vienen ordenados por FEFO: primero lo
que hay que sacar antes.

### 52.5 · Un lote bloqueado se ve pero no se puede elegir
1. Bloquear un lote desde el escritorio (o usar uno en cuarentena) y abrir la
   lista.

**Esperado:** el lote **aparece igual**, atenuado, con «Bloqueado — no se puede
mandar», y tocarlo no hace nada. ⚠️ **Que aparezca es el punto:** si se
escondiera, el operador buscaría el lote que tiene en la mano y no entendería
por qué no está.

### 52.6 · Elegir un lote
1. Tocar un lote liberado.

**Esperado:** vuelve al diálogo del ítem, y la fila **Lote** ahora muestra el
número, «Vence dd/MM/yyyy» y «N disponible».

### 52.7 · El vencimiento viene sugerido
1. Con el campo **Vencimiento** vacío, elegir un lote que tenga vencimiento
   cargado.
2. Después, **borrar** el lote y elegir otro con **otro** vencimiento, pero
   habiendo escrito antes una fecha a mano.

**Esperado:** en el primer caso el campo se completa con el vencimiento del
lote. En el segundo **no se pisa** lo que escribiste: el papel que tenés en la
mano gana sobre lo que dice el maestro.

⚠️ La fecha se ve como `dd/MM/yyyy`, **sin hora**. Si apareciera «00:00»,
anotalo: el central manda las fechas con hora y hay que recortarla.

### 52.8 · El aviso de stock pasa a ser el del lote
1. Con un lote elegido, cargar una cantidad **mayor** al saldo de ese lote pero
   menor a lo que hay en la sucursal.

**Esperado:** el aviso dice «El lote L-… tiene N unidades. Estás pidiendo M: se
manda igual, pero revisá», en color de advertencia. ⚠️ **Sigue sin bloquear**,
igual que el aviso de la sucursal.

⚠️ Es el caso que justifica la funcionalidad: contra el saldo de la sucursal
—que suma todos los lotes— ese pedido parecería sobrado.

### 52.9 · Salir sin elegir no es un error
1. Abrir la lista de lotes y tocar **Que decida el sistema**.

**Esperado:** vuelve al diálogo del ítem sin lote, y la fila dice otra vez
«Elegir lote». El renglón se guarda igual. **Cancelar** deja lo que hubiera.

### 52.10 · El renglón cargado muestra su lote
1. Guardar el ítem con lote y mirar la lista del borrador.

**Esperado:** la card del renglón dice «⟨presentación⟩ · Lote L-… · Vence …».
⚠️ Es lo único que distingue dos cargas del mismo producto: sin verlo,
corregirlo obliga a abrir renglón por renglón.

### 52.11 · Corregir el lote de un renglón ya cargado
1. Tocar un renglón con lote y abrir la fila **Lote**.
2. Elegir otro lote y guardar.
3. Volver a abrirlo y tocar **Sacar el lote**; guardar.

**Esperado:** después de (2) el renglón muestra el lote nuevo. Después de (3)
el renglón **ya no muestra ningún lote** y vuelve a resolverse por FEFO.

⚠️ Al reabrir un renglón, la fila muestra el número de lote pero **no** un
saldo, hasta que se vuelva a abrir la lista. Es correcto: el saldo es otra
consulta y de otro momento; decir «0 disponible» afirmaría que el lote está
vacío.

### 52.12 · **El lote elegido es el que sale** — ⚠️ *crítico*
1. Elegir a mano un lote que **no** sea el primero por FEFO (o sea: elegir uno
   que vence **después** que otro con saldo).
2. Finalizar la transferencia y llevarla hasta **despachar** (bloque 49, caso
   49.11).
3. En el escritorio, abrir el historial del lote elegido y el del que FEFO
   habría tomado.

**Esperado:** el movimiento de salida está en **el lote elegido**, y el otro
quedó intacto. ⚠️ **Este es el único caso que prueba que la funcionalidad
sirve.** Si el descuento saliera del lote de FEFO, todo lo anterior fue
pantalla.

### 52.13 · La cantidad sale en la unidad correcta
1. Con una presentación de varias unidades (caja de 6), elegir un lote y cargar
   **2** cajas. Despachar.
2. Mirar el movimiento del lote.

**Esperado:** salieron **12 unidades**, no 2 ni 72. ⚠️ La cantidad viaja al
central en presentaciones y él la convierte; una conversión de más multiplica
la salida por el tamaño de la caja **sin dar error**.

### 52.14 · Un producto sin lotes con saldo
1. Agregar un producto con control de lote que **no** tenga lotes con saldo en
   origen, y abrir la lista.

**Esperado:** «Sin lotes — Este producto no tiene lotes con saldo en esta
sucursal. Se puede mandar igual: el sistema resuelve el desglose por FEFO».
El renglón se carga sin problema.

### 52.15 · Los tres estados
1. Abrir la lista de lotes con el servidor caído.
2. Buscar un texto que no exista.

**Esperado:** esqueleto mientras carga; error con **Reintentar** si el central
no responde; «Ningún lote de este producto coincide con lo buscado» cuando la
búsqueda no trae nada —distinto del texto de 52.14, que es «no tiene lotes»—.

### 52.16 · Tema oscuro y tema claro
1. Recorrer la lista de lotes y el diálogo del ítem en los dos temas.

**Esperado:** el lote elegido se distingue del resto, los atenuados se leen, y
el aviso de stock en advertencia tiene contraste suficiente en los dos.

---

## Bloque 53 — El botón flotante no va en Buscar *(nuevo)* — **3/4** (Claude en Chrome, central local, 2026-09-03)

**Por qué está acá:** la pestaña **Buscar** tenía dos botones de escaneo —el
del campo y el flotante de la esquina— ofreciendo lo mismo. Se apagó el
flotante con el `conEscaner` que `frc-pagina` ya exponía, igual que hacen
registrar rostro, nuevo inventario, rendir gasto y la carga del conteo.

⚠️ **Lo que se pierde, a propósito:** parado en Buscar ya no se puede leer un
QR del sistema —una transferencia, un inventario—, porque el escáner del campo
pide solo formatos de producto. Se sale de Buscar con un toque; el intercambio
se aceptó a sabiendas.

### 53.1 · En Buscar no está — ✅ PASÓ
1. Ir a la pestaña **Buscar**.

**Esperado:** **no** hay botón flotante en la esquina inferior derecha. El
ícono de escanear del campo, arriba a la derecha, sigue estando y funciona.

### 53.2 · En las demás pantallas sigue estando — ✅ PASÓ
1. Ir a **Control de inventario**, **Transferencias**, **Inicio**.

**Esperado:** el flotante aparece en las tres, como siempre.

### 53.3 · Se gana el alto que ocupaba — ✅ PASÓ
1. Buscar algo que devuelva muchos resultados y bajar hasta el final.

**Esperado:** la última fila llega hasta abajo, sin la franja vacía que
`frc-pagina` reservaba para el flotante.

### 53.4 · El escaneo desde el campo sigue navegando igual — sin probar
1. En Buscar, tocar el ícono del campo y escanear un código de barras.

**Esperado:** el producto aparece como antes. **Necesita cámara y un producto
físico**, por eso quedó sin probar.


---

## Bloque 54 — Cantidades en enteros, no en decimales *(nuevo)* — **10/10** (Claude en Chrome; alpha y central local, usuario MAURO, 2026-09-03)

> **Este bloque se perdió y se recuperó.** El código y los tests unitarios de
> la PR #38 entraron a `develop` sin problema, pero al resolver el conflicto
> del plan en el merge `a3266da` —cruzado con la renumeración de bloques que
> traía la rama de transferencias— se tomó la versión de `develop` y estos 10
> casos, todos ya ejecutados, quedaron afuera. Se restauran verbatim desde
> `52bdcbf`, renumerados de 51 a 54 porque 51, 52 y 53 ya están ocupados.

**Por qué está acá:** el central devuelve las cantidades como `Float` aunque el
producto se cuente por unidad —`movimiento_stock` y `cantidad_fisica` son
columnas numéricas con decimales—, y cuatro pantallas las imprimían con dos
decimales fijos. `-3,00` unidades se lee como si faltara una fracción de
envase. Es el mismo defecto que el bloque de existencia por sucursal ya
corrigió; estas cuatro quedaron afuera.

**La regla la decide el valor, no el producto.** Ninguna de las cuatro
consultas trae el `balanza` del producto —`ProductoSaldoDto` no tiene ese
campo—, así que: entero sin decimales, fraccionado con ellos. En un pesable el
decimal son kilos y en un producto por unidad es un ajuste mal cargado; los dos
hay que verlos, no redondearlos.

⚠️ **Diferencia con la ficha de producto:** ahí, sabiendo que el producto es de
balanza, la existencia se muestra con 3 decimales fijos (`7,000`). Acá un
pesable con kilos justos se ve `7`. Igualar las dos requiere agregar `balanza`
al `ProductoSaldoDto` del central.

### 54.1 · Control de inventario, saldo negativo — ✅ PASÓ
1. **Inventario → Control de inventario**, reporte **Saldo negativo**.

**Esperado:** los saldos se ven `-3`, `-12`, sin `,00`. El signo se conserva y
el número sigue en rojo.

### 54.2 · Control de inventario, saldo positivo — ✅ PASÓ
1. Cambiar el reporte a **Saldo positivo**.

**Esperado:** se ven `+7`, `+25`, sin decimales.

### 54.3 · Un saldo fraccionado sí los muestra — ✅ PASÓ

Contra el **central local** (`localhost:8081`, base `bodega`), en Control de
inventario → Saldo negativo → **SUC. CENTRAL**, las dos ramas de la regla
conviven en la misma pantalla:

| Producto | Saldo | |
|---|---|---|
| DELIVERY | `-1.021` | entero, con punto de miles |
| COSTILLA VACUNA PREMIUN | `-983,98` | **fraccionado**, decimales conservados |
| FRIMESA CHORIZO TOSCANO | `-982,33` | **fraccionado** |
| ARCOR CHOCOMANI 6.5G | `-958` | entero, pelado |
| MANDIOCA | `-751,08` | **fraccionado** |

Carne y mandioca llevan decimales; los caramelos no. Nadie le dice a la app
cuál es pesable: lo decide el valor.

⚠️ **La sucursal importa para poder verlo.** En «Todas las sucursales» el
primer saldo fraccionado cae en un puesto inalcanzable entre 22.699 productos;
acotado a SUC. CENTRAL queda **décimo de 1.701**, en la primera página.

⚠️ **En alpha este caso no se puede probar**: hay un solo saldo fraccionado en
toda la instancia y vale `0,00000004768372` —residuo de punto flotante, no un
pesable—, que además se vería como `+0,00`.

### 54.4 · Carga del conteo: «Sistema» — ✅ PASÓ (toma #2338, zona b1: «Sistema: -601.243» y «Sistema: -5», sin `,00`)
1. Abrir una toma, entrar a una zona con renglones ya cargados.
2. Mirar la cabecera colapsada de cada tarjeta.

**Esperado:** dice `Sistema: 70`, no `Sistema: 70,00`. Es lo que decide si vale
la pena abrir la tarjeta, y con el contado al lado en entero los dos números se
comparan de un vistazo.

### 54.5 · La diferencia sigue calculándose igual — ✅ PASÓ (contado 10 contra -601.243 → `+601253`; sin contar, guion)
1. En esa misma zona, escribir un contado distinto al del sistema.

**Esperado:** la diferencia aparece como antes (`+6`, `-2`), y un renglón sin
contar sigue mostrando el guion, no un cero.

### 54.6 · Saldo del lote en el buscador de lotes — ✅ PASÓ (BANES FORTE, lote 5555: saldo `0`, no `0,00`)
1. En el conteo, en un producto con control de lote, tocar **Buscar lote**.

**Esperado:** el saldo de cada lote se ve `24`, no `24,00`.

### 54.7 · Productos vencidos — ✅ PASÓ
1. **Productos vencidos**, mirar la columna de unidades.

**Esperado:** `3`, no `3,00`. Cuando la presentación es mayor a 1 sigue
apareciendo el `(x6)` al lado.

### 54.8 · Tema oscuro y tema claro — ✅ PASÓ (claro y oscuro: «Sistema: -601.243» legible, diferencia `-2,50` en rojo con coma decimal)
1. Repetir 54.1 y 54.4 con cada tema.

**Esperado:** solo cambia el color; los números siguen alineados por la
tipografía tabular y sin decimales.


### 54.9 · La diferencia también se formatea — ✅ PASÓ (contado -596.243 contra -601.243 → `+5.000`)
1. En la carga del conteo, contar algo que dé una diferencia de miles
   (por ejemplo 5.070 contra un sistema de 70).

**Esperado:** dice `+5.000`, con separador de miles, igual que el «Sistema:»
que tiene al lado. Antes salía `+5000`: el mismo número escrito de dos formas
en la misma línea.

### 54.10 · Una diferencia fraccionada no muestra el float crudo — ✅ PASÓ (contado -601.242,9 → `+0,10`, antes `+0.09999999999999432`)
1. Contar `70,1` contra un sistema de `70`.

**Esperado:** `+0,1`. Antes salía **`+0.09999999999999432`** —el punto flotante
entero, y con punto decimal inglés—, que es exactamente el problema de locale
por el que el repo prohíbe el pipe `number`.

## Bloque 55 — Alta de solicitud de caja chica *(nuevo, parcialmente probado)*

`/operaciones/gastos/nueva`. Cierra lo que faltaba del bloque 17: hasta ahora
las solicitudes solo se veían, se retiraban y se rendían; acá se **crean**.
**Sin rol** — como el resto de `caja chica`, cualquiera con acceso a
Operaciones entra al formulario.

> ⚠️ **Ejecución parcial.** Los casos 55.5, 55.6 y 55.8 no se corrieron:
> piden un tipo de gasto real de un módulo padre puntual (`VEHICULO` o un
> servicio continuo como `ANDE`) y, el 55.8, un activo con plan de cuotas
> cargado — datos concretos que hay que elegir consultando la base, no
> inventar. No se consultó la base en esta tarea. Ver el detalle en cada
> caso y en el hueco que dejan más abajo.
>
> **Criterio de las marcas:** un caso queda marcado como no ejecutado cuando
> su «Esperado» depende de **qué entrada puntual del catálogo** se usó —un
> módulo padre concreto (55.5, 55.6), o un activo con cuotas cargadas
> (55.8, y lo que arrastra en 55.9/55.10)— porque hay que ir a elegir ese
> dato contra la base antes de poder correrlo. 55.4 lleva una marca más
> suave: cualquier tipo de `PERSONAS` u `OTRO` sirve, pero no se confirmó
> que el catálogo de prueba tenga alguno. Un caso como **55.7 no necesita
> ninguna marca**: le alcanza con **dos tipos de gasto cualesquiera** que
> pidan activo, sin importar cuáles — y eso se puede confirmar en el momento,
> abriendo el buscador de tipo de gasto y mirando si aparece la sección
> «Activo imputado», sin haber consultado antes la base para saber qué
> entrada tiene qué módulo padre.

### 55.1 · Entrar desde la lista
1. Operaciones → **Caja chica** → **Nueva solicitud**

**Esperado:** abre `/operaciones/gastos/nueva`. Mientras cargan los catálogos
(tipos de gasto, monedas, formas de pago y sucursales) se ve el esqueleto.

### 55.2 · Los tres estados de la carga inicial
1. Con el central caído (o cortando la red), entrar a la pantalla.

**Esperado:** estado de error con **Reintentar**, no un formulario con
selectores vacíos. Tocar **Reintentar** repite la carga de los cuatro
catálogos.

### 55.3 · La sucursal de retiro
1. Mirar la sección **Retiro** al entrar.
2. Cambiarla por otra.

**Esperado:** viene preseleccionada la sucursal de la sesión, y se puede
elegir cualquier otra de la lista — **no se filtra por `soloOperables()`**:
una caja chica se retira igual en una sucursal sin depósito, como `COMPRAS`.

### 55.4 · Un tipo de gasto de `PERSONAS` no pide activo
1. Elegir un tipo de gasto cuyo módulo padre sea `PERSONAS` (o `OTRO`).

**Esperado:** no aparece la sección del activo imputado. El formulario sigue
directo a **Retiro** y **Detalle financiero**.

> ⚪ **No verificado contra un dato real.** Hace falta un tipo de gasto con
> `moduloPadre = PERSONAS` (o `OTRO`) cargado en el central de prueba; no se
> consultó cuál.

### 55.5 · Un tipo de gasto de `VEHICULO` pide un vehículo, y el buscador pagina
1. Elegir un tipo de gasto con `moduloPadre = VEHICULO`.
2. Tocar **Elegir Vehículo** y, en el buscador, tipear algo con más de diez
   resultados.

**Esperado:** la sección se titula **Vehículo**. El buscador abre en modo
paginado; al pie de la primera página aparece **Cargar más**, y tocarlo
**agrega** resultados a la lista en vez de reemplazarla.

> ⚪ **No ejecutado.** Hace falta un tipo de gasto con `moduloPadre = VEHICULO`
> y, para la parte de paginación, un texto de búsqueda que traiga más de una
> página de vehículos en el central de prueba. No se consultó la base para
> elegir ninguno de los dos.

### 55.6 · Un tipo de gasto de `ANDE` pide un inmueble
1. Elegir un tipo de gasto con `moduloPadre = ANDE`.

**Esperado:** la sección se titula **Inmueble (ANDE)**, no solo «Inmueble»:
`ANDE` es uno de los siete servicios continuos que se imputan a un
`INMUEBLE` aunque su módulo padre diga otra cosa.

> ⚪ **No ejecutado.** Hace falta un tipo de gasto con `moduloPadre = ANDE`
> cargado en el central de prueba; no se consultó cuál.

### 55.7 · Cambiar de tipo de gasto limpia el activo elegido
1. Abrir el buscador de tipo de gasto y elegir **cualquiera** que, al
   elegirlo, muestre la sección **Activo imputado** — no importa cuál. Elegir
   ahí un activo cualquiera.
2. Volver a elegir tipo de gasto y elegir **otro** que también muestre esa
   sección — de nuevo, no importa cuál, mientras sea distinto del anterior.

**Esperado:** el activo elegido, el texto que lo describe y la tarjeta de
resumen financiero desaparecen al volver a elegir en el paso 2. No queda el
activo del paso 1 imputado a un tipo de gasto que ya no es el suyo.

> A diferencia de 55.5/55.6, este caso **no necesita un módulo padre
> puntual**: cualquier par de tipos de gasto que pidan activo alcanza, y eso
> se ve en el momento sin haber consultado antes la base.

### 55.8 · Un activo con plan de cuotas muestra la tarjeta de resumen
1. Elegir un tipo de gasto que admita cuotas (`INMUEBLE`, `MUEBLE`,
   `VEHICULO` o `EQUIPOS`) y, como activo, uno que tenga un plan de cuotas
   cargado.

**Esperado:** aparece la tarjeta con el pendiente (formateado según su
moneda), el texto de cuota (`Cuota N/Total`) y las cuotas que faltan; si el
vencimiento está cerca, un aviso aparte. Si el activo no tiene plan de
cuotas, en cambio, la tarjeta muestra el resto de los datos sin esa parte, o
«No se pudo consultar el activo» si la consulta al central falla.

> ⚪ **No ejecutado — necesita un dato concreto en la base.** Hace falta un
> `Ente` (vehículo, mueble, inmueble o equipo) que tenga un plan de cuotas
> activo cargado en el central de prueba, con al menos una cuota pendiente.
> No se consultó la base para elegir uno; sin ese dato puntual, este caso no
> se puede correr — compilar y que el resto de la pantalla funcione **no**
> es evidencia de que la tarjeta se arma bien con cuotas reales.

### 55.9 · El monto sugerido entra en el primer detalle vacío
1. Elegir un activo cuyo resumen financiero traiga un monto sugerido, con el
   detalle financiero todavía vacío.

**Esperado:** el primer detalle se completa solo con ese monto (y su
moneda, si el resumen la trae). El operador no tiene que tipearlo.

> Depende del mismo dato que 55.8 — un activo con plan de cuotas y monto
> sugerido en el central de prueba. No ejecutado por el mismo motivo.

### 55.10 · Con un monto ya cargado, elegir otro activo no lo pisa
1. Escribir un monto a mano en el primer detalle.
2. Elegir un activo distinto (uno cuyo resumen traiga monto sugerido).

**Esperado:** el monto tipeado a mano **sigue ahí**, sin reemplazarse.
`frc-mobile` pisaba el primer detalle cada vez que se elegía un activo; acá
no se pisa lo que el operador ya cargó.

> Depende de un activo con monto sugerido, igual que 55.8 y 55.9. No
> ejecutado por el mismo motivo.

### 55.11 · Dos detalles en la misma moneda no dejan guardar
1. Agregar un segundo detalle con **Agregar detalle**.
2. Cargar monto, moneda y forma de pago en los dos, repitiendo la moneda.

**Esperado:** el botón **Guardar solicitud** queda deshabilitado y aparece el
mensaje **«No repita la misma moneda en más de un detalle»**.

### 55.12 · Dos detalles en monedas distintas guardan
1. Con dos detalles cargados en monedas distintas (y el resto del formulario
   completo), tocar **Guardar solicitud**.

**Esperado:** guarda sin el mensaje de moneda repetida.

### 55.13 · El total en guaraníes sale sin decimales
1. Cargar un detalle en guaraníes con centavos en el cálculo (por ejemplo,
   dos detalles en guaraníes agregados y quitados hasta dejar uno con un
   monto no redondo).

**Esperado:** el total de la moneda guaraní se muestra **sin decimales**; el
de cualquier otra moneda, con dos. Es la regla de `moneda.util.ts`
(`generic/utils/`): el guaraní no lleva decimales en ningún lado de la app.

### 55.14 · Guardar lleva al detalle, con el QR visible
1. Completar el formulario entero y tocar **Guardar solicitud**.

**Esperado:** navega a `/operaciones/gastos/{id}/{sucursalId}` — el detalle
de la solicitud recién creada, con el QR de retiro visible ahí.

### 55.15 · El QR sirve para retirar en la caja
1. Con la solicitud recién creada, mostrar su QR de retiro (bloque 17,
   caso 17.3) y confirmar el retiro desde otra sesión o usuario con acceso a
   la caja.

**Esperado:** el retiro se confirma igual que con una solicitud creada desde
el escritorio — el `qrToken` que trae la solicitud nueva es válido para
`confirmarRetiroFuncionario`.

> ⚠️ **En una solicitud multi-moneda, la lista muestra solo la moneda del
> primer detalle.** El central arma `montoSolicitado` y `moneda` de la
> cabecera a partir del **primer** `PreGastoDetalleFinanzas` que llega en
> `finanzas` (`PreGastoGraphQL.java:232-243`) — no suma ni convierte los
> demás. No es un bug de la PWA ni del central: es cómo se resume la
> cabecera cuando hay más de un detalle. Al probar 55.12 (dos detalles en
> monedas distintas), no esperes ver el total combinado en la lista —
> confirmá el resto de los importes en el detalle, donde sí aparecen todos.

### 55.16 · El detalle muestra lo que se cargó al guardar
1. Completar el formulario con un **vencimiento** cargado a mano, una
   **urgencia** distinta de la que trae por defecto, un **beneficiario**
   puntual y una **descripción**, y tocar **Guardar solicitud**.
2. En el detalle al que navega, revisar esos cuatro datos.

**Esperado:** el vencimiento, la urgencia, el beneficiario y la descripción
que se cargaron en el formulario aparecen en el detalle, sin ninguno vacío
o distinto de lo tipeado. Es el caso que hubiera atajado el defecto del
vencimiento que el central descartaba en silencio: la mutation respondía OK
mientras el campo se perdía entero, y ningún caso anterior de este bloque
abría el detalle a comprobarlo.

---

## Bloque 56 — La foto del producto en el buscador *(nuevo)*

**Por qué está acá:** la card del buscador mostraba siempre el ícono de caja,
nunca la foto, aunque `imagenPrincipal` ya venía en la consulta desde el
principio. Era el pendiente «Ver imagen del producto» de
[`modulos/producto.md`](modulos/producto.md).

**Cómo llega la foto:** el central no manda una URL sino la imagen entera
codificada, `data:image/jpg;base64,…` (`ImageService.fileToBase64`). Va derecho
al `src` — no hay un segundo pedido de red que pueda fallar, y la foto o
llegó con la búsqueda o no está. Es lo mismo que hacía el `ion-avatar` de
`frc-mobile`.

**Qué foto es:** la **miniatura** de 250×250 que el central genera al subir
la foto (`Producto.imagenPrincipalMiniatura`), unos 9 KB. Hasta el issue #263
del central la búsqueda traía el **original**, del tamaño que salió del
celular: una tanda de 10 resultados eran varios MB. **Necesita el central con
el campo nuevo desplegado**; contra uno anterior la búsqueda falla.

### 56.1 · Un producto con foto la muestra
1. Ir a la pestaña **Buscar**.
2. Buscar un producto que tenga foto cargada (probar con los de mayor
   rotación: gaseosas, lácteos).

**Esperado:** en el recuadro de la izquierda de la fila se ve **la foto**, no
el ícono de caja. Ocupa el recuadro entero, recortada y centrada, sin
deformarse ni dejar franjas de fondo a los costados.

### 56.2 · Un producto sin foto sigue mostrando el ícono
1. En la misma lista, mirar un producto sin foto cargada.

**Esperado:** el ícono de caja de siempre. **No** un recuadro gris vacío ni
un ícono de imagen rota: el central devuelve «sin foto», y esa es la
representación correcta, no un error.

### 56.3 · La foto no se corre al expandir la card
1. Tocar una fila con foto para desplegar sus presentaciones.
2. Volver a tocarla para cerrarla.

**Esperado:** la foto queda en su lugar, del mismo tamaño, y la fila no salta
al abrir ni al cerrar. Las presentaciones se despliegan como antes.

### 56.4 · La foto cambia al cambiar la búsqueda
1. Buscar algo que devuelva productos **con** foto.
2. Sin salir de la pestaña, buscar otra cosa que devuelva productos
   **sin** foto.
3. Volver a buscar lo primero.

**Esperado:** cada lista muestra lo suyo — fotos en la primera, íconos en la
segunda, y fotos otra vez en la tercera. Ninguna fila se queda con la foto de
un producto de la búsqueda anterior.

### 56.5 · Cuánto tarda con muchos resultados
1. Buscar un texto amplio, de los que llenan la tanda de 10 (`coca`, `leche`).
2. Tocar **Cargar más** un par de veces.

**Esperado:** los resultados aparecen enseguida. En la pestaña de red, la
respuesta de una tanda de 10 con foto pesa del orden de **100 KB**, no MB. Si
pesa MB, la consulta está pidiendo el original: revisar que el campo sea
`imagenPrincipalMiniatura`.

### 56.6 · Tema oscuro y tema claro
1. Repetir 56.1 y 56.2 en los dos temas.

**Esperado:** en los dos, la foto se ve nítida y el ícono de los productos sin
foto queda legible sobre el fondo hundido del recuadro.

---

## Bloque 57 — Edición de producto *(nuevo)*

> Datos reales de `bodega`, consultados el 2026-09-04:
>
> - **Producto 2 — PILSEN CLASICA LATA 269 ML** (`vencimiento = true`,
>   `activo = true`) para el caso 56.1. Ningún producto de `bodega` ni de
>   `general-farma` tiene hoy `lote = true` —las 8.386 filas de `bodega` y las
>   13.046 de `general-farma` traen `lote = false`—, así que el caso verifica
>   solo `vencimiento`, que es donde ya se probó el defecto de §1 del diseño.
>   Si en el futuro aparece un producto con `lote = true`, repetir el caso con
>   ese producto para cubrir también esa bandera.
> - **Producto 238 — EISENBAHN AMERICAN IPA LATA 350ML**, presentación **262**
>   (cantidad 11), sucursal **1 · SUC. CENTRAL**, para el caso 56.5. Esa
>   presentación tiene hoy **dos precios marcados como `principal = true`** en
>   la misma sucursal —id 562 (tipo `FRIO`, ₲ 50.000) e id 563 (tipo `NATURAL`,
>   ₲ 50.000)—: es exactamente la anomalía de «dos principales» que el diseño
>   existe para no seguir produciendo, ya presente en la base real.

### 57.1 · La regresión silenciosa — ⚠️ *crítico*
1. Entrar a la ficha del producto **2 — PILSEN CLASICA LATA 269 ML**
   (`/producto/2`) y confirmar que **Vencimiento** figura activo.
2. Menú `⋮` → **Editar producto** → **Datos generales**.
3. Cambiar **solo la descripción** (por ejemplo, agregar un espacio y una
   letra al final) y guardar.
4. Volver a `/producto/2`.

**Esperado:** la descripción cambió **y** la ficha sigue mostrando
**Vencimiento** activo. *Por qué:* `saveProducto` reemplaza el registro
entero (`ProductoService.java:297-325`); si el input que arma la pantalla no
llevara `vencimiento` hidratado, esta edición lo apagaría en silencio —la
mutation responde OK igual— y con él la carga de vencimiento en cada
recepción e inventario de este producto. Es la falla que este módulo existe
para evitar.

> Dejar la descripción como estaba (o anotar el valor original) antes de
> seguir con el resto del bloque, para no ensuciar el catálogo real.

### 57.2 · La descripción vuelve en mayúsculas
1. En **Datos generales** del mismo producto, escribir la descripción en
   minúsculas y guardar.

**Esperado:** la pantalla de edición muestra el texto en **mayúsculas** al
volver a cargar, igual que la ficha — lo pone el central
(`ProductoService.java:312`), no el cliente.

### 57.3 · Descripción vacía no llega al central
1. En **Datos generales**, borrar la descripción por completo e intentar
   guardar.

**Esperado:** mensaje **«La descripción es obligatoria»** y **ninguna llamada
al central** (verificar en la pestaña Red del navegador que no sale ninguna
mutation). *Por qué:* sin este guard, `ProductoService.java:312` hace
`.toUpperCase()` sobre `null` y tira `NullPointerException` en el central.

### 57.4 · Cascada del envase
1. En **Datos generales** de un producto con **Vencimiento** activo, marcar
   **Es envase**.

**Esperado:** las siete banderas relacionadas (balanza, garantía,
ingrediente, alcohólico, promoción, vencimiento y lote) se apagan y quedan
**deshabilitadas** mientras «Es envase» siga marcado. `combo` no se apaga —el
escritorio tampoco lo hace.

### 57.5 · Un solo precio principal
1. Entrar a `/producto/238/editar/presentaciones` → presentación **262**
   (cantidad 11) → **Precios**.
2. Confirmar que **hay dos precios marcados como principal** en la sucursal
   propia (si la sesión no es de SUC. CENTRAL, este caso no se puede ejercitar
   ahí — cambiar de sucursal o repetir con un producto de la sucursal propia).
3. Marcar como principal el que todavía no lo era.
4. Salir de la pantalla y volver a entrar.

**Esperado:** el que era principal antes queda degradado, y al volver a
entrar hay **uno solo** marcado como principal. *Por qué:* el escritorio
degrada al anterior antes de guardar el nuevo (`adicionar-precio-dialog.
component.ts:226-244`); sin eso, cuál gana lo decide el orden en que el
central devuelve la lista, que no está garantizado.

### 57.6 · El precio va a la sucursal propia
1. En **Precios** de una presentación con precio en más de una sucursal,
   editar el monto del precio de la **sucursal propia** y guardar.
2. Ver la ficha del producto (`/producto/:id`), que lista el precio de todas
   las sucursales.

**Esperado:** cambió el precio de la sucursal de la sesión y **ninguno de los
otros**. `savePrecioPorSucursal` nunca recibe una sucursal distinta a la
propia (`construirPrecioInput`) — no hay forma de escribir en otra desde esta
pantalla.

### 57.7 · Sin `EDITAR PRECIOS`
1. Con un usuario que tenga `EDITAR PRODUCTOS` pero no `EDITAR PRECIOS`,
   entrar al hub de edición de un producto.
2. Escribir a mano la URL de precios de una presentación
   (`/producto/:id/editar/presentacion/:presentacionId/precios`).

**Esperado:** en el hub, la fila **Precios** aparece **deshabilitada** con el
motivo escrito («necesitás el permiso EDITAR PRECIOS»); escribir la URL a
mano **tampoco entra** — el guard de ruta rebota antes de mostrar la
pantalla.

### 57.8 · Sin `EDITAR PRODUCTOS`
1. Con un usuario sin `EDITAR PRODUCTOS`, abrir la ficha de un producto.
2. Escribir a mano `/producto/:id/editar`.

**Esperado:** el botón **Editar producto** no aparece en el menú `⋮` de la
ficha, y la URL escrita a mano rebota a Inicio con el aviso de permiso — el
mismo patrón que el resto de los guards de rol del repo.

### 57.9 · Código por escaneo y código interno *(sin probar contra un
dispositivo real — ver más abajo)*
1. En **Códigos** de una presentación, agregar un código escaneando con la
   cámara.
2. Agregar otro con **Generar código interno**.

**Esperado:** el código escaneado se guarda tal cual lo lee la cámara; el
generado empieza con **`2199`** y tiene **13 dígitos** — es un EAN-13 interno
que `generarCodigoInterno` calcula sin persistirlo, y lo persiste recién
`saveCodigo`.

### 57.10 · Los tres estados, en las seis pantallas
1. Recorrer el hub, datos generales, familia/subfamilia, presentaciones,
   códigos y precios: una vez con datos, una vez sin datos (por ejemplo, un
   producto sin presentaciones para la pantalla de presentaciones) y una vez
   con el central caído (apagarlo, o apuntar a un servidor inexistente desde
   *Mi cuenta → Servidor*).

**Esperado:** cada pantalla distingue **carga**, **vacío** y **error** — «no
hay» y «no se pudo consultar» son mensajes distintos, nunca la misma pantalla
en blanco.

**Sin verificar en esta entrega:**

- **El escaneo de códigos y `generarCodigoInterno` contra un central real,
  en un dispositivo real.** El caso 56.9 no se ejecutó contra la cámara de un
  teléfono ni contra el central — el número de secuencia y el dígito
  verificador que arma el central no se confirmaron con una llamada real.
- **Todo guardado de ida y vuelta contra el central** (56.1 a 56.8): la lógica
  se verificó por SQL directo contra `bodega` y por lectura de código, no
  ejecutando las mutations desde la app corriendo.
- **El alta de producto** — no entra en esta entrega, va en una segunda.
- **La imagen del producto** — fuera de alcance, va en su propia entrega.
- **El comportamiento en Safari/iOS del escaneo** dentro de la pantalla de
  códigos — no hay un iPhone en la flota para probarlo hoy.

---

## Bloque 58 — Alta de producto *(nuevo)*

Cierra el circuito: hasta ahora un producto nuevo solo nacía en el escritorio.

> ⚠️ **Los tipos de precio pueden estar inactivos en la instancia que pruebes.**
> El desplegable de «Tipo de precio» solo ofrece los que tienen `activo = true`.
> En la base local se activaron los seis el 2026-09-04, pero **en alpha, beta y
> producción `UNITARIO`, `FRIO`, `NATURAL` y `FUNCIONARIOS` siguen inactivos**,
> así que ahí el selector ofrece solo `EXPO` y `EXPO-DEPOSITO`. **No es una
> falla de la pantalla: es el dato.** Con eso, un producto nuevo no puede
> recibir su precio normal desde el teléfono hasta que esos tipos se reactiven.

### 58.1 · La entrada
1. Ir a la pestaña **Buscar**.

**Esperado:** abajo aparece **«¿No lo encontrás? Cargá un producto nuevo»**. Con
un usuario **sin** `EDITAR PRODUCTOS`, no aparece — y escribir `/producto/nuevo`
a mano tampoco entra.

### 58.2 · Todo en mayúsculas
1. Abrir el alta y escribir la descripción **en minúsculas**.

**Esperado:** se ve en MAYÚSCULAS mientras se escribe. *Por qué:* el central la
convierte igual (`ProductoService.java:312`); mostrarla en minúsculas sería
enseñar un texto distinto del que va a quedar guardado.

### 58.3 · Aviso de duplicado, no bloqueo
1. Escribir la descripción de un producto que ya exista —por ejemplo
   `pilsen clasica lata 269 ml`, en minúsculas— y salir del campo.

**Esperado:** avisa que ya existe **y deja continuar igual**. *Por qué:* hay
homónimos legítimos, y un bloqueo duro empuja a inventar variantes del nombre
para esquivarlo. Que lo encuentre escribiendo en minúsculas es parte de la
prueba: la consulta va en mayúsculas porque así está guardado.

### 58.4 · Falta lo obligatorio
1. Con la descripción cargada pero sin familia, mirar el pie.

**Esperado:** dice **«Falta la familia.»** y **Crear producto** está
deshabilitado. Al elegir familia pasa a pedir la subfamilia.

### 58.5 · Familia y subfamilia por nombre
1. **Elegir familia** → buscar y elegir una.

**Esperado:** el diálogo lista las familias por **nombre** (BEBIDAS, GENERAL…),
no por su descripción larga, y la lista de subfamilias tampoco tiene filas en
blanco. Cambiar de familia **limpia** la subfamilia elegida antes.

### 58.6 · Nace inactivo — ⚠️ *el caso que define el diseño*
1. Completar los tres campos y tocar **Crear producto**.

**Esperado:** cae en el hub de edición del producto recién creado, con el aviso
**«Este producto está inactivo · No se puede vender todavía. Falta una
presentación, un código y un precio.»** *Por qué:* un alta abandonada a mitad
deja un producto invisible, no uno roto que la caja no puede cobrar. Verificar
también que la lista dice **una presentación, un código y un precio** —con
comas y una sola «y»—, no «y … y …».

### 58.7 · Los valores por defecto
1. Sobre el producto recién creado, entrar a **Datos generales**.

**Esperado:** **IVA 10**, **Controla stock activado**, **Activo apagado**, y la
**Descripción de factura ya cargada con el mismo texto** que la descripción.

### 58.8 · La descripción de factura se despega
1. En **Datos generales**, editar la **descripción de factura** y guardar.
2. Volver a entrar y cambiar la **descripción del producto**.

**Esperado:** la de factura **conserva lo que se escribió** y no vuelve a
copiar la descripción. Antes de tocarla, en cambio, acompaña sola.

### 58.9 · Activar
1. Cargar una presentación, un código y un precio.
2. Volver al hub.

**Esperado:** el aviso pasa a **«Ya tiene presentación, código y precio: se
puede activar»** y aparece **Activar producto**. Al tocarlo, el aviso
desaparece. Comprobar en la ficha que **el IVA y la subfamilia siguen como
estaban**: activar pasa por el mismo camino que todo lo demás y manda el
`ProductoInput` completo.

### 58.10 · Nada de errores fantasma — ⚠️ *regresión*
1. En **Códigos**, tocar **Generar interno**.
2. Marcar ese código como **principal**.
3. En **Precios**, agregar uno.

**Esperado:** las tres cosas ocurren **sin que aparezca «No se pudieron cargar
los datos»**. *Por qué:* las tres recargan el producto al terminar, y el id que
devuelve el central es un **string**; pasarlo al guard de `cargar()`, que usa
`Number.isFinite`, hacía que la pantalla mostrara un error justo después de un
guardado exitoso. Reintentar lo tapaba.

> El código generado empieza con **2199** y tiene 13 dígitos.

**Qué queda sin verificar en este bloque:** el escaneo con cámara para cargar un
código, y todo el flujo en Safari/iOS.

---

## Bloque 59 — La sucursal de la marcación sale del GPS *(nuevo, sin probar)*

**Por qué está acá:** se podía marcar entrada y salida **sin que la ubicación
validara nada**. La sucursal se elegía en un desplegable —la última usada, si
no la de la sesión, si no la primera de la lista— y el GPS entraba después,
solo para medir la distancia **contra la sucursal ya elegida**. Alcanzaba con
seleccionar la sucursal donde uno *dice* estar para que el aviso de «estás
lejos» no apareciera nunca. Issue #15.

Ahora la sucursal **se detecta sola** al abrir la pantalla, hay un botón
**Recalcular**, y **sin ubicación no se marca**.

⚠️ **Necesita un teléfono de verdad y salir a la calle.** Buena parte de estos
casos no se puede probar desde el escritorio: hay que negar y dar el permiso
de ubicación en el navegador del teléfono, y moverse físicamente. Para probar
en un Android por USB: `adb reverse tcp:4300 tcp:4300` (y `tcp:8081` si el
central es local) — `localhost` es contexto seguro y el GPS funciona.

⚠️ **Antes de empezar, confirmá en el central que las sucursales que vas a
usar tienen `localizacion` cargada** (`empresarial.sucursal.localizacion`, con
el formato `lat,lng`). Sin eso todos los casos dan «No se pudo determinar la
sucursal», que es correcto pero no es lo que se quiere probar.

### 59.1 · Al abrir, la sucursal se detecta sola
1. Parado dentro de una sucursal, entrar a **Mi trabajo → Marcación**.

**Esperado:** la sección **Dónde estás** muestra primero el progreso del GPS y
después el **nombre de la sucursal**, la **distancia** y la **precisión**.
Nadie tocó nada.

### 59.2 · Ya no hay desplegable
1. En la misma pantalla, intentar tocar el nombre de la sucursal.

**Esperado:** es texto, no un campo. **No** se abre ninguna lista de
sucursales. No hay forma de elegir otra.

### 59.3 · Recalcular vuelve a medir
1. Tocar **Recalcular**.

**Esperado:** vuelve al estado de búsqueda, pide la posición de nuevo y
termina mostrando la sucursal y una distancia. El botón queda deshabilitado
mientras busca.

### 59.4 · Sin permiso de ubicación no se marca, y lo dice
1. En la configuración del sitio del navegador, **denegar** la ubicación.
2. Entrar a Marcación.

**Esperado:** dice **«No se pudo obtener la ubicación»** con el motivo debajo,
y el botón de marcar está **deshabilitado**. No aparece ningún nombre de
sucursal. ⚠️ **Lo que no puede pasar:** que muestre la sucursal de tu usuario
y te deje marcar igual — eso es exactamente el bug que esto corrige.

### 59.5 · Dar el permiso y recalcular desbloquea
1. Con la pantalla abierta del caso anterior, permitir la ubicación en el
   navegador.
2. Tocar **Recalcular**.

**Esperado:** aparece la sucursal detectada y el botón de marcar se habilita.
**No hace falta recargar la app.**

### 59.6 · Parado en otra sucursal, detecta la otra
1. Trasladarse a una segunda sucursal y abrir Marcación.

**Esperado:** detecta **esa** sucursal, no la del usuario ni la de la vez
anterior. Es el caso del funcionario que cubre en otro local.

### 59.7 · Lejos de la sucursal avisa, pero deja marcar
1. Desde un punto a más de 110 m de cualquier sucursal —una cuadra de
   distancia alcanza— tocar el botón de marcar.

**Esperado:** un diálogo **«Estás lejos de la sucursal»** con los metros, la
sucursal y la precisión. Confirmando, **la marcación se registra**. La
distancia avisa; no bloquea.

### 59.8 · La sucursal virtual nunca se detecta
1. Estando en la casa central —donde `SERVIDOR` y `COMPRAS` tienen sus
   coordenadas— abrir Marcación.

**Esperado:** detecta una sucursal **con depósito**. Nunca `SERVIDOR` ni
`COMPRAS`, aunque estén más cerca.

### 59.9 · Lo que se guarda es la posición del momento de marcar
1. Abrir Marcación y esperar a que detecte.
2. Esperar unos minutos sin salir de la pantalla, o caminar unos metros.
3. Marcar.

**Esperado:** el GPS se toma **otra vez** antes de guardar (se ve el progreso).
Después, en la base: `latitud`, `longitud`, `precision_gps` y
`distancia_sucursal` de esa marcación corresponden a **dónde estabas al
marcar**, no a dónde estabas al abrir la pantalla.

### 59.10 · Moverse entre abrir y marcar no marca contra la vieja
1. Abrir Marcación dentro de una sucursal y esperar la detección.
2. Sin cerrar la pantalla, trasladarse hasta quedar más cerca de otra.
3. Tocar el botón de marcar.

**Esperado:** **no se marca contra la vieja**. Un diálogo dice en cuál
figurabas y cuál da ahora; si la nueva queda cerca ofrece **Marcar en** esa.
El detalle está en el bloque 76.
⚠️ Es el caso más difícil de armar: necesita dos sucursales cercanas o mucha
paciencia.

### 59.11 · Si se pierde la ubicación al marcar, no se marca igual
1. Abrir Marcación con permiso dado y esperar la detección.
2. Apagar la ubicación del teléfono sin cerrar la pantalla. **No** usar modo
   avión: sin red falla antes la verificación del rostro.
3. Tocar marcar.

**Esperado:** después del paso del rostro, un diálogo avisa que no se pudo
obtener la ubicación y ofrece **Reintentar**. Cancelando **no registra nada**
y el botón vuelve a su texto normal — **no** se queda en «Marcando…». El
detalle está en el bloque 76.

### 59.12 · Los tres estados
1. Recorrer: pantalla cargando, sin permiso de ubicación, y con el central
   caído.

**Esperado:** carga con esqueleto; sin permiso, el vacío con su motivo y el
botón **Recalcular** a mano; con el central caído, el estado de error con
reintentar. Ninguno muestra una sucursal.

### 59.13 · Tema oscuro y tema claro
1. Ver la sección **Dónde estás** en los dos temas, en los estados «detectada»
   y «sin ubicación».

**Esperado:** el texto del vacío se lee en los dos, y el botón **Recalcular**
tiene contraste suficiente.

### 59.14 · Desde adentro del edificio, con iPhone, no avisa
1. Con un iPhone, marcar desde un interior donde la ubicación quede corrida
   —la oficina del segundo piso del depósito Aquario daba 58–59 m—.

**Esperado:** marca **sin** el diálogo «Estás lejos de la sucursal». En la
sección **Dónde estás** se sigue viendo la distancia real, y es la que queda
guardada.

> Si igual avisa, anotá los metros y la precisión del diálogo: con más de
> 110 m desde adentro, el umbral quedó corto para ese edificio.

---

## Bloque 60 — Marcación facial: cuenta regresiva, foto sola y reintento *(nuevo, sin probar)*

**Por qué está acá:** el diálogo facial hacía **verificación continua** —un
bucle a 12 frames por segundo esperando a que la persona pasara los tres
controles—, sin final visible: no se sabía si faltaba un segundo o si nunca
iba a pasar, y el reintento no existía como tal. Ahora es el flujo de la PWA
de gourmet: cuenta de 3 s, la foto se toma sola, y si no pasa hay **Tomar otra
foto**. Issue #16.

⚠️ **Necesita cámara y un rostro enrolado.** Antes de empezar, registrá el
rostro desde **Mi cuenta → Mi rostro**. Sin eso, todos los casos dan «No tenés
rostro registrado», que es el caso 60.9 y nada más.

⚠️ **Sigue siendo 1:1**: verifica que sos vos, no busca quién sos. La
identificación 1:N y el kiosco son la issue #17.

### 60.1 · La cuenta espera a la cámara
1. Con la app recién instalada —o después de limpiar la caché, para que los
   modelos no estén descargados— tocar el botón de marcar.

**Esperado:** primero «Preparando el reconocimiento…» y el video encendido.
La cuenta **no arranca** hasta que la cámara se ve. ⚠️ **Lo que no puede
pasar:** que cuente sobre una pantalla negra y saque la foto antes de tiempo.

### 60.2 · Cuenta 3, 2, 1
1. Mirar el número grande sobre el video.

**Esperado:** 3 · 2 · 1, un segundo cada uno, centrado y legible sobre la
imagen. El rostro **no** queda tapado por un velo mientras uno se acomoda.

### 60.3 · La foto se toma sola
1. No tocar nada y esperar a que la cuenta termine.

**Esperado:** la foto se toma sola, aparece «Verificando…» y —si sos vos— el
diálogo cierra y la marcación sigue. **No hay botón de disparo.**

### 60.4 · No queda mirando frames
1. Después de una verificación buena, observar el consumo del teléfono.

**Esperado:** el diálogo cierra y la cámara se apaga. No queda un bucle
analizando frames de fondo. Se nota en que el teléfono no se calienta.

### 60.5 · Sin rostro en la foto, lo dice y ofrece otra
1. Tapar la cámara con el dedo y dejar que la cuenta llegue a cero.

**Esperado:** **«No se detectó tu rostro. Acercate y buscá mejor luz.»**, con
los botones **Tomar otra foto** y **Cancelar**. El diálogo **no** cierra.

### 60.6 · Una foto de una foto no pasa
1. Poner delante de la cámara una foto tuya en la pantalla de otro teléfono.

**Esperado:** **«Tiene que ser tu rostro real, no una foto.»** Es `antispoof`
y `liveness`. ⚠️ Si esto pasa, es un hallazgo grave: anotalo.

### 60.7 · Otra persona no pasa
1. Que otro funcionario —con rostro enrolado o sin él— se ponga frente a la
   cámara con tu sesión abierta.

**Esperado:** **«No te reconocimos. Probá de frente y con más luz.»**

### 60.8 · «Tomar otra foto» reinicia la cuenta
1. Desde un fallo, tocar **Tomar otra foto**.

**Esperado:** la cuenta vuelve a **3** y la foto se toma sola de nuevo. No hay
que tocar nada más.

### 60.9 · Los intentos se acaban
1. Fallar tres veces seguidas, tapando la cámara.

**Esperado:** al tercero el diálogo cierra solo y la marcación pregunta
**«Sin verificación facial · ¿Querés marcar igual?»**. Confirmando, la
marcación se registra. No se puede quedar reintentando para siempre.

### 60.10 · Sin rostro registrado no se pide la cámara
1. Con un usuario **sin** rostro enrolado, tocar marcar.

**Esperado:** dice que hay que registrarlo desde **Mi cuenta**, y el navegador
**no** pide permiso de cámara. ⚠️ Importa: un permiso denegado no se vuelve a
preguntar, así que gastarlo para nada deja al usuario peor.

### 60.11 · Cancelar
1. Tocar **Cancelar** durante la cuenta.

**Esperado:** el diálogo cierra, la cámara se apaga, y la marcación ofrece
marcar sin verificación facial.

### 60.12 · Safari en iPhone
1. Repetir 60.2, 60.3 y 60.5 en Safari sobre iOS.

**Esperado:** el video se ve **dentro** de la tarjeta, no a pantalla completa
—es lo que dan `playsinline` y `muted`— y la foto se toma sola igual.
⚠️ **Necesita un iPhone**; hoy no hay ninguno en la flota.

### 60.13 · Los modelos se bajan una sola vez
1. Marcar con rostro, cerrar la app, volver a marcar sin conexión.

**Esperado:** la segunda vez la cámara queda lista mucho más rápido y funciona
**sin conexión**: los modelos los cachea el service worker como asset group
lazy.

### 60.14 · Tema oscuro y tema claro
1. Ver el diálogo en los dos temas, en cuenta y en fallo.

**Esperado:** el número de la cuenta se lee sobre cualquier imagen, y el
motivo del fallo tiene contraste suficiente en los dos.

---

## Bloque 61 — Kiosco de marcación *(nuevo, sin probar)*

**Por qué está acá:** una tablet en la puerta para que todos marquen, sin
sesión personal. Identifica el rostro contra **todas** las galerías (1:N) y
registra la marcación **a nombre de quien reconoció**. Issue #17.

⚠️ **Acá está el riesgo más caro de todo el módulo.** Un falso positivo marca
por otra persona, y eso queda en el registro de asistencia como un hecho.
**Probá el 61.6 y el 61.7 con gente de verdad**, no solo con vos mismo.

⚠️ **Y hoy no se puede auditar.** La marcación no guarda el método, la
similitud ni el margen contra el segundo candidato: eso es el #217 del
central, que sigue abierto. Si en la prueba aparece un reconocimiento
equivocado, **anotá quién, cuándo y contra quién**, porque en la base no va a
quedar rastro.

Hace falta: una tablet o teléfono con cámara, un usuario con rol **ADMIN** o
**RRHH GESTIONAR**, y al menos **tres personas con el rostro enrolado**.

### 61.1 · Solo entra quien tiene el rol
1. Con un usuario **sin** `ADMIN` ni `RRHH GESTIONAR`, buscar «Kiosco de
   marcación» en Inicio, y después escribir `/marcacion/kiosco` a mano.

**Esperado:** en Inicio **no aparece**, y la URL a mano avisa «No tenés
permiso» y rebota a Inicio. ⚠️ Que no aparezca en el menú no alcanza: probá la
URL.

### 61.2 · Detecta la sucursal sola
1. Entrar al kiosco con el rol correcto.

**Esperado:** muestra la sucursal detectada y la distancia, igual que la
marcación personal. El botón **Marcar** está habilitado.

### 61.3 · Sin ubicación no se puede marcar
1. Denegar el permiso de ubicación y entrar.

**Esperado:** dice que no se pudo obtener la ubicación y **Marcar** queda
deshabilitado.

### 61.4 · Identifica y marca por la persona reconocida
1. Con la sesión de la tablet abierta como encargado, que **otra** persona
   —con rostro enrolado— toque **Marcar** y se ponga frente a la cámara.

**Esperado:** la saluda **por su nombre** y registra su marcación. En la base,
`marcacion.usuario_id` es **el de esa persona**, no el del encargado logueado
en la tablet. ⚠️ **Verificalo en la base**, no solo en la pantalla.

### 61.5 · Vuelve solo, listo para el siguiente
1. Después del saludo, no tocar nada y esperar.

**Esperado:** a los ~5 segundos vuelve solo a la pantalla de **Marcar**. Con
una fila en la puerta nadie va a tocar «listo».

### 61.6 · A quien no está enrolado no lo reconoce
1. Que alguien **sin** rostro registrado toque Marcar.

**Esperado:** **«No te reconocimos. ¿Tenés el rostro registrado?»** y **no**
marca nada. ⚠️ **Lo que no puede pasar:** que lo confunda con otra persona
enrolada. Si pasa, es un hallazgo grave — anotá con quién lo confundió.

### 61.7 · Personas parecidas
1. Si hay hermanos, parientes o gente de rasgos similares enrolados, que
   marquen uno después del otro.

**Esperado:** cada uno queda a su nombre. ⚠️ **Este es el caso que decide si
el 1:N es viable en esta población.** Anotá cualquier confusión con detalle.

### 61.8 · Una foto no marca
1. Poner delante de la cámara la foto de un funcionario enrolado, en la
   pantalla de otro teléfono.

**Esperado:** **«Tiene que ser un rostro real, no una foto.»** ⚠️ En un kiosco
esto importa más que en el teléfono personal: cualquiera puede acercar una
foto.

### 61.9 · Con las dos salidas, pregunta cuál
1. Que alguien con entrada marcada y sin salida de almuerzo toque Marcar.

**Esperado:** después de reconocerlo, pregunta **«¿salís a almorzar o terminás
el día?»** con los dos botones. No elige por la persona.

### 61.10 · Elegir «Salir a almorzar» no cierra la jornada
1. Elegir **Salir a almorzar**.

**Esperado:** queda registrada como salida de almuerzo y la jornada **sigue
abierta**: al volver, el kiosco le ofrece el retorno.

### 61.11 · «Intentar de nuevo» tras un fallo
1. Tapar la cámara, dejar que falle, y tocar **Intentar de nuevo**.

**Esperado:** vuelve a contar 3 y a sacar la foto sola. **Cancelar** vuelve a
la pantalla inicial.

### 61.12 · Recalcular
1. Tocar **Recalcular** en la sección de ubicación.

**Esperado:** vuelve a tomar la posición. Es lo que hay que usar si mueven la
tablet de sucursal.

### 61.13 · Varias marcaciones seguidas
1. Que tres personas marquen una detrás de otra sin recargar la app.

**Esperado:** las tres quedan bien, cada una a su nombre. La cámara no se
traba y la ubicación **no** se vuelve a pedir en cada una — el dispositivo
está fijo, y esperar el GPS por persona haría la fila insoportable.

### 61.14 · Safari en iPhone
1. Abrir el kiosco en Safari sobre iOS y repetir 61.4.

**Esperado:** el video se ve dentro de la tarjeta y la identificación
funciona. ⚠️ **Necesita un iPhone**; hoy no hay ninguno en la flota.

### 61.15 · Tema oscuro y tema claro
1. Ver el kiosco en los dos temas: inicio, cuenta, saludo y fallo.

**Esperado:** el saludo y el motivo del fallo se leen en los dos, y el botón
**Marcar** tiene contraste suficiente.

---

## Bloque 62 — Método, similitud y margen de cada marcación *(nuevo, sin probar)*

**Por qué está acá:** la marcación guardaba buena evidencia de **dónde** y
ninguna de **cómo se identificó a la persona**. Con el kiosco 1:N eso deja de
ser un detalle: un falso positivo registra asistencia a nombre de quien no
estuvo, y sin estas columnas es indistinguible de un olvido. Issue #217 del
central.

⚠️ **Las dos mitades se publican juntas.** Contra un central **sin la
migración `V216.5`** la mutation falla entera y **la marcación deja de
funcionar**, no solo los campos nuevos. Antes de probar, confirmá que la
instancia tenga `V216.5` aplicada.

⚠️ **Y la migración tiene que estar también en las filiales.**
`administrativo.marcacion` se replica en las dos direcciones: si la columna
existe solo en el central, la replicación hacia la filial que no la tenga se
corta con «logical replication target relation is missing replicated column».
**Revisar `flyway_schema_history` de cada filial**, no solo la del central —
sin `out-of-order`, una filial puede saltearla en silencio.

Este bloque se verifica **en la base**, no en la pantalla: la app no muestra
ninguno de estos campos.

### 62.1 · Marcar con rostro desde el teléfono
1. Marcar entrada pasando la verificación facial.
2. `SELECT metodo_registro, similitud_facial, margen_segundo_candidato FROM administrativo.marcacion ORDER BY id DESC LIMIT 1;`

**Esperado:** `metodo_registro = 'FACIAL_1A1'` y `similitud_facial` con un
valor entre 0 y 1.

### 62.2 · Marcar sin rostro
1. Cancelar la verificación facial y confirmar «Marcar igual».

**Esperado:** `metodo_registro = 'MANUAL'`, y `similitud_facial` y
`margen_segundo_candidato` en `NULL`. ⚠️ **No pueden venir en 0**: cero es una
medición, `NULL` es «no hubo».

### 62.3 · Marcar desde el kiosco
1. Marcar desde el kiosco identificando a una persona.

**Esperado:** `metodo_registro = 'FACIAL_1AN_KIOSCO'`, con similitud y —si hay
más de un enrolado— margen.

### 62.4 · El margen aparece cuando hay con quién comparar
1. Con **al menos dos** personas enroladas, marcar desde el kiosco.

**Esperado:** `margen_segundo_candidato` con valor. Es la similitud del
reconocido menos la del siguiente candidato.

### 62.5 · Con un solo enrolado no se inventa un margen
1. En una instancia con **una sola** persona enrolada, marcar desde el kiosco.

**Esperado:** `margen_segundo_candidato` en `NULL`. ⚠️ **Ni 0 ni 1**: no había
contra quién comparar, y decir «margen 1» afirmaría una certeza que nadie
midió.

### 62.6 · La similitud guardada es la del central
1. Marcar con rostro desde el teléfono con el central **caído** o sin red
   justo en ese paso.

**Esperado:** la marcación se registra igual, con `metodo_registro =
'FACIAL_1A1'` y `similitud_facial` en `NULL`. La similitud calculada en el
teléfono **no** se usa para rellenar la columna: son medidas distintas y
mezclarlas la volvería inservible.

### 62.7 · El desktop sigue marcando sin enterarse
1. Registrar una marcación desde el **desktop**.

**Esperado:** se guarda normalmente, con las tres columnas en `NULL`. Los
campos son opcionales; el desktop usa el mismo `saveMarcacion` y no los manda.

### 62.8 · La replicación no se cortó
1. Después de aplicar `V216.5`, marcar en una filial y en el central.
2. Revisar que las filas aparezcan del otro lado.

**Esperado:** siguen replicando en las dos direcciones. ⚠️ Si una filial dejó
de recibir, revisá que tenga la migración: es el modo de falla más probable de
este cambio.

### 62.9 · La segunda opinión rechaza a otra persona
1. Con dos personas enroladas, que **la otra** se ponga frente a la cámara con
   tu sesión abierta en el teléfono.

**Esperado:** dice **«El rostro reconocido no es el tuyo.»** y no marca. ⚠️ **No
tiene que decir de quién era el rostro**: nombrarlo revelaría quién más está
enrolado.

---

## Bloque 63 — El ícono de la app es el de Bodega Franco *(nuevo, sin probar)*

**Por qué está acá:** `public/favicon.ico` seguía siendo el que deja el
schematic de Angular, así que la pestaña mostraba el logo del framework en una
app que en todo lo demás es Bodega Franco. Los íconos de `public/icons/` ya
eran los correctos — el problema era solo ese archivo.

⚠️ **El favicon se cachea con mucha insistencia.** Chrome lo guarda en una base
aparte que un `Ctrl+Shift+R` no siempre limpia, y encima acá hay un service
worker en el medio. Si después de desplegar seguís viendo el logo de Angular,
**no asumas que el deploy falló**: probá primero en una ventana de incógnito,
que es el único camino que no toca ninguno de los dos cachés. Es la diferencia
entre un bug y una pestaña vieja.

Este bloque **no se prueba en `ng serve`**: se prueba contra el deploy, porque
lo que se está verificando es justamente lo que viaja al servidor.

### 63.1 · La pestaña del navegador

1. Abrir la app desplegada en una ventana de **incógnito**.
2. Mirar el ícono de la pestaña.

**Esperado:** el cuadrado rojo de Bodega Franco. **No** la «A» de Angular. A
16 px el texto no se lee —es una marca roja—, y está bien: es el mismo aspecto
que tiene el ícono de la PWA instalada.

### 63.2 · El camino directo, sin pasar por el HTML

1. En la misma ventana, abrir `https://<puerta>/favicon.ico` a mano.

**Esperado:** se descarga un `.ico` con el logo rojo. Este caso existe porque
el navegador pide esa ruta **por su cuenta, sin mirar el `index.html`**: si
acá sale la «A» de Angular, el arreglo está a medias aunque 63.1 haya pasado.

### 63.3 · La PWA instalada en Android

1. Instalar la app desde el prompt del navegador.
2. Mirar el ícono en el cajón de aplicaciones y en la pantalla de inicio.

**Esperado:** el logo de Bodega Franco. Esto ya andaba —sale del manifest— y
se prueba para confirmar que **no se rompió**.

### 63.4 · «Añadir a inicio» en un iPhone *(necesita dispositivo)*

1. En Safari, «Compartir → Añadir a pantalla de inicio».
2. Mirar el ícono que propone el diálogo, y el que queda en la pantalla.

**Esperado:** el logo de Bodega Franco, **no una captura de la pantalla en la
que estabas**. Es lo que agrega el `apple-touch-icon`, que hasta ahora no
existía. Sin un iPhone no hay forma de probarlo: Safari en Mac no usa esta
etiqueta.

### 63.5 · Sin internet, el ícono sigue

1. Con la PWA instalada y ya abierta una vez, cortar la red.
2. Abrirla de nuevo.

**Esperado:** el ícono se sigue viendo. La imagen entra en el grupo `assets`
de `ngsw.json`, así que el service worker la tiene cacheada.

## Bloque 64 — El solicitante de una transferencia *(nuevo, sin probar)*

**Por qué está acá:** la transferencia guardaba cuatro usuarios —quién la creó,
quién preparó, quién transportó y quién recibió— pero ninguno decía **quién
pidió los productos**. El que crea la transferencia se toma de la sesión, que
suele ser alguien de bodega, no el funcionario de la sucursal destino que hizo
el pedido.

El solicitante es un campo nuevo, se elige a mano y **es obligatorio**: sin él
el central no deja salir de la etapa de creación.

⚠️ **Necesita las dos mitades.** Contra un central sin el campo, el alta falla
con `Unknown field` — no es que el solicitante no se guarde: **no se crea la
transferencia**. El central tiene que tener la migración `V162.3` y la query
`cajerosConCajaAbiertaPorSucursal`.

⚠️ **La lista de candidatos no es «todos los que tienen caja».** El central se
queda con la última caja de cada maletín: `activo = true` incluye cajas que
quedaron sin cerrar en 2023 y 2024. En la sucursal 8 eso daba cuatro cajeros
donde hay uno.

### 64.1 · El buscador arranca con los cajeros del destino

1. Entrar a **Transferencias → Nueva**.
2. Elegir origen y un destino que tenga **una caja abierta**.
3. Tocar **Elegir solicitante**.

**Esperado:** el diálogo abre **ya con la lista cargada**, sin escribir nada, y
trae **solo** a quien tiene caja abierta en esa sucursal. El título dice
«Elegir solicitante» y el campo, «Buscar entre los que están en caja».

### 64.2 · El campo no se autocompleta

1. Repetir 64.1 hasta abrir el diálogo, y cerrarlo con **Cancelar**.

**Esperado:** el solicitante sigue diciendo **«Sin elegir»**. Que la lista
venga filtrada no elige a nadie: la lista es una ayuda, la elección es manual.

### 64.3 · Sin cajas abiertas se busca entre todos

1. Elegir como destino una sucursal **sin ninguna caja abierta**.
2. Tocar **Elegir solicitante**.

**Esperado:** debajo del botón aparece «No hay cajas abiertas en ⟨sucursal⟩: se
busca entre todos los usuarios», y el diálogo abre en modo búsqueda por texto.
Se puede elegir cualquier usuario. **La transferencia no queda trabada.**

### 64.4 · Sin solicitante no se puede crear

1. Elegir origen y destino, y **no** elegir solicitante.

**Esperado:** el botón **«Crear y cargar productos» está deshabilitado**. No
hay forma de crear la transferencia sin solicitante.

### 64.5 · Cambiar el destino descarta el solicitante

1. Elegir destino A, elegir un solicitante.
2. Cambiar el destino a B.

**Esperado:** el solicitante vuelve a **«Sin elegir»** y el botón de crear se
apaga. Los candidatos salen de las cajas de la sucursal destino: dejar al de A
atribuiría el pedido a alguien de otra sucursal.

### 64.6 · El solicitante queda guardado

1. Completar el alta con un solicitante y crear la transferencia.
2. Ir al **detalle** de esa transferencia.

**Esperado:** en «Quién intervino», la fila **«Solicitante»** muestra el
elegido, y **«Creó»** muestra al usuario de la sesión. Son dos personas
distintas y el detalle lo dice.

### 64.7 · «Pidió» ya no existe

1. Abrir el detalle de **cualquier** transferencia, vieja o nueva.

**Esperado:** la sección «Quién intervino» dice **«Creó»**, no «Pidió». Esa
etiqueta colgaba de quien crea la transferencia, no de quien la pide.

### 64.8 · Las transferencias anteriores no se rompen

1. Abrir el detalle de una transferencia **creada antes de este cambio**.

**Esperado:** «Solicitante» dice **«—»** y el resto de la pantalla funciona
igual. Avanzar de etapa **sigue andando**: la obligatoriedad solo aplica al
salir de la etapa de creación, y esas ya la pasaron.

### 64.9 · Finalizar el borrador exige el solicitante

1. Contra un central actualizado, crear una transferencia **desde el
   escritorio** sin solicitante, dejarla en etapa de creación.
2. Abrirla en la PWA en `/transferencias/:id/borrador`, cargarle un producto y
   tocar **Finalizar**.

**Esperado:** el central la **rechaza** con «no puede avanzar sin
solicitante». Este caso existe porque la PWA finaliza con
`finalizarTransferencia`, que movía la etapa **sin pasar por las validaciones**
del otro camino.

## Bloque 65 — La descripción completa del producto en las listas *(nuevo)* — **6/6** (Claude en Chrome, central local, usuario MAURO, 2026-09-21)

> Probado en un viewport real de 390 px (la app dentro de un iframe de
> 390×844: la ventana del navegador no se dejaba achicar). 65.4 se probó
> desde devolución nueva; 65.5 sobre la zona «estante destilados» de la toma
> 2522, concluida (solo lectura). La palabra sin espacios de 65.6 se simuló
> cambiando el texto de una fila en pantalla: no hay ningún producto así en
> la base. Falta un teléfono real, y iOS.

**Por qué está acá:** en la lista de productos la descripción se cortaba en
una línea con «…». Dos productos que comparten el principio del nombre
(«COCA COLA 500ML…» y «COCA COLA 500ML ZERO…») eran la misma fila a la vista.
Ahora el nombre baja a las líneas que necesite. Cambia en la card del
buscador —pestaña **Buscar** y todo lo que la reusa: agregar producto a una
transferencia, a una devolución, al conteo— y en la lista del conteo de
inventario, que tiene su propia card.

### 65.1 · Un nombre largo se lee entero en Buscar
1. Ir a la pestaña **Buscar**.
2. Buscar un producto de nombre largo (probar `coca`, `leche`, o cualquiera
   con presentación y sabor en el nombre).

**Esperado:** el nombre completo, en dos o más líneas si no entra en una.
**Ningún** «…» al final del nombre. El código y el stock de abajo siguen en
una línea.

### 65.2 · La fila no se deforma
1. En la misma lista, mirar una fila de nombre largo al lado de una de
   nombre corto.

**Esperado:** la foto (o el ícono) conserva su tamaño cuadrado y queda
centrada a la altura de la fila; el chevron y el botón **⋮** quedan a la
derecha, sin encimarse con el texto. La fila de nombre corto se ve igual que
antes.

### 65.3 · Expandir y cerrar una fila de nombre largo
1. Tocar una fila de nombre largo para desplegar sus presentaciones.
2. Volver a tocarla.

**Esperado:** se despliega y se cierra como antes; el nombre sigue entero en
los dos estados.

### 65.4 · El diálogo de búsqueda de las otras pantallas
1. Abrir una devolución nueva (o una zona de una toma de inventario) y tocar
   **Agregar producto**.
2. Buscar un producto de nombre largo.

**Esperado:** igual que 65.1 — nombre entero, sin «…», y el diálogo sigue
haciendo scroll si los resultados no entran.

### 65.5 · La lista del conteo de inventario
1. Abrir una toma de inventario con productos cargados en una zona.
2. Mirar un renglón de nombre largo, y uno vencido (con el ícono rojo).

**Esperado:** el nombre completo en varias líneas; el ícono de vencido sigue
visible al lado del nombre, no empujado fuera de la card.

### 65.6 · Teléfono angosto y tema oscuro
1. Repetir 65.1 en un teléfono chico (o Chrome en 360 px de ancho) y en
   tema oscuro.

**Esperado:** sin scroll horizontal en ninguna fila; un nombre con una
palabra muy larga sin espacios también corta dentro de la card en vez de
salirse.

---

## Bloque 66 — El conteo ofrece solo la presentación de 1 *(nuevo, sin probar)*

**Por qué está acá:** al agregar un producto al conteo, el buscador mostraba
todas las presentaciones. Tocar «x6» en vez de «x1» cargaba el conteo en la
caja: 100 unidades contadas se volvían 600 al finalizar la toma. Ahora, **solo
en esa pantalla**, se ofrecen las presentaciones activas de cantidad 1; si el
producto no tiene ninguna, todas.

Preparación: una toma **abierta** con al menos una zona, y tres productos a
mano: **A**, con presentación x1 y alguna de más unidades (x6, x12); **B**, con
solo presentaciones de más de 1 (o con la x1 inactiva); y el código de barras
de la caja de **A**.

### 66.1 · Por descripción, solo la x1
1. Abrir la zona → **Agregar producto**.
2. Buscar **A** por descripción y tocar la fila para desplegarla.

**Esperado:** una sola presentación, «Cantidad: 1 (…)», y debajo el aviso
«Solo la presentación de 1 unidad: contá en unidades.». La x6 **no aparece**.

### 66.2 · Escaneando la caja, igual solo la x1
1. **Agregar producto** → escanear (o tipear) el código de la **caja** de **A**.
2. Desplegar la fila.

**Esperado:** igual que 66.1 — solo la x1, con el aviso. El código que se ve en
la fila es el de la unidad, no el escaneado.

### 66.3 · Elegir la x1 agrega el renglón en unidades
1. Desde 66.1, tocar la x1.

**Esperado:** el diálogo se cierra y aparece el renglón de **A** en la lista,
con «Cantidad: 1» como presentación y el stock del sistema en unidades.

### 66.4 · Sin presentación de 1, se ofrecen las activas
1. **Agregar producto** → buscar **B** (por ejemplo 8353 CREMER CURITA, solo
   x10) y desplegarlo.

**Esperado:** se ven sus presentaciones **activas** y **sin** el aviso de
«contá en unidades». Se puede elegir cualquiera.

### 66.5 · Las otras pantallas no cambian
1. Pestaña **Buscar** → buscar **A** y desplegarlo.
2. Una transferencia en borrador (o una devolución nueva) → **Agregar
   producto** → buscar **A**.

**Esperado:** en las dos se ven **todas** las presentaciones de **A** y no hay
aviso.

### 66.6 · El renglón agregado vuelve desplegado
1. Desde 66.1, tocar la x1.

**Esperado:** la lista se recarga con el renglón de **A** **ya abierto**, a la
vista, y el cursor en «Contado». En Android sube el teclado numérico; en un
iPhone el campo queda enfocado pero hay que tocarlo para que suba.

### 66.7 · El foco no vuelve
1. Con el renglón de 66.6 abierto, escribir un número y tocar **Guardar
   conteo**.

**Esperado:** la lista se recarga con el renglón **contraído** y el teclado
**no** vuelve a subir solo. Escribir en el campo no mueve la pantalla en cada
tecla.

### 66.8 · Un producto con lote se abre sin foco
1. **Agregar producto** → elegir un producto con control de lote.

**Esperado:** el renglón vuelve abierto y a la vista, con «Contado» bloqueado y
el aviso de elegir o crear el lote. No sube el teclado.

### 66.9 · Sin presentaciones, alerta y nada más
1. **Agregar producto** → buscar un producto activo **sin presentaciones**
   (en la base local: 5192 SELECTA YERBA MATE ELAB. ESPECIAL 250 G) y
   desplegarlo.

**Esperado:** en rojo, «Este producto no tiene presentaciones.», y **nada**
para tocar. No se agrega ningún renglón.

### 66.10 · Ninguna presentación activa, alerta y nada más
1. **Agregar producto** → buscar un producto con todas sus presentaciones
   inactivas (921 CARBON BRITEZ KUE GRANDE, cuya única x1 está inactiva) y
   desplegarlo.

**Esperado:** en rojo, «Este producto no tiene ninguna presentación activa.», y
nada para tocar.

### 66.11 · Buscar no cambia
1. Pestaña **Buscar** → buscar 5192 y 921 y desplegarlos.

**Esperado:** sin alertas rojas: 5192 dice «no tiene presentaciones cargadas» y
921 muestra su x1 inactiva, como antes.

### 66.12 · Sin red no acusa al catálogo
1. **Agregar producto** → buscar por descripción (`coca cola 250`).
2. Cortar la red (modo avión, o *Offline* en las herramientas del navegador) y
   desplegar el producto.
3. Volver a conectar y tocar **Reintentar**.

**Esperado:** en el paso 2, «No se pudieron cargar las presentaciones» con
**Reintentar** — **nunca** la alerta roja de «no tiene». En el paso 3 aparece
la x1.

*Sin dato real en la base local para «x1 inactiva + x6 activa» (se ofrece la
x6 sin el aviso de unidades): lo cubre un test automático.*

### 66.13 · Un botón por vez
1. Abrir una zona con la toma abierta y **nada escrito**.
2. Desplegar un renglón, escribir un número.
3. Borrar el número.
4. Volver a escribirlo y tocar **Guardar conteo**.

**Esperado:** en 1, abajo solo *Agregar producto* (aunque haya un renglón
abierto). En 2, solo «Guardar conteo (1)» — *Agregar producto* desaparece; un
«Guardar» deshabilitado solo se ve mientras dice «Guardando…». En 3 vuelve *Agregar producto*. En 4,
el renglón se contrae y vuelve *Agregar producto*.

### 66.14 · Un producto con lote espera su lote
1. **Agregar producto** → elegir un producto con control de lote.

**Esperado:** el renglón abierto con el conteo bloqueado y **sin** botón
abajo: el paso siguiente es el menú ⋮ para elegir o crear el lote.

### 66.15 · Si el guardado falla, no se pierde
1. Escribir un número en un renglón.
2. Cortar la red y tocar **Guardar conteo**.

**Esperado:** aviso de que no se guardó; el renglón queda **abierto** con el
número escrito y abajo sigue «Guardar conteo (1)». Al volver la red y tocarlo,
se guarda y se contrae.

### 66.16 · Finalizar suma en unidades
1. En la toma de prueba, contar **10** en el renglón de **A** agregado en 66.3,
   guardar y finalizar la toma.

**Esperado:** el ajuste de stock de **A** parte de **10 unidades**, no de 60 ni
de 120.

---

## Bloque 67 — Un producto abierto a la vez en el buscador *(nuevo, sin probar)*

**Por qué está acá:** en la lista del buscador se podía desplegar un producto
con otro ya desplegado, y el primero quedaba abierto. Ahora abrir uno cierra
el anterior. Vale en Buscar, transferencias, devoluciones y el conteo.

### 67.1 · Abrir otro cierra el anterior
1. Pestaña **Buscar** → buscar `coca cola`.
2. Desplegar el primer resultado y después el segundo.

**Esperado:** queda abierto **solo** el segundo; el primero se cerró solo.

### 67.2 · Tocar el abierto lo cierra
1. Con un producto desplegado, tocar su cabecera.

**Esperado:** se cierra y no queda ninguno abierto.

### 67.3 · Una búsqueda nueva empieza cerrada
1. Desplegar un producto, cambiar el texto y buscar de nuevo (con el mismo
   producto entre los resultados).

**Esperado:** la lista nueva aparece **toda cerrada**; ningún producto queda
en «Cargando presentaciones…».

### 67.4 · En el conteo, igual
1. En una zona de la toma → **Agregar producto** → repetir 67.1.

**Esperado:** igual que 67.1, y la lista sigue ofreciendo solo la presentación
de 1.

---

## Bloque 68 — Una toma cerrada es de solo lectura *(nuevo, sin probar)*

**Por qué está acá:** en el conteo de una toma finalizada o cancelada se podía
escribir y guardar, y el central lo aceptaba: en una finalizada, el registro
quedaba distinto del ajuste de stock ya aplicado.

### 68.1 · Una toma finalizada no se edita
1. Abrir el conteo de una zona de una toma **finalizada** (por ejemplo desde
   una URL guardada, o con «Atrás» después de finalizar).
2. Desplegar un renglón.

**Esperado:** «Contado», las fechas y el estado deshabilitados; sin «usar»,
sin «Buscar lote»/«Crear lote»; **sin** barra abajo. Se puede desplegar y
mirar.

### 68.2 · Una toma cancelada, igual
1. Repetir 68.1 con una toma **cancelada**.

**Esperado:** igual que 68.1.

### 68.3 · Finalizada desde otro teléfono mientras se cuenta
1. En el teléfono A, abrir el conteo de una zona de una toma abierta y
   escribir un número (sin guardar).
2. En el teléfono B (o el desktop), finalizar esa toma.
3. En A, tocar **Guardar conteo**.

**Esperado:** en A **no** se guarda; aviso «La toma ya no está abierta: lo que
no se había guardado se descartó.»; el renglón muestra lo que dice el central
y la pantalla queda de solo lectura.

### 68.4 · Finalizada mientras se elige un producto
1. En A, tocar **Agregar producto** y dejar el buscador abierto.
2. En B, finalizar la toma.
3. En A, elegir una presentación.

**Esperado:** no se agrega ningún renglón, aviso «La toma ya no está
abierta.» y A queda de solo lectura. Lo mismo al elegir o crear un lote, o al
quitar un renglón, con el diálogo abierto mientras B finaliza.

---

## Bloque 69 — Nombres de zona y botones de la card *(nuevo, sin probar)*

**Por qué está acá:** en el detalle de la toma, zonas y sectores salían en
minúscula («zona gaseosas», «deposito») y «Concluir» caía en una fila aparte,
debajo de «Contar».

### 69.1 · Zona y sector con mayúscula inicial
1. Abrir el detalle de una toma con zonas.

**Esperado:** cada card dice, por ejemplo, «Zona Gaseosas» y debajo
«Deposito»: mayúscula inicial en cada palabra. Una zona sin nombre sigue
diciendo «Sin zona». Un código con letras y números se ve en minúscula
(«GONDOLA 2B» → «Gondola 2b»), igual que en Lugares.

### 69.2 · El mismo criterio en todo el recorrido
1. Tocar **Contar** en una zona.
2. Volver, y tocar **Finalizar** con una zona sin concluir.
3. Tocar **Agregar zona**.

**Esperado:** el título del conteo, el aviso de «falta concluir…» y la lista
del diálogo muestran los nombres con el mismo criterio que la card.

### 69.3 · Los botones juntos, a la derecha
1. En el detalle de una toma abierta, mirar una card de zona en un teléfono
   (o a 360 px).

**Esperado:** «Contar» y «Concluir» (o «Reabrir») **juntos en la misma
fila**, debajo del conteo y **pegados al borde derecho de la card**, sin el
espacio de la columna de la diferencia; la diferencia sigue arriba a la
derecha, donde estaba. Con la toma cerrada no hay botones. Las demás cards de
la app (caja, devoluciones, transferencias…) se ven igual que antes.

---

## Bloque 70 — Lotes en el conteo: presentación, fechas y stock *(nuevo)* — **5/6** (Claude en Chrome, central local, 2026-09-22)

> Probados 70.1 a 70.5 en la toma 7467 (DEPOSITO AQUARIO SDG) con 801 COCA
> COLA 250ML, a la que se le activó el control de lote en la base local. El
> renglón en x6, las presentaciones inactivas y el sistema de 12 unidades se
> armaron directo en la base; la cantidad y las fechas de 70.5 se cargaron por
> los métodos de la pantalla y «Guardar conteo» se tocó en la interfaz. La
> conversión del «Sistema» se vio en un renglón x6 («Sistema: 2» con 12
> unidades). **Falta 70.6** (sin stock en la base local), teléfono real e iOS.

**Por qué está acá:** agregar un segundo lote a un renglón copiaba su
presentación (una caja, o una dada de baja); las fechas del lote y el renglón
se guardaban en paralelo y podían quedar distintas; y el stock del sistema de
un renglón en caja se cargaba en unidades.

Preparación: una toma abierta y un producto **con control de lote** que tenga
x1 y una caja (x6 o x12), con un renglón ya contado en la caja con un lote.

### 70.1 · El lote nuevo va en la x1
1. En el renglón de la caja, menú ⋮ → **Agregar otro lote** → elegir un lote.

**Esperado:** aparece un renglón nuevo **en la x1** (Cantidad: 1), no en la
caja, con el saldo del lote como sistema.

### 70.2 · Sin x1 activa, la caja con el sistema en cajas
1. Repetir 70.1 con un producto con lote **sin** x1 activa.

**Esperado:** el renglón nuevo en la caja del renglón original, y el
«Sistema» **mostrado** en cajas (12 unidades en una x6 → 2), no en unidades.

### 70.3 · Sin presentación activa
1. Repetir 70.1 con un producto con lote que no tenga ninguna presentación
   activa.

**Esperado:** aviso «Este producto no tiene ninguna presentación activa.»; no
se abre el buscador de lotes ni se crea nada.

### 70.4 · Crear un lote que ya está en la zona
1. En un renglón con lote, menú ⋮ → **Crear nuevo lote** y escribir el número
   de un lote que **ya está** en otro renglón de la zona.

**Esperado:** aviso «Ese lote ya está en esta zona.» y ningún renglón nuevo.

### 70.5 · Las fechas rechazadas no mueven el renglón
1. En un renglón con lote, escribir una cantidad y poner una fecha de retiro
   **posterior** al vencimiento.
2. Tocar **Guardar conteo**.

**Esperado:** el central rechaza la fecha (aviso con su texto); el renglón
**no** se guarda: sigue abierto con la cantidad escrita y «Guardar conteo».
Corregir la fecha y guardar: se guarda todo y el vencimiento del renglón
coincide con el del lote.

### 70.6 · El stock en cajas al agregar un producto
1. **Agregar producto** → un producto que **solo** tenga caja (por ejemplo
   8353 CREMER CURITA BEIGE 10UND, x10).

**Esperado:** el «Sistema» del renglón se ve en cajas (el stock dividido por
10; si no es múltiplo, con decimales, por ejemplo 1,5). Contar las cajas que
coinciden con el sistema lo marca verificado, no revisado. En el desktop, el
mismo renglón sigue mostrando el sistema en unidades: lo guardado no cambió.

---

## Bloque 71 — Margen de los diálogos *(nuevo)* — **3/3** (Claude en Chrome, central local, 2026-09-22)

> Medido en el navegador, no a ojo: el padding calculado de la superficie y la
> distancia del título y los botones al borde. El escáner se verificó sobre la
> misma estructura de clases que arma Material, sin abrir la cámara. Falta
> teléfono real e iOS (`:has()` necesita Safari 15.4+).

**Por qué está acá:** los diálogos que arman su propia caja —crear y buscar
lote, zona, lugar, seleccionar lote, kiosco, QR, verificación facial— tenían
el contenido pegado al borde en los cuatro lados.

### 71.1 · Crear lote con margen
1. En una zona, menú ⋮ de un renglón con lote → **Crear nuevo lote**.

**Esperado:** el título, los campos y los botones separados del borde del
diálogo (12 px) en los cuatro lados.

### 71.2 · Los que ya tenían margen, igual
1. **Agregar producto** (o cualquier diálogo con título y contenido de
   Material: confirmar, devoluciones, transferencias).

**Esperado:** se ve igual que antes, sin margen doble.

### 71.3 · El escáner sigue a pantalla completa
1. Tocar el botón de escanear.

**Esperado:** el video ocupa todo el ancho, sin franjas a los costados.

---

## Bloque 72 — Las horas de la tarjeta «Hoy» en Marcación *(nuevo)* — **1/2** (Franco, iPhone con Safari, build de producción de la rama por túnel contra alpha, 2026-09-25)

**Por qué está acá:** probado en iPhone contra alpha (2026-09-25), «Salió a
almorzar» y «Salida» mostraban «—»; «Entrada» y «Volvió» sí tenían hora. Las
dos rotas son las SALIDA: una salida marcada desde la PWA guarda su hora en
`fechaEntrada` —la PWA no manda fecha y el central completa ese campo para
cualquier tipo— y la tarjeta la buscaba en `fechaSalida`.

### 72.1 · Las cuatro horas de una jornada completa — ✅ PASÓ
1. **Marcar entrada**, **Salir a almorzar**, **Volver del almuerzo** y
   **Marcar salida**, esperando un minuto entre cada una.
2. Mirar la tarjeta **Hoy** después de cada marcación.

**Esperado:** cada fila muestra fecha y hora (`dd/MM/yyyy HH:mm`) en cuanto
se marca, y ninguna dice «—»: **Entrada**, **Salió a almorzar**, **Volvió**,
**Salida**. Las horas coinciden con el momento de cada marcación y van en
orden creciente.

### 72.2 · Una jornada sin almuerzo
1. Con otro usuario, o al día siguiente: **Marcar entrada** y **Marcar
   salida**, sin almuerzo.

**Esperado:** aparecen **Entrada** y **Salida** con hora. Las filas del
almuerzo **no aparecen** (no se muestran con «—»).

---

## Bloque 73 — Fotos de las presentaciones en el kiosco de precios *(nuevo)*

**Por qué está acá:** el kiosco mostraba solo cantidad y precio de cada
presentación. Ahora muestra la foto de cada una en una tira al costado, la
elegida en grande sobre una «vitrina» blanca, y debajo su precio. Las fotos
llegan **después** del precio, con una consulta aparte
(`presentacionesPorProductoId`), así que el central no cambia.

Datos de prueba en el central local (2026-10-01): **PILSEN CLASICA LATA 269
ML** — unidad `7840050006385`, pack de 12 `7840050005005`, las dos con foto —
y **PILSEN EXTRA LATA 269ML** — pack de 6 `7840050007900`, **sin foto**.

### 73.1 · Arranca en la presentación escaneada
1. Abrir `/kiosco` en el teléfono, en vertical.
2. Escanear el código **del pack** (`7840050005005`).

**Esperado:** nombre arriba; a la izquierda, la tira con dos miniaturas
(«×1» y «×12»); a la derecha, la foto grande del **pack**. La miniatura ×12
tiene borde rojo y la otra está atenuada. Debajo: «Cantidad: 12 (PACK)» y
«₲ 42.000» en rojo grande, en una sola línea.

### 73.2 · Tocar otra presentación
1. Con la ficha de 73.1 en pantalla, tocar la miniatura **×1**.

**Esperado:** la foto grande pasa a la lata suelta con un fundido corto; el
precio cambia a «₲ 3.500» y la etiqueta a «Cantidad: 1 (UNIDAD)». El borde
rojo pasa a ×1.

### 73.3 · El lector sigue escribiendo después del toque
1. Después de 73.2, **sin tocar el campo**, pasar otro producto por el lector
   HID.

**Esperado:** busca el producto nuevo. El toque en la miniatura no le sacó
el foco al campo.

### 73.4 · Tocar reinicia los 20 segundos
1. Escanear un producto con varias presentaciones.
2. A los ~15 s, tocar otra miniatura.

**Esperado:** la ficha sigue en pantalla unos 20 s **contados desde el
toque**, no desde el escaneo.

### 73.5 · Una presentación sin foto
1. Escanear `7840050007900` (pack de PILSEN EXTRA).

**Esperado:** la vitrina del pack muestra el ícono de producto en gris sobre
blanco, **no** el dibujo genérico de «sin imagen» del central. La miniatura
de la unidad sí tiene foto.

### 73.5 bis · La foto grande se ve nítida
1. En una tablet, escanear un producto con foto de buena resolución.
2. Mirar de cerca la foto grande y compararla con su miniatura de la tira.

**Esperado:** la foto grande se ve **nítida**, sin el pixelado de una imagen
estirada: es la mediana de hasta 800 px, no la miniatura de 250 px. La tira
sigue usando las miniaturas.

### 73.6 · Un producto con una sola presentación
1. Escanear un producto que tenga una sola presentación con precio.

**Esperado:** no aparece la tira; la foto ocupa el ancho, con el precio
debajo.

### 73.7 · Tablet o teléfono acostado
1. Repetir 73.1 con la tablet en horizontal (o el teléfono acostado, si mide
   720 px o más de ancho).

**Esperado:** disposición de ficha de tienda: tira | foto | nombre y precio
a la derecha, alineados a la izquierda. La foto ocupa casi todo el alto
libre de la pantalla, sin aire de sobra arriba y abajo. El precio entra en
una línea.

### 73.8 · Red lenta
1. En Chrome, DevTools → Network → «Slow 3G». Escanear un producto.

**Esperado:** el precio aparece primero, con el ícono en la vitrina; la foto
aparece sola cuando llega. **No sale ningún aviso de error** si la foto
tarda o falla.

### 73.9 · El precio no se mezcla con fotos de otro producto
1. Con «Slow 3G», escanear un producto y, **antes** de que llegue su foto,
   escanear otro.

**Esperado:** la ficha muestra la foto del **segundo** producto o el ícono;
nunca la foto del primero con el precio del segundo.

### 73.10 · Tablet en vertical
1. Repetir 73.1 en una tablet en vertical (800 px de ancho o más).

**Esperado:** la ficha ocupa el ancho de la pantalla, sin franjas vacías a
los costados: la foto es grande, la tira y las miniaturas crecen, y el
nombre y el precio son notoriamente más grandes que en el teléfono. Todo
entra sin scroll: nombre, foto, etiqueta y precio.

---

## Bloque 74 — Precios en otra moneda en el kiosco *(reemplazado por el 125)*

Probaba el selector de banderas, que ya no existe: el kiosco muestra guaraníes, reales y dólares a la vez. Los casos
que seguían valiendo —central sin la consulta, moneda sin cotización, precio largo en una línea— están en el bloque 125.

---

## Bloque 75 — El chofer en la verificación para transporte *(nuevo, sin probar)*

**Por qué está acá:** al tocar **Verificar para transporte** la PWA ya no
toma al usuario logueado como responsable. Pide antes **chofer, vehículo y
acompañantes**: el chofer elegido queda como responsable de la verificación
(«Transportó») y como chofer de una **hoja de ruta nueva**, la misma que el
desktop muestra en **Entregadores**. El desktop sigue asignando choferes como
siempre; esto es solo de la PWA.

⚠️ **Necesita el central de la rama `feature/chofer-verificacion-transporte`**
(mutation `verificarParaTransporteMobile`). Contra un central sin ella, el
diálogo muestra el error y la transferencia **no avanza** (caso 75.9).

⚠️ **El chofer es el responsable, pero la etapa la trabaja cualquiera.**
Verificar los ítems y «Concluir y despachar» lo puede hacer quien lo eligió,
sin entrar con el usuario del chofer: si no, el destino no podría recibir.

Preparación: una transferencia en **Preparación concluida**, un usuario con
persona asociada para usar de chofer, un vehículo cargado en el desktop y una
segunda persona para acompañante.

### 75.1 · El botón abre el diálogo del chofer
1. Abrir la transferencia preparada y tocar **Verificar para transporte**.

**Esperado:** se abre «Verificar para transporte» con tres campos —Chofer,
Vehículo y Acompañantes— todos sin elegir. **No** aparece la confirmación de
siempre ni avanza la etapa. **Confirmar y verificar** está apagado.

### 75.2 · Sin vehículo no se confirma
1. Tocar **Elegir chofer**, buscar al usuario y elegirlo.

**Esperado:** el nombre del chofer aparece en el campo y el botón cambia a
«Cambiar chofer». **Confirmar y verificar** sigue apagado hasta elegir el
vehículo.

### 75.3 · Elegir el vehículo
1. Tocar **Elegir vehículo** y buscar por chapa.

**Esperado:** la lista muestra «chapa · marca modelo» y deja cargar más si
hay muchos. Al elegir, aparece en el campo y **Confirmar y verificar** se
enciende.

### 75.4 · Acompañantes: agregar y quitar
1. Tocar **Agregar acompañante**, buscar a una persona por nombre o documento
   y elegirla.
2. Agregar otra y quitarla con la ✕.

**Esperado:** cada persona aparece en la lista con su ✕; al quitarla
desaparece. Sin ninguna dice «Sin acompañantes».

### 75.5 · El chofer no va dos veces
1. Agregar como acompañante a la **persona del chofer**.
2. Agregar dos veces a la misma persona.
3. Agregar a una persona como acompañante y después **elegirla como chofer**.

**Esperado:** en 1 y 2 la lista no cambia. En 3 la persona sale de los
acompañantes al quedar como chofer.

### 75.6 · Cancelar no cambia nada
1. Con todo cargado, tocar **Cancelar**.

**Esperado:** el diálogo se cierra y la transferencia sigue en **Preparación
concluida**, sin responsable de transporte nuevo.

### 75.7 · Confirmar: el chofer queda como responsable
1. Volver a abrir el diálogo, cargar chofer, vehículo y un acompañante.
2. Tocar **Confirmar y verificar**.
3. Leer el aviso y aceptarlo.

**Esperado:** el aviso dice «‹chofer› queda como chofer y responsable de la
verificación para transporte» seguido del texto de siempre de la etapa. Al
aceptar sale «Chofer asignado, verificando para transporte», la etapa pasa a
**Verificando para transporte**, **Responsable** y **Transportó** muestran
al **chofer** —no al usuario logueado— y aparece la sección **Viaje** con
chofer, vehículo, acompañantes y hora de salida.

### 75.8 · Despacha cualquiera, no solo el chofer
1. Con el usuario que eligió al chofer —**sin** entrar como el chofer—,
   verificar todos los ítems.
2. Tocar **Concluir y despachar** y aceptar.
3. Con un usuario de la sucursal de destino, abrir la transferencia.

**Esperado:** en 1 las acciones por ítem están disponibles y **no** aparece
el aviso «Esta etapa la está trabajando…». En 2 la transferencia pasa a **En
tránsito** y **Responsable** / **Transportó** siguen mostrando al chofer, no
a quien despachó. En 3 el destino puede **Iniciar recepción**.

### 75.9 · Un error deja el diálogo abierto
1. Abrir la misma transferencia en dos teléfonos en **Preparación concluida**.
2. Confirmar el chofer en el primero.
3. En el segundo, sin recargar, confirmar otro chofer.

**Esperado:** el segundo muestra el error del central («… solo se verifica
para transporte después de concluir la preparación») y el diálogo **queda
abierto** con lo cargado. La transferencia conserva el chofer del primero.

### 75.10 · El desktop ve la hoja de ruta
1. En el desktop, abrir **Transferencias → Entregadores** y buscar por la
   chapa del vehículo.

**Esperado:** una hoja de ruta **nueva** con el chofer, el vehículo y los
acompañantes elegidos en la PWA; al expandirla aparece la transferencia. Si
el desktop le había asignado otra hoja antes, esa sigue existiendo con sus
otras transferencias.

---

## Bloque 76 — Abrir caja: elegir la sucursal *(nuevo, sin probar)*

**Por qué está acá:** «Abrir caja» tomaba la sucursal de la sesión, y contra
el central esa es siempre la 0 (`SERVIDOR`). Ofrecía siete maletines viejos
que no son de ninguna sucursal real (`soporte`, `COSTANERA`, `deposito`,
`0020221504`…`07`) y mandaba la apertura a `localhost` en vez de a la filial.
Ahora el cajero **elige la sucursal** —como en `frc-mobile`— y los maletines
se le preguntan a **la filial**, con la IP y el **puerto servidor** de la
sucursal.

⚠️ **Necesita el central de la rama `fix/abrir-caja-maletines-de-la-filial`**
(query `maletinesDisponiblesPorSucursal`). Contra un central sin ella, al
elegir la sucursal aparece el error con «Reintentar» y no se puede abrir.

⚠️ **La filial tiene que estar levantada y alcanzable desde el central**, en
la IP y el puerto servidor que figuran en Sucursales (escritorio).

### 76.1 · No hay sucursal elegida de entrada
1. Operaciones → Caja → **Abrir caja**

**Esperado:** el selector **Sucursal** está vacío y el de **Maletín**
deshabilitado, con el texto «Elegí la sucursal para ver sus maletines».
En la lista de sucursales **no** están `SERVIDOR`, `COMPRAS` ni las que no
tienen IP.

### 76.2 · Los maletines son los de la filial
1. Elegir una sucursal con la filial levantada

**Esperado:** mientras consulta dice «Consultando los maletines de …». Después
el selector ofrece **solo los maletines de esa sucursal** que están activos y
sin uso. Ninguno de los viejos de `SERVIDOR`. Comparar contra
`select id, descripcion, abierto from financiero.maletin` **en la base de la
filial**.

### 76.3 · Cambiar de sucursal
1. Elegir una sucursal y un maletín
2. Cambiar a otra sucursal

**Esperado:** el maletín elegido se borra y la lista pasa a ser la de la
sucursal nueva. No queda seleccionado un maletín de la anterior.

### 76.4 · Filial apagada *(el que importa)*
1. Elegir una sucursal cuya filial esté apagada o sin red

**Esperado:** un mensaje que dice que no se pudo conectar con esa sucursal y
un botón **Reintentar**. **No** dice «No hay maletines disponibles»: eso
afirmaría que están todos en uso.

### 76.5 · Abrir sin sucursal
1. Sin elegir sucursal, tocar **Abrir caja**

**Esperado:** avisa «Elegí la sucursal antes de abrir la caja». No llama al
servidor.

### 76.6 · **Apertura real en la sucursal elegida**
1. Elegir sucursal y maletín, cargar el arqueo, **Abrir caja**

**Esperado:** la confirmación **nombra la sucursal**. Al confirmar, la caja
queda abierta **en esa filial** (verla en el POS de la sucursal) y en el log
del central la línea `ABRIR CAJA … URL filial a conectar` muestra la IP y el
puerto servidor de esa sucursal, no `localhost`. Al volver a **Abrir caja** y
elegir la misma sucursal, ese maletín ya no aparece.

### 76.7 · El cierre lleva la sucursal
1. Lista de cajas → tocar la caja abierta → **Cerrar caja**

**Esperado:** la dirección termina en `/cerrar?suc=<id de la sucursal>` y el
formulario muestra **Esperado** y **Diferencia**. Al confirmar, la caja se
cierra **en esa filial**. Antes la sucursal se perdía en este paso y el cierre
iba contra la caja con el mismo número de otra sucursal.

---

## Bloque 77 — El balance impreso al cerrar caja *(nuevo, sin probar)*

**Por qué está acá:** al cerrar caja desde el teléfono no salía ningún
ticket. `frc-mobile` lo pedía después de cerrar y ese paso no se había
portado. Ahora, cerrada la caja, la PWA pide el balance: el central lo deriva
a **la filial**, que lo imprime en la **impresora de tickets que tiene
configurada el escritorio de ese mismo equipo** (modo «imprimir por
servidor»). El teléfono no elige impresora.

⚠️ **No imprime en las PCs que están en «Imprimir desde esta PC».** Ese modo
imprime por el USB de cada PC y el teléfono no tiene cómo llegar ahí. Si en
el equipo de la filial no hay una impresora de tickets a su alcance, el
cierre funciona y el ticket no sale (caso 77.3).

⚠️ **El aviso de «no se pudo imprimir» necesita la filial de la rama
`fix/imprimir-balance-avisa-si-no-imprimio`.** Contra una filial anterior, la
PWA dice «Balance enviado a imprimir» aunque la impresora no haya respondido.

### 77.1 · Cerrar imprime el balance
1. Con una caja abierta: detalle → **Cerrar caja** → cargar el arqueo → confirmar

**Esperado:** el botón pasa por «Cerrando…» e «Imprimiendo…». Sale el ticket
de balance en la impresora de tickets de la sucursal, con el aviso «Balance
enviado a imprimir». La app queda en el **detalle de la caja cerrada**, con
su balance y su diferencia.

### 77.2 · Reimprimir desde el detalle
1. En el detalle de la caja recién cerrada, tocar **Imprimir balance**

**Esperado:** sale otra vez el mismo ticket. En una caja cerrada el botón es
**Imprimir balance**; **Cerrar caja** ya no aparece.

### 77.3 · La impresora no responde *(el que importa)*
1. Apagar o desconectar la impresora de tickets de la sucursal
2. Cerrar una caja

**Esperado:** la caja **se cierra igual** y el aviso dice «La caja se cerró,
pero no se pudo imprimir el balance». Queda en el detalle, donde **Imprimir
balance** permite reintentar cuando la impresora vuelva. **Nunca** dice que
el cierre falló.

### 77.4 · Una caja abierta no ofrece imprimir
1. Abrir el detalle de una caja abierta

**Esperado:** el único botón es **Cerrar caja**.

---

## Bloque 78 — La búsqueda de usuarios ya no trae la contraseña *(nuevo, sin probar)*

**Por qué está acá:** las consultas de usuario pedían el campo `password` sin
que ninguna pantalla lo usara, y se quitó de las cinco que lo traían. La única
con pantalla detrás es la **búsqueda de usuarios**, que usan «Elegir chofer» y
«Elegir solicitante» en transferencias. Nada de lo que se ve debería cambiar:
este bloque confirma eso. Los casos de fondo de esas pantallas son los bloques
64 y 75.

No necesita un central nuevo: funciona contra cualquiera.

### 78.1 · Elegir chofer sigue encontrando usuarios
1. Abrir una transferencia preparada y tocar **Verificar para transporte**
2. Tocar **Elegir chofer** y escribir parte de un nombre en «Buscar usuario»

**Esperado:** aparecen los usuarios que coinciden, con su nombre. Al elegir
uno queda como chofer.

### 78.2 · Elegir solicitante sigue encontrando usuarios
1. **Transferencias → Nueva transferencia**
2. Elegir como destino una sucursal **sin cajas abiertas**
3. Tocar **Elegir solicitante** y escribir parte de un nombre en «Buscar usuario»

**Esperado:** aparecen los usuarios que coinciden y el elegido queda en
«Se va a crear → Solicitante».

> Con cajas abiertas en el destino el buscador dice «Buscar entre los que
> están en caja» y elige entre esos cajeros sin consultar la búsqueda de
> usuarios: ese camino no prueba este cambio.

### 78.3 · La respuesta no trae la contraseña *(el que importa)*
1. Con las herramientas del navegador abiertas en **Red**, repetir la búsqueda del caso 78.1
2. Abrir la respuesta de la petición a `/graphql` de esa búsqueda

**Esperado:** cada usuario trae `id`, `nickname`, `persona`, `creadoEn` y
`usuario`. **No hay ningún campo `password`**, ni en la consulta enviada ni en
la respuesta.

### 78.4 · Entrar y recargar siguen igual
1. Cerrar sesión, volver a entrar y recargar la página

**Esperado:** el saludo con el nombre y los accesos según rol, igual que
antes; recargar mantiene la sesión. Es solo regresión: la consulta del login
no se tocó.

---

## Bloque 79 — Transferencias: aviso de stock al cargar un ítem *(nuevo, sin probar)*

**Por qué está acá:** al agregar un producto a una transferencia la app consulta
su stock en la sucursal de **origen**. Con stock positivo no avisa; con stock 0
pide confirmar; con stock negativo bloquea, salvo que la configuración de
transferencias permita el negativo (entonces pide confirmar). Si no se pudo
consultar, el ítem **no se carga**. Lo que se confirma lo registra el central
en el control de stock negativo del escritorio (Inventario). Solo vale para
ítems **nuevos**: editar uno ya cargado no vuelve a preguntar.

Necesita un central con el control de stock negativo (consultas
`stockPorProducto` y `configuracionTransferencia`).

### 79.1 · Stock positivo: se carga sin diálogo
1. Abrir el borrador de una transferencia y tocar **Agregar producto**
2. Elegir un producto con stock positivo en el origen y completar la cantidad

**Esperado:** el ítem se carga sin ningún diálogo de aviso.

### 79.2 · Stock 0 y «Continuar»
1. Agregar un producto con stock 0 en el origen
2. En el diálogo «Atención», tocar **Continuar**

**Esperado:** el diálogo dice que el producto tiene stock 0 en la sucursal de
origen. Al continuar el ítem se carga y aparece en **Control de stock negativo**
del escritorio.

### 79.3 · Stock 0 y cancelar
1. Agregar un producto con stock 0 en el origen
2. En el diálogo, tocar **Cancelar**

**Esperado:** el ítem **no** se carga.

### 79.4 · Stock negativo con la configuración sin permitir
1. Con «permitir stock negativo» apagado en la configuración de transferencias,
   agregar un producto con stock negativo en el origen

**Esperado:** aviso «no puede ser transferido»; el ítem no se carga.

### 79.5 · Sin poder consultar el stock *(el que importa)*
1. Con el central caído o sin red, agregar un producto

**Esperado:** **un solo** aviso, «No se pudo verificar el stock del producto: no
se agregó.». El ítem no se carga y no aparece el diálogo de «stock 0».

### 79.6 · El aviso del diálogo no promete «se manda igual»
1. Agregar un producto **nuevo** cuyo stock en el origen sea 0 (o negativo) y,
   en el diálogo del ítem, escribir una cantidad mayor que cero

**Esperado:** el aviso dice «En origen hay 0 unidades. Al agregar se te va a
pedir confirmación.» (o, con negativo, que al agregar se verifica el stock y
puede pedir confirmación o no permitirlo). **No** dice «se manda igual». Al
editar un ítem ya cargado, el aviso sigue siendo el de siempre.

---

## Bloque 80 — El botón flotante solo en pantallas de navegación *(nuevo, sin probar)*

**Por qué está acá:** el flotante **siempre navega** —un QR del sistema abre su
registro, un código de barras lleva a Buscar—, y eso estorbaba en cuatro clases
de pantalla. Se apagó en 19, con el mismo `conEscaner` del bloque 53:

- **Formularios** (11): abrir y cerrar caja, nueva devolución, nueva solicitud
  de pago, nueva solicitud de gasto, registrar cupón, nuevo producto y, dentro
  de editar producto, datos generales, familia, presentación y precios. Un
  toque se llevaba lo cargado sin preguntar.
- **Pantallas con su propio escanear** (6): códigos del producto, detalle de
  recepción, nueva recepción, caja chica, venta con tarjeta y mis finanzas.
  Quedaban dos botones con el mismo ícono: el de la pantalla actúa sobre el
  registro, el flotante sacaba de ella.
- **Kiosco de marcación** (1).
- **Mi cuenta** (1): es configuración —servidor, tema, aplicación, rostro— y no
  hay nada que escanear.

⚠️ **Lo que se pierde, a propósito:** parado en una de esas 19 ya no se lee un
QR de otro tipo. Se vuelve a una lista o a Inicio con un toque.

⚠️ **El detalle de transferencia lo conserva**, aunque tiene escáner propio:
una transferencia a nombre de otro se toma escaneando su QR, y los escaneos de
esa pantalla leen sucursal y producto, no ese código.

### 80.1 · Los formularios no lo muestran
1. Abrir **Abrir caja**, **Nueva devolución**, **Nueva solicitud de pago** y,
   en un producto, **Editar → Precios**.

**Esperado:** en ninguna hay botón flotante abajo a la derecha.

### 80.2 · Donde hay escanear propio, queda uno solo
1. Abrir **Caja chica**, **Venta con tarjeta**, **Mis finanzas**, el detalle
   de una **recepción** y **Editar producto → Códigos**.
2. En cada una, tocar el botón de escanear de la pantalla.

**Esperado:** no hay flotante. El botón propio abre la cámara y hace lo de
siempre: en caja chica lee la solicitud, en recepción verifica el producto, en
códigos agrega el código.

### 80.3 · El kiosco de marcación no lo muestra
1. Con un usuario con el rol de kiosco, tocar **Kiosco de marcación** en
   Inicio.

**Esperado:** no hay botón flotante. El botón de volver y la barra de
navegación siguen estando: la pantalla vive dentro del shell.

### 80.4 · El detalle de transferencia lo conserva
1. Abrir desde la lista una transferencia **a nombre de otra persona**. El
   aviso pide el QR o el código.
2. Tocar el flotante y escanear el QR de **esa** transferencia.

**Esperado:** el flotante está, y después de escanear se habilita el botón de
la etapa. Con el QR de otra transferencia abre la otra, no habilita esta.

### 80.5 · Las pantallas de navegación lo conservan
1. Recorrer **Inicio**, **Operaciones**, la lista de **Transferencias** y el detalle de una **devolución**.

**Esperado:** el flotante está en todas y sigue leyendo cualquier código. En
**Mi trabajo** no está.

### 80.6 · No queda una franja vacía al pie
1. En **Caja chica** con muchas solicitudes, bajar hasta el final.

**Esperado:** la última fila llega hasta abajo, sin el espacio que se
reservaba para el flotante. Necesita un teléfono: el alto depende de la
pantalla.

### 80.7 · La barra inferior sigue sacando del formulario — deuda conocida
1. En **Nueva devolución**, cargar un producto.
2. Tocar **Inicio** en la barra de navegación de abajo.

**Esperado:** navega **sin preguntar** y lo cargado se pierde. **No es una
regresión de este cambio**: apagar el flotante quitó una de las vías, no
todas. El botón de volver de esa pantalla sí pregunta. Queda anotado para
cuando se resuelva con una guarda de salida.

### 80.8 · Mi cuenta no lo muestra
1. Tocar **Cuenta** en la barra de navegación.
2. Bajar hasta **Cerrar sesión**.

**Esperado:** no hay botón flotante, aunque es una pestaña de la barra —igual
que **Buscar**—. «Cerrar sesión» queda a la vista, sin la franja vacía que se
reservaba para el flotante. En **Inicio** el flotante sigue estando.

---

## Bloque 81 — Transferencias: la pestaña «Mías» *(nuevo, sin probar)*

**Por qué está acá:** `frc-mobile` listaba solo las transferencias del usuario;
la PWA mostraba únicamente vistas por sucursal. «Mías» trae de vuelta esa
lista: las transferencias donde el usuario es **responsable de alguna etapa**
—la creó, la preparó, la transportó o la recibió—. Haberla **solicitado** no
alcanza. Es la pestaña por la que se entra.

No necesita promover el central: la consulta (`transferenciasPorUsuario`) es la
que usaba `frc-mobile`.

### 81.1 · Se entra por «Mías»
1. Con un usuario que haya creado o tomado alguna transferencia, ir a
   Inicio → **Transferencias**

**Esperado:** cuatro pestañas, **Mías · Salen · Llegan · Todas**, con «Mías»
elegida. Aparecen solo transferencias en las que ese usuario figura como
responsable de alguna etapa (se ve en el detalle, en «Responsables»).

### 81.2 · Una que tomó otro no está
1. Buscar en **Todas** una transferencia en la que el usuario no participa
2. Volver a **Mías**

**Esperado:** esa transferencia no figura en «Mías».

### 81.3 · Tomar una la trae a «Mías»
1. Abrir una transferencia sin responsable de preparación (o escanear el QR de
   una) y tomar la etapa
2. Volver a la lista

**Esperado:** ahora figura en «Mías».

### 81.4 · Sin ninguna, dice dónde están las demás
1. Entrar con un usuario que nunca participó en una transferencia

**Esperado:** «No participás en ninguna», y el texto manda a Salen, Llegan y
Todas. **No** dice «Sin transferencias».

### 81.5 · Más de veinte
1. Entrar con un usuario con más de 20 transferencias a su nombre

**Esperado:** 20 filas, sin «Cargar más», y al pie «Son tus últimas 20. Si hay
anteriores, están en Todas.». Con menos de 20 ese texto no aparece.

### 81.6 · Cambiar de pestaña rápido
1. Tocar **Todas**, y enseguida **Mías**, **Salen**, **Mías**, con la red lenta
   (DevTools → Network → Slow 4G)

**Esperado:** la lista que queda es la de la pestaña marcada, y «Cargar más»
no queda en «Cargando…».

### 81.7 · Desde el aviso del inventario *(el que importa)*
1. Abrir una toma de inventario de una sucursal con transferencias sin recibir
2. Tocar el aviso «N transferencias sin recibir»

**Esperado:** la lista abre **acotada a esa sucursal** —con el aviso «Lista
acotada por el filtro con el que llegaste»—, en **Todas** y **sin** la pestaña
«Mías». Antes llegaba sin acotar: el parámetro viajaba con otro nombre.

### 81.8 · Desde una notificación
1. Tocar una notificación de transferencia que abra la lista

**Esperado:** abre en «Mías». Si el usuario no participa en ninguna, el vacío
del 81.4.

---

## Bloque 82 — Transferencias: filtros de la lista *(nuevo, sin probar)*

**Por qué está acá:** la lista solo se podía recorrer entera. Ahora, bajo las
pestañas, **Filtros** despliega estado, rango de fecha de creación y sucursal
de origen y de destino. En Salen / Llegan / Todas filtra el central; en «Mías»
se filtra sobre las que ya llegaron (como mucho, las últimas 20).

No necesita promover el central: los parámetros ya existían.

### 82.1 · El panel
1. Inicio → **Transferencias** → tocar **Filtros**

**Esperado:** se despliega **Estado**, **Desde / Hasta** lado a lado y
**Origen / Destino** lado a lado. Tocar **Filtros** otra vez lo pliega. En un
teléfono angosto nada se sale de la pantalla y las cuatro pestañas se ven sin
flechas.

### 82.2 · Estado
1. En **Todas**, elegir Estado **En tránsito**

**Esperado:** la lista se recarga sola y todas las filas dicen «En tránsito».
El botón pasa a **Filtros (1)** y aparece **Limpiar**.

### 82.3 · Rango de fechas, con el último día incluido *(el que importa)*
1. En **Todas**, poner **Desde** y **Hasta** en el mismo día, uno en el que
   sepas que se creó una transferencia

**Esperado:** aparece esa transferencia. Si la lista queda vacía, el «hasta»
está dejando afuera su propio día.

### 82.4 · Rango invertido
1. Poner **Hasta** 05/10 y después **Desde** 10/10

**Esperado:** «Hasta» se vacía solo. No queda un rango imposible con la lista
vacía.

### 82.5 · Origen y destino
1. Elegir un **Origen** y un **Destino**

**Esperado:** solo transferencias de esa ruta. En el selector figura también
**COMPRAS**, aunque no tenga depósito.

### 82.6 · Se conservan al cambiar de pestaña
1. Con un filtro puesto en **Todas**, pasar a **Salen** y a **Llegan**

**Esperado:** el filtro sigue puesto y aplicado en cada una.

### 82.7 · «Cargar más» respeta el filtro
1. Con un filtro que deje más de 10, tocar **Cargar más**

**Esperado:** las que se agregan también cumplen el filtro.

### 82.8 · Limpiar
1. Con dos o tres filtros puestos, tocar **Limpiar**

**Esperado:** vuelve la lista completa, el botón dice **Filtros** y «Limpiar»
desaparece.

### 82.9 · Sin coincidencias
1. En **Todas**, elegir un estado y un rango en el que no haya nada

**Esperado:** «Ninguna coincide», **no** «Sin transferencias».

### 82.10 · En «Mías»
1. En **Mías**, elegir un estado que tengan algunas de tus transferencias
2. Elegir uno que no tenga ninguna

**Esperado:** en el primer caso quedan solo esas, al instante —y si tenés 20 o
más, al pie dice «Se filtró sobre tus últimas 20…»—. En el segundo,
«Ninguna coincide»; si tenés 20 o más, el texto aclara «Se buscó en tus
últimas 20. Las anteriores están en Todas.».

### 82.11 · La sucursal de la URL queda a la vista
1. Desde una toma de inventario, tocar «N transferencias sin recibir»
2. Abrir **Filtros**
3. Poner **Destino** en «Todas»

**Esperado:** al llegar, el botón dice **Filtros (1)** y **Destino** muestra
esa sucursal. Al sacarla desaparece el aviso «Lista acotada…» y la lista pasa
a mostrar todas, **sin cambiar de pestaña**.

### 82.12 · El calendario en el teléfono
1. En un teléfono (Android y, si hay, iPhone), tocar el ícono de calendario de
   **Desde** y elegir un día

**Esperado:** se abre el calendario de la app —no el del sistema—, la fecha
queda como dd/mm/aaaa y la lista se recarga.

---

## Bloque 83 — Inventario: el mismo producto otra vez en la zona *(nuevo, sin probar)*

**Por qué está acá:** cargar en una zona un producto que ya estaba ahí siempre
fallaba con «Esa presentacion ya esta en la zona … sin vencimiento», porque el
renglón nuevo nacía igual al existente —bueno y sin fecha—. Ahora se puede
cargar de nuevo **solo como averiado o con otro vencimiento**: al elegirlo, un
diálogo pregunta cuál de las dos. Lo bueno con la misma fecha (o sin fecha)
sigue sin poder repetirse.

⚠️ **Necesita el central de la rama `feat/inventario-renglon-por-estado`**: el
estado (bueno / averiado) entra en la clave del duplicado. Contra un central
viejo el averiado sin fecha se sigue rechazando; el de otro vencimiento sí entra.

### 83.1 · Averiado
1. En una zona abierta, agregar un producto (queda Bueno, sin fecha)
2. Volver a **Agregar producto** y elegir el mismo
3. En el diálogo «Ya está en esta zona», dejar **Averiado** y tocar **Agregar**

**Esperado:** aparece un segundo renglón del producto con estado **Averiado**.

### 83.2 · Otro vencimiento
1. Repetir 83.1 eligiendo **Bueno, con otro vencimiento**

**Esperado:** **Agregar** queda deshabilitado hasta cargar la fecha. Con la
fecha, entra un renglón Bueno con ese vencimiento.

### 83.3 · Lo mismo dos veces se sigue rechazando
1. Con el renglón averiado del 83.1 ya cargado, agregar el mismo producto otra
   vez como **Averiado** sin fecha

**Esperado:** no se agrega; el mensaje dice que ya está averiado en la zona y
que solo se puede cargar como averiado o con otro vencimiento.

### 83.4 · Cancelar
1. Agregar un producto que ya está y tocar **Cancelar** en el diálogo

**Esperado:** no se agrega nada.

### 83.5 · Cambiar a Averiado desde la tarjeta
1. Con dos renglones del producto (uno Bueno y otro Averiado, sin fecha),
   cambiar el Averiado a **Bueno** y **Guardar conteo**

**Esperado:** el guardado de ese renglón falla con el mensaje del duplicado: los
dos serían el mismo renglón.

### 83.6 · Finalizar suma los dos
1. Contar 10 en el Bueno y 2 en el Averiado, guardar y finalizar la toma

**Esperado:** el stock del producto en la sucursal queda en **12**.

---

## Bloque 84 — Solicitudes de pago con rol *(probado 2026-10-19 contra un central local)*

**Por qué está acá:** hasta el 2026-10-19 cualquier usuario con sesión entraba
a Solicitudes de pago, que muestra la deuda con proveedores. Ahora pide los
mismos roles que el menú del desktop: `ADMIN`, `ANALISIS DE CAJA`,
`ANALISIS FINANCIERO`, `ANALISIS CONTABLE`, `VER PRECIO COSTO`,
`RECIBIR PEDIDOS`, `TESORERIA VER` o `TESORERIA GESTIONAR`.

⚠️ Un rol recién asignado se ve **al reabrir la app** (los roles se traen al
arrancar), no hace falta volver a iniciar sesión.

### 84.1 · Sin rol no aparece
1. Entrar con un usuario que solo tenga `VENTA TOUCH`
2. Abrir **Operaciones**

**Esperado:** no aparece *Solicitudes de pago*. Sí aparecen Caja, Venta con
tarjeta, Caja chica y Devoluciones.

### 84.2 · La URL a mano tampoco entra
1. Con el mismo usuario, escribir `/operaciones/solicitud-pago`
2. Repetir con `/operaciones/solicitud-pago/nueva` y `/operaciones/solicitud-pago/1`

**Esperado:** las tres vuelven a Inicio con el aviso *«No tenés permiso para
entrar a esa sección»*.

### 84.3 · Con rol de compras entra
1. Entrar con un usuario que tenga `RECIBIR PEDIDOS` (y no ADMIN)
2. Abrir **Operaciones → Solicitudes de pago**

**Esperado:** se ve la tarjeta, abre la lista y se puede crear una solicitud.

### 84.4 · Desde una recepción
1. Con ese usuario, abrir una recepción finalizada y tocar *Solicitar pago*

**Esperado:** abre el alta con la recepción precargada, igual que antes.

### 84.5 · Con rol de tesorería entra
1. Entrar con un usuario que tenga solo `TESORERIA VER`

**Esperado:** ve la tarjeta y la lista.

### 84.6 · Desde un QR o una notificación sin rol
1. Con el usuario de 84.1, escanear el QR de una solicitud de pago (o tocar una
   notificación que lleve a una)

**Esperado:** aviso *«No tenés permiso…»* e Inicio; no queda una pantalla en
blanco ni un error.

## Bloque 85 — Transferencias: compras avanza cualquier etapa *(probado 2026-10-19 contra un central local)*

**Por qué está acá:** quien tiene **`VER STOCK COMPRAS`** (o ADMIN) puede
tomar y cerrar cualquier etapa de una transferencia, aunque esté a nombre de
otro y sin pedirle el QR. El resto de los usuarios sigue con la regla de
siempre: la etapa la trabaja quien la tomó, y a una ajena se entra con el
código.

⚠️ Un rol recién asignado se ve **al reabrir la app**.

### 85.1 · Sin el rol, la regla de siempre
1. Entrar con un usuario sin `VER STOCK COMPRAS` ni ADMIN
2. Abrir una transferencia *Pendiente en origen* creada por otro

**Esperado:** *Preparar productos* apagado y el aviso *«Esta transferencia está
a nombre de …, pedile el QR»*.

### 85.2 · Con el rol, la toma sin QR
1. Repetir con un usuario que tenga `VER STOCK COMPRAS` (y no ADMIN)

**Esperado:** *Preparar productos* habilitado, sin aviso.

### 85.3 · Cierra la etapa de otro *(el que importa)*
1. Con ese usuario, abrir una transferencia en *Preparando mercadería* que
   preparó otro, con todos los ítems revisados

**Esperado:** *Concluir preparación* habilitado y los ítems se pueden tocar.
Al concluir, el responsable sigue siendo el que preparó.

### 85.4 · Igual exige revisar todos los ítems
1. Misma situación, con un ítem sin revisar

**Esperado:** el botón apagado y *«Falta revisar 1 producto…»*.

### 85.5 · Recepción desde otra sucursal
1. Con ese usuario, en una transferencia *En camino* a nombre de otro, tocar
   *Iniciar recepción*
2. Cancelar el escáner del QR de la sucursal

**Esperado:** pide la confirmación de siempre y abre la recepción. Si en vez de
cancelar se escanea el QR de **otra** sucursal, frena con *«El QR no es de la
sucursal de destino…»*.

---

## Bloque 86 — Transferencias: el rechazo del avance recarga la pantalla *(nuevo, sin probar)*

**Por qué está acá:** cuando el central rechaza un avance de etapa, la app
mostraba el motivo pero se quedaba en la etapa vieja, con el mismo botón. El
rechazo típico es *«la transferencia N ya está en etapa X: la avanzó otro
usuario»* (issue #92), y justo ahí la pantalla está desactualizada.

⚠️ El caso 86.1 necesita un central con el fix de la issue #450 del central
(`fix/transferencia-no-repetir-etapa`). Sin él, el central repite la etapa y
responde OK: no hay rechazo que ver.

### 86.1 · Otro ya la avanzó *(el que importa)*
1. Abrir la misma transferencia *Preparando mercadería*, con todos los ítems
   revisados, en dos sesiones (dos teléfonos o dos navegadores)
2. En la primera, *Concluir preparación*
3. En la segunda, sin recargar, *Concluir preparación*

**Esperado:** en la segunda, el aviso rojo con el motivo y, enseguida, la
pantalla en *Preparación concluida*, con el botón de la etapa siguiente.

### 86.2 · Lo mismo en la verificación con chofer
1. Igual que 86.1, con la transferencia en *Preparación concluida*
2. En la primera, *Verificar para transporte* → elegir chofer y vehículo →
   confirmar
3. En la segunda, sin recargar, lo mismo

**Esperado:** en la segunda, el aviso con el motivo, el diálogo **se cierra**
y la pantalla muestra *Verificando para transporte*.

### 86.3 · «Continuar sin chofer» también
1. Como 86.2, pero en la segunda tocar *Continuar sin chofer*

**Esperado:** igual que 86.2.

### 86.4 · Cancelar el diálogo no recarga
1. Abrir el diálogo del chofer y tocar *Cancelar*

**Esperado:** se cierra sin aviso y la pantalla no parpadea (no recarga).

### 86.5 · Central caído en el momento del avance
1. Con la transferencia abierta, cortar el central (o la red)
2. Tocar el botón de avance y confirmar

**Esperado:** el aviso del error y la pantalla de error con *Reintentar*, no
la etapa vieja, y **sin el botón de avance** abajo. Con el central de vuelta, *Reintentar* muestra la
transferencia.

---

## Bloque 87 — Push: el aviso sigue llegando después de reabrir la app *(nuevo, sin probar)*

**Por qué está acá:** el push se apagaba solo. Al arrancar, la PWA buscaba
su sesión en `usuario.inicioSesion`, pero el central devuelve ahí la última
sesión abierta del usuario **en cualquier aparato**. Quien usa también el
escritorio o la app Android abría una sesión nueva en cada arranque, el
central cerraba la anterior **y le borraba el token**, y la PWA no lo volvía
a mandar hasta que alguien tocara *Activar*. Ahora busca la sesión de **este**
aparato y reenvía el token en cada arranque si el permiso ya está concedido.

⚠️ Igual que el bloque 38: **`ng serve` no sirve**, hace falta un build con
service worker. Y el central tiene casi todos los tipos suspendidos desde el
PR #241 del central: para disparar el aviso usá un **gasto** o una **compra a
crédito** a nombre del usuario de prueba. El envío manual desde el escritorio
(`PERSONALIZADA`) está apagado y no sirve para esta prueba.

### 87.1 · Reabrir no cambia de sesión *(el que importa)*
1. Con un usuario que tenga **también** una sesión abierta en el escritorio o
   en Android, abrir la PWA y activar las notificaciones.
2. Abrir el escritorio con ese usuario (para que su sesión sea la más nueva).
3. Cerrar la PWA por completo y volver a abrirla.
4. Mirar `configuraciones.inicio_sesion` filtrando por el `frc.idDispositivo`
   de `localStorage`.

**Esperado:** **una sola** fila abierta (`hora_fin` nula) para ese aparato, la
misma que antes de reabrir, con el token todavía cargado.

### 87.2 · Llega después de reabrir
1. Después de 87.1, cerrar la PWA y disparar un gasto a nombre del usuario.

**Esperado:** el aviso aparece en la bandeja del sistema.

### 87.3 · Mi cuenta muestra el estado real sin tocar nada
1. Con el permiso ya concedido, reabrir la app e ir a *Mi cuenta*.

**Esperado:** a los pocos segundos la fila dice «Activados en este
dispositivo», sin haber tocado *Activar*.

### 87.4 · Sin permiso no pregunta nada
1. En un navegador donde nunca se activaron las notificaciones, entrar.

**Esperado:** el navegador **no** muestra el pedido de permiso al arrancar.
Solo aparece al tocar *Activar*.

### 87.5 · Un usuario que solo usa la PWA sigue igual
1. Con un usuario sin otras sesiones, reabrir la app dos veces.

**Esperado:** una sola fila abierta para el aparato y el aviso sigue llegando.

---

## Bloque 88 — El aviso de un rechazo sin «Exception while fetching data» *(probado 2026-10-21 contra un central local)*

**Por qué está acá:** el central rechaza con un texto de negocio, pero graphql-java
le antepone *«Exception while fetching data (/data) : »*, y la app lo mostraba
tal cual (issue #93). Vale para todos los rechazos de la app.

### 88.1 · Un rechazo de transferencia
1. Repetir el caso 86.1 (otra sesión ya avanzó la etapa)

**Esperado:** el aviso rojo empieza directo con *«La transferencia N ya esta en
etapa …»*, sin *«Exception while fetching data»*.

### 88.2 · Un rechazo de otro módulo
1. Mi trabajo → Vacaciones → *Solicitar vacaciones* con más días de los
   disponibles (el diálogo avisa pero deja enviar)

**Esperado:** *«Los dias del periodo superan los dias disponibles: N»*, sin el
prefijo, y no se crea ninguna solicitud.

---

## Bloque 89 — Transferencias: si falla guardar la verificación, la grilla no miente *(probado 2026-10-21 contra un central local)*

**Por qué está acá:** confirmar un ítem antes rechazado o modificado son dos
operaciones: primero se vacía la etapa del ítem y después se guarda. Si la
segunda fallaba, la grilla seguía mostrando el ítem verificado aunque en el
central había quedado vacío, y el botón de concluir seguía habilitado
(issue #94). El central no frena ese avance: copia lo vacío a la etapa
siguiente.

⚠️ La segunda operación puede fallar sola con un producto con lote, si hay
otra operación con lotes en curso en la sucursal (*«Reintentá en unos
segundos»*). Si no aparece sola, se fuerza cortando la red justo después del
primer paso, o desde las herramientas del navegador.

> Probado forzando un error de red en el guardado (y en la recarga, para
> 89.2) desde la consola del navegador, no con el lock real de lotes.

### 89.1 · Falla el guardado *(el que importa)*
1. Transferencia *Preparando mercadería*, a tu nombre, con un ítem
   **rechazado**
2. Confirmar ese ítem y hacer que el guardado falle

**Esperado:** el aviso rojo del error y, enseguida, el ítem **sin revisar**
(no en verde ni rechazado), con *Falta revisar 1 producto* y el botón de
concluir apagado.

### 89.2 · Falla también la recarga
1. Como 89.1, pero sin red también para la recarga de los ítems

**Esperado:** el botón de concluir apagado, con *No se pudieron cargar los
productos. Volvé a abrir la transferencia.* Al reabrirla con red, el ítem
sin revisar.

### 89.3 · Sin fallas, igual que antes
1. Confirmar, modificar y rechazar ítems con la red bien

**Esperado:** cada acción guarda, el ítem cambia de estado y el aviso de
rechazo sale como siempre.

---

## Bloque 90 — Transferencias: dos recargas de ítems que se cruzan *(probado 2026-10-21 contra un central local)*

**Por qué está acá:** después de cada acción sobre un ítem la pantalla recarga
los ítems, siempre con la misma consulta. Si una recarga salía mientras otra
seguía esperando respuesta, Apollo **le pegaba la respuesta de la anterior**
—la de antes del guardado— y la grilla quedaba vieja; y si dos respuestas
llegaban en otro orden, ganaba la que llegaba última (issue #98).

⚠️ Con buena red no se ve: hace falta una red lenta (el teléfono con datos
flojos) o retener la respuesta desde las herramientas del navegador.

> Probado reteniendo la respuesta de la primera consulta desde la consola:
> con el código anterior la segunda recarga no salía y la grilla quedaba en
> *Sin revisar* con el ítem verificado en la base; con el arreglo salen dos y
> la grilla queda con lo último.

### 90.1 · Dos acciones seguidas con red lenta *(el que importa)*
1. Transferencia *Preparando mercadería*, a tu nombre, con red lenta
2. Rechazar un ítem y, sin esperar a que la grilla se actualice, confirmarlo

**Esperado:** al terminar, el ítem **Verificado**, que es lo último que se
hizo; no queda en *Rechazado* cuando llega la respuesta lenta. En la pestaña
Network salen **dos** consultas de ítems, no una.

### 90.2 · Sin red lenta, igual que antes
1. Confirmar, modificar, rechazar y deshacer ítems con la red bien

**Esperado:** cada acción actualiza la grilla como siempre.

---

## Bloque 91 — Compras: cargar la factura del proveedor escaneando el KuDE *(sin probar: necesita el central con `V253.3`)*

**Por qué está acá:** el comprador carga la factura del proveedor al pedido
desde el celular. Escanea el QR del KuDE, el central trae la factura entera de
SIFEN y la cruza con el pedido; al confirmar se crea la nota de recepción con
sus ítems y su reparto por sucursal, igual que «Recepción documental» del
desktop. Ver [`docs/modulos/compras.md`](modulos/compras.md).

⚠️ **Necesita el central de la rama `feat/compras-mobile-kude` con la
migración `V253.3`** y el certificado de la empresa (el que ya usa para
facturar). Contra un central sin eso, el menú aparece pero toda la pantalla
falla con «Validation error».

Datos de prueba: un pedido de **MARVI S.R.L.** con la planificación
finalizada (etapa de notas pendiente) que incluya las papas Sensei a 14.228,
y la factura **001-001-0067495** (CDC
`0180 0625 0720 0100 1006 7495 2202 6100 8133 1278 1711`).

### 91.1 · El menú
1. Entrar con un usuario con `RECIBIR PEDIDOS` (o cualquier rol del menú Compras del desktop)
2. Operaciones

**Esperado:** la tarjeta **Compras** aparece **debajo de Devoluciones**. Con un
usuario que solo tiene `VENTA TOUCH` no aparece, y escribir
`/operaciones/compras` a mano rebota a Inicio con el aviso de permiso.

### 91.2 · La lista
1. Operaciones → Compras
2. Buscar «marvi», después el número del pedido

**Esperado:** solo pedidos con la etapa de notas pendiente o en proceso, cada
uno con «Esperando factura» o «Con facturas cargadas», los ítems sin facturar y
el total. La búsqueda por proveedor, RUC y número de pedido funciona.

### 91.3 · Escanear el KuDE desde el pedido *(el que importa)*
1. Abrir el pedido de MARVI → **Escanear factura** → apuntar al QR del KuDE

**Esperado:** se abre **Factura del proveedor** con todos los datos de la
factura (proveedor, RUC 80062507-2, número, timbrado 18153001, fecha,
condición, moneda, CDC, a nombre de FRANCO AREVALOS S.A.) y los totales:
gravadas 10 %, **IVA 10 % 801.164**, total **8.812.800**. El aviso azul dice que
los precios incluyen IVA.

### 91.4 · El aviso de IVA
1. En la misma factura, filtro **Para revisar**

**Esperado:** las papas Sensei salen en **amarillo**: «Precio: pedido 14.228 →
factura 15.651» y el aviso «IVA: …el pedido se cargó sin IVA…». Arriba, una
advertencia cuenta cuántos productos tienen el precio del pedido sin IVA.

### 91.5 · La bonificación
1. Mirar un producto que viene cobrado (80) y bonificado (8)

**Esperado:** el renglón de 8 sale como **Bonificación**, en verde, «A la nota:
8 u. × sin cargo». **No** pide observación y no le resta pendiente al de 80.

### 91.6 · Un producto que no está en el sistema
1. Filtro **Sin producto** (por ejemplo las esponjas Polifoam si no están cargadas)

**Esperado:** en **rojo**, «No está en el sistema con este código», con las
sugerencias (código parecido o descripción parecida) y los botones **Buscar
producto** y **Dar de alta** (este último solo con `EDITAR PRODUCTOS`).
**Confirmar factura** está deshabilitado y dice cuántos faltan vincular.

### 91.7 · Vincular y que lo recuerde
1. En un renglón rojo → **Usar** una sugerencia, o **Buscar producto**
2. Revisar «Unidades por cada UNI de la factura», dejar **Recordar** prendido → Vincular
3. Volver a escanear otra factura del mismo proveedor con ese código

**Esperado:** el renglón pasa a verde (o amarillo si no estaba en el pedido)
con «Vinculado a mano». En la factura siguiente ese código ya sale
«Reconocido por el código del proveedor», sin tocar nada.

### 91.8 · La diferencia pide observación
1. Un renglón amarillo → **Observación** → escribir el motivo → Guardar

**Esperado:** antes de guardarla, el renglón dice «Falta la observación…» y el
botón de confirmar explica qué falta. Con la observación cargada, deja de
pedirla.

### 91.9 · Confirmar *(el que importa)*
1. Con todo vinculado y observado → **Confirmar factura** → Cargar

**Esperado:** vuelve al pedido con la factura en «Facturas cargadas» y su
monto; «Falta facturar» baja. En el **desktop**, tab Recepción documental, la
nota aparece con número 67495, timbrado 18153001, tipo FACTURA, los ítems con
precio **con IVA** y la distribución por sucursal completa (ítems conciliados).

### 91.10 · La misma factura dos veces
1. Escanear otra vez el mismo KuDE, en el mismo pedido, en otro o como compra nueva
2. Con una factura que ya se cargó **a mano en el desktop** (mismo proveedor y número, sin timbrado y con la misma fecha o el mismo monto), escanearla como compra nueva

**Esperado:** en 1, «Esta factura ya está cargada: nota … del pedido …». En 2,
el aviso rojo «Esta factura ya está cargada: la nota … (cargada sin timbrado,
con la misma fecha o monto)» y **Crear compra** deshabilitado. Si la nota a
mano tiene el mismo número pero otra fecha y otro monto, solo un aviso
amarillo («Revisá que no sea esta misma factura») y deja seguir.

### 91.11 · Factura de otro proveedor
1. En un pedido de otro proveedor, escanear el KuDE de MARVI

**Esperado:** «Esta factura es del RUC 80062507-2 y el pedido es de …». No va a
SIFEN ni crea nada.

### 91.12 · Desde el botón universal
1. Desde Inicio, el botón flotante de escanear → el KuDE de MARVI

**Esperado:** si ningún pedido de MARVI espera factura, abre directo **Nueva
compra** (ver 91.16); si alguno la espera, ofrece «Crear una compra nueva» y
la lista de esos pedidos. **No** abre el buscador de productos como antes.

### 91.13 · El CDC escrito a mano
1. Escanear factura → en el campo de carga manual, escribir los 44 dígitos (con espacios)

**Esperado:** igual que escanear el QR. Un dígito mal escrito da «El CDC no es
válido (dígito verificador)».

### 91.14 · Eliminar una factura cargada
1. En el pedido, **Eliminar** la factura recién cargada → confirmar

**Esperado:** desaparece de «Facturas cargadas», los ítems vuelven a «Falta
facturar» y la factura se puede volver a escanear. Si era la única, la etapa
vuelve a «Esperando factura».

### 91.15 · Finalizar
1. Con al menos una factura cargada → **Finalizar**

**Esperado:** antes de finalizar avisa cuántos ítems quedan sin facturar (no van
a entrar en la recepción de mercadería). Al confirmar, el pedido pasa a
recepción de mercadería y desaparece de la lista de Compras; en el desktop se
ve el tab de recepción de mercadería habilitado.

### 91.16 · La factura crea la compra *(el que importa)*
1. Compras → **Nueva compra con factura** → escanear el KuDE de MARVI (sin pedidos de MARVI esperando)

**Esperado:** se abre **Nueva compra** con todos los datos de la factura y la
sección «Datos de la compra»: proveedor MARVI, y **forma de pago y plazo
precargados solo si la factura los trae**. La de MARVI es a crédito: el plazo
dice 30 «De la factura» y la forma de pago queda vacía con «La factura no la
trae: elegila». La sucursal hay que elegirla.

### 91.17 · Lo que no trae la factura lo elige el comprador
1. En la misma pantalla, sin elegir forma de pago ni sucursal

**Esperado:** «Crear compra» deshabilitado con el motivo («Elegí la forma de
pago», después «Elegí la sucursal que recibe»). Con un renglón rojo, primero
pide vincularlo.

### 91.18 · El aviso de IVA contra la última compra
1. Mirar las papas Sensei en «Para revisar»

**Esperado:** «IVA: la última compra se cargó a 14.228, que es este precio sin
el IVA del 10 %…». Arriba, una advertencia cuenta cuántos productos tienen ese
aviso.

### 91.19 · Crear la compra
1. Elegir CHEQUE, sucursal **DEPOSITO AQUARIO** → **Crear compra** → confirmar

**Esperado:** abre el pedido nuevo con el aviso «La compra está en Ítems del
pedido… la factura se carga sola». En el **desktop**, Gestión de compras: el
pedido de MARVI con forma de pago CHEQUE, plazo 30, moneda guaraní, sucursal de
entrega e influencia Aquario, **en el tab 2 (Ítems del pedido)**, un ítem por
renglón con su precio **con IVA** y todos en «Concluida». **Todavía no hay
nota.**

### 91.22 · Varias sucursales: el reparto en el celular
1. En una factura nueva, elegir **dos o tres sucursales** en «Sucursales que reciben»
2. Mirar un renglón de 14 cajas con 3 sucursales
3. Cambiar una casilla para que no sume (ej. 5, 5, 3)
4. Corregirla y **Crear compra**

**Esperado:** la lista pasa a «Todos» y cada renglón trae una casilla por
sucursal, en la unidad de la factura, prellenada en partes iguales (5, 5, 4).
Con 5, 5, 3 el renglón dice «Suma 13 de 14» en rojo y «Crear compra» queda
deshabilitado con «Un renglón tiene el reparto incompleto». En el desktop cada
ítem queda «Concluida» con el reparto cargado, pasado a unidades (5 cajas de 12
= 60 u.).

### 91.23 · La factura se carga sola al finalizar la planificación
1. Con la compra de 91.19 o 91.22, en el **desktop** tab 2 → **Finalizar planificación**
2. Ir al tab 3

**Esperado:** la nota con el número y el timbrado de la factura ya está cargada,
con su reparto por sucursal completo. Si quedó todo conciliado (ningún ítem sin
facturar ni sin distribuir), la recepción documental ya está **finalizada** y la
compra pasa a recepción de mercadería sin tocar «Finalizar conciliación»; si
falta algo, queda «en proceso» para resolverlo a mano. Volver a
escanear el mismo KuDE como compra nueva dice «Esta factura ya creó la compra N».
Si en el tab 2 se cambió la cantidad de un ítem antes de finalizar, la
planificación se finaliza igual y la factura queda para cargarla desde el pedido
en el celular (escaneando el KuDE, con la observación de la diferencia).

### 91.24 · La moneda de la compra
1. En una factura nueva en guaraníes, mirar el campo **Moneda** de «Datos de la compra»
2. Cambiarlo a **DOLAR**
3. Volver a **GUARANI**
4. Con DOLAR elegido, **Crear compra**

**Esperado:** el campo arranca en la moneda de la factura con «De la factura».
Con DOLAR dice «Distinta de la factura (PYG)» y debajo la cotización usada y el
total del pedido en dólares; si no hay cotización del dólar, lo dice en rojo y
«Crear compra» queda deshabilitado. Al volver a GUARANI desaparece el texto. En
el desktop el pedido queda en dólares con los precios convertidos y la
cotización cargada; al finalizar la planificación **la nota queda en guaraníes**,
como la factura.

### 91.25 · Factura del proveedor en PDF
1. Operaciones → **Factura del proveedor (PDF)** (debajo de Compras)
2. **Escanear factura** → el QR del KuDE, o escribir el CDC (ej. el de CAMPOS: 01800521480001001034685022026101711190967160)
3. **Ver PDF**
4. Escanear el QR de una factura que no es a nombre de la empresa

**Esperado:** muestra proveedor, RUC, número, fecha, condición, renglones y
total; «Ver PDF» abre el KuDE con el formato de nuestras facturas electrónicas
(emisor, timbrado, receptor, todos los renglones —una factura larga ocupa
varias páginas—, totales, IVA, CDC y QR). No crea ninguna compra. Con una
factura ajena dice a nombre de quién está y no muestra nada. En iPhone
instalada, el PDF se abre dentro de la app y «atrás» vuelve.

### 91.26 · Iniciar la compra desde el botón de escanear o desde Buscar
1. En cualquier pantalla, tocar el **botón rojo flotante** y escanear el QR del KuDE (o escribir el CDC en «Código, QR o CDC de la factura»)
2. En la pestaña **Buscar**, escribir el CDC en «Código o descripción» y tocar Enter (ej. 01800521480001001034685022026101711190967160)
3. En **Buscar**, tocar el ícono de escanear del campo y apuntar al QR del KuDE
4. En **Buscar**, escribir un código de barras o una descripción común
5. Repetir 1 con un usuario **sin** el rol de compras

**Esperado:** 1, 2 y 3 abren «Factura del proveedor» y, si ningún pedido de ese
proveedor espera la factura, pasan directo a crear la compra (igual que «Nueva
compra con factura»); si alguno la espera, ofrece las dos cosas. Ninguno muestra
«Sin resultados». 4 busca productos como siempre. En 5 la app avisa que no
tiene permiso y no abre Compras.

### 91.21 · Los ítems en el orden de la factura
1. Crear una compra desde una factura de varios renglones (91.19)
2. Abrirla en el **desktop**: tab 2 (Ítems del pedido) y tab 3 (la nota)
3. Abrirla en el celular

**Esperado:** en los tres lugares los productos aparecen **en el mismo orden
que en la factura impresa**, el primer renglón arriba, para revisarla con el
papel en la mano. Un producto que la factura trae en dos renglones con
cantidades distintas no sale con diferencia de cantidad.

### 91.20 · Corregir lo que se cargó mal: reabrir la planificación
1. Con la compra de 91.23 (nota ya cargada), en el **desktop** tab 2 → **Reabrir**
2. Corregir un ítem (cantidad o presentación) → Finalizar planificación
3. En el tab 3, ajustar el ítem de la nota y **Finalizar conciliación** (desde el desktop o desde Finalizar en el celular)

**Esperado:** se puede reabrir. Al finalizar de nuevo la planificación, la
recepción documental retoma «en proceso» con la nota que ya tenía (no se crea
otra); recién al finalizar la conciliación pasa a recepción de mercadería.

### 91.27 · Un producto inactivo no se reconoce *(necesita el central con `fix/compras-aprendido-producto-inactivo`)*
1. Con una factura de un proveedor cuyo código quedó vinculado (aprendido) a un
   producto que después se **inactivó**, escanearla → «Nueva compra con factura»

**Esperado:** ese renglón sale en **Sin producto**, con el aviso «Este código
estaba vinculado a «…», que está inactivo. Elegí el producto.». «Crear compra»
queda bloqueado hasta vincularlo a un producto activo. En el buscador de
«Cambiar producto» no aparecen productos inactivos.

### 91.28 · El valor de la nota es el total de la factura
1. Escanear una factura con descuento por renglón y cantidades grandes (CAMPOS:
   80.640 latas con 9,85 % de descuento)

**Esperado:** en Totales, «Valor de la nota» es **igual** a «Total de la
factura», al guaraní (antes daba Gs. 3,02 de más). Lo mismo en la nota que se
carga sola al finalizar la planificación (91.23).

### 91.29 · Revisá: el código de barras es de otro producto
1. Escanear una factura donde el proveedor mandó en un renglón el código de
   barras de otro producto (GENFI: «GOMAS MOGUL COLA» con el código de las
   Hogareñas 7 semillas), sin vínculo aprendido para ese código

**Esperado:** el renglón sale en **Para revisar** con «Revisá: El código es de
«…HOGAREÑAS…», pero la factura dice «GOMAS MOGUL COLA»…». No bloquea: se
corrige con «Cambiar producto». Las abreviaturas del proveedor («ALF.» por
«ALFAJOR», «BUBBLEFUN» por «BUBBLE FUN») **no** generan este aviso.

### 91.30 · Revisá: dos códigos al mismo producto
1. Escanear una factura con dos renglones de códigos distintos que el sistema
   cargó al mismo producto (MARVI: esponja INOX y esponja ECONÓMICA)

**Esperado:** los dos renglones salen en **Para revisar** con «Revisá: El
renglón #… también se cargó a «…»». Un renglón y su bonificación del mismo
código **no** generan el aviso.

### 91.31 · Avisos que se van y rechazos que quedan escritos
1. «Nueva compra con factura» con una factura que no trae la forma de pago →
   elegir una
2. Escanear una factura que ya tiene nota cargada, y otra que ya creó una
   compra todavía en planificación
3. En el **desktop**, tab 3 de un pedido con la conciliación **finalizada** →
   Eliminar Nota

**Esperado:** (1) al elegirla, desaparece el aviso «La factura no dice la forma
de pago» y la ayuda dice «Elegida a mano». (2) la pantalla dice el motivo del
central («ya está cargada: nota … del pedido …» / «ya creó la compra …») y
**no** ofrece «Crear la compra con esta factura». (3) el desktop no la borra:
«La recepción documental del pedido … ya está finalizada: no se puede eliminar
la nota.» — antes la borraba y el pedido quedaba trabado sin notas. Un pedido
**sin ítems** ya no aparece como «esperando factura».

---

## Bloque 92 — Compras: cargar la factura en papel con la foto *(sin probar: necesita el central con la lectura de facturas por foto y la clave de OpenAI cargada)*

En Compras, **«Nueva compra con factura»** (y **«Cargar factura»** dentro de un
pedido) abre una hoja con dos opciones: «Factura electrónica (QR)» y «Factura en
papel (foto)». La electrónica sigue igual que en el bloque 91.

Datos de prueba: una factura impresa de un proveedor que ya esté cargado (con
su RUC), de una hoja y con varios renglones; y un pedido de ese proveedor con la
etapa de notas pendiente.

### 92.1 · Compra nueva con una factura en papel (camino feliz)
1. Compras → «Nueva compra con factura» → «Factura en papel (foto)»
2. «Agregar» y sacar la foto de la factura (con buena luz, entera) → «Leer factura»
3. En la revisión, mirar proveedor, timbrado, número, fecha, condición y total
   contra el papel → «Continuar»

**Esperado:** mientras lee, el botón se deshabilita y dice «Leyendo factura…
(puede tardar hasta un minuto)». La revisión muestra la foto (al tocarla se
amplía) y el proveedor ya elegido por el RUC. «Continuar» abre la pantalla de
«Nueva compra» con los renglones leídos, igual que con el QR. Se pueden sumar
hasta **5** fotos (una factura larga) y quitar cada una con la X; a la sexta no
deja agregar.

### 92.2 · Factura en papel de un pedido existente
1. Compras → abrir un pedido esperando factura → «Cargar factura» → «Factura en
   papel (foto)» → foto → «Leer factura»

**Esperado:** en la revisión el proveedor es el del pedido y **no se puede
cambiar** (no hay «Cambiar proveedor» ni buscador). «Continuar» abre la
conciliación de ese pedido con los renglones de la foto.

### 92.3 · Foto borrosa o que no es una factura
1. Fotografiar una factura movida o desenfocada, y aparte una hoja cualquiera
   (o una mesa)

**Esperado:** si la lectura es dudosa, los campos que la IA no leyó con
seguridad salen con **borde amarillo** y «Revisá este dato», y los avisos
aparecen arriba. Si la foto no es una factura, el sistema lo dice con un mensaje
claro y no se crea nada: se puede volver y sacar otra foto.

### 92.4 · La misma factura dos veces, o ya cargada con el QR
1. Cargar una factura en papel hasta «Continuar» y terminar la compra
2. Volver a fotografiar **la misma** factura y «Continuar»
3. Fotografiar una factura que ya se cargó antes escaneando su QR

**Esperado:** en ambos casos el central la rechaza con el motivo escrito («ya
está cargada…») y no abre una compra duplicada; la pantalla de revisión queda
abierta con el motivo visible.

### 92.5 · RUC con un dígito mal leído: elegir el proveedor a mano
1. Fotografiar una factura cuyo RUC la IA lea con un dígito equivocado

**Esperado:** la revisión avisa «El RUC leído (…) no es válido: puede tener un
dígito mal. Elegí el proveedor a mano.». «Continuar» queda **deshabilitado**
hasta buscar el proveedor por nombre y tocarlo. Con el proveedor elegido,
«Continuar» se habilita. «Cambiar proveedor» permite corregir una elección.

### 92.6 · Cantidades manuscritas: el aviso de totales
1. Fotografiar una factura donde las cantidades de algún renglón están
   escritas a mano y no coinciden con el total

**Esperado:** al abrir la compra aparece el aviso «La suma de los renglones (X)
no da el total de la factura (Y): revisá cantidades y precios con el papel».
Las cantidades se corrigen en la pantalla antes de «Crear compra».

### 92.7 · OpenAI sin configurar: mensaje claro y la electrónica sigue andando
1. En un central **sin** la clave de OpenAI, «Factura en papel (foto)» → foto →
   «Leer factura»
2. Después, «Factura electrónica (QR)» con un KuDE

**Esperado:** (1) un mensaje que dice que la lectura por IA «no está
configurada»; la hoja queda abierta con las fotos y no se navega. (2) la
factura electrónica funciona exactamente igual que en el bloque 91.

---

## Bloque 93 — Devoluciones: una etiqueta por devolución y el retiro escaneando *(sin probar: necesita el central con `feat/devolucion-etiqueta-unica`)*

La etiqueta de separado ahora es **una sola por devolución**: cabecera, la lista
de sus productos y **un QR**. Escanear ese QR trae la devolución entera. Y la
PWA suma el **retiro a proveedor**: se escanea la etiqueta de cada devolución y
se confirma.

Datos de prueba: un proveedor con dos devoluciones **Con proveedor** en estado
**Separado** en la misma sucursal, una de ellas con 3 productos o más. Un
usuario con `VER TRANSFERENCIA` y otro sin ningún rol de transferencias.

### 93.1 · Separar imprime una sola etiqueta *(el que importa)*
1. Devoluciones → abrir una **Pendiente** con varios productos → «Separar e imprimir etiqueta»

**Esperado:** se abre **un PDF de una sola tarjeta**: identificador grande
(`DEV-…`), sucursal, proveedor, fecha, «N productos», **un solo QR** y una
tabla con todos los productos (código, producto, cantidad, motivo). No una
tarjeta por producto.

### 93.2 · Reimprimir la etiqueta
1. En el detalle de una devolución **Separada**, tocar «Imprimir etiqueta»

**Esperado:** sale la misma etiqueta, con el mismo QR. En una **Pendiente** el
botón no aparece (aparece «Separar…»), y en una **Cancelada** tampoco.

### 93.3 · Escanear la etiqueta desde el botón flotante
1. Desde Inicio, botón de escanear → apuntar al QR de la etiqueta

**Esperado:** abre el **detalle de esa devolución** con la lista completa de
productos. Escribir `dev-1-24` a mano en la carga manual hace lo mismo.

### 93.4 · Retiro: la opción depende del rol
1. Con el usuario **sin** rol de transferencias, abrir Devoluciones
2. Con el usuario con `VER TRANSFERENCIA`, abrir Devoluciones

**Esperado:** 1, no hay botón «Retiro a proveedor» (y escribir
`/operaciones/devolucion/retiro` en la barra avisa que falta permiso). 2, el
botón está.

### 93.5 · Retiro: una tarjeta por devolución
1. «Retiro a proveedor» → buscar y elegir el proveedor

**Esperado:** una tarjeta por **devolución** (no por producto), con «sucursal
· N productos» y «Falta escanear». «Verificadas: 0 de 2». Cambiar la sucursal
a «Todas las sucursales» vuelve a cargar.

### 93.6 · Retiro: escanear trae todos los productos *(el que importa)*
1. «Escanear devolución» → apuntar al QR de una de las etiquetas

**Esperado:** aviso «DEV-… verificada: N productos», la tarjeta pasa a
«Verificada» con el tilde y **se abre sola mostrando todos sus productos** con
su cantidad. «Verificadas: 1 de 2». Escanearla otra vez avisa «ya estaba
verificada» y el contador no cambia.

### 93.7 · Retiro: una etiqueta que no es de este retiro
1. Escanear la etiqueta de una devolución de **otro** proveedor (o una
   Pendiente), y después el código de barras de un producto

**Esperado:** «DEV-… no está en este retiro: es de otro proveedor, está en otra sucursal o no está separada.» y «Ese
código no es la etiqueta de una devolución.». No se marca nada.

### 93.8 · Retiro: confirmar y el comprobante
1. Con una verificada y otra no, «Retirar 1 devolución» → confirmar
2. «Ver comprobante»

**Esperado:** el diálogo dice que la otra queda para otro retiro. Al
confirmar, «Retiradas: 1» y el comprobante PDF abre con los productos de esa
devolución. En el escritorio la devolución figura **Retirada**; la otra sigue
**Separada**. Con `retiroPermitirSeleccionManual` encendido en la
configuración del módulo, cada tarjeta tiene además «Marcar sin escanear».

## Bloque 94 — Compras: lo aprendido por la descripción, como sugerencia preseleccionada *(sin probar: necesita el central con `feature/compras-alias-descripcion` y la migración `V257.3`)*

Un vínculo producto-proveedor ahora guarda **siempre** la descripción del
renglón, venga la factura con código o sin código. Un renglón que no se
reconoce por código, pero cuya descripción ya se vinculó antes con ese
proveedor, aparece con **«Reconocido por la descripción, falta confirmarlo»**
y los botones «Confirmar» y «Elegir otro». Nunca entra solo a la compra.

Preparación: un proveedor con vínculos aprendidos de facturas electrónicas
(GENFI o MARVI en bodega3: después de `V257.3` sus 96 vínculos tienen la
descripción cargada).

### 94.1 · Factura en papel de un proveedor con vínculos de la electrónica *(el que importa)*
1. «Factura en papel (foto)» con una factura de GENFI que **no** traiga
   códigos, con renglones que ya vinieron en una electrónica (ej. «SALADIX
   JAMON 6*100GR»)
2. Abrir la compra

**Esperado:** esos renglones quedan en rojo (sin producto) pero con el recuadro
«Reconocido por la descripción, falta confirmarlo», el producto, la
presentación y el bulto aprendido (ej. «bulto de 30 u.»), y el motivo «Esta
descripción ya se vinculó a este producto». «Confirmar» los pasa a verde con
«Vinculado a mano» y la cantidad × bulto correcta, sin abrir ningún diálogo.

### 94.2 · «Elegir otro» arranca con lo aprendido
1. En un renglón del 94.1, «Elegir otro»

**Esperado:** el diálogo abre con el producto y la presentación sugeridos y el
bulto aprendido en «Unidades por cada…» (si difiere de la presentación, el
campo ya está abierto). «Buscar el producto» permite cambiarlo.

### 94.3 · Renglón con código que no se reconoce
1. Una factura (papel o electrónica) donde un renglón trae un código del
   proveedor **nuevo o mal leído** pero la descripción de siempre

**Esperado:** igual que el 94.1: el recuadro preseleccionado aparece aunque el
renglón tenga código. Al confirmarlo, la próxima factura con ese código lo
reconoce sola («Reconocido por el código del proveedor»).

### 94.4 · La misma descripción en dos productos
1. Vincular a mano, con «Recordar», dos renglones con la **misma descripción**
   y códigos distintos a productos distintos (o a la misma presentación con
   bultos distintos)
2. Cargar otra factura con esa descripción y sin código

**Esperado:** no hay recuadro preseleccionado. Los dos productos aparecen en
«¿Es alguno de estos?» con el motivo «Esta descripción se vinculó a más de un
producto o bulto: confirmá cuál es».

### 94.5 · Lo aprendido apunta a un producto inactivo
1. Inactivar el producto de un vínculo aprendido por descripción
2. Cargar una factura con esa descripción y sin código

**Esperado:** sin recuadro preseleccionado; el renglón dice «Esta descripción
estaba vinculada a «…», que está inactivo. Elegí el producto.»

### 94.6 · La factura electrónica también aprende la descripción
1. Confirmar una factura electrónica (QR) de un proveedor
2. En la base: `SELECT codigo_proveedor, descripcion_normalizada FROM productos.proveedor_codigo_producto WHERE proveedor_id = <id> ORDER BY id DESC LIMIT 5;`

**Esperado:** los vínculos de esa factura tienen código **y**
`descripcion_normalizada` (mayúsculas, sin tildes ni signos).

## Bloque 95 — Marcación: prohibido marcar a más de 80 m *(sin probar: necesita el central con `feat/marcacion-maximo-80m`)*

Desde el teléfono o el kiosco **no se marca a más de 80 m** de la sucursal
detectada. Antes había un aviso a 110 m con «Marcar igual». El central valida
lo mismo con la latitud y longitud que manda la app, así que no depende de la
pantalla. El desktop no manda GPS y sigue marcando como siempre.

Preparación: un teléfono real (o GPS simulado en Chrome: DevTools → Sensors →
Location) y la coordenada de una sucursal a mano.

### 95.1 · Adentro de la sucursal se marca normal
1. Desde adentro, marcar entrada en «Mi trabajo → Marcación»

**Esperado:** marca sin diálogos de distancia. La marcación guarda
`distancia_sucursal` de 80 o menos.

### 95.2 · Afuera no se marca
1. Con GPS simulado a ~150 m de la sucursal, marcar

**Esperado:** «Estás fuera de la sucursal», con los metros, la precisión y
«Solo se puede marcar a 80 m o menos». El único botón es **Volver a ubicar**.
Cancelar no marca nada.

### 95.3 · Volver a ubicar y ya estar adentro
1. Repetir 95.2, mover el GPS simulado a la sucursal y tocar **Volver a ubicar**

**Esperado:** marca sin volver a pedir el rostro.

### 95.4 · El central rechaza aunque la app no frene
1. Mandar `saveMarcacion` a mano (GraphiQL o Postman) con un usuario sin
   RRHH GESTIONAR, `metodoRegistro: MANUAL` y una latitud/longitud a ~500 m

**Esperado:** error «Estás a 500 m de …. Solo se puede marcar a 80 m o
menos.» y no se guarda nada. Mandándola sin latitud/longitud (con
`metodoRegistro`) el error es «No se recibió la ubicación del teléfono».

### 95.5 · El kiosco afuera no marca
1. Kiosco con la tablet (o GPS simulado) a más de 80 m, identificar a alguien

**Esperado:** «La tablet está a N m de … Solo se puede marcar a 80 m o
menos. Tocá Recalcular.» No se marca nada.

### 95.6 · El desktop sigue igual
1. Marcar entrada y salida desde el desktop

**Esperado:** marca como siempre; la marcación queda sin ubicación.

## Bloque 96 — Compras: leer el CDC de una foto cuando el QR no se lee *(sin probar en un teléfono)*

Cuando el QR del KuDE no se deja leer —la foto mal sacada que llegó al grupo,
un QR chico o borroso—, el escáner de factura ofrece **«Leer el CDC de una
foto»**: se saca o se elige una foto y la app busca el CDC **en el teléfono**,
sin IA ni servidor. Primero prueba el QR sobre la foto entera (tiene más
resolución que la cámara en vivo) y, si no, lee el texto con Tesseract. Solo
acepta 44 dígitos con el dígito verificador y la estructura de un CDC, y lo deja
en el campo de carga manual para compararlo con el papel. La carga a mano sigue
igual.

Preparación: un teléfono Android real y, si se puede, un iPhone. Fotos de
KuDE de varios proveedores en la galería: una con el CDC en bloques de 4, una
con el CDC todo junto en letra de matriz (Campos) y una con el CDC cortado pero
el QR entero.

### 96.1 · El botón aparece en el escáner de factura
1. Compras → escanear factura (sin pedido y desde un pedido)

**Esperado:** abajo, sobre «Ingresar a mano», está **«Leer el CDC de una
foto»**. En la carga manual también está, debajo de Confirmar. En el escáner
universal (el botón flotante) y en el de productos **no** aparece.

### 96.2 · Desde la galería, CDC en bloques de 4
1. «Leer el CDC de una foto» → elegir de la galería una foto con el CDC en
   bloques de 4

**Esperado:** se apaga la cámara, aparece «Leyendo la foto…» y en unos segundos
pasa a la carga manual con el CDC en bloques de 4 y el aviso «Revisá que
coincida con el de la factura y confirmá». **No confirma solo.** Confirmar abre
la factura igual que con el QR.

### 96.3 · CDC todo junto en letra de matriz
1. Igual que 96.2 con la foto de Campos (los 44 dígitos pegados, letra chica)

**Esperado:** encuentra el CDC. Si tarda más que 96.2 es normal.

### 96.4 · CDC cortado pero QR entero en la foto
1. Igual que 96.2 con una foto donde el CDC sale cortado y el QR se ve entero

**Esperado:** encuentra el CDC (lo saca del QR de la foto).

### 96.5 · Una foto sin factura
1. Elegir una foto cualquiera (sin KuDE)

**Esperado:** vuelve a la carga manual con «No se encontró el código en la
foto…», el campo vacío y el botón para probar con otra. No se abre nada.

### 96.6 · Sacar la foto en el momento
1. «Leer el CDC de una foto» → elegir **Cámara** en el selector del teléfono

**Esperado:** saca la foto y la lee igual que una de la galería. En iPhone el
selector ofrece «Fototeca» y «Tomar foto»: probar las dos.

### 96.7 · La primera vez descarga el lector; sin internet sigue andando
1. Con la app instalada, usar la lectura una vez con datos
2. Activar modo avión (o cortar la salida a internet) y volver a usarla

**Esperado:** la primera vez tarda más (baja ~9 MB del lector, de la propia app,
no de un CDN). La segunda, ya sin red, lee igual.

## Bloque 97 — Compras: registrar el proveedor con los datos de la factura *(sin probar contra el central real)*

Cuando el RUC de la factura no es de ningún proveedor cargado, la PWA ofrece
**«Registrar proveedor»** con lo que trae la factura: de la factura electrónica
(QR o CDC), la razón social, el nombre de fantasía, la dirección, el teléfono y
el email que el central saca de SIFEN; de la factura en papel, lo que leyó la
IA. El RUC no se edita. Si ya hay una persona con ese documento —por ejemplo,
un cliente— se la usa como proveedor y no se duplica. Al registrar, la factura
sigue sola.

**Necesita el central con el PR central #573**
(issue central #570). Contra un central viejo el botón aparece pero el diálogo
muestra el error al abrirse.

Preparación: un KuDE (o su CDC) de un proveedor que **no** esté cargado; una
factura en papel de otro proveedor no cargado; el RUC de un **cliente** que no
sea proveedor, con su factura. Para el caso 97.6, dos teléfonos.

### 97.1 · QR de un proveedor no cargado
1. Compras → «Nueva compra con factura» → escanear el QR (o leer el CDC de una foto)

**Esperado:** «Proveedor no encontrado», con el texto «Registralo con los
datos de la factura» (ya no manda al escritorio) y el botón **«Registrar
proveedor»**.

### 97.2 · El formulario viene lleno
1. Desde 97.1, tocar «Registrar proveedor»

**Esperado:** primero «Leyendo los datos de la factura…». Después: RUC con DV
y «De la factura electrónica»; razón social, nombre de fantasía, dirección (con
la ciudad abajo), teléfono y email **iguales a los del KuDE**; «Compra a
crédito» marcado si la factura es a crédito; días de cheque en 8.

### 97.3 · Registrar y seguir con la factura
1. Corregir el teléfono → «Registrar»

**Esperado:** se cierra el diálogo, la pantalla vuelve a cargar y sigue sola:
abre la compra nueva con esa factura (no hay pedidos que la esperen). En el
desktop, Personas → Proveedores, el proveedor está con el teléfono corregido.

### 97.4 · El mismo RUC otra vez
1. Escanear de nuevo la misma factura o otra del mismo proveedor

**Esperado:** ya no aparece «Proveedor no encontrado»: va directo a la compra.

### 97.5 · Un RUC que ya es cliente
1. Escanear la factura cuyo emisor ya es cliente → «Registrar proveedor»

**Esperado:** el diálogo avisa «Ya hay una persona con ese documento
(nombre)…». Los datos que el cliente ya tiene (razón social, teléfono…)
aparecen **con su valor, no el de la factura**, bloqueados y con «Dato actual
de la persona»; los que le faltan vienen de la factura y se editan. Al
registrar no sale error de documento duplicado; en el desktop, la persona es la
misma (mismo id) y ahora también es proveedor. Los datos que el cliente ya
tenía **no cambiaron**.

### 97.11 · Actualizar los datos del cliente con los de la factura
1. Como en 97.5, con un cliente cuyo teléfono (o razón social) es distinto al
   de la factura → «Registrar proveedor»
2. Marcar «Actualizar con el de la factura: …» debajo del teléfono, desmarcar
   y volver a marcar → «Registrar»

**Esperado:** solo los datos distintos ofrecen la casilla (un teléfono igual
escrito con espacios o +595 no). Al marcar, el campo se habilita con el dato
de la factura; al desmarcar vuelve el del cliente. En el desktop, la persona
tiene el teléfono de la factura y el resto de sus datos sigue igual.

### 97.6 · Dos teléfonos a la vez
1. En dos teléfonos, abrir el diálogo con la misma factura
2. Tocar «Registrar» en los dos casi juntos

**Esperado:** los dos terminan bien y en el desktop hay **un solo** proveedor
con ese RUC.

### 97.7 · Factura en papel: registrar y continuar
1. Compras → «Nueva compra con factura» → «Factura en papel» → foto de un proveedor no cargado

**Esperado:** en Proveedor, «No se encontró un proveedor con el RUC… Registralo
con los datos de la factura o elegilo a mano» y el botón **«Registrar
proveedor»**. El diálogo dice «Leído de la foto» y trae lo que la IA leyó
(dirección, teléfono y email si estaban impresos en el membrete). Al
registrar, el proveedor queda elegido y **«Continuar» se habilita**, sin
recargar ni perder lo corregido en la cabecera.

### 97.8 · Papel con el RUC mal leído
1. Una foto donde la IA lee un RUC cuyo DV no cierra

**Esperado:** no aparece «Registrar proveedor»: solo el aviso del RUC inválido
y el buscador manual.

### 97.9 · Ya era proveedor
1. Abrir el diálogo con la factura de un proveedor que otro usuario acaba de registrar

**Esperado:** «Ya es el proveedor (nombre)» y el botón «Usar este proveedor»;
no se crea otro.

### 97.10 · Sin conexión con SIFEN
1. Con el central sin salida a SIFEN, «Registrar proveedor» desde un QR

**Esperado:** el diálogo muestra el error y el botón «Reintentar»; no se cierra
solo.

## Bloque 98 — Marcación: el estado no queda viejo *(probado en Chromium y en el iPhone 11)*

> El 28/10 la entrada se guardó a las 08:04 pero la pantalla no se enteró: a
> las 08:06 seguía ofreciendo *Marcar entrada* y el central la rechazó («Ya
> registró entrada…»). Hubo que cerrar la app para ver la entrada.
>
> **Verificado el 2026-11-10** con el build de producción contra el central
> alpha local, cortando el guardado a propósito: 98.1 a 98.4 salen como dice
> «Esperado» (98.5 lo cubre un test de la pantalla). El mismo día Franco lo
> probó en el **iPhone 11** con el build de la rama por túnel: bien.

### 98.1 · Volver a la app actualiza la pantalla
1. Abrir Marcación y dejarla abierta.
2. Ir a otra app (o marcar desde el kiosco), y volver a la PWA.

**Esperado:** el bloque «Hoy» y el botón se actualizan solos (estado del
central), y «Dónde estás» vuelve a ubicar. Mientras ubica, el botón queda
deshabilitado unos segundos. Sin cerrar la app.

### 98.2 · Volver sin red no rompe nada
1. Con Marcación abierta, activar modo avión, ir a otra app y volver.

**Esperado:** la pantalla sigue como estaba: **sin** aviso rojo y **sin**
pantalla de error. Al volver la red, otra vuelta a la app la actualiza.

### 98.3 · Alternar apps rápido
1. Con Marcación abierta, alternar con otra app 5 veces seguidas.

**Esperado:** sin avisos, sin «Buscando ubicación…» colgado, y el estado
final correcto.

### 98.4 · Un error al marcar no deja ofrecer lo mismo
1. Marcar con la red floja (o cortarla justo al tocar).

**Esperado:** si sale un error, la pantalla igual se actualiza con lo que dice
el central. Si la marcación había entrado, pasa a «En jornada · falta…» y no
vuelve a ofrecer la entrada. El aviso del error sigue visible.

### 98.5 · Volver con una marcación a medias
1. Tocar *Marcar*, y con el diálogo del rostro abierto ir a otra app y volver.

**Esperado:** el diálogo sigue ahí y la marcación sigue normal; volver a la
app no la interrumpe ni le cambia la ubicación.

> ⚠️ **iOS con la ubicación en «Preguntar» o «Permitir una vez»:** ver si el
> permiso se pide en cada vuelta a la app. Si pasa, anotarlo: es del sistema,
> pero cambia la experiencia.
## Bloque 99 — Moneda por módulo: base común *(nuevo, sin probar)*

La app aprende **qué moneda usa la empresa** al entrar, y los importes que no
dicen su moneda se formatean con ella en vez de con dos decimales fijos. Sin
configuración en el central todo resuelve a la moneda de la empresa —hoy el
guaraní en las dos empresas—, así que **la app tiene que verse igual que
antes**, salvo el «,00» que sobraba en guaraníes.

Qué cambia por dentro: al cargar la sesión se pregunta `monedaEmpresa` (nueva,
solo en un central con la configuración de moneda por módulo) y la lista de
`monedas` (que ahora pide además `principal` y `decimales`, presentes desde
`v4.8.0-beta.5` / `v4.12.0`). Contra un central viejo `monedaEmpresa` falla y
se usa la principal de la lista o, si no hay, el guaraní. `frc-importe`, el pipe
`importe` y `frc-campo-importe` usan esa moneda cuando no reciben una. Ninguna
pantalla consulta todavía `monedaDeModulo`: eso llega en las entregas
siguientes.

Preparación: el DevTools abierto en **Network** (filtro `graphql`) y
**Console**. Probá contra el central de hoy (alpha, farmacia o bodega) y, si lo
tenés, contra un central local con la rama de moneda por módulo.

### 99.1 · Compras: el total del pedido sin «,00» *(el que importa)*
1. Entrar y abrir **Compras**
2. Mirar el total de cada pedido de la lista

**Esperado:** los pedidos en guaraníes muestran el total **sin decimales**
(`Gs. 8.812.800`, no `Gs. 8.812.800,00`). Los pedidos en dólares, si hay,
siguen con dos decimales.

### 99.2 · El resto de compras
1. Abrir un pedido (compra-pedido): totales y valor de cada nota
2. Abrir una factura escaneando un KuDE (factura-proveedor) y su PDF
3. Si podés, «Factura desde QR»

**Esperado:** todo importe en guaraníes sin «,00». Una factura en **dólares**
conserva los centavos (el símbolo `US$` la identifica en el catálogo de
monedas): no se redondea a la moneda de la empresa.

### 99.3 · Las pantallas que ya pasaban «Guaraní» no cambian
1. Detalle de una caja, Mis finanzas, edición de precios, rendición de caja
   chica y kiosco

**Esperado:** exactamente igual que antes: guaraníes sin decimales, otras
monedas con dos.

### 99.4 · Contra el central de hoy (sin moneda por módulo)
1. Cerrar sesión y volver a entrar contra alpha, farmacia o bodega
2. Mirar Network y Console

**Esperado:** salen consultas más al entrar: `monedaEmpresa` (responde con
error de validación: campo desconocido) y `monedas` con `principal` y
`decimales`. En Console queda **un** aviso `[moneda] El central no resolvió la
moneda de la empresa; se usa la lista`. Contra un central anterior a
`v4.8.0-beta.5` / `v4.12.0` también falla esa `monedas` y sale una tercera, la
`monedas` de siempre, con un segundo aviso `No se pudo consultar la lista de
monedas`. **No aparece ningún aviso rojo en pantalla, el login no se demora**,
recepción y caja chica siguen listando sus monedas y el 99.1 se cumple igual.

### 99.5 · Contra un central con moneda por módulo
1. Central local con la rama de moneda por módulo, sin configurar nada
2. Entrar y mirar Network

**Esperado:** `monedaEmpresa` responde el guaraní con `principal: true` y
`decimales: 0`. `codigoIso` llega **`null`**: `V258.5` agrega la columna vacía y
el relleno (PYG/USD/BRL/ARS) es `V259.6`, de la entrega 2; trae un valor solo si
alguien lo cargó a mano en el ABM. Sin avisos en Console. Las pantallas se ven
igual que en el 99.4.

### 99.6 · Recargar en una pantalla con importes
1. En la lista de Compras, recargar la página (F5)

**Esperado:** los importes terminan sin «,00». Si el central tarda, puede verse
el «,00» un instante y corregirse solo cuando llega la moneda, **sin tocar
nada**. Anotá si queda pegado con «,00».

### 99.7 · Cambiar de servidor
1. Mi cuenta → Servidor → elegir otro y volver a entrar

**Esperado:** se vuelven a pedir `monedaEmpresa` y `monedas` al nuevo servidor;
los importes salen con la moneda de ese central.

### 99.8 · Un campo de importe sin moneda no pierde los centavos
1. Caja chica → Nueva solicitud
2. En un renglón del detalle financiero, **sin elegir moneda todavía**, escribir
   `1234,56` en Monto y salir del campo
3. Elegir **dólar** en ese renglón

**Esperado:** después del paso 2 queda `1.234,56`, igual que antes de este
cambio: un campo de carga sin moneda **no** cae a la de la empresa, porque el
monto puede escribirse antes de elegirla. Después del paso 3 sigue `1.234,56`.

### 99.9 · Caja chica en dólares sigue con centavos
1. En el mismo formulario, elegir **dólar** y escribir `10,50`

**Esperado:** queda `10,50` al salir del campo.

**Probado el 2026-10-28** en Chrome contra dos centrales locales sobre una copia
de bodega: uno con la rama de moneda por módulo y otro en `develop` (sin ella).
Pasaron **99.1** (Gs. sin decimales, R$ y US$ con dos, en los dos centrales),
**99.4** (contra `develop`: `monedaEmpresa` falla con `FieldUndefined`, sale
**un** aviso `[moneda]` en Console, nada en pantalla), **99.5**, **99.7** (al
cambiar de servidor se vuelven a pedir las dos consultas al nuevo) y **99.8**
(`1.234,56` antes y después de elegir dólar).

**Qué quedó sin verificar:** 99.2, 99.3, 99.6 y 99.9; un central anterior a
`v4.8.0-beta.5` / `v4.12.0` (la tercera consulta de 99.4: `develop` ya tiene
`principal` y `decimales`), y el teléfono real.

---

## Bloque 100 — Moneda por módulo: recepción y factura de compras *(nuevo, sin probar)*

La recepción nueva y la factura del proveedor dejan de suponer que la moneda de
la casa es el guaraní: comparan con **la moneda de la empresa** (por id, no por
nombre) y la recepción arranca en la **moneda de COMPRAS** (`monedaDeModulo`,
que cae a la de la empresa si no hay configuración o el central es viejo).
Ninguna consulta compartida pidió campos nuevos.

Preparación: DevTools en **Network** (filtro `graphql`) y **Console**. Los casos
100.1 a 100.4 se prueban con la empresa en guaraníes y **sin configurar nada**:
tienen que dar lo mismo que antes. 100.5 y 100.6 piden un central con la rama de
moneda por módulo.

### 100.1 · Recepción nueva: arranca en guaraníes, sin cotización *(el que importa)*
1. Operaciones → Recepción → Nueva recepción, elegir sucursal y proveedor
2. Mirar la sección «4 · Moneda»

**Esperado:** la moneda elegida es **Guaraní** y **no** aparece el campo
Cotización. Igual que antes del cambio. Estado: ✅ (2026-10-29, contra el central de la rama con la copia de bodega).

### 100.2 · Recepción nueva: otra moneda pide cotización
1. En «Moneda de las notas» elegir **Dólar**

**Esperado:** aparece Cotización con la ayuda «Cuánto vale una unidad de esa
moneda en guaraníes…»; «Iniciar» queda deshabilitado hasta cargar una
cotización mayor que 0. Volver a Guaraní la oculta. Estado: ✅ (2026-10-29; probado que aparece y que «Iniciar» queda deshabilitado; la vuelta a Guaraní no se probó).

### 100.3 · Iniciar una recepción en guaraníes
1. Con Guaraní, agregar una nota e iniciar

**Esperado:** la recepción se crea; en Network la mutation sale con la moneda
guaraní y `cotizacion: 1`. Estado: ✅ (2026-10-29: recepción 68 con la nota 1 en guaraníes, cotización 1).

### 100.4 · Factura del proveedor en guaraníes
1. Compras → cargar una factura (KuDE) en guaraníes y abrir su revisión

**Esperado:** «Moneda» dice solo «GUARANI» (sin «· cotización»); los totales
salen sin decimales; el aviso de confirmar muestra el valor de la nota sin
decimales. Igual que antes. Estado: ✅ (2026-10-29, factura de prueba en PYG: «PYG» sin cotización, totales «Gs 290.400»; el aviso de confirmar no se miró en PYG).

### 100.5 · Con COMPRAS = dólar *(central con la rama de moneda por módulo)*
1. Configurar COMPRAS = USD y entrar de nuevo
2. Abrir una recepción nueva

**Esperado:** arranca en **Dólar** y pide cotización (la empresa sigue en
guaraníes). Elegir una nota con moneda propia la adopta, como antes. Estado: ✅ (2026-10-29, contra el central de la rama con la copia de bodega).

### 100.6 · Factura en dólares y empresa en guaraníes
1. Abrir la revisión de una factura en dólares

**Esperado:** «Moneda» dice «DOLAR · cotización N»; los totales llevan dos
decimales y el aviso de confirmar también. Estado: ✅ (2026-10-29: «USD · cotización 5.980», totales «US$ 48,56», aviso «por 48,56 US$»).

### 100.7 · Contra el central de hoy
1. Contra un central sin `monedaDeModulo`, repetir 100.1 y 100.2

**Esperado:** igual que 100.1 y 100.2; en Console, a lo sumo el aviso `[moneda]`
ya conocido del 99.4. Estado: ✅ (2026-10-29, contra `develop` en :8091: arranca en Guaraní y Dólar pide cotización; `monedaEmpresa`/`monedaDeModulo` rechazadas sin efecto visible).

---

## Bloque 101 — Moneda por módulo: precios y kiosco *(nuevo, sin probar)*

Los precios pasan a poder estar en otra moneda que la de la empresa. La moneda
de los precios que no están en la de la empresa se lee con una consulta **aparte**
(`preciosEnOtraMoneda`, una vez al entrar y otra tras guardar un precio) y el kiosco usa `convertirPreciosDesdeMobile` para los precios que
la tienen. Ninguna consulta compartida pidió campos nuevos: contra un central
viejo la lectura falla y todo queda como antes. Sin precios en otra moneda
(bodega) no cambia nada.

Preparación: DevTools en **Network** (filtro `graphql`) y **Console**. Los casos
101.1 a 101.3 y 101.8 se prueban con la empresa en guaraníes y **sin configurar
nada**: tienen que dar lo mismo que antes. 101.4 a 101.7 piden un central con la
rama de precios en moneda y PRECIOS = USD configurado.

### 101.1 · Precios en guaraníes: la pantalla igual que antes *(el que importa)*
1. Producto → Editar → una presentación → Precios

**Esperado:** los importes salen «₲ 12.000», sin decimales. **No aparece** el
selector «Moneda» al agregar un precio, ni contra un central nuevo: solo se muestra
si PRECIOS está en una moneda que no es la de la empresa o ya hay algún precio
en otra moneda. Estado: pendiente.

### 101.2 · Guardar un precio en guaraníes no manda moneda
> Bloqueado hasta #135 (ningún precio era editable): ver el bloque 102.
1. Editar un precio, cambiar el importe y Guardar; mirar la mutation en Network

**Esperado:** `savePrecioPorSucursal` sale **sin** la clave `monedaId` y responde
bien. Lo mismo con «Desactivar» y «Marcar principal». Estado: pendiente.

### 101.3 · Kiosco en guaraníes
1. Entrar al kiosco de precios y escanear un producto

**Esperado:** el precio sale en guaraníes, grande, y debajo reales y dólares. En Network, la conversión usa
`convertirPreciosMobile` (no `convertirPreciosDesdeMobile`). Estado: pendiente.

### 101.4 · Precio nuevo en dólares *(central con precios en moneda)*
1. Con PRECIOS = USD (o con algún precio ya en dólares), en Precios, «Agregar precio»: elegir tipo, **Moneda = Dólar**, cargar 4,39

**Esperado:** el campo toma el símbolo «US$» y acepta dos decimales; tras Agregar,
la fila dice «US$ 4,39» y la mutation lleva `monedaId` del dólar. Estado: pendiente.

### 101.5 · La moneda por defecto es la del módulo PRECIOS
1. Con PRECIOS = USD, abrir «Agregar precio» sin tocar el selector

**Esperado:** «Moneda» arranca en Dólar. Con PRECIOS = guaraní arranca en
Guaraní. Elegir Guaraní con PRECIOS = USD y agregar: la mutation manda el
`monedaId` del guaraní (si no, quedaría en dólares). Estado: pendiente.

### 101.6 · Editar un precio en dólares conserva la moneda
> Bloqueado hasta #135: ver el bloque 102.
1. Editar el precio del 101.4 (4,39 → 4,50) y Guardar; luego Desactivar y Activar

**Esperado:** sigue en «US$», con dos decimales, y cada mutation lleva el mismo
`monedaId`. Estado: pendiente.

### 101.7 · Kiosco con un precio en dólares
1. Escanear el producto del 101.4 en el kiosco

**Esperado:** «Buscando…» y después el guaraní convertido en grande, reales, y «US$ 4,50» **tal como está cargado**, sin
pasar antes por otro importe; en Network, `convertirPreciosDesdeMobile` con `monedaOrigenId` del dólar y ninguna consulta
de moneda por producto. Estado: ver el bloque 125.

### 101.8 · Contra el central de hoy
1. Contra un central sin precios en moneda, repetir 101.1 a 101.3

**Esperado:** igual que antes; en Console, a lo sumo el rechazo de `preciosEnOtraMoneda`
(una sola vez, al entrar), sin efecto visible. Estado: pendiente.

### 101.9 · Guardar en otra moneda con un escritorio viejo configurado
1. Con `cliente.desktop.version_minima` sin configurar, guardar un precio nuevo en dólares

**Esperado:** aparece un aviso claro («No se puede guardar el precio en esa moneda
todavía…») sin el texto técnico `VERSION_MINIMA:`, y el precio no se crea.
Estado: pendiente.

---

## Bloque 102 — Precios: se editan los generales del central *(nuevo, #135)*

El central guarda todo precio en su propia sucursal (0 = SERVIDOR). Hasta #135 la
pantalla solo dejaba editar los de la sucursal de la sesión, así que no se podía
editar ninguno. Ahora se editan los **generales** (los de la sucursal del
central) y los de una sucursal concreta quedan de solo lectura. Con un usuario
con `EDITAR PRODUCTOS` y `EDITAR PRECIOS`, en Producto › Editar › Presentación ›
Precios.

### 102.1 · Los precios generales se pueden editar *(el que importa)*
1. Abrir los precios de una presentación cualquiera

**Esperado:** los precios aparecen en «Precios de todas las sucursales» con sus
botones (editar, desactivar, marcar principal). No aparecen en «Precios de una
sucursal». Estado: pendiente.

### 102.2 · Editar un precio
1. Editar el importe de un precio y Guardar; mirar la mutation en Network

**Esperado:** se guarda, la lista lo muestra con el importe nuevo y la mutation
lleva `sucursalId: 0` (la del precio). Estado: pendiente.

### 102.3 · Agregar un precio
1. En «Agregar precio» elegir un tipo que no tenga precio y cargar un importe

**Esperado:** el precio nuevo aparece enseguida en «Precios de todas las
sucursales», editable. El combo ya no ofrece ese tipo. La mutation lleva la
sucursal de la sesión (el central la guarda en la suya). Estado: pendiente.

### 102.4 · Marcar principal
1. En una presentación con dos precios, marcar como principal el que no lo es

**Esperado:** el anterior deja de ser principal y el elegido pasa a serlo; ningún
aviso de error. Estado: pendiente.

### 102.5 · Si el central no dice su sucursal
1. En DevTools › Network, bloquear las requests a `/graphql` que contengan
   `sucursalActual` (o cortar la red justo al abrir la pantalla) y abrir los precios
2. Desbloquear y tocar «Reintentar»

**Esperado:** en el paso 1, el aviso «No se pudo saber qué precios son
generales», sin «Agregar precio» y con los precios de solo lectura; no aparece un
aviso flotante aparte. En el paso 2 se habilita todo. Estado: pendiente.

### 102.6 · Un precio de una sucursal concreta
1. Si alguna presentación tiene un precio cargado en una sucursal (no en
   SERVIDOR), abrirla

**Esperado:** aparece en «Precios de una sucursal», con el nombre de la
sucursal y la ayuda «Solo de lectura: al guardarlo desde acá pasaría a valer
para todas las sucursales», sin botones. Si no hay ninguno, marcar «sin datos».
Estado: pendiente.

---

## Bloque 103 — Precios: la moneda de un precio inactivo *(nuevo, #137)*

La lista de precios en otra moneda del central trae solo los activos. Hasta #137
un precio en dólares inactivo se mostraba en guaraníes y, al editar su importe,
cargar 30.000 «guaraníes» los guardaba como 30.000 US$. Necesita un central con
precios en moneda (alpha) y un precio en dólares inactivo.

### 103.1 · Un precio en dólares inactivo se ve en dólares *(el que importa)*
1. Desactivar un precio en dólares y volver a abrir los precios de esa presentación

**Esperado:** el precio inactivo sigue mostrándose en «US$», con dos decimales.
Estado: pendiente.

### 103.2 · Editar el importe de un precio en dólares inactivo
1. En el precio del 103.1, «Editar»: el campo muestra «US$»
2. Cambiar el importe y Guardar; mirar la mutation en Network

**Esperado:** la mutation lleva `monedaId` del dólar y el precio sigue en US$ con
el importe nuevo. Estado: pendiente.

### 103.3 · Si no se pudo leer la moneda
1. En DevTools › Network, bloquear las requests a `/graphql` que pidan
   `presentaciones` con `moneda` (o cortar la red al abrir la pantalla)

**Esperado:** el precio inactivo muestra el número sin símbolo y «Moneda sin
confirmar», su «Editar» está deshabilitado con la explicación debajo, y arriba
aparece «No se pudo leer la moneda de los precios» con «Reintentar». «Activar»
sigue andando y el precio queda en dólares. Al reintentar con la red, todo vuelve
a la normalidad. Estado: pendiente.

### 103.4 · Contra un central sin precios en moneda
1. Repetir 102.1 contra bodega o farmacia

**Esperado:** igual que antes: ningún precio dice «Moneda sin confirmar» y todo
se edita en guaraníes. Estado: pendiente.

---

## Bloque 104 — Precios y kiosco: la lista de monedas sin respuesta *(nuevo, #139)*

Al entrar, la app lee qué precios están en otra moneda. Hasta #139, si esa
lectura fallaba por la red, la app la tomaba como «central viejo» y mostraba
todos los precios en dólares como guaraníes. Ahora distingue «el central no la
tiene» de «no respondió». Necesita un central con precios en moneda (alpha) y
cortar la red con DevTools.

### 104.1 · Precios con la lista cortada *(el que importa)*
1. En DevTools › Network, bloquear las requests a `/graphql` que pidan
   `preciosEnOtraMoneda` y volver a entrar (o recargar)
2. Abrir los precios de un producto con un precio en dólares

**Esperado:** los precios se ven en su moneda (los lee la consulta del producto),
pero «Agregar precio» dice «No se pudo saber en qué moneda se cargan los
precios» con «Reintentar». Estado: pendiente.

### 104.2 · Precios con todo cortado
1. Además del 104.1, bloquear la consulta del producto con `moneda`

**Esperado:** aviso «No se pudo saber en qué moneda están los precios» con
«Reintentar»; todos los precios dicen «Moneda sin confirmar» y su «Editar» está
deshabilitado; «Activar/Desactivar» siguen andando. Al desbloquear y tocar
«Reintentar», todo vuelve a la normalidad. Estado: pendiente.

### 104.3 · Kiosco con la lista cortada
1. Con el bloqueo del 104.1, entrar al kiosco y escanear un producto en dólares
2. Desbloquear y volver a escanear

**Esperado:** en los dos pasos se muestra en US$: con la lista cortada, el kiosco
pregunta por ese producto (#209). Un producto en guaraníes también sale bien.

### 104.4 · Contra un central sin precios en moneda
1. Repetir 102.1 y el kiosco contra bodega o farmacia

**Esperado:** igual que antes: todo en guaraníes, sin avisos nuevos.
Estado: pendiente.

### 104.5 · El central falla en vez de no responder *(#209, el que importa)*
1. Hacer que `preciosEnOtraMoneda` responda 200 con `errors` desde que se entra
   (por ejemplo «Exception while fetching data…»); repetir con un 401
2. Mirar un producto en dólares en el kiosco, la ficha, el buscador y Precios

**Esperado:** kiosco, ficha y Precios, en US$. El buscador, «Moneda sin
confirmar». **Nunca «₲ 6»**. En Precios no se puede agregar uno hasta «Reintentar».

### 104.6 · Fallan la lista y la consulta del producto
1. Como 104.5, y que falle también la consulta del producto con `moneda`
2. Dejar de hacerlas fallar y repetir, sin recargar

**Esperado:** en 1, el kiosco dice «No se pudo confirmar el precio. Probá de
nuevo.»; ficha y Precios, «Moneda sin confirmar», sin poder editar el importe. En
2, todo vuelve a la normalidad.

> Chrome, 2027-01-02 (central alpha local, con la respuesta alterada): 104.3, 104.5 y 104.6 ✅; el 104.3, con error del
> central en vez de corte. También un central viejo simulado: todo en guaraníes, como siempre.

---

## Bloque 105 — Kiosco: un precio principal en otra moneda *(nuevo, #142)*

El central entrega el precio principal con el id de la presentación (central
#605), así que el kiosco no encontraba su moneda y mostraba en guaraníes un
precio en dólares. Necesita un central con precios en moneda (alpha) y un
producto con el precio principal en dólares.

### 105.1 · Kiosco con el precio principal en dólares *(el que importa)*
1. Entrar al kiosco y escanear el producto

**Esperado:** el precio se muestra en «US$» con dos decimales, no en «₲».
Estado: pendiente.

### 105.2 · Kiosco con el precio en guaraníes
1. Escanear un producto con el precio principal en guaraníes

**Esperado:** igual que antes, en «₲». Estado: pendiente.

### 105.3 · El mismo importe en la ficha y el buscador
1. Abrir la ficha del producto y buscarlo por texto

**Esperado:** el mismo importe que antes del cambio (este arreglo no cambia
qué precio se muestra, solo de cuál se toma la moneda). Estado: pendiente.

## Bloque 106 — Marcación facial: el motor en wasm y los umbrales del desktop *(nuevo, #144)*

El reconocimiento corría en WebGL, y en la GPU de algunos celulares Android la
red devolvía casi el mismo vector para cualquier cara. Ahora corre en wasm, como
el desktop. Hace falta un **Android** (idealmente uno de gama baja) y, para
106.5, un central con el PR del enrolamiento roto. Antes de empezar: actualizar
la app desde «Mi cuenta → Aplicación».

### 106.1 · El motor arranca en wasm *(el que importa)*
1. En un Android, abrir «Registrar mi rostro» con Chrome conectado por `chrome://inspect`
2. Esperar a que diga que está listo
3. En la consola: buscar avisos `[ReconocimientoFacial]`

**Esperado:** no aparece «wasm no arrancó: se usa WebGL». En la pestaña Network
se bajan `face-models/tfjs-wasm/*.wasm`. Estado: pendiente.

### 106.2 · Enrolar desde Android y marcar
1. Con una persona **sin** rostro registrado, registrarlo desde el Android
2. Marcar entrada con «Marcación» en el mismo teléfono

**Esperado:** el registro se guarda y la marcación verifica al primer intento,
mirando de frente. Estado: pendiente.

### 106.3 · Otra persona no pasa por vos
1. Con la sesión de la persona de 106.2, que **otra** persona se ponga frente a la cámara en «Marcación»

**Esperado:** «No te reconocimos» o «El rostro reconocido no es el tuyo». No se
marca con rostro. Estado: pendiente.

### 106.4 · Kiosco: dos compañeros parecidos
1. En el kiosco de marcación, que pasen dos personas enroladas, una por vez

**Esperado:** cada una se identifica con su nombre. Si alguna da «No estamos
seguros de quién sos», anotar quién y con qué luz: puede ser el margen nuevo
(0,05) o una galería vieja hecha en WebGL. Estado: pendiente.

### 106.5 · El central rechaza un enrolamiento roto
1. Con una PWA **vieja** (anterior a este cambio) en un Android de gama baja, registrar un rostro

**Esperado:** el central lo rechaza con «Este dispositivo no generó un rostro
confiable…» y no se guarda. Si no hay un teléfono que lo reproduzca, marcar
como no verificable. Estado: pendiente.

### 106.6 · Tiempo de la foto
1. En un Android de gama baja, marcar con rostro y contar desde el «1» de la cuenta regresiva hasta el resultado

**Esperado:** menos de 3 s. Wasm es más lento que la GPU; si tarda más, anotar
el modelo del teléfono. Estado: pendiente.

## Bloque 107 — Mis finanzas: el crédito en la otra empresa *(nuevo, sin probar)*

Un funcionario puede tener convenio en la bodega y en la farmacia. Mis finanzas
muestra, debajo del crédito propio, el de la otra empresa: el central lo consulta
al central de la otra empresa por el CI de la persona en sesión. Necesita el
central con `convenioOtraEmpresa` y, en su servidor, las variables
`CONVENIO_REMOTO_*` cargadas. Sin ellas la sección no aparece.

### 107.1 · Con convenio en las dos *(el que importa)*
1. Entrar con un funcionario que tenga convenios abiertos en las dos empresas
2. Abrir «Mis finanzas»

**Esperado:** aparecen «Crédito» y «Crédito en Bodega» (o «en Farmacia»), cada una
con límite, utilizado y disponible. Los números de la otra empresa coinciden con
los que ve esa persona entrando a la PWA de esa empresa. Estado: pendiente.

### 107.2 · Sin convenio en la otra empresa
1. Entrar con alguien que no es cliente en la otra empresa

**Esperado:** no aparece la sección de la otra empresa, ni vacía ni en cero.
Estado: pendiente.

### 107.3 · Cliente solo en la otra empresa
1. Entrar con alguien que no es cliente acá pero sí allá

**Esperado:** «No tenés convenio» para la empresa propia y, arriba, «Crédito en …»
con los números de la otra. Estado: pendiente.

### 107.4 · La otra empresa no responde
1. Con el central de la otra empresa caído (o con el token mal cargado), abrir «Mis finanzas»

**Esperado:** en menos de ~10 s aparece «No se pudo consultar el crédito de la
otra empresa» con «Reintentar». El crédito y la lista propios cargan igual. Sin
toast de error. Estado: pendiente.

### 107.5 · CI escrito distinto en cada base
1. Entrar con alguien cuyo CI esté guardado con puntos en una base y sin puntos en la otra

**Esperado:** la sección de la otra empresa no aparece. Es una limitación
conocida: se busca el CI exacto para no mostrar nunca el crédito de otra persona.
Estado: pendiente.

---

## Bloque 108 — Mis finanzas: el chip «Abierto» en azul *(probado en Chromium)*

### 108.1 · El color del chip
1. Entrar con un funcionario que tenga convenios abiertos y alguno finalizado
2. Abrir «Mis finanzas», pestaña de la lista y después **Historial**

**Esperado:** el chip «Abierto» sale **azul** (el mismo azul que «En tránsito» o
«Parcial»), no gris; «Finalizado» sigue verde. En modo oscuro el azul es claro y
se lee sobre el fondo. Estado: ✅ probado 15/11 contra alpha con MR (6 abiertos,
19 finalizados), en Abiertos e Historial, en oscuro (#64b5f6 sobre #1a2836) y en
claro (#1565c0 sobre #e8eff8).

---

## Bloque 109 — Ficha del producto: cada precio en su moneda (#148) *(probado en Chromium)*

Necesita un central con la moneda de los precios (`PrecioPorSucursal.moneda`, V260.5: hoy solo alpha / `develop`).
Contra beta y prod todo sigue en ₲, como antes.

### 109.1 · Un precio en dólares *(el que importa)*
1. Buscar › 7840058000675 (COCA COLA 1.5 L, con PROMOCION en USD) › ⋮ › **Ver ficha del producto**

**Esperado:** «PROMOCION (principal)» dice **US$ 5,85** (con centavos), igual que en Editar producto › Precios y
en el kiosco. Los precios en guaraníes del mismo producto siguen en ₲ y sin decimales. Estado: ✅ 15/11 contra alpha
local con MR, por link directo: «US$ 5,85» y «UNITARIO ₲ 13.000».

### 109.2 · Un producto todo en guaraníes
1. Abrir la ficha de un producto sin precios en otra moneda

**Esperado:** todo en ₲, sin decimales, sin el chip «Moneda sin confirmar». Igual que antes del cambio. Estado: ✅
15/11, ACTOCEF 500 (producto 1): «₲ 107.800» y «₲ 92.000».

### 109.3 · Un precio inactivo en dólares
1. En Editar producto › Precios, desactivar un precio en USD
2. Volver a la ficha

**Esperado:** el inactivo sigue diciendo **US$**, no ₲. Estado: ✅ 15/11 con un inactivo que ya existía en alpha (CHICLE
ZOAH MENTA, producto 11295): «US$ 4,39» sin tocar datos.

### 109.4 · Recargar estando en la ficha
1. Con la ficha del 109.1 abierta, recargar la página (o abrir el link `/producto/<id>` directo)

**Esperado:** nunca se ve «₲ 6». Puede verse un instante el número solo con «Moneda sin confirmar», y enseguida
«US$ 5,85».
Estado: ⚠️ 15/11, forzado en memoria (lista sin llegar → «5,85 Moneda sin confirmar», sin ₲); falta mirarlo
recargando en un teléfono con red lenta.

### 109.5 · Sin red al abrir la ficha
1. Entrar a la app, cortar la red (modo avión o DevTools › Offline) después de que cargue la ficha de otro producto
2. Abrir la ficha del 109.1 desde el historial del navegador o con la red cortada al pedir la moneda

**Esperado:** si la moneda no se pudo confirmar, el precio sale **sin símbolo** con el chip «Moneda sin
confirmar»; nunca «₲ 6». Con la red de vuelta, al reabrir la ficha sale «US$ 5,85». Estado: ✅ 15/11 cortando por
parche de XHR solo la lectura por producto: el activo sale «US$» por la sesión y el inactivo «Moneda sin confirmar».

## Bloque 110 — Buscador: el precio de cada presentación en su moneda (#152)

Necesita un central con la moneda de los precios (`PrecioPorSucursal.moneda`, V260.5: hoy solo alpha / `develop`).
Contra beta y prod todo sigue en ₲ una vez que la app sabe que el central no la tiene (menos de un segundo al
entrar).

### 110.1 · Un precio en dólares en la card *(el que importa)*
1. Buscar › 7840058000675 (COCA COLA 1.5 L, con PROMOCION en USD) › tocar la card para abrir las presentaciones

**Esperado:** la presentación dice **US$ 5,85**, no «₲ 6». Estado: ✅ 17/11 contra alpha local con MR: «US$ 5,85».

### 110.2 · Un producto todo en guaraníes
1. Buscar un producto sin precios en otra moneda (ACTOCEF 500) y abrir la card

**Esperado:** el precio en ₲, sin decimales y sin el chip «Moneda sin confirmar», igual que antes. Estado: ✅ 17/11:
«₲ 107.800».

### 110.3 · Un pesable con el precio en dólares
1. Escanear (o escribir) el código de balanza de un producto cuyo precio por kilo está en USD

**Esperado:** «× **US$** … por kg» y el total en US$ **con centavos** (0,5 kg × 5,85 = US$ 2,93), nunca en ₲.
Estado: ✅ 17/11, forzado: alpha no tiene pesables con precio; `codigoPorCodigo` respondido por parche de XHR con el
precio real 15205 (USD) → «× US$ 5,85 por kg», «Total US$ 2,93». Falta con un pesable real en USD.

### 110.4 · Un pesable en guaraníes
1. Escanear el código de balanza de un producto en ₲ (bodega)

**Esperado:** igual que antes: precio por kilo y total en ₲, sin decimales. Estado: ✅ 17/11, forzado igual que el
110.3: «₲ 32.000 por kg», «Total ₲ 48.000»; 12.345 × 0,5 kg redondea a «₲ 6.173», como antes.

### 110.5 · Sin saber la moneda
1. Entrar con la red lenta o cortada al cargar la app y buscar el producto del 110.1

**Esperado:** el precio sale **sin símbolo** con el chip «Moneda sin confirmar»; nunca «₲ 6». Con la red de vuelta,
al buscar de nuevo sale «US$ 5,85». Estado: ✅ 17/11 cortando por parche de XHR solo la lista de la sesión: la card
«5,85 Moneda sin confirmar» y el pesable «5,85 … 2,93 Moneda sin confirmar»; con la red de vuelta, la búsqueda
siguiente vuelve a pedir la lista y sale «US$ 5,85».

### 110.6 · El kiosco sigue igual
1. Kiosco › escanear 7840058000675

**Esperado:** el precio en US$, como antes del cambio. Estado: ✅ 17/11: «US$ 5,85».

---

## Bloque 111 — Marcación facial: poca luz y contraluz *(nuevo, sin probar en un teléfono)*

Con poca luz o con una ventana atrás, el kiosco decía «No te reconocimos. Poné la cara frente a la cámara» o «Tiene que
ser un rostro real» a una persona enrolada. Ahora, si la cara está oscura, el frame se aclara según la luz **de la
cara** antes de describirla. Los umbrales no cambiaron. Ver «Poca luz y contraluz» en
[`docs/modulos/marcacion.md`](modulos/marcacion.md).

### 111.1 · Contraluz *(el que importa)*
1. Kiosco de marcación › parado de espaldas a una ventana con luz fuerte › Empezar

**Esperado:** reconoce a la persona y ofrece marcar. Antes fallaba con «No te reconocimos…» o «Tiene que ser un
rostro real».

### 111.2 · Habitación con poca luz
1. Apagar la luz principal y dejar solo una lámpara lejos › Kiosco › Empezar

**Esperado:** reconoce a la persona. Si está muy a oscuras (casi no se ve la cara en pantalla) puede seguir fallando:
ahí el aviso pide más luz y se acepta.

### 111.3 · Luz normal: nada cambió
1. Kiosco con buena luz › Empezar, tres veces seguidas

**Esperado:** reconoce igual que antes, sin demora visible.

### 111.4 · La marcación propia (1:1) con poca luz
1. Mi trabajo › Marcación › Marcar con rostro, en la misma penumbra del 111.2

**Esperado:** pasa la verificación sin pedir «Tomar otra foto».

### 111.5 · Registrar el rostro con poca luz
1. Mi cuenta › Registrar rostro, en penumbra, las capturas pedidas

**Esperado:** toma las capturas sin decir «No se detectó un rostro» en cada una.

### 111.6 · Una foto sigue sin pasar
1. Kiosco › mostrar a la cámara una foto de una persona enrolada en otro celular, con la pantalla al mínimo de brillo

**Esperado:** no marca: «Tiene que ser un rostro real» o «No te reconocimos».

## Bloque 112 — Marcación facial: el tope de intentos del central *(probado en Chromium, 2026-11-30)*

El central cuenta los intentos de reconocimiento facial por sesión y, pasado un tope, responde «Demasiados intentos
de verificación facial…». Antes la PWA lo tomaba como un corte: el
kiosco decía «No se pudo consultar al central» y la marcación propia seguía sin la segunda opinión. Ahora las dos
muestran el aviso y no marcan. Un corte de red real sigue igual que antes.

Hace falta un central local con el tope agotado para esa sesión (cómo agotarlo rápido: pedírselo a sistemas).
Reiniciar el central lo pone en cero.

### 112.1 · Kiosco con el tope agotado
1. Kiosco de marcación › Marcar › foto

**Esperado:** no marca; abajo de la cámara dice «Demasiados intentos de verificación facial. Espere unos minutos e
intente de nuevo.», con *Intentar de nuevo* y *Cancelar*. No dice «No se pudo consultar al central».

### 112.2 · Marcación propia con el tope agotado
1. Marcación › Marcar con rostro, con una persona enrolada que pasa el 1:1

**Esperado:** el diálogo no cierra como verificado: muestra el mismo aviso, con *Tomar otra foto* y *Cancelar*.

### 112.3 · Sin tope, todo como antes
1. Reiniciar el central › Marcación › Marcar con rostro

**Esperado:** verifica y cierra; la marcación lleva la similitud del central.

### 112.4 · Un corte sigue sin bloquear
1. Marcar con rostro con el central apagado justo después del 1:1 *(lo cubre `marcacion-captura-facial.spec`)*

**Esperado:** verifica igual, sin la similitud del central.

---

## Bloque 113 — Buscadores de usuarios y personas con consultas acotadas *(probado en Chromium, 2026-11-30)*

Los buscadores de usuario y de persona, y la segunda opinión de la marcación propia, piden al central solo lo de
elegir: id, nombre y el final del documento («•••123»). Contra un central que todavía no tiene esas consultas usan
las de antes, sin que se note. Hace falta el central con el PR de consultas acotadas para 113.1 a 113.5.

En Chromium (2026-11-30, contra un central local con el PR y contra alpha sin él) se probó el buscador de
beneficiario de caja chica por pantalla, y los buscadores de usuario y de acompañante y la segunda opinión llamando
al método de cada pantalla (sin cámara). **Sin verificar por pantalla:** el diálogo de asignar chofer y su
acompañante (hace falta una transferencia en preparación), el buscador de solicitante por texto (en la base de prueba
todos los destinos tenían cajeros con caja abierta) y la marcación propia con la cámara real.

### 113.1 · Asignar chofer
1. Transferencia en preparación › Asignar chofer › buscar «ri»

**Esperado:** lista de usuarios con su nombre; elegir uno lo asigna como siempre. Al abrir, sin texto, no lista a
nadie: el campo pide 2 letras o más (antes traía a todos los usuarios).

### 113.2 · Nueva transferencia: el usuario
1. Transferencias › Nueva › buscar un usuario por nombre

**Esperado:** aparece con su nombre y se elige igual que antes.

### 113.3 · Acompañante: documento parcial *(el que importa)*
1. Asignar chofer › Agregar acompañante › buscar por nombre
2. Abrir el buscador sin escribir nada

**Esperado:** cada fila muestra el documento como «•••123», nunca entero. Sin texto aparece el principio de la lista
y **no** ofrece «Cargar más». Buscar por un pedazo del documento no encuentra a nadie; por nombre sí.

### 113.4 · Caja chica: el beneficiario
1. Caja chica › Nueva › Elegir beneficiario (persona) › guardar la solicitud

**Esperado:** la persona elegida queda como beneficiaria en el detalle.

### 113.5 · Marcación propia con rostro
1. Marcación › Marcar con rostro, con una persona enrolada

**Esperado:** verifica y cierra; la marcación lleva la similitud del central, igual que antes.

### 113.6 · Contra un central sin las consultas nuevas
1. Repetir 113.1, 113.3 y 113.5 contra un central sin el PR (por ejemplo alpha antes de publicarlo)

**Esperado:** todo funciona igual, con el documento completo en el acompañante (la consulta de antes). Sin ningún
aviso de error.

---

## Bloque 114 — Precio reservado para clientes: el público no lo ve *(sin probar)*

Un precio se puede reservar para ciertos clientes desde la ficha del producto del escritorio: solo se cobra por
convenio o con factura a esos clientes. La PWA nunca lo muestra como «el precio» de una presentación. Hace falta el
central con la rama `feat/precio-reservado-cliente` (campo `reservado`): **contra un central sin ella el buscador, la
ficha y el kiosco fallan al cargar el producto**, así que se publica primero el central.

Preparación: en el escritorio, un producto con una presentación que tenga su precio principal y otro precio más
barato reservado para un cliente.

### 114.1 · Kiosco
Escanear el producto en el kiosco.
**Esperado:** muestra el precio principal, nunca el reservado.

### 114.2 · Presentación con solo precios reservados
Dejar una presentación cuyo único precio activo no principal esté reservado (y sin principal), y buscarla.
**Esperado:** la card no muestra importe para esa presentación; no muestra el reservado.

### 114.3 · Edición de precios
Abrir la edición del producto → precios de esa presentación.
**Esperado:** el precio reservado sigue en la lista y se puede editar, como siempre.

---

## Bloque 115 — Marcación: el GPS encendido desde que se abre la pantalla *(sin probar en un teléfono)*

Antes, al tocar «Marcar», el GPS se prendía de cero **después** de la verificación facial: se descartaban las
primeras lecturas y quedaban unos 6 s para juntar dos buenas, así que muchas marcaciones salían con «Ubicación
aproximada». Ahora el GPS se enciende al abrir la pantalla (la personal y el kiosco), se apaga en segundo plano y al
salir, y al marcar usa las lecturas de los últimos 20 s. En el kiosco, además, **cada marcación refresca la
posición** —antes era la de la apertura— sin demorar a la persona. Solo PWA: no depende del central.

⚠️ En Chrome de PC con la ubicación fijada en DevTools → Sensors siempre da ±1 m: estos casos son en un **teléfono
real** (uno Android y un iPhone), adentro de la sucursal.

### 115.1 · Marcar sin «Ubicación aproximada» *(el que importa)*
1. Mi trabajo › Marcación › esperar a que aparezca la sucursal › Marcar › verificar el rostro

**Esperado:** después de la cara la marcación se registra enseguida, sin quedarse buscando la ubicación ni mostrar
«Ubicación aproximada». Repetir 3 veces en Android y 3 en iPhone.

### 115.2 · Volver de segundo plano
1. Con Marcación abierta, ir a otra app 1 minuto › volver › Marcar

**Esperado:** la ubicación se recalcula sola al volver y la marcación sale igual que en 115.1.

### 115.3 · El GPS se apaga al salir
1. Abrir Marcación › volver a Inicio › mirar el indicador de ubicación del teléfono (ícono en la barra de Android;
   flecha en iPhone)

**Esperado:** a los pocos segundos de salir, el indicador desaparece. No queda la ubicación en uso con la app en otra
pantalla.

### 115.4 · Permiso negado
1. Quitar el permiso de ubicación al sitio › abrir Marcación

**Esperado:** dice «Revisá el permiso», igual que antes; no se puede marcar.

### 115.5 · Kiosco: cada marcación con su posición
1. Kiosco › marcar dos personas seguidas › en el escritorio, mirar `precision_gps`, `latitud` y `longitud` de las
   dos marcaciones

**Esperado:** las dos marcaciones salen sin demora extra y tienen posiciones distintas (aunque sea por centímetros).
Antes eran idénticas a la de la apertura.

### 115.6 · Kiosco: la fila no se demora
1. Kiosco › cinco marcaciones seguidas

**Esperado:** cada una tarda lo mismo que antes del cambio (cuenta de 3 s + foto + saludo); la sección «Dónde estás»
nunca pasa a «Buscando la ubicación…» mientras alguien marca.

---

## Bloque 116 — Notificaciones: el aviso para activar el push al entrar *(sin probar en un teléfono)*

El permiso de push solo se pedía desde Mi cuenta y casi nadie lo activaba: de 157 clientes de convenio con usuario,
56 tenían el push activo (bodega, 2026-12-04). Ahora, al entrar a Inicio, un aviso pregunta «Activar notificaciones»
con dos botones: **Activar** y **No activar**. El permiso **se pide solo al tocar Activar**, nunca al cargar. Va
junto con el central de la issue #718, que además hace que la notificación llegue a la bandeja aunque no haya push;
el aviso funciona igual contra un central viejo.

⚠️ El service worker no corre en `ng serve` (ahí Activar dice que en desarrollo no se puede): estos casos van sobre
un build (alpha) y en un **teléfono real**.

### 116.1 · Activar al entrar *(el que importa)*
1. En un Android, con la app instalada y sin haber activado nunca los avisos, entrar

**Esperado:** al llegar a Inicio aparece el aviso «Activar notificaciones» con Activar / No activar. El navegador
**no** pide permiso todavía.

2. Tocar «Activar» › aceptar el permiso del navegador

**Esperado:** el aviso se cierra y sale «Vas a recibir avisos aunque la app esté cerrada.». En Mi cuenta dice
«Activados en este dispositivo».

### 116.2 · El aviso llega con la app cerrada
1. Con 116.1 hecho, cerrar la app › desde el POS hacer una venta a crédito a ese cliente

**Esperado:** llega el aviso «COMPRA A CRÉDITO REGISTRADA»; tocarlo abre Mis finanzas.

### 116.3 · Ya activado, no pregunta
1. Cerrar y volver a abrir la app en el mismo teléfono

**Esperado:** no aparece el aviso.

### 116.4 · «No activar»
1. En otro teléfono sin activar › entrar › «No activar» › ir a otra pantalla y volver a Inicio › cerrar y abrir la app

**Esperado:** el aviso no vuelve (deja de preguntar 7 días en ese aparato). Mi cuenta sigue ofreciendo «Activar».

### 116.5 · Una vez por apertura
1. En un teléfono sin activar › entrar › cerrar el aviso tocando fuera › ir a otra pantalla y volver a Inicio

**Esperado:** no vuelve a preguntar hasta la próxima vez que se abra la app.

### 116.6 · Permiso bloqueado e iPhone
1. Bloquear las notificaciones del sitio › abrir la app
2. En Safari de un iPhone, sin instalar la app › entrar

**Esperado:** en los dos casos no aparece el aviso; Mi cuenta explica qué hacer. Con la app instalada en el iPhone y
abierta desde el ícono, el aviso aparece y Activar pide el permiso como en 116.1.

### 116.7 · Sin push, igual en la bandeja *(necesita el central con #718)*
1. Con un cliente que **no** activó los avisos › venta a crédito en el POS › entrar a la PWA con ese cliente ›
   Notificaciones

**Esperado:** la compra a crédito está en la bandeja, aunque no llegó ningún push. Antes no aparecía en ningún lado.

---

## Bloque 117 — Inventario con decimales y «Sin registrar» de venta con tarjeta *(necesita el central con #164)*

Issue #164, dos arreglos. **Inventario:** «Cantidad exacta» / «Modificado» ya no los calcula la PWA; los pone el
central al guardar el renglón, comparando lo contado (en unidades) contra el sistema **con tolerancia**. Antes, con
productos pesables, `0,1 × 3` daba `0,30000000000000004` y el renglón quedaba «Modificado» aunque coincidiera. El
margen es **medio milésimo**, el mismo en el central y en la diferencia que muestra la carga: el stock llega como
`Float` de 4 bytes (8,117 viaja como `8.116999626159668`) y la carga mostraba «+0,00» y lo contaba «con diferencia».
**Venta con tarjeta:** si falla la consulta de pendientes, «Sin registrar» muestra «—» en vez de «0».

⚠️ **Se publica primero el central.** Contra un central viejo la PWA ya no manda las marcas: lo contado se guarda
bien, pero en la revisión el renglón queda «Sin revisar».

### 117.1 · Un pesable que coincide queda exacto *(el que importa)*
1. En un inventario abierto, un producto pesable cuyo stock en el sistema tenga decimales (por ejemplo 0,3 kg)
2. Contarlo con el mismo valor › guardar › ir a la revisión del supervisor

**Esperado:** el renglón dice **«Cantidad exacta»**, no «Modificado». En la carga la diferencia del renglón es
**0** (no «+0,00») y no suma a «con diferencia».

### 117.2 · Una diferencia de un gramo sigue siendo diferencia
1. Mismo producto, contar 0,299 › guardar › revisión

**Esperado:** **«Modificado»**.

### 117.3 · En cajas contra unidades
1. Un producto contado en una presentación x6, con 12 unidades en el sistema › contar 2 › guardar › revisión

**Esperado:** «Cantidad exacta». Contar 3 da «Modificado».

### 117.4 · Venta con tarjeta: el contador
1. Con una caja abierta › Venta con tarjeta

**Esperado:** «Sin registrar» muestra el número de cupones pendientes (0 si no hay ninguno).

2. Con la consulta fallando (DevTools › Network › bloquear el pedido `countVentasTarjetaSinRegistrar`, o el central
   caído después de cargar la caja) › volver a entrar

**Esperado:** «Sin registrar: —», no «0». La pantalla no muestra un error por esto.

> Caja gris en Chrome, 2026-12-06 (bodega3 local): 117.1 con el chorizo picante 8,117 ✅; 1234,567 contra el stock
> como `Float` → exacta y 1234,566 → modificado ✅ (por mutation, no hay pesables tan grandes en la sucursal 3);
> 117.4 «0» con la consulta sana y «—» bloqueándola ✅. **Sin probar en el teléfono ni 117.3 en pantalla** (lo cubre
> el test del central).
>
> ⚠️ Para entrar a Venta con tarjeta el usuario necesitó un rol de Tesorería: `configuracionVentaTarjeta` llama a
> `seg.requireVer()` y el guard de la PWA la consulta en cada entrada. Un cajero con solo `VENTA TOUCH` rebota a
> Operaciones. No es de esta issue.

---

## Bloque 118 — Inventario: los pesables con los gramos *(issue #170)*

Las cantidades de los productos de balanza se mostraban con 2 decimales: el stock 8,117 kg se veía «8,12» y un gramo
de diferencia «−0,00» al lado de «Modificado». Ahora carga, revisión y detalle muestran 3 decimales en los pesables;
los productos por unidad siguen enteros. Solo PWA, sin dependencia del central.

### 118.1 · El stock y la diferencia de un pesable *(el que importa)*
1. En un inventario abierto, un pesable con decimales en el sistema (por ejemplo 8,117 kg) › contar un gramo menos
   (8,116) › guardar

**Esperado:** en la carga «Sistema: 8,117» y diferencia «-0,001». En la revisión «Sistema 8,117 · contado 8,116»,
«Anterior: 8,117», «−0,001» y «Modificado».

### 118.2 · El total de la zona
1. Con 118.1 hecho, ir al detalle del inventario

**Esperado:** la diferencia de la zona y la «Diferencia total» llevan los gramos (por ejemplo «−322,001»), no
«−322».

### 118.3 · Los productos por unidad no cambian
1. En la misma zona, un producto por unidad con diferencia

**Esperado:** sistema, contado y diferencia enteros, sin «,000».

> Caja gris en Chrome, 2026-12-06 (bodega3 local): 118.1, 118.2 y 118.3 ✅. Sin probar en el teléfono.

---

## Bloque 119 — El nombre de la empresa en el login

En la farmacia, el login, la pestaña y el saludo de Inicio decían «Bodega Franco». Ahora siguen la misma marca que ya
elegía el logo: la del servidor al que va la app (ver bloque 123). Solo PWA, sin dependencia del central.

### 119.1 · Farmacia *(el que importa)*
1. Abrir `farmacia.app.frcsuite.com` › si hay sesión, cerrarla

**Esperado:** el login dice **«Farmacia Franco»**, con el logo de la farmacia, y la pestaña del navegador también.

### 119.2 · Bodega
1. Abrir `bodega.app.frcsuite.com` › si hay sesión, cerrarla

**Esperado:** el login y la pestaña dicen **«Bodega Franco»**.

### 119.3 · La app instalada
1. Con la PWA de la farmacia instalada en el teléfono, abrirla sin sesión

**Esperado:** «Farmacia Franco» en el login.

> ⚠️ La vista previa de un link en WhatsApp sigue diciendo «Bodega Franco»: no ejecuta
> la app.

> Chrome, 2026-12-07 (build de producción en local): sin marca guardada «Bodega Franco»; con la marca farmacia
> guardada, login, pestaña, manifiesto y título de iOS en «Farmacia Franco». Sin probar en `farmacia.app` ni en el
> teléfono.

---

## Bloque 120 — Kiosco: un precio en dólares cargado con la sesión abierta *(issue #178)*

La lista de precios en otra moneda se pedía una sola vez, al entrar. En una tablet que queda días con la misma
sesión, un precio en US$ creado después salía en guaraníes. Ahora el kiosco le pregunta al central la moneda de un
precio que no está en la lista, y la lista se refresca cada 15 minutos y al volver la app al primer plano. Solo PWA.

Preparación: entrar al kiosco **antes** de cargar el precio y no recargar ni cerrar sesión entre los pasos.

### 120.1 · El precio nuevo sale en dólares *(el que importa)*
1. Con el kiosco abierto, cargar desde otro equipo un producto con precio en US$ (por ejemplo 27,26) › escanearlo

**Esperado:** «US$ 27,26» en la línea del dólar y arriba su equivalente en guaraníes. Nunca «₲ 27».

### 120.2 · Los precios en guaraníes no cambian
1. Escanear un producto en guaraníes

**Esperado:** «₲ 3.500», como siempre, sin demora que se note.

### 120.3 · El precio nuevo en las otras monedas
1. Con el producto de 120.1 en pantalla, mirar guaraníes y reales

**Esperado:** los importes convertidos desde dólares. Nunca «R$ 0,03».

### 120.4 · Sin respuesta, y reintentar
1. DevTools › bloquear o colgar `MonedaDePreciosDeProducto` (la consulta `producto(id)` con `moneda`) › escanear
2. Desbloquear › escanear el mismo producto

**Esperado:** en 1, «No se pudo confirmar el precio. Probá de nuevo.», sin importe (a los 8 s si quedó colgada). En 2,
el precio en su moneda.

### 120.5 · Al volver al primer plano
1. Con un precio en US$ recién cargado, mandar la app al fondo y volver, con **Network** abierto

**Esperado:** se pide `preciosEnOtraMoneda`. Si ese pedido falla, los precios se siguen viendo como antes.

### 120.6 · Cada 15 minutos
1. Dejar el kiosco abierto 15 minutos sin tocarlo, con **Network** abierto

**Esperado:** se pide `preciosEnOtraMoneda` sola, sin que la pantalla cambie.

> Chrome, 2026-12-17 (central local con una copia de bodega): los 6 ✅. En 120.6 el pedido salió a los 901 s; con la
> app oculta no se pide, y sale al volver. Sin probar en la tablet de la góndola ni con el lector físico.

---

## Bloque 121 — La app alpha se distingue de la de beta *(issue #115)*

En `alpha.app`, el ícono es azul oscuro con «ALPHA» y el nombre es «(Alpha) Bodega Franco» o «(Alpha) Farmacia Franco»,
según la empresa. Las otras puertas no cambian. Solo PWA, sin dependencia del central.

### 121.1 · Instalar alpha *(el que importa)*
1. Si la app alpha ya está instalada: Mi cuenta › Aplicación › **Actualizar**, y recién después desinstalarla
2. Abrir `alpha.app.frcsuite.com` en el navegador del teléfono › instalarla

**Esperado:** ícono **azul con «ALPHA»** y nombre que empieza con **«(Alpha)»**. Al lado de la app de beta no se confunden.

### 121.2 · La pestaña y el login
1. Abrir `alpha.app.frcsuite.com` sin sesión

**Esperado:** el login y la pestaña dicen **«(Alpha) …»**, y la pestaña tiene el ícono azul.

### 121.3 · Beta, farmacia y bodega, como siempre
1. Abrir `beta.app`, `farmacia.app` y `bodega.app`

**Esperado:** el logo y el nombre de la empresa, sin «Alpha».

> ⚠️ Una app ya instalada probablemente no tome el ícono nuevo sola. El ícono de las notificaciones no cambia: lo manda
> el central.

> Chrome, 2026-12-26 (build de producción en local, con cada dominio apuntado a esta máquina): 121.2 y 121.3 ✅. 121.1
> sin probar en un teléfono: necesita el deploy a alpha.

---

## Bloque 122 — Compras: cargar solo los productos reconocidos *(issue #124, probado en Chromium; necesita el central con `cargarRenglonFacturaMobile`)*

Con una factura (QR o foto) que tenga al menos un renglón sin producto y otro reconocido.

### 122.1 · Crear la compra con los reconocidos *(el que importa)*
1. Compras › **Nueva compra con factura** › QR o foto, hasta la pantalla de la factura
2. Elegir forma de pago y sucursal › **Cargar solo los reconocidos** › **Crear compra con los reconocidos**

**Esperado:** el recuadro dice cuántos renglones entran, cuántos quedan afuera y por cuánto. La compra se crea y abre el
pedido, con la sección «Factura …: sin cargar (N)».

### 122.2 · Lo mismo con la otra clase de factura
1. Repetir 122.1 con foto si fue con QR, o al revés

**Esperado:** igual.

### 122.3 · Cargar uno que quedó afuera
1. En el pedido, en un renglón › **Cargar** › elegir producto y presentación › **Vincular**

**Esperado:** sale de la lista y aparece en «Falta facturar», con la cantidad en unidades y el total del pedido más alto.

### 122.4 · No cargar y restaurar
1. **No cargar** › escribir el motivo › después **Restaurar**

**Esperado:** queda gris con el motivo y quién lo marcó; al restaurar vuelve a estar pendiente.

### 122.5 · La planificación espera a los pendientes
1. Con un renglón pendiente, finalizar la planificación en el escritorio
2. Cargarlo o marcarlo «No cargar» y finalizar de nuevo

**Esperado:** primero no deja y nombra el renglón. Después finaliza y la nota se carga sola, sin los marcados «No cargar».

### 122.6 · Varias sucursales
1. Repetir 122.1 con dos sucursales y cargar un renglón pendiente

**Esperado:** pide el reparto en partes iguales y no deja cargar si no suma el renglón.

### 122.7 · Todo reconocido, como siempre
1. Una factura con todos los renglones reconocidos

**Esperado:** no aparece la opción y la compra se crea como antes.

### 122.8 · Productos parecidos en el pendiente
1. En el pedido, en un renglón pendiente con «¿Es alguno de estos?» › **Usar**

**Esperado:** los mismos productos que sugería la pantalla de la factura; abre el diálogo con ese producto ya elegido.
Uno marcado «No cargar» no muestra sugerencias.

> Chromium, 2026-12-26 (central local, facturas de prueba en la base): 122.1 a 122.6 ✅; en 122.5 se finalizó por la
> misma mutación del escritorio, no desde su pantalla. Después, en Chrome
> con facturas electrónicas reales por CDC: MARVI (18 entran, 1 afuera, dos sucursales, reparto 20/4) ✅ y 122.7 hasta la
> pantalla de la factura (GENFI, 82 de 82), sin crear la compra. 122.8 ✅ (MARVI). Sin probar: el escaneo del QR, una foto real y el teléfono.

---

## Bloque 123 — El logo y el nombre siguen al servidor elegido *(issue #115)*

Con el servidor de la bodega elegido a mano en `farmacia.app` o `beta.app`, la app se instalaba con el logo de la
farmacia: antes del login la marca salía de la dirección web o del último ingreso, no del servidor. Ahora cambia en el
momento. Solo PWA, sin dependencia del central.

### 123.1 · Instalar con el servidor cambiado *(el que importa)*
1. Desinstalar la app y borrar los datos del sitio › abrir `beta.app.frcsuite.com`, sin entrar
2. **Configuración del servidor** › `https://bodega-api.frcsuite.com` › instalar la app

**Esperado:** al cambiar el servidor, el login y la pestaña pasan a **«Bodega Franco»** sin recargar. La app se instala
con el ícono **rojo de la bodega**.

### 123.2 · De vuelta a la farmacia
1. **Configuración del servidor** › `https://farmacia-api.frcsuite.com` › recargar

**Esperado:** «Farmacia Franco» en el momento, y también después de recargar.

### 123.3 · Un servidor por IP
1. **Configuración del servidor** › una IP de la red local

**Esperado:** quedan el nombre y el logo que estaban. Al entrar, toma los de esa empresa.

### 123.4 · Cada puerta, sin tocar el servidor
1. Con los datos del sitio borrados, abrir `bodega.app` y `farmacia.app`

**Esperado:** «Bodega Franco» y «Farmacia Franco», cada una con su logo.

> ⚠️ Una app ya instalada con el logo equivocado probablemente haya que desinstalarla y volver a instalarla.

---

## Bloque 124 — El ícono de las notificaciones, según la empresa *(issue #115; necesita el central con `fix/push-icono-segun-empresa`)*

Las notificaciones de la farmacia llegaban con el ícono y la silueta de la bodega. Ahora el central manda los de su
empresa. **Se publica primero la PWA**: contra una PWA sin el archivo nuevo, Android muestra el ícono genérico.

### 124.1 · Farmacia *(el que importa)*
1. En un Android, con la app de `farmacia.app` y los avisos activados, mandarse una notificación › bajar la persiana

**Esperado:** el logo de **Farmacia Franco** en el aviso y, en la barra de estado, un **círculo con una cruz**.

### 124.2 · Bodega, como siempre
1. Lo mismo con la app de `bodega.app`

**Esperado:** el logo rojo de la bodega y la **botella** en la barra de estado.

### 124.3 · El celular que mostraba un cuadrado blanco
1. Repetir 124.1 o 124.2 en ese equipo › anotar modelo, versión de Android y de Chrome

**Esperado:** la silueta. Si sigue el cuadrado, el equipo ignora el badge: **este cambio no lo corrige**.

---

## Bloque 125 — Kiosco: guaraníes, reales y dólares a la vez *(nuevo)*

El cliente ve los tres precios sin tocar nada: el guaraní en grande y, debajo, reales y dólares con su bandera. Ya no hay
botón de monedas. El peso argentino no se muestra. Tablet **parada**. Solo PWA.

Datos en el alpha: ACTOCEF `7841134003016` (en guaraníes), COCA COLA 1.5 L `7840058000675` (en **dólares**, US$ 5,85),
ACCORD 100 COMP `7840653006935` (dos presentaciones), LOREAL ELVIVE `7509552911411` (nombre de 64 letras).

### 125.1 · Precio en guaraníes (bodega)
1. Escanear `7841134003016`

**Esperado:** «₲ 107.800» grande al instante; debajo «R$» y «US$» con su bandera, los dos del mismo tamaño. La foto **no
se mueve** cuando llegan. Sin «AR$» ni botón de banderas.

### 125.2 · Precio en dólares (farmacia) *(el que importa)*
1. Escanear `7840058000675` › comparar los tres importes con lo que muestra la caja para ese producto

**Esperado:** «Buscando…» un instante y después las tres líneas juntas: el guaraní arriba, reales, y «US$ 5,85» tal como
está cargado. **Nunca «₲ 6»**, ni el dólar en grande que después cambia a guaraníes.

### 125.3 · Otra presentación
1. Escanear `7840653006935` › tocar **×1** › escanear otro producto sin tocar el campo
2. Pasar el producto en dólares **dos veces seguidas**, sin esperar el precio

**Esperado:** en 1, cambian los tres importes y el lector sigue escribiendo. En 2, el precio, nunca «Producto no
encontrado».

### 125.4 · Nombre e importe largos
1. Escanear `7509552911411` › escanear el producto más caro que haya

**Esperado:** nombre, foto y los tres precios entran **sin scroll**; cada importe, en una línea.

### 125.5 · La conversión falla o no contesta
1. DevTools › bloquear o colgar `convertirPreciosDesdeMobile` › escanear el producto en dólares
2. Lo mismo con `convertirPreciosMobile` y un producto en guaraníes

**Esperado:** en 1, «US$ 5,85» solo y en grande (a los 4 s si quedó colgada); no cambia después. En 2, el guaraní solo.
Lo mismo contra un central que no tenga esas consultas. Ningún aviso de error.

### 125.6 · Moneda apagada o sin cotización
1. En el escritorio, desactivar el real › escanear de nuevo, **sin** salir del kiosco › volver a activarlo

**Esperado:** la línea de reales no aparece; las otras dos sí. Al reactivarlo, vuelve en el próximo escaneo.

### 125.7 · Modo cámara
1. Con el kiosco en modo *Cámara*, leer el producto en dólares

**Esperado:** la cámara se vuelve a abrir unos 2,5 s **después** de que se ve el precio, nunca encima de «Buscando…».

### 125.8 · La tablet de la góndola
1. En la tablet real, parada y con el lector, repetir 125.1 a 125.3 mirando desde donde se para el cliente

**Esperado:** los tres importes se leen sin acercarse.

### 125.9 · La línea de tiempo
1. Escanear `7840653006935` y mirar la línea naranja bajo la barra roja
2. Antes de que se termine, tocar **×1**

**Esperado:** en 1, se va achicando y se termina a los 20 s, justo cuando se borra el producto. En 2, vuelve a empezar
llena. Con «Buscando…» y en la pantalla de espera no hay línea.

> Chrome, 2027-01-02 (central alpha local, 800×1280, 360×740 y 1280×800, claro y oscuro): 125.1 a 125.5 ✅. 125.6 con la
> respuesta del central alterada, sin apagar la moneda: ⚠️. 125.7 ✅ escribiendo el código a mano en el escáner, sin cámara.
> Falta 125.8, y comparar 125.2 con la caja.

---

## Bloque 126 — Foto de las presentaciones: cámara, galería e internet *(nuevo)*

Con un usuario con `EDITAR PRODUCTOS`. Solo PWA: el central ya tenía todo. Producto › ⋮ › Editar.

### 126.1 · Sacar la foto a un producto que no tiene *(el que importa)*
1. En el teléfono, abrir un producto sin foto › **Fotos** › **Sacar foto** › sacar una vertical
2. Acercar, arrastrar para centrar › **Guardar foto**

**Esperado:** «Fotos» dice «Sin foto»; con una sola presentación va derecho a ella. Se abre la cámara trasera, la foto no
sale acostada y al arrastrar no se mueve la pantalla. Después se ve la foto nueva, y sigue al volver a entrar.

### 126.2 · Galería
1. **Galería** › elegir una foto

**Esperado:** abre la galería, no la cámara. El resto, igual.

### 126.3 · Buscar en internet
1. En un producto con código de barras, **Buscar en internet** › tocar una foto › **Usar esta** › **Cancelar** ›
   **Usar esta** › **Guardar foto**

**Esperado:** busca sola, con las del código primero. Al cancelar, los resultados siguen ahí.

### 126.4 · Cambiar la búsqueda y «Parecidas»
1. Cambiar la descripción › **Buscar** › tocar una foto › **Parecidas** › **Volver a los resultados anteriores**

**Esperado:** cada paso cambia la lista; volver no busca de nuevo.

### 126.5 · Varias presentaciones
1. En un producto con unidad y caja, **Fotos** › ponerle foto solo a la caja

**Esperado:** la lista muestra la miniatura de cada una; la de la unidad no cambia. «Fotos» dice «1 de 2».

### 126.6 · Presentación nueva
1. **Presentaciones** › **Agregar** › guardar › cargarle la foto › volver

**Esperado:** al guardar se abre la presentación creada, ya con los botones de foto. «Volver» va a la lista.

### 126.7 · Sin conexión
1. Con la foto encuadrada, cortar la red › **Guardar foto** › volver la red › **Guardar foto**

**Esperado:** avisa que no se guardó y la foto sigue en pantalla; la segunda vez guarda.

### 126.8 · Se ve en los demás
1. Con la foto cargada, mirar el producto en Buscar, en el kiosco y en el escritorio

**Esperado:** la foto nueva en los tres.

> Chrome, 2027-01-02 (central local, 520×763, oscuro): 126.2 a 126.7 ✅ (el corte de red, simulado). 126.1 ⚠️ con un
> archivo en vez de la cámara; 126.8 ⚠️ solo el kiosco. **Falta el teléfono**, y mirar Buscar y el escritorio.

---

## Resumen para completar

| Bloque | Casos | ✅ | ⚠️ | ❌ |
|---|---|---|---|---|
| 1 · Arranque y sesión | 11 | | | |
| 2 · Navegación y shell | 5 | | | |
| 3 · Caja | 8 | | | |
| 4 · Sistema de diseño | 10 | | | |
| 5 · PWA | 7 | 6 | 1 | |
| 6 · Accesibilidad | 5 | | | |
| 7 · Abrir y cerrar caja | 9 | | | |
| 8 · Mi trabajo | 15 | | | |
| 9 · Mis finanzas | 8 | | | |
| 10 · Escáner, vía ZXing (Safari en Mac) | 6 | 6 | | |
| 11 · iOS real *(necesita dispositivo)* | 7 | | | |
| 12 · Buscar producto | 9 | | | |
| 13 · Devoluciones | 11 | | | |
| 14 · Venta con tarjeta | 6 | | | |
| 15 · Marcación | 9 | 5 | | |
| 16 · Notificaciones | 7 | 4 | | |
| 17 · Caja chica | 5 | | | |
| 18 · Transferencias | 5 | | | |
| 19 · Inventario | 5 | 4 | | |
| 20 · Recepción de mercadería | 29 | | | |
| 21 · Solicitud de pago | 20 | 18 | | |
| 22 · Crédito en Inicio | 11 | | | |
| 23 · Escáner universal | 9 | 3 | | |
| 24 · Configuración en Mi cuenta | 6 | | | |
| 25 · Productos vencidos | 5 | 2 | | |
| 26 · Modo kiosco | 8 | 3 | | |
| 27 · Ficha de producto | 6 | 2 | | |
| 28 · Rendición de caja chica | 9 | | | |
| 29 · Carga del conteo | 6 | | | |
| 30 · Permisos por rol | 6 | | | |
| 31 · Rostro: registro y marcación | 12 | | | |
| 32 · Compartir por QR | 4 | 2 | | |
| 33 · Instalar y filtros por URL | 5 | 2 | | |
| 34 · Control de inventario | 5 | 1 | | |
| 35 · Revisión de inventario | 6 | 3 | | |
| 36 · Lugares del depósito | 7 | 4 | | |
| 37 · Configuración del kiosco | 7 | 4 | | |
| 38 · Notificaciones push | 10 | 6 | | |
| 39 · Abrir una toma de inventario | 10 | | | |
| 40 · Zonas de la toma | 11 | | | |
| 41 · Lo contado llega al stock | 6 | | | |
| 42 · Agregar un producto al conteo | 10 | | | |
| 43 · Vencimiento sugerido y transferencias | 9 | | | |
| 44 · Lista del conteo y campo de fecha | 15 | | | |
| 45 · Renglones repetidos en el conteo | 6 | | | |
| 46 · Vencimiento ofrecido y quitar producto | 9 | | | |
| 47 · Contar por lote y la fecha de retiro | 32 | 5 | 2 | 1 |
| 48 · Compartir el QR por WhatsApp | 11 | | | |
| 49 · Avanzar de etapa una transferencia | 16 | | | |
| 50 · Mayúsculas en login y búsqueda | 7 | 4 | | |
| 51 · Crear una transferencia y cargarle productos | 16 | | | |
| 52 · Elegir el lote al cargar un producto | 16 | | | |
| 53 · El flotante no va en Buscar | 4 | 3 | | |
| 107 · Crédito en la otra empresa | 5 | | | |
| 54 · Cantidades en enteros | 10 | 10 | | |
| 55 · Alta de solicitud de caja chica | 16 | | | |
| 56 · La foto del producto en el buscador | 6 | | | |
| 57 · Edición de producto | 10 | | | |
| 58 · Alta de producto | 10 | | | |
| 59 · La sucursal de la marcación sale del GPS | 14 | | | |
| 60 · Marcación facial: cuenta, foto sola y reintento | 14 | | | |
| 61 · Kiosco de marcación | 15 | | | |
| 62 · Método, similitud y margen | 9 | | | |
| 63 · El ícono de la app | 5 | | | |
| 64 · El solicitante de una transferencia | 9 | | | |
| 65 · La descripción completa del producto | 6 | 6 | | |
| 66 · El conteo ofrece solo la presentación de 1 | 16 | | | |
| 67 · Un producto abierto a la vez en el buscador | 4 | | | |
| 68 · Una toma cerrada es de solo lectura | 4 | | | |
| 69 · Nombres de zona y botones de la card | 3 | | | |
| 70 · Lotes en el conteo: presentación, fechas y stock | 6 | 5 | | |
| 71 · Margen de los diálogos | 3 | 3 | | |
| 72 · Las horas de la tarjeta «Hoy» en Marcación | 2 | 1 | | |
| 73 · Fotos de las presentaciones en el kiosco | 10 | | | |
| 74 · Precios en otra moneda en el kiosco *(reemplazado por el 125)* | 0 | | | |
| 75 · El chofer en la verificación para transporte | 10 | | | |
| 76 · Abrir caja: elegir la sucursal | 7 | | | |
| 77 · El balance impreso al cerrar caja | 4 | | | |
| 78 · La búsqueda de usuarios ya no trae la contraseña | 4 | | | |
| 79 · Transferencias: aviso de stock al cargar un ítem | 6 | | | |
| 80 · El flotante solo en pantallas de navegación | 7 | | | |
| 81 · Transferencias: la pestaña «Mías» | 8 | | | |
| 82 · Transferencias: filtros de la lista | 12 | | | |
| 83 · Inventario: el mismo producto otra vez en la zona | 6 | | | |
| 84 · Solicitudes de pago con rol | 6 | 6 | | |
| 85 · Transferencias: compras avanza cualquier etapa | 5 | 5 | | |
| 86 · Transferencias: el rechazo del avance recarga la pantalla | 5 | | | |
| 87 · Push: el aviso sigue llegando después de reabrir | 5 | | | |
| 88 · El aviso de un rechazo sin «Exception while fetching data» | 2 | 2 | | |
| 89 · Transferencias: si falla guardar la verificación | 3 | 3 | | |
| 90 · Transferencias: dos recargas de ítems que se cruzan | 2 | 2 | | |
| 91 · Compras: cargar la factura del proveedor escaneando el KuDE | 31 | | | |
| 92 · Compras: cargar la factura en papel con la foto | 7 | | | |
| 93 · Devoluciones: una etiqueta por devolución y el retiro escaneando | 8 | | | |
| 94 · Compras: lo aprendido por la descripción, como sugerencia preseleccionada | 6 | | | |
| 95 · Marcación: prohibido marcar a más de 80 m | 6 | | | |
| 96 · Compras: leer el CDC de una foto cuando el QR no se lee | 7 | | | |
| 97 · Compras: registrar el proveedor con los datos de la factura | 11 | | | |
| 98 · Marcación: el estado no queda viejo | 5 | | | |
| 99 · Moneda por módulo: base común | 9 | 5 | | |
| 100 · Moneda por módulo: recepción y factura de compras | 7 | 7 | | |
| 101 · Moneda por módulo: precios y kiosco | 9 | | | |
| 102 · Precios: se editan los generales del central | 6 | | | |
| 103 · Precios: la moneda de un precio inactivo | 4 | | | |
| 104 · Precios y kiosco: la lista de monedas sin respuesta | 6 | 3 | | |
| 105 · Kiosco: un precio principal en otra moneda | 3 | | | |
| 106 · Marcación facial: el motor en wasm y los umbrales del desktop | 6 | | | |
| 108 · Mis finanzas: el chip «Abierto» en azul | 1 | 1 | | |
| 109 · Ficha del producto: cada precio en su moneda | 5 | 4 | 1 | |
| 110 · Buscador: el precio de cada presentación en su moneda | 6 | 6 | | |
| 111 · Marcación facial: poca luz y contraluz | 6 | | | |
| 112 · Marcación facial: el tope de intentos del central | 4 | 3 | | |
| 113 · Buscadores de usuarios y personas con consultas acotadas | 6 | | | |
| 114 · Precio reservado para clientes: el público no lo ve | 3 | | | |
| 115 · Marcación: el GPS encendido desde que se abre la pantalla | 6 | | | |
| 116 · Notificaciones: el aviso para activar el push al entrar | 7 | | | |
| 117 · Inventario con decimales y «Sin registrar» de venta con tarjeta | 4 | | | |
| 118 · Inventario: los pesables con los gramos | 3 | | | |
| 119 · El nombre de la empresa en el login | 3 | | | |
| 120 · Kiosco: un precio en dólares cargado con la sesión abierta | 6 | 6 | | |
| 121 · La app alpha se distingue de la de beta | 3 | 2 | | |
| 122 · Compras: cargar solo los productos reconocidos | 8 | 7 | | |
| 123 · El logo y el nombre siguen al servidor elegido | 4 | | | |
| 124 · El ícono de las notificaciones, según la empresa | 3 | | | |
| 125 · Kiosco: guaraníes, reales y dólares a la vez | 9 | 7 | 1 | |
| 126 · Foto de las presentaciones: cámara, galería e internet | 8 | 6 | 2 | |
| **Total** | **992** | | | |

> El total se recalcula **sumando la columna «Casos»**, no arrastrando el
> número anterior. Al 2026-09-04 la tabla venía diciendo **494** cuando las
> filas sumaban **504**: sumarle un bloque nuevo a ese número daba otro
> resultado que parecía correcto por casualidad. Los bloques 57 y 58 son de
> esta tanda; el 57 **existía y se perdió** al resolver un conflicto de merge
> en `feat/foto-producto-buscador` (commit `75d0a59`), y se restauró desde el
> merge del PR #42.

### Los cinco que más importan

Si el tiempo es corto, empezá por estos: son los que verifican las correcciones de bugs críticos.

1. **1.1 y 1.2** — el saludo con tu nombre y el acceso a Caja según rol
2. **1.3** — recargar mantiene la sesión
3. **3.4** — el detalle de caja abre con datos
4. **4.5** — `10.50` se interpreta como diez con cincuenta, **probado en el teléfono**
5. **3.6** — la diferencia de arqueo en rojo, y sin `-0`
