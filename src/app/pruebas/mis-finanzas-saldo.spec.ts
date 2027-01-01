import { TestBed } from '@angular/core/testing';
import { print } from 'graphql';
import { firstValueFrom, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatosService } from '../core/graphql/datos.service';
import { MisFinanzasService } from '../pages/mis-finanzas/mis-finanzas.service';
import { APOLLO_DE_PRUEBA } from './apollo-de-prueba';

/** El crédito propio sale del `saldo` del central, el que valida la caja, y no de sumar compras abiertas. */
describe('Mis finanzas · el saldo es el de la caja', () => {
  let porId: ReturnType<typeof vi.fn>;
  let consultar: ReturnType<typeof vi.fn>;

  const resumen = (cliente: unknown) => {
    porId.mockReturnValue(of(cliente));
    return firstValueFrom(TestBed.inject(MisFinanzasService).resumenCredito(11));
  };

  beforeEach(() => {
    porId = vi.fn();
    // Una compra de diciembre que sigue ABIERTO aunque la liquidación ya se aprobó.
    consultar = vi.fn(() => of([{ id: 1, valorTotal: 300_000 }]));
    TestBed.configureTestingModule({
      imports: [...APOLLO_DE_PRUEBA],
      providers: [{ provide: DatosService, useValue: { porId, consultar } }],
    });
  });

  it('con la liquidación aprobada el crédito figura devuelto aunque la compra siga abierta', async () => {
    expect(await resumen({ id: 7, credito: 300_000, limiteCreditoEfectivo: 300_000, saldo: 300_000 })).toEqual({
      limite: 300_000,
      utilizado: 0,
      disponible: 300_000,
      porcentaje: 0,
    });
  });

  it('descuento parcial: lo utilizado es lo que falta', async () => {
    const r = await resumen({ id: 7, limiteCreditoEfectivo: 300_000, saldo: 180_000 });
    expect(r).toMatchObject({ utilizado: 120_000, disponible: 180_000, porcentaje: 40 });
  });

  it('saldo 0 y negativo son valores, no ausencia', async () => {
    expect(await resumen({ id: 7, limiteCreditoEfectivo: 300_000, saldo: 0 })).toMatchObject({ disponible: 0 });
    expect(await resumen({ id: 7, limiteCreditoEfectivo: 0, saldo: -50_000 })).toMatchObject({
      limite: 0,
      disponible: -50_000,
      porcentaje: 0,
    });
  });

  it('sin crédito propio usa el límite del grupo de convenio (#735)', async () => {
    const r = await resumen({ id: 7, credito: null, limiteCreditoEfectivo: 500_000, saldo: 400_000 });
    expect(r).toMatchObject({ limite: 500_000, utilizado: 100_000 });
  });

  it('si no es cliente no hay resumen; si falta el saldo es un error, no un cero', async () => {
    expect(await resumen(null)).toBeNull();
    await expect(resumen({ id: 7, limiteCreditoEfectivo: 300_000 })).rejects.toThrow('saldo');
  });

  it('la consulta pide el saldo y el límite que rige', async () => {
    await resumen({ id: 7, limiteCreditoEfectivo: 1, saldo: 1 });
    const query = print(porId.mock.calls[0][0].document);
    expect(query).toContain('data: clientePorPersonaId');
    expect(query).toContain('saldo');
    expect(query).toContain('limiteCreditoEfectivo');
  });
});
