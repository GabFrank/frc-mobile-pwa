import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatosService } from '../core/graphql/datos.service';
import { ConfiguracionVentaTarjetaGQL } from '../graphql/operaciones/venta-tarjeta/configuracionVentaTarjeta';
import { CountVentasTarjetaSinRegistrarGQL } from '../graphql/operaciones/venta-tarjeta/countVentasTarjetaSinRegistrar';
import { SaveVentaTarjetaGQL } from '../graphql/operaciones/venta-tarjeta/saveVentaTarjeta';
import { UpdateVentaTarjetaGQL } from '../graphql/operaciones/venta-tarjeta/updateVentaTarjeta';
import { VentaTarjetaPorIdGQL } from '../graphql/operaciones/venta-tarjeta/ventaTarjetaPorId';
import { VentaTarjetaPorVentaIdGQL } from '../graphql/operaciones/venta-tarjeta/ventaTarjetaPorVentaId';
import { VentasTarjetaPorCajaGQL } from '../graphql/operaciones/venta-tarjeta/ventasTarjetaPorCaja';
import { VentaTarjetaService } from '../pages/operaciones/venta-tarjeta/venta-tarjeta.service';

/**
 * Issue #164: si la consulta del contador fallaba, la pantalla decía
 * «Sin registrar: 0» y el cajero creía que no le quedaba nada pendiente.
 * Un contador que no se pudo leer no es un cero.
 */
describe('Venta con tarjeta · cupones sin registrar', () => {
  let datos: { consultar: ReturnType<typeof vi.fn> };
  let servicio: VentaTarjetaService;

  beforeEach(() => {
    datos = { consultar: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: DatosService, useValue: datos },
        { provide: ConfiguracionVentaTarjetaGQL, useValue: {} },
        { provide: SaveVentaTarjetaGQL, useValue: {} },
        { provide: UpdateVentaTarjetaGQL, useValue: {} },
        { provide: VentaTarjetaPorIdGQL, useValue: {} },
        { provide: VentaTarjetaPorVentaIdGQL, useValue: {} },
        { provide: VentasTarjetaPorCajaGQL, useValue: {} },
        { provide: CountVentasTarjetaSinRegistrarGQL, useValue: {} },
      ],
    });
    servicio = TestBed.inject(VentaTarjetaService);
  });

  const leer = () => {
    let valor: number | null | undefined;
    servicio.pendientes(5, 3).subscribe((n) => (valor = n));
    return valor;
  };

  it('devuelve lo que cuenta el central', () => {
    datos.consultar.mockReturnValue(of(4));
    expect(leer()).toBe(4);
  });

  it('cero pendientes sigue siendo cero', () => {
    datos.consultar.mockReturnValue(of(0));
    expect(leer()).toBe(0);
  });

  it('si la consulta falla devuelve null, no 0', () => {
    datos.consultar.mockReturnValue(throwError(() => new Error('sin conexión')));
    expect(leer()).toBeNull();
  });

  it('una respuesta vacía tampoco es un cero', () => {
    datos.consultar.mockReturnValue(of(null));
    expect(leer()).toBeNull();
  });
});
