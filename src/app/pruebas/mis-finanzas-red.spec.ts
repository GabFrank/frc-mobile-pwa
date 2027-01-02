import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatosService } from '../core/graphql/datos.service';
import { MisFinanzasService } from '../pages/mis-finanzas/mis-finanzas.service';
import { APOLLO_DE_PRUEBA } from './apollo-de-prueba';

describe('MisFinanzasService · crédito en la red de convenios (pwa #191)', () => {
  let consultar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    consultar = vi.fn();
    TestBed.configureTestingModule({
      imports: APOLLO_DE_PRUEBA,
      providers: [{ provide: DatosService, useValue: { consultar } }],
    });
  });

  const servicio = () => TestBed.inject(MisFinanzasService);

  it('arma un resumen por empresa con lo que emite el central', async () => {
    consultar.mockReturnValue(of([{ empresa: 'DON FRANCO', limite: 1_000_000, utilizado: 358_698 }]));

    const lista = await firstValueFrom(servicio().creditosRed());

    expect(lista).toHaveLength(1);
    expect(lista[0].empresa).toBe('DON FRANCO');
    expect(lista[0].resumen).toMatchObject({ limite: 1_000_000, utilizado: 358_698, disponible: 641_302 });
    expect(lista[0].resumen.porcentaje).toBeCloseTo(35.87, 2);
    expect(consultar.mock.calls[0][2]).toEqual({ mostrarCarga: false, notificarError: false });
  });

  it('null o lista vacía: nada que mostrar', async () => {
    consultar.mockReturnValue(of(null));
    expect(await firstValueFrom(servicio().creditosRed())).toEqual([]);
  });

  it('cualquier error (central sin la query, base, red) da lista vacía, nunca error', async () => {
    consultar.mockReturnValue(throwError(() => new Error("Field 'convenioRedMisCreditos' is undefined")));
    expect(await firstValueFrom(servicio().creditosRed())).toEqual([]);
  });

  it('sin nombre usa «la otra empresa»; sin límite no inventa un cero', async () => {
    consultar.mockReturnValue(of([{ empresa: null, limite: null, utilizado: null }]));
    const [c] = await firstValueFrom(servicio().creditosRed());
    expect(c.empresa).toBe('la otra empresa');
    expect(c.resumen).toEqual({ limite: null, utilizado: 0, disponible: null, porcentaje: 0 });

    consultar.mockReturnValue(of([{ empresa: 'X', limite: 0, utilizado: 0 }]));
    expect((await firstValueFrom(servicio().creditosRed()))[0].resumen).toMatchObject({ limite: 0, disponible: 0 });
  });

  it('compras de la red por empresa; un error da vacío y no arrastra nada', async () => {
    consultar.mockReturnValue(of([{ empresa: 'DON FRANCO', total: 3, compras: [{ id: 1, monto: 10 }] }, { empresa: null, compras: null }]));
    const r = await firstValueFrom(servicio().comprasRed());
    expect(r['DON FRANCO']).toEqual({ total: 3, compras: [{ id: 1, monto: 10 }] });
    expect(r['la otra empresa']).toEqual({ total: 0, compras: [] });
    expect(consultar.mock.calls[0][2]).toEqual({ mostrarCarga: false, notificarError: false });

    consultar.mockReturnValue(throwError(() => new Error("Field 'convenioRedMisCompras' is undefined")));
    expect(await firstValueFrom(servicio().comprasRed())).toEqual({});
  });
});
