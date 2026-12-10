import { ROLES } from './roles.enum';

/**
 * Qué rol hace falta para cada área de la app.
 *
 * **Fuente única.** La consumen las dos capas: el menú, para no mostrar lo que
 * el usuario no puede usar, y `rolGuard`, para que escribir la URL a mano
 * tampoco entre. Declararlo en cada lugar es lo que hace que se
 * desincronicen — y cuando se desincronizan, la que sobra es la del menú:
 * esconder sin guardar no protege nada.
 *
 * ⚠️ **`ADMIN` va en todas.** No es un permiso más: es el que usa soporte para
 * entrar a mirar cuando alguien reporta algo.
 *
 * ---
 *
 * ## Lo que deliberadamente NO lleva rol
 *
 * | Área | Por qué |
 * |---|---|
 * | Buscar, ficha, kiosco, vencidos | Consultar un precio o un stock lo hace cualquiera en el salón. La base tiene `VER PRODUCTOS`, pero solo **91 de 404** usuarios lo tienen: exigirlo dejaría sin buscador a tres cuartos de la gente |
 * | Caja chica, Mi trabajo, Mis finanzas, Marcación | Autoservicio. Cada uno ve **lo suyo**, y el filtro es la persona en sesión, no un rol |
 * | Notificaciones, Mi cuenta | Ídem |
 * | Devoluciones | La carga la hace el personal de sucursal; el sistema no tiene un rol para esto |
 *
 * Conteo de usuarios por rol tomado de `personas.usuario_role` el 2026-08-14,
 * sobre 404 usuarios.
 */
