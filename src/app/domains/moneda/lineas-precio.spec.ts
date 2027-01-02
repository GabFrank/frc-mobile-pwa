import { describe, expect, it } from 'vitest';

import { lineasDePrecio, type PrecioConvertido } from './lineas-precio';
import { Moneda } from './moneda.model';

describe('lineasDePrecio', () => {
  const moneda = (id: number, denominacion: string, simbolo: string, decimales = 2) =>
    Object.assign(new Moneda(), { id, denominacion, simbolo, decimales });
  // Como están cargadas en producción.
  const guarani = moneda(1, 'GUARANI', 'Gs.', 0);
  const real = moneda(2, 'REAL', 'R$');
  const dolar = moneda(3, 'DOLAR', 'US$');
  const peso = moneda(4, 'PESO ARG', 'AR$');
  const en = (m: Moneda, monto: number): PrecioConvertido => ({ moneda: m, decimales: m.decimales!, monto });
  const textos = (d: Parameters<typeof lineasDePrecio>[0]) => lineasDePrecio(d).map((l) => l.texto);

  it('precio en guaraníes: guaraní, real y dólar, en ese orden y sin el peso argentino', () => {
    const convertidos = [en(peso, 225), en(dolar, 0.75), en(real, 4.5), en(guarani, 4500)];
    const lineas = lineasDePrecio({ monto: 4500, propia: null, empresa: guarani, convertidos });

    expect(lineas.map((l) => l.texto)).toEqual(['₲ 4.500', 'R$ 4,50', 'US$ 0,75']);
    expect(lineas.map((l) => l.convertida)).toEqual([false, true, true]);
    expect(lineas[1].bandera).toContain('brazil');
  });

  it('precio en dólares: el guaraní va arriba y el dólar sale como está cargado, no el convertido', () => {
    const convertidos = [en(guarani, 169012), en(real, 158.25), en(dolar, 27.25)];
    const lineas = lineasDePrecio({ monto: 27.26, propia: dolar, empresa: guarani, convertidos });

    expect(lineas.map((l) => l.texto)).toEqual(['₲ 169.012', 'R$ 158,25', 'US$ 27,26']);
    expect(lineas.map((l) => l.convertida)).toEqual([true, true, false]);
  });

  it('precio en dólares sin conversión: solo el dólar, una vez y sin inventar guaraníes', () => {
    expect(textos({ monto: 27.26, propia: dolar, empresa: guarani, convertidos: [] })).toEqual(['US$ 27,26']);
  });

  it('sin guaraní pero con real: arriba la moneda del precio', () => {
    expect(textos({ monto: 27.26, propia: dolar, empresa: guarani, convertidos: [en(real, 158.25)] })).toEqual([
      'US$ 27,26',
      'R$ 158,25',
    ]);
  });

  it('una moneda que el central no mandó no aparece', () => {
    expect(textos({ monto: 4500, propia: null, empresa: guarani, convertidos: [en(dolar, 0.75)] })).toEqual([
      '₲ 4.500',
      'US$ 0,75',
    ]);
  });

  it('sin la moneda de la empresa todavía, el precio es en guaraníes como siempre', () => {
    expect(textos({ monto: 4500, propia: null, empresa: null, convertidos: [] })).toEqual(['₲ 4.500']);
  });
});
