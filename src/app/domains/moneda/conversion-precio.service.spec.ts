import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatosService } from 'src/app/core/graphql/datos.service';
import { ConvertirPreciosDesdeGQL, ConvertirPreciosGQL } from 'src/app/graphql/operaciones/moneda/convertirPrecios';
import { ConversionPrecioService, TOPE_CONVERSION_MS } from './conversion-precio.service';

describe('ConversionPrecioService.convertirDesde', () => {
  const hoy = { document: 'hoy' };
  const desde = { document: 'desde' };
  const fila = { moneda: { id: '2', denominacion: 'DOLAR', simbolo: 'US$' }, decimales: 2, montos: [1] };
  let respuestas: Map<unknown, () => Observable<unknown>>;
  let consultar: ReturnType<typeof vi.fn>;
  let servicio: ConversionPrecioService;

  beforeEach(() => {
    respuestas = new Map<unknown, () => Observable<unknown>>([
      [hoy, () => of([fila])],
      [desde, () => of([fila])],
    ]);
    consultar = vi.fn((gql: unknown) => respuestas.get(gql)!());
    TestBed.configureTestingModule({
      providers: [
        { provide: DatosService, useValue: { consultar } },
        { provide: ConvertirPreciosGQL, useValue: hoy },
        { provide: ConvertirPreciosDesdeGQL, useValue: desde },
      ],
    });
    servicio = TestBed.inject(ConversionPrecioService);
  });

  it('sin moneda de origen usa la consulta de siempre', () => {
    servicio.convertirDesde([100], null).subscribe();
    expect(consultar).toHaveBeenCalledTimes(1);
    expect(consultar.mock.calls[0][0]).toBe(hoy);
    expect(consultar.mock.calls[0][1]).toEqual({ montosGs: [100] });
  });

  it('con moneda de origen pide la nueva con montos y monedaOrigenId', () => {
    servicio.convertirDesde([4.5], 2).subscribe();
    expect(consultar.mock.calls[0][0]).toBe(desde);
    expect(consultar.mock.calls[0][1]).toEqual({ montos: [4.5], monedaOrigenId: 2 });
  });

  it.each([
    ['con moneda de origen', desde, 2],
    ['sin moneda de origen', hoy, null],
  ])('%s, si falla devuelve vacío y no reconvierte el importe como guaraníes', (_, gql, origen) => {
    respuestas.set(gql, () => throwError(() => new Error('Failed to fetch')));
    let filas: unknown;
    servicio.convertirDesde([27.26], origen).subscribe((f) => (filas = f));
    expect(consultar).toHaveBeenCalledTimes(1);
    expect(filas).toEqual([]);
  });

  it('una consulta colgada termina en vacío al llegar al tope', () => {
    vi.useFakeTimers();
    try {
      respuestas.set(desde, () => NEVER);
      let filas: unknown;
      servicio.convertirDesde([27.26], 2).subscribe((f) => (filas = f));
      vi.advanceTimersByTime(TOPE_CONVERSION_MS - 1);
      expect(filas).toBeUndefined();
      vi.advanceTimersByTime(1);
      expect(filas).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});
