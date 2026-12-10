import { describe, expect, it } from 'vitest';

import { InventarioProductoItem } from '../domains/inventario/inventario.model';
import {
  diferenciaDe,
  fueContadoEnEstaToma,
  productosConcluidos,
  resumirInventario,
  resumirItems,
  sinRuido,
} from '../pages/inventario/inventario-conteo';

/**
 * ⚠️ **`cantidad` es lo contado y `cantidadFisica` lo que dice el sistema**,
 * al revés de lo que sugieren los nombres.
 *
 * No es una interpretación: `InventarioGraphQL.finalizarInventarioEnSucursal()`
 * suma `ipi.getCantidad() * presentacion.getCantidad()` y le resta el saldo
 * de `movimiento_stock`. El campo que el central toma como conteo es
 * `cantidad`. `frc-mobile` coincide: el input del diálogo de conteo escribe
 * `cantidad`, y `cantidadFisica`/`cantidadAnterior` guardan el stock del
 * sistema al momento de crear el ítem.
 *
 * Un ítem sin contar llega entonces con `cantidad` nula y `cantidadFisica`
 * cargada, que es justo la forma en que lo crea la app cuando se suma un
 * producto a la toma.
 */
const item = (extra: Partial<InventarioProductoItem> = {}): InventarioProductoItem => ({
  id: 1,
  cantidadFisica: 10,
  ...extra,
});

describe('Diferencia de un ítem', () => {
  it('es lo contado menos lo que dice el sistema', () => {
    expect(diferenciaDe(item({ cantidadFisica: 10, cantidad: 7 }))).toBe(-3);
    expect(diferenciaDe(item({ cantidadFisica: 10, cantidad: 12 }))).toBe(2);
  });

  it('la calcula con el mismo campo que el central suma al finalizar', () => {
    // Regresión: la PWA escribía el conteo en `cantidadFisica` y dejaba
    // `cantidad` como vino, así que `finalizarInventario` —que suma
    // `cantidad`— ignoraba todo lo contado desde el teléfono y ajustaba el
    // stock contra un número que nadie contó. Los dos campos van distintos
    // a propósito: si la función leyera uno por otro, el signo se invierte.
    const contadoDeMenos = item({ cantidad: 3, cantidadFisica: 8 });
    expect(diferenciaDe(contadoDeMenos)).toBe(-5);
  });

  it('sin contar es null, que no es lo mismo que cero', () => {
    // Cero significa «contado y coincide»; null, «todavía no se contó».
    expect(diferenciaDe(item({ cantidad: undefined }))).toBeNull();
    expect(diferenciaDe(item({ cantidadFisica: 10, cantidad: 10 }))).toBe(0);
  });

  it('sin stock del sistema, lo contado es todo sobrante', () => {
    expect(diferenciaDe(item({ cantidadFisica: undefined, cantidad: 5 }))).toBe(5);
  });
});

/**
 * Issue #164, visto en la caja gris: el stock llega como `Float` de 4 bytes
 * (8,117 kg viaja como 8.116999626159668) y la carga mostraba «+0,00» y
 * contaba el renglón «con diferencia» aunque coincidiera.
 */
describe('Diferencia sin ruido de punto flotante', () => {
  const comoFloat = (n: number) => Math.fround(n);

  it('el stock que llega como Float no es una diferencia', () => {
    expect(diferenciaDe(item({ cantidad: 8.117, cantidadFisica: comoFloat(8.117) }))).toBe(0);
    expect(diferenciaDe(item({ cantidad: 1234.567, cantidadFisica: comoFloat(1234.567) }))).toBe(0);
    expect(sinRuido(0.1 * 3 - 0.3)).toBe(0);
  });

  it('un gramo de diferencia sigue siendo diferencia', () => {
    expect(diferenciaDe(item({ cantidad: 1.233, cantidadFisica: 1.234 }))).toBeCloseTo(-0.001, 9);
    expect(sinRuido(0.001)).toBe(0.001);
  });

  it('un renglón que coincide no cuenta como «con diferencia»', () => {
    const resumen = resumirItems([
      item({ id: 1, cantidad: 8.117, cantidadFisica: comoFloat(8.117) }),
      item({ id: 2, cantidad: 7, cantidadFisica: 10 }),
    ]);
    expect(resumen.conDiferencia).toBe(1);
    expect(resumen.diferencia).toBe(-3);
  });
});

