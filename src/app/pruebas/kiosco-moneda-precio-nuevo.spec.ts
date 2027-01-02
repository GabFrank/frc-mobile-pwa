import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { EscanerService } from 'src/app/core/dispositivo/escaner.service';
import { MonedasSesion } from 'src/app/core/moneda/monedas-sesion';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { ConversionPrecioService } from 'src/app/domains/moneda/conversion-precio.service';
import { Moneda } from 'src/app/domains/moneda/moneda.model';
import { PrecioMonedaService } from 'src/app/domains/moneda/precio-moneda.service';
import { ProductoBusquedaService, sinImagenes } from 'src/app/domains/productos/producto-busqueda.service';
import { KioscoConfigService } from 'src/app/pages/producto/kiosco-config.service';
import { KioscoPage } from 'src/app/pages/producto/kiosco.page';

/**
 * #178: un precio en dólares creado después de entrar no está en la lista de
 * la sesión. El kiosco le pregunta al central antes de mostrarlo, en vez de
 * tomarlo como guaraníes.
 */
describe('Kiosco con un precio que no está en la lista de la sesión (#178)', () => {
  const dolar = Object.assign(new Moneda(), { id: 2, denominacion: 'DOLAR', simbolo: 'US$', decimales: 2 });
  const guarani = Object.assign(new Moneda(), { id: 1, denominacion: 'GUARANI', simbolo: '₲', decimales: 0 });
  const producto = (id: number, precioId: number | null, precio: number) => ({
    id,
    descripcion: `PRODUCTO ${id}`,
    presentaciones: [
      {
        id: id * 10,
        cantidad: 1,
        precioPrincipal: { id: id * 10, precio },
        precios: precioId == null ? [] : [{ id: precioId, precio, principal: true, activo: true }],
      },
    ],
  });
  const lattafa = producto(15733, 17564, 27.26);

  type Monedas = Map<string, Moneda | null> | null;

  const montar = (monedasDeProducto: (id: number) => Promise<Monedas>, opciones: { soportado?: boolean; sinRespuesta?: boolean; lista?: Map<string, Moneda> } = {}) => {
    const consulta = vi.fn(monedasDeProducto);
    const porEscaneo = vi.fn((codigo: string) => of<unknown>(codigo === '2' ? producto(2, 20, 5000) : lattafa));
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate: vi.fn() } },
        { provide: ProductoBusquedaService, useValue: { porEscaneo, imagenesDePresentaciones: vi.fn(() => of(sinImagenes())) } },
        { provide: EscanerService, useValue: {} },
        { provide: ConversionPrecioService, useValue: { convertirDesde: vi.fn(() => of([])) } },
        {
          provide: PrecioMonedaService,
          useValue: {
            listo: vi.fn(async () => undefined),
            monedaDe: (id: unknown) => TestBed.inject(MonedasSesion).preciosOtraMoneda().get(String(id)) ?? null,
            monedasDeProducto: consulta,
          },
        },
        { provide: KioscoConfigService, useValue: { modo: signal('lector') } },
        { provide: DialogoService, useValue: {} },
      ],
    });
    const sesion = TestBed.inject(MonedasSesion);
    sesion.empresa.set(guarani);
    sesion.preciosMonedaListos.set(true);
    sesion.preciosMonedaSoportado.set(opciones.soportado ?? true);
    sesion.preciosMonedaSinRespuesta.set(opciones.sinRespuesta ?? false);
    sesion.preciosOtraMoneda.set(opciones.lista ?? new Map());
    const c = TestBed.createComponent(KioscoPage).componentInstance;
    return { c, consulta, porEscaneo, sesion };
  };

  const escanear = async (c: KioscoPage, codigo = '1') => {
    c.texto.set(codigo);
    c.buscar();
    for (let i = 0; i < 15; i++) await Promise.resolve();
  };

  it('lo muestra en dólares, no en guaraníes', async () => {
    const { c, consulta } = montar(async () => new Map([['17564', dolar]]));
    await escanear(c);

    expect(consulta).toHaveBeenCalledWith(15733);
    expect(c.vitrina()?.lineas[0].texto).toBe('US$ 27,26');
  });

  it('un precio en guaraníes sale como siempre', async () => {
    const { c } = montar(async () => new Map([['20', null]]));
    await escanear(c, '2');

    expect(c.vitrina()?.lineas[0].texto).toBe('₲ 5.000');
  });

  it.each<[string, Monedas]>([
    ['no responde', null],
    ['no trae ese precio', new Map([['1', dolar]])],
  ])('si la consulta %s, avisa y no muestra ningún importe', async (_, respuesta) => {
    const { c } = montar(async () => respuesta);
    await escanear(c);

    expect(c.vitrina()).toBeNull();
    expect(c.error()).toBe('No se pudo confirmar el precio. Probá de nuevo.');
    expect(c.buscando()).toBe(false);
  });

  it('si está en la lista no consulta, y un refresco no le cambia la moneda en pantalla', async () => {
    const { c, consulta, sesion } = montar(async () => null, { lista: new Map([['17564', dolar]]) });
    await escanear(c);
    expect(consulta).not.toHaveBeenCalled();

    sesion.preciosOtraMoneda.set(new Map());
    expect(c.vitrina()?.lineas[0].texto).toBe('US$ 27,26');
  });

  it('con un central viejo no consulta', async () => {
    const { c, consulta } = montar(async () => null, { soportado: false });
    await escanear(c, '2');

    expect(consulta).not.toHaveBeenCalled();
    expect(c.vitrina()?.lineas[0].texto).toBe('₲ 5.000');
  });

  it('un precio sin id no consulta ni deja al producto sin precio', async () => {
    const { c, consulta, porEscaneo } = montar(async () => null);
    porEscaneo.mockReturnValue(of(producto(7, null, 9000)));
    await escanear(c);

    expect(consulta).not.toHaveBeenCalled();
    expect(c.vitrina()?.lineas[0].texto).toBe('₲ 9.000');
  });

  describe('si la lista de la sesión sigue sin responder (#209)', () => {
    const sinLista = { soportado: false, sinRespuesta: true };

    it.each<[string, string, Monedas, string]>([
      ['en dólares', '1', new Map([['17564', dolar]]), 'US$ 27,26'],
      ['en guaraníes', '2', new Map([['20', null]]), '₲ 5.000'],
    ])('le pregunta al central por el producto: un precio %s sale bien', async (_, codigo, respuesta, precio) => {
      const { c, consulta } = montar(async () => respuesta, sinLista);
      await escanear(c, codigo);

      expect(consulta).toHaveBeenCalledTimes(1);
      expect(c.vitrina()?.lineas[0].texto).toBe(precio);
    });

    it('no confía en lo que había en la lista', async () => {
      const { c, consulta } = montar(async () => null, { ...sinLista, lista: new Map([['17564', dolar]]) });
      await escanear(c);

      expect(consulta).toHaveBeenCalledTimes(1);
      expect(c.vitrina()).toBeNull();
    });

    it('si tampoco responde por el producto, avisa y no muestra ningún importe', async () => {
      const { c } = montar(async () => null, sinLista);
      await escanear(c, '2');

      expect(c.vitrina()).toBeNull();
      expect(c.error()).toBe('No se pudo confirmar el precio. Probá de nuevo.');
    });

    it('un precio sin id no se puede confirmar: avisa', async () => {
      const { c, porEscaneo } = montar(async () => new Map(), sinLista);
      porEscaneo.mockReturnValue(of(producto(7, null, 9000)));
      await escanear(c);

      expect(c.vitrina()).toBeNull();
      expect(c.error()).toBe('No se pudo confirmar el precio. Probá de nuevo.');
    });
  });

  it('la respuesta de un escaneo viejo no pisa al nuevo', async () => {
    let responder!: (m: Monedas) => void;
    const { c } = montar((id) =>
      id === 15733 ? new Promise((r) => (responder = r)) : Promise.resolve(new Map([['20', null]])),
    );
    await escanear(c);
    expect(c.vitrina()).toBeNull();
    await escanear(c, '2');
    responder(new Map([['17564', dolar]]));
    await escanear(c, '');

    expect(c.producto()?.id).toBe(2);
    expect(c.vitrina()?.lineas[0].texto).toBe('₲ 5.000');
  });
});