export const PERMISOS = {
  /** Apertura, cierre y arqueo. 233 usuarios tienen VENTA TOUCH. */
  caja: [ROLES.ADMIN, ROLES.VENTA_TOUCH],

  /** 36 usuarios tienen VER INVENTARIO. */
  inventario: [ROLES.ADMIN, ROLES.VER_INVENTARIO],

  /**
   * Abrir una toma.
   *
   * ⚠️ **Más restrictivo que `inventario`, por el mismo motivo que
   * `lugares`.** `VER INVENTARIO` (36 usuarios) es mirar un conteo; abrir una
   * toma define el alcance de lo que se va a contar y termina, al
   * finalizarla, ajustando el stock de la sucursal contra lo contado.
   * `CREAR INVENTARIO` (29 usuarios) es exactamente el rol de quien arma la
   * toma.
   *
   * `frc-mobile` no pide ninguno: el botón «Nuevo inventario» cuelga del hub
   * y lo ve cualquiera que llegue al módulo.
   */
  inventarioAlta: [ROLES.ADMIN, ROLES.CREAR_INVENTARIO],

  /**
   * Sectores y zonas del depósito.
   *
   * ⚠️ **Más restrictivo que `inventario`, a propósito.** `VER INVENTARIO`
   * (36 usuarios) es para mirar un conteo; acá se crea y se borra la
   * geografía sobre la que se cuenta, y borrar un sector con conteos
   * encima es una operación que no se deshace desde la app. `CREAR
   * INVENTARIO` (29 usuarios) es quien arma la toma, que es exactamente
   * quien necesita definir dónde se cuenta.
   *
   * `frc-mobile` no pide nada: la pantalla cuelga de la toma y cualquiera
   * que llegue al inventario puede borrar zonas.
   */
  lugares: [ROLES.ADMIN, ROLES.CREAR_INVENTARIO],

  /** 257 usuarios tienen VER TRANSFERENCIA. */
  transferencias: [ROLES.ADMIN, ROLES.VER_TRANSFERENCIA],

  /**
   * Crear una transferencia.
   *
   * ⚠️ **Más restrictivo que `transferencias`, por el mismo motivo que
   * `inventarioAlta`.** `VER TRANSFERENCIA` (257 usuarios) es mirar el
   * movimiento de mercadería; crear una origina un documento que después
   * descuenta stock en una sucursal y lo carga en otra. `CREAR TRANSFERENCIA`
   * es exactamente el rol de quien la origina.
   *
   * `frc-mobile` declara el rol en su enum y **no lo usa en ningún lado**: el
   * botón «Crear una nueva transferencia» cuelga del hub y lo ve cualquiera
   * que entre al módulo.
   *
   * ⚠️ **Falta confirmar cuántos usuarios lo tienen asignado.** Si fueran cero
   * —como pasa con `TESORERIA CPP PAGAR`—, el alta quedaría visible solo para
   * ADMIN. El arreglo en ese caso es **asignar el rol**, no sacar el guard,
   * igual que con `recepcion`.
   */
  transferenciasAlta: [ROLES.ADMIN, ROLES.CREAR_TRANSFERENCIA],

  /**
   * Avanzar cualquier etapa de una transferencia, aunque la haya tomado otro
   * y sin el QR del responsable. Es la excepción de compras, igual que en el
   * escritorio (`edit-transferencia.component.ts`, `esCompras`). No es un
   * guard de ruta: lo usa `transferencia-detalle.page.ts`.
   */
  transferenciaTodasLasEtapas: [ROLES.ADMIN, ROLES.VER_STOCK_COMPRAS],

  /**
   * Ver el stock de la sucursal COMPRAS. Sin esto el central lo manda en null
   * (#729) y la regla de negativo desde COMPRAS la aplica él al guardar.
   */
  verStockCompras: [ROLES.ADMIN, ROLES.VER_STOCK_COMPRAS],

  /**
   * ⚠️ **Solo 2 usuarios tienen RECIBIR PEDIDOS**, más los 28 ADMIN.
   *
   * Es el rol correcto para recibir mercadería, pero está muy poco repartido.
   * Si el personal de depósito reporta que la opción «no aparece», el arreglo
   * es asignarles el rol, no sacar el guard.
   */
  recepcion: [ROLES.ADMIN, ROLES.RECIBIR_PEDIDOS],

  /** Registrar el cupón del POS es trabajo de quien está en la caja. */
  ventaTarjeta: [ROLES.ADMIN, ROLES.VENTA_TOUCH],

  /**
   * Bandeja de aprobaciones de RRHH.
   *
   * ⚠️ Antes pedía `DIRECTIVO`, **un rol que no existe en la base**: el
   * chequeo daba siempre falso y solo entraba ADMIN, sin forma de delegarlo.
   * `RRHH APROBAR` sí existe. Hoy no lo tiene nadie asignado, así que en la
   * práctica sigue entrando solo ADMIN — la diferencia es que ahora **se
   * puede dar**.
   */
  aprobacionesRrhh: [ROLES.ADMIN, ROLES.RRHH_APROBAR],

  /**
   * Kiosco de marcación: la tablet de la puerta.
   *
   * ⚠️ **Marcación no lleva rol y el kiosco sí**, y no es una inconsistencia.
   * La marcación propia es autoservicio: el filtro es la persona en sesión y
   * cada uno ve lo suyo. El kiosco **marca por otros** —identifica un rostro
   * y registra la asistencia de quien reconoció—, así que esa premisa no lo
   * cubre. Dejarlo sin rol pondría en manos de cualquiera con sesión el
   * registro de asistencia de todo el personal.
   *
   * `RRHH GESTIONAR` es quien administra la asistencia. `frc-mobile` protege
   * la pantalla equivalente comparando `nickname === 'ADMIN'`, que además de
   * frágil no se puede delegar a nadie.
   */
  kioscoMarcacion: [ROLES.ADMIN, ROLES.RRHH_GESTIONAR],

  /**
   * Editar un producto: descripción, categoría, presentaciones y códigos.
   *
   * ⚠️ **El rol NO es `NUEVO-PRODUCTO`.** Ese nombre solo existe en el texto
   * del issue #10, de donde lo copiaron `docs/modulos/producto.md` y el
   * comentario de la ficha. `personas.role` no lo tiene —consultado el
   * 2026-09-04 contra `bodega`, 492 usuarios—, así que guardar con ese
   * nombre dejaría entrar solo a ADMIN: el mismo caso `DIRECTIVO` de
   * `aprobacionesRrhh`, unas líneas más arriba.
   *
   * `EDITAR PRODUCTOS` (32 usuarios) sí existe, y es el que el escritorio ya
   * usa para habilitar el alta (`list-producto.component.ts:494`).
   */
  productoEdicion: [ROLES.ADMIN, ROLES.EDITAR_PRODUCTOS],

  /**
   * Editar el precio de una presentación.
   *
   * ⚠️ **Más restrictivo que `productoEdicion`, a propósito.** El modelo de
   * roles del sistema ya separa editar un producto (32 usuarios) de editar su
   * precio (26): son conjuntos distintos, y la diferencia es exactamente la
   * gente a la que la empresa no le confió los precios.
   *
   * El escritorio declara `EDITAR PRECIOS` en su enum y en el menú lateral, y
   * **no lo aplica en ningún lado** del módulo de productos — el mismo patrón
   * que `CREAR TRANSFERENCIA` en `frc-mobile`. Acá se aplica.
   *
   * Esto atiende la mitad «desde el salón» de la objeción del issue #10. La
   * otra mitad —costo y margen a la vista, para los 24 usuarios con
   * `VER PRECIO COSTO`— quedó fuera de esta entrega por decisión del
   * 2026-09-04. Ver la spec.
   */
  productoPrecios: [ROLES.ADMIN, ROLES.EDITAR_PRECIOS],

  /**
   * Solicitudes de pago a proveedor: lista, alta y detalle.
   *
   * Los mismos roles que el menú del desktop
   * (`side-mini-variant.component.ts`, «Solicitud de pago»). Muestra la deuda
   * con proveedores con montos y estados. Estuvo abierta hasta el 2026-10-19
   * esperando `TESORERIA CPP PAGAR`, que no lo tenía nadie.
   *
   * `RECIBIR PEDIDOS` está a propósito: el alta también sale de una recepción
   * finalizada, y quien recibe tiene que poder pedir el pago.
   */
  solicitudPago: [
    ROLES.ADMIN,
    ROLES.ANALISIS_DE_CAJA,
    ROLES.ANALISIS_FINANCIERO,
    ROLES.ANALISIS_CONTABLE,
    ROLES.VER_PRECIO_COSTO,
    ROLES.RECIBIR_PEDIDOS,
    ROLES.TESORERIA_VER,
    ROLES.TESORERIA_GESTIONAR,
  ],

  /**
   * Compras: cargar la factura del proveedor al pedido escaneando el KuDE.
   *
   * Los mismos roles que muestran «Compras» en el menú del desktop
   * (`side-mini-variant.component.ts`). No se inventó un rol para el
   * celular: quien compra en el escritorio, compra acá. **El central también
   * los exige** (`ComprasSecurityService`), así que esto no es solo interfaz.
   */
  compras: [
    ROLES.ADMIN,
    ROLES.ANALISIS_DE_CAJA,
    ROLES.ANALISIS_FINANCIERO,
    ROLES.ANALISIS_CONTABLE,
    ROLES.VER_PRECIO_COSTO,
    ROLES.RECIBIR_PEDIDOS,
    ROLES.TESORERIA_VER,
    ROLES.TESORERIA_GESTIONAR,
  ],

  /**
   * Retiro de devoluciones por el proveedor: escanear la etiqueta de cada
   * una y pasarlas a RETIRADO.
   *
   * A diferencia de la carga de devoluciones —que no lleva rol—, retirar sí:
   * **el central lo exige** (`retirarDevolucionesEnBloque` pide
   * `TransferenciaRoles.ROLES`), y estos son esos mismos roles. Mostrar la
   * opción a quien no los tiene solo lo llevaría a un error al confirmar.
   */
  devolucionRetiro: [ROLES.ADMIN, ROLES.VER_TRANSFERENCIA, ROLES.CREAR_TRANSFERENCIA],
} as const satisfies Record<string, readonly ROLES[]>;

export type AreaProtegida = keyof typeof PERMISOS;
