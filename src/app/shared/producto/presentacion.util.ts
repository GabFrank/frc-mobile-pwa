import type { MonedasSesion } from 'src/app/core/moneda/monedas-sesion';
import type { Moneda } from 'src/app/domains/moneda/moneda.model';
import { monedaGuardadaDePrecio } from 'src/app/domains/moneda/precio-moneda';
import { PrecioPorSucursal } from 'src/app/domains/productos/precio-por-sucursal.model';
import { Presentacion } from 'src/app/domains/productos/presentacion.model';
import { Producto } from 'src/app/domains/productos/producto.model';
import { normalizarCodigo } from 'src/app/generic/utils/barcodeUtils';
import { formatearCantidad } from 'src/app/generic/utils/moneda.util';

/**
 * Qué presentación corresponde a los códigos dados.
 *
 * ⚠️ **El código escaneado identifica la presentación, no solo el producto.**
 * Un mismo producto tiene un código para la unidad y otro para la caja, y de
 * eso dependen el precio y la cantidad. Resolver solo el producto y quedarse
 * con la primera presentación cobra mal las cajas.
 *
 * Si ningún código coincide, cae en la presentación principal: es lo que se
 * vende suelto, y es mejor que devolver nada.
 */
export function resolverPresentacionPorCodigo(
  producto: Producto,
  ...codigosReferencia: string[]
): Presentacion | null {
  const referencias = codigosReferencia.map(normalizarCodigo).filter((c) => c.length > 0);

  const presentaciones = producto?.presentaciones ?? [];
  if (presentaciones.length === 0) {
    return null;
  }

  const porCodigo = presentaciones.find((p) =>
    p.codigos?.some((c) => referencias.includes(normalizarCodigo(c.codigo ?? ''))),
  );
  if (porCodigo) {
    return porCodigo;
  }

  return presentaciones.find((p) => p.principal) ?? presentaciones[0] ?? null;
}

export function tienePresentaciones(producto: Producto): boolean {
  return (producto?.presentaciones?.length ?? 0) > 0;
}

/**
 * Las presentaciones en las que se puede contar un inventario: las activas de
 * cantidad 1; si no hay, las demás activas; si ninguna está activa, ninguna.
 *
 * Existe para evitar el error de toque más caro del conteo: 100 unidades
 * cargadas en la «x6» se vuelven 600 al finalizar, porque el central suma
 * `cantidad × presentacion.cantidad`.
 *
 * ⚠️ **Una inactiva no se ofrece nunca.** Una lista vacía la pantalla la
 * muestra como alerta —el producto no tiene con qué contarse—, no como «no hay
 * nada»: ver `ProductoCardComponent`. Un `activo` ausente —la query que no lo
 * pide— cuenta como activo.
 *
 * ⚠️ **Un `cantidad` nulo no se ofrece**, ni como 1 —aunque
 * `etiquetaPresentacion()` lo muestre así— ni en el respaldo. El central multiplica con un `Double`
 * (`InventarioGraphQL.java:257`): un renglón en esa presentación hace fallar
 * la finalización de la toma entera.
 *
 * Caer en las demás activas es decisión de Franco (2026-09-21): bloquear dejaba
 * sin poder contar los productos que solo existen en caja.
 */
export function presentacionesContables(presentaciones: Presentacion[]): Presentacion[] {
  // Una `cantidad` nula tampoco vale en el respaldo: traba la finalización.
  const activas = presentaciones.filter((p) => p.activo !== false && p.cantidad != null);
  const unitarias = activas.filter((p) => p.cantidad === 1);
  return unitarias.length > 0 ? unitarias : activas;
}

/**
 * El precio que se usa de la presentación: el principal, y si no el primero
 * activo con importe. `precioDe()` es su importe; el kiosco necesita el
 * precio mismo para saber en qué moneda está.
 *
 * ⚠️ **`precioPrincipal` llega con el id de la presentación** (#142,
 * central #605): el central lo arma con un `select *` sobre presentación
 * join precio, y las columnas que se llaman igual (`id`, `activo`,
 * `principal`...) traen las de la presentación. El **importe** sí es el del
 * precio. Por eso se busca en `precios` (ids reales) el principal **con ese
 * mismo importe**: el mismo que eligió el central. No el primer principal de
 * la lista: hay presentaciones con dos principales de importes distintos, y
 * se mostraría otro precio. Sin coincidencia, `precioPrincipal` como siempre.
 */
