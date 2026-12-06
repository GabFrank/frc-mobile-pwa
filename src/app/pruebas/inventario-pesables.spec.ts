import { describe, expect, it } from 'vitest';

import { InventarioProductoItem } from '../domains/inventario/inventario.model';
import {
  cantidadDeConteo,
  diferenciaConSigno,
  esPesable,
  hayPesables,
} from '../pages/inventario/inventario-conteo';

/**
 * Issue #170: las cantidades de los pesables se mostraban con 2 decimales.
 * La balanza pesa en gramos, así que un gramo de diferencia se veía «−0,00»
 * al lado de «Modificado», y el stock 8,117 kg se veía «8,12».
 */
const item = (balanza: boolean | undefined, extra: Partial<InventarioProductoItem> = {}) =>
  ({
    id: 1,
    presentacion: { id: 10, cantidad: 1, producto: { id: 100, descripcion: 'P', balanza } },
    ...extra,
  }) as InventarioProductoItem;

describe('Inventario · cantidades de los pesables', () => {
  it('un pesable lo dice el producto de la presentación', () => {
    expect(esPesable(item(true))).toBe(true);
    expect(esPesable(item(false))).toBe(false);
    expect(esPesable(item(undefined))).toBe(false);
    expect(esPesable({ id: 1 } as InventarioProductoItem)).toBe(false);
  });

  it('una zona con algún pesable formatea su total en gramos', () => {
    expect(hayPesables([item(false), item(true)])).toBe(true);
    expect(hayPesables([item(false), item(undefined)])).toBe(false);
    expect(hayPesables([])).toBe(false);
  });

  it('el stock de un pesable se ve con los tres decimales de la balanza', () => {
    expect(cantidadDeConteo(8.117, true)).toBe('8,117');
    // Como llega del central (Float de 4 bytes): igual se ve 8,117.
    expect(cantidadDeConteo(Math.fround(8.117), true)).toBe('8,117');
    expect(cantidadDeConteo(1234.567, true)).toBe('1.234,567');
  });

  it('los productos por unidad se ven como siempre', () => {
    expect(cantidadDeConteo(3586, false)).toBe('3.586');
    expect(cantidadDeConteo(2.5, false)).toBe('2,50');
  });

  it('un gramo de diferencia se ve, no «−0,00»', () => {
    expect(diferenciaConSigno(-0.001, true)).toBe('−0,001');
    expect(diferenciaConSigno(0.25, true)).toBe('+0,250');
  });

  it('la diferencia de un producto por unidad no cambia', () => {
    expect(diferenciaConSigno(-291, false)).toBe('−291');
    expect(diferenciaConSigno(11, false)).toBe('+11');
  });
});