describe('Qué se contó en esta toma', () => {
  it('un ítem contado cuenta', () => {
    expect(fueContadoEnEstaToma(item({ cantidad: 5 }))).toBe(true);
  });

  it('contado en cero también cuenta', () => {
    // Cero es un resultado del conteo: la góndola estaba vacía.
    expect(fueContadoEnEstaToma(item({ cantidad: 0 }))).toBe(true);
  });

  it('un ítem sin contar no', () => {
    // Trae el stock del sistema, pero nadie fue a la góndola todavía.
    expect(fueContadoEnEstaToma(item())).toBe(false);
  });
});

describe('Resumen del conteo', () => {
  it('separa lo contado de lo que falta contar', () => {
    const resumen = resumirItems([
      item({ id: 1, cantidadFisica: 10, cantidad: 10 }),
      item({ id: 2, cantidadFisica: 5, cantidad: 3 }),
      item({ id: 3, cantidadFisica: 8 }),
      item({ id: 4, cantidadFisica: undefined }),
    ]);

    // Contados: solo el 1 y el 2. Los otros dos siguen sin contar.
    expect(resumen.contados).toBe(2);
  });

  it('suma las diferencias y cuenta cuántos ítems las tienen', () => {
    const resumen = resumirItems([
      item({ id: 1, cantidadFisica: 10, cantidad: 7 }),
      item({ id: 2, cantidadFisica: 5, cantidad: 6 }),
      item({ id: 3, cantidadFisica: 4, cantidad: 4 }),
    ]);

    expect(resumen.conDiferencia).toBe(2);
    expect(resumen.diferencia).toBe(-2);
  });

  it('un ítem revisado también está contado', () => {
    const resumen = resumirItems([item({ cantidad: 10, revisado: true })]);
    expect(resumen.contados).toBe(1);
    expect(resumen.revisados).toBe(1);
  });

  it('lo que no se contó no aporta a la diferencia', () => {
    // Sin conteo no hay diferencia que reportar: falta contarlo, no es que
    // coincida con el sistema.
    const resumen = resumirItems([item({ id: 1, cantidadFisica: 10 })]);
    expect(resumen.diferencia).toBe(0);
    expect(resumen.conDiferencia).toBe(0);
  });

  it('una lista vacía no rompe', () => {
    expect(resumirItems([]).contados).toBe(0);
    expect(resumirInventario([]).contados).toBe(0);
  });

  it('resume todas las zonas juntas', () => {
    const resumen = resumirInventario([
      { id: 1, inventarioProductoItemList: [item({ cantidadFisica: 10, cantidad: 8 })] },
      { id: 2, inventarioProductoItemList: [item({ cantidadFisica: 5, cantidad: 6 })] },
    ]);
    expect(resumen.contados).toBe(2);
    expect(resumen.diferencia).toBe(-1);
  });
});

describe('Zonas concluidas', () => {
  it('cuenta los marcados', () => {
    expect(productosConcluidos([{ id: 1, concluido: true }, { id: 2 }, { id: 3, concluido: true }])).toBe(2);
  });
});

/**
 * Los ítems que nadie contó.
 *
 * ⚠️ **Al finalizar, el central NO les toca el stock**: los saltea. Antes ni
 * siquiera se podía finalizar —`cantidad` es nullable y multiplicarla reventaba
 * con un NullPointerException—, así que ninguna toma con un ítem sin contar se
 * podía cerrar. Ahora se saltean, y por eso la confirmación de *Finalizar*
 * tiene que decir cuántos son: es la última oportunidad de volver a contarlos.
 */
describe('Ítems sin contar en el resumen', () => {
  const item = (cantidad?: number) => ({ id: 1, cantidad, cantidadFisica: 10 });

  it('los cuenta aparte de los contados', () => {
    const r = resumirItems([item(7), item(), item()] as never);

    expect(r.contados).toBe(1);
    expect(r.sinContar).toBe(2);
  });

  it('contar cero es contar', () => {
    // Cero dice «no hay nada en la góndola»; sin contar dice «nadie fue a
    // mirar». Es la distinción de la que depende que el stock no se vaya a
    // cero solo.
    const r = resumirItems([item(0)] as never);

    expect(r.contados).toBe(1);
    expect(r.sinContar).toBe(0);
    // Cero contra 10 del sistema sí es una diferencia.
    expect(r.conDiferencia).toBe(1);
  });

  it('una zona vacía no tiene ítems sin contar', () => {
    expect(resumirItems([]).sinContar).toBe(0);
  });
});