export function precioEscogido(presentacion: Presentacion | null | undefined): PrecioPorSucursal | null {
  if (!presentacion) {
    return null;
  }
  // Un precio reservado para clientes (solo por convenio o factura a ellos) nunca es el que se muestra al público.
  const lista = (presentacion.precios ?? []).filter((p) => p.reservado !== true);
  const principales = lista.filter((p) => p.principal === true && p.precio != null);
  const delCentral = presentacion.precioPrincipal;
  if (delCentral?.precio != null) {
    return principales.find((p) => p.precio === delCentral.precio) ?? delCentral;
  }
  if (principales.length > 0) {
    return principales[0];
  }
  return lista.find((p) => p.activo !== false && p.precio != null) ?? null;
}

/** Precio de la presentación: el principal, y si no el primero activo. */
export function precioDe(presentacion: Presentacion | null | undefined): number | null {
  return precioEscogido(presentacion)?.precio ?? null;
}

/**
 * El precio escogido **solo si salió de `precios`**, que es el único con su id
 * real: el de `precioPrincipal` es el de la presentación (#142) y buscar su
 * moneda con él leería otra fila (#152).
 */
export function precioConIdEscogido(presentacion: Presentacion | null | undefined): PrecioPorSucursal | null {
  const escogido = precioEscogido(presentacion);
  return escogido != null && (presentacion?.precios ?? []).includes(escogido) ? escogido : null;
}

/**
 * La moneda del precio que se muestra de la presentación (card del buscador,
 * pesable; #152): `null` = la de la empresa, `undefined` = no se sabe. Usa la
 * lista de la sesión, no la consulta por producto: un principal inactivo en
 * otra moneda queda sin saber, nunca en guaraníes por descarte.
 */
export function monedaDePrecioEscogido(
  presentacion: Presentacion | null | undefined,
  sesion: MonedasSesion,
): Moneda | null | undefined {
  const escogido = precioConIdEscogido(presentacion);
  // Sin id se lo trata como un inactivo: no se sabe, salvo con un central viejo
  // (la de la empresa).
  return monedaGuardadaDePrecio({
    precioId: escogido?.id ?? null,
    activo: escogido ? escogido.activo : false,
    delProducto: null,
    productoSinConsulta: false,
    sesion: sesion.preciosOtraMoneda(),
    soportado: sesion.preciosMonedaSoportado(),
    sinRespuesta: sesion.preciosMonedaSinRespuesta(),
    listos: sesion.preciosMonedaListos(),
  });
}

/**
 * `Cantidad: 12 (Caja)` — la cantidad adelante.
 *
 * ⚠️ **El dato principal de una presentación es cuántas unidades trae**, no
 * cómo se llama. Es lo que decide el precio y lo que el operador compara
 * entre filas; la descripción es contexto. `frc-mobile` mostraba solo
 * `Presentación: {{cantidad}}`, sin nombre.
 *
 * La descripción sale de la presentación y, si no tiene, de su tipo. Si no
 * hay ninguna, no se inventa un paréntesis vacío.
 */
export function etiquetaPresentacion(presentacion: Presentacion): string {
  const cantidad = formatearCantidad(
    presentacion.cantidad ?? 1,
    Number.isInteger(presentacion.cantidad ?? 1) ? 0 : 2,
  );
  // `descripcion` está tipada como el wrapper `String` en los modelos
  // portados. No se tocan —los usan otras pantallas— y se normaliza acá.
  const crudo = presentacion.descripcion ?? presentacion.tipoPresentacion?.descripcion;
  const nombre = crudo != null ? String(crudo).trim() : '';
  return nombre ? `Cantidad: ${cantidad} (${nombre})` : `Cantidad: ${cantidad}`;
}

/**
 * La foto de una presentación, o `null` si no tiene.
 *
 * ⚠️ **El central nunca devuelve `null` en `Presentacion.imagenPrincipal`.**
 * Si no encuentra la miniatura manda un PNG genérico «sin imagen»
 * (`ImageService.getImageWithMediaType`). Las fotos reales salen siempre de
 * `fileToBase64`, que las rotula `data:image/jpg`; el genérico es el único
 * `data:image/png`. Eso es lo que se usa para distinguirlos.
 */
export function imagenDePresentacion(valor: string | null | undefined): string | null {
  if (!valor || !valor.startsWith('data:image/') || valor.startsWith('data:image/png')) {
    return null;
  }
  return valor;
}
