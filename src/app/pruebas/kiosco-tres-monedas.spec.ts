import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NEVER, Observable, of, Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EscanerService } from 'src/app/core/dispositivo/escaner.service';
import { DatosService } from 'src/app/core/graphql/datos.service';
import { MonedasSesion } from 'src/app/core/moneda/monedas-sesion';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { Moneda } from 'src/app/domains/moneda/moneda.model';
import { PrecioMonedaService } from 'src/app/domains/moneda/precio-moneda.service';
import { ProductoBusquedaService, sinImagenes } from 'src/app/domains/productos/producto-busqueda.service';
import {
  ConvertirPreciosDesdeGQL,
  ConvertirPreciosGQL,
  type PreciosEnMoneda,
} from 'src/app/graphql/operaciones/moneda/convertirPrecios';
import { KioscoConfigService } from 'src/app/pages/producto/kiosco-config.service';
import { KioscoPage } from 'src/app/pages/producto/kiosco.page';

/**
 * El kiosco muestra guaraníes, reales y dólares a la vez. Corre con el
 * `ConversionPrecioService` real: el tope de la conversión es parte de lo que
 * se prueba.
 */
describe('Kiosco: los precios en las tres monedas', () => {
  const moneda = (id: number, denominacion: string, simbolo: string, decimales: number) =>
    Object.assign(new Moneda(), { id, denominacion, simbolo, decimales });
  const guarani = moneda(1, 'GUARANI', 'Gs.', 0);
  const real = moneda(2, 'REAL', 'R$', 2);
  const dolar = moneda(3, 'DOLAR', 'US$', 2);

  const presentacion = (id: number, cantidad: number, precio: number) => ({
    id,
    cantidad,
    precios: [{ id: id + 1000, precio, principal: true, activo: true }],
  });
  const productos: Record<string, unknown> = {
    cerveza: { id: 1, descripcion: 'CERVEZA', presentaciones: [presentacion(10, 1, 4500), presentacion(11, 12, 51000)] },
    perfume: { id: 2, descripcion: 'PERFUME', presentaciones: [presentacion(20, 1, 27.26)] },
    mixto: { id: 3, descripcion: 'MIXTO', presentaciones: [presentacion(30, 1, 7000), presentacion(31, 6, 10)] },
    sinPrecio: { id: 4, descripcion: 'SIN PRECIO', presentaciones: [] },
  };
  // Los precios 1020 (perfume) y 1031 (caja del mixto) están en dólares.
  const enDolares = new Map([['1020', dolar], ['1031', dolar]]);

  const filas = (gs: number[], rs: number[], us: number[]): PreciosEnMoneda[] => [
    { moneda: guarani, decimales: 0, montos: gs },
    { moneda: real, decimales: 2, montos: rs },
    { moneda: dolar, decimales: 2, montos: us },
  ];
  const DESDE_GS = 'desde-gs';
  const DESDE_US = 'desde-us';

  let respuestas: Record<string, () => Observable<PreciosEnMoneda[]>>;
  let codigos: string[];
  let escanearCamara: ReturnType<typeof vi.fn>;

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const pasar = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

  const montar = (modo: 'lector' | 'camara' = 'lector') => {
    respuestas = {
      [DESDE_GS]: () => of(filas([4500, 51000], [4.5, 51], [0.75, 8.5])),
      [DESDE_US]: () => of(filas([169012], [158.25], [27.25])),
    };
    escanearCamara = vi.fn(async () => codigos.shift() ?? null);
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate: vi.fn() } },
        {
          provide: ProductoBusquedaService,
          useValue: {
            porEscaneo: vi.fn((codigo: string) => of(productos[codigo])),
            imagenesDePresentaciones: vi.fn(() => of(sinImagenes())),
          },
        },
        { provide: EscanerService, useValue: { escanear: escanearCamara } },
        { provide: DatosService, useValue: { consultar: vi.fn((gql: string) => respuestas[gql]()) } },
        { provide: ConvertirPreciosGQL, useValue: DESDE_GS },
        { provide: ConvertirPreciosDesdeGQL, useValue: DESDE_US },
        {
          provide: PrecioMonedaService,
          useValue: { listo: vi.fn(async () => undefined), monedaDe: (id: unknown) => enDolares.get(String(id)) ?? null },
        },
        { provide: KioscoConfigService, useValue: { modo: signal(modo) } },
        { provide: DialogoService, useValue: { abrir: vi.fn(async () => undefined) } },
      ],
    });
    const sesion = TestBed.inject(MonedasSesion);
    sesion.empresa.set(guarani);
    sesion.preciosMonedaListos.set(true);
    return TestBed.createComponent(KioscoPage).componentInstance;
  };

  const escanear = async (c: KioscoPage, codigo: string) => {
    // El lector escribe a continuación de lo que haya en el campo.
    c.texto.set(c.texto() + codigo);
    void c.buscar();
    await pasar();
  };
  /** Lo que lee el cliente. */
  const enPantalla = (c: KioscoPage) => {
    const v = c.buscando() ? null : c.vitrina();
    return v ? v.lineas.map((l) => l.texto) : null;
  };

  it('en guaraníes (bodega), el precio sale al instante y las otras monedas después', async () => {
    const c = montar();
    const respuesta = new Subject<PreciosEnMoneda[]>();
    respuestas[DESDE_GS] = () => respuesta;
    await escanear(c, 'cerveza');
    expect(enPantalla(c)).toEqual(['₲ 4.500']);
    expect(c.convirtiendo()).toBe(true);

    respuesta.next(filas([4500, 51000], [4.5, 51], [0.75, 8.5]));
    respuesta.complete();
    expect(enPantalla(c)).toEqual(['₲ 4.500', 'R$ 4,50', 'US$ 0,75']);
  });

  it('tocar otra presentación cambia los tres precios', async () => {
    const c = montar();
    await escanear(c, 'cerveza');
    c.elegir(c.presentaciones()[1]);
    expect(enPantalla(c)).toEqual(['₲ 51.000', 'R$ 51,00', 'US$ 8,50']);
  });

  it('en dólares (farmacia), espera la conversión y muestra el guaraní arriba', async () => {
    const c = montar();
    const respuesta = new Subject<PreciosEnMoneda[]>();
    respuestas[DESDE_US] = () => respuesta;
    await escanear(c, 'perfume');
    expect(enPantalla(c)).toBeNull();

    respuesta.next(filas([169012], [158.25], [27.25]));
    respuesta.complete();
    await pasar();
    expect(enPantalla(c)).toEqual(['₲ 169.012', 'R$ 158,25', 'US$ 27,26']);
  });

  it('en dólares con la conversión colgada: a los 4 s, solo el dólar, y lo que llegue tarde no lo cambia', async () => {
    const c = montar();
    const respuesta = new Subject<PreciosEnMoneda[]>();
    respuestas[DESDE_US] = () => respuesta;
    await escanear(c, 'perfume');
    await pasar(3_900);
    expect(enPantalla(c)).toBeNull();
    await pasar(100);
    expect(enPantalla(c)).toEqual(['US$ 27,26']);

    respuesta.next(filas([169012], [158.25], [27.25]));
    await pasar();
    expect(enPantalla(c)).toEqual(['US$ 27,26']);
  });

  it('en guaraníes sin conversión, a los 4 s se suelta el lugar reservado', async () => {
    const c = montar();
    respuestas[DESDE_GS] = () => NEVER;
    await escanear(c, 'cerveza');
    await pasar(4_000);
    expect(c.convirtiendo()).toBe(false);
    expect(enPantalla(c)).toEqual(['₲ 4.500']);
  });

  it('con presentaciones en monedas distintas, un grupo colgado no deja al otro sin convertir', async () => {
    const c = montar();
    respuestas[DESDE_GS] = () => NEVER;
    respuestas[DESDE_US] = () => of(filas([62000], [58.05], [10]));
    await escanear(c, 'mixto');
    expect(enPantalla(c)).toBeNull();
    await pasar(4_000);
    expect(enPantalla(c)).toEqual(['₲ 7.000']);
    c.elegir(c.presentaciones()[1]);
    expect(enPantalla(c)).toEqual(['₲ 62.000', 'R$ 58,05', 'US$ 10,00']);
  });

  it('un producto sin precio no queda esperando', async () => {
    const c = montar();
    await escanear(c, 'sinPrecio');
    expect(c.buscando()).toBe(false);
    expect(c.convirtiendo()).toBe(false);
    expect(c.producto()?.id).toBe(4);
  });

  it('la limpieza del producto anterior no corta la espera del nuevo', async () => {
    const c = montar();
    await escanear(c, 'cerveza');
    await pasar(17_000);
    const respuesta = new Subject<PreciosEnMoneda[]>();
    respuestas[DESDE_US] = () => respuesta;
    await escanear(c, 'perfume');
    await pasar(3_500);
    respuesta.next(filas([169012], [158.25], [27.25]));
    respuesta.complete();
    await pasar();
    expect(enPantalla(c)).toEqual(['₲ 169.012', 'R$ 158,25', 'US$ 27,26']);
    await pasar(19_000);
    expect(enPantalla(c)).not.toBeNull();
  });

  it('la conversión de un escaneo viejo no pisa al nuevo', async () => {
    const c = montar();
    const vieja = new Subject<PreciosEnMoneda[]>();
    respuestas[DESDE_US] = () => vieja;
    await escanear(c, 'perfume');
    await escanear(c, 'cerveza');
    vieja.next(filas([169012], [158.25], [27.25]));
    vieja.complete();
    await pasar();
    expect(enPantalla(c)).toEqual(['₲ 4.500', 'R$ 4,50', 'US$ 0,75']);
  });

  it('en modo cámara, el escáner reabre contando desde que se ve el precio', async () => {
    const c = montar('camara');
    codigos = ['perfume'];
    respuestas[DESDE_US] = () => NEVER;
    // La pantalla abre la cámara sola al entrar.
    await pasar(4_000);
    expect(enPantalla(c)).toEqual(['US$ 27,26']);
    await pasar(2_400);
    expect(escanearCamara).toHaveBeenCalledTimes(1);
    await pasar(100);
    expect(escanearCamara).toHaveBeenCalledTimes(2);
    c.salir();
  });

  it('abrir la configuración mientras se convierte no deja dos cámaras en cadena', async () => {
    const c = montar('camara');
    codigos = ['perfume'];
    respuestas[DESDE_US] = () => NEVER;
    // La pantalla abre la cámara sola al entrar.
    await pasar(1_000);
    // Al cerrarse, la configuración abre la cámara una vez; el escaneo viejo no suma otra.
    escanearCamara.mockImplementation(() => new Promise(() => undefined));
    await c.configurar();
    await pasar(10_000);
    expect(escanearCamara).toHaveBeenCalledTimes(2);
    c.salir();
  });

  it('pasar el mismo producto otra vez durante la espera no junta los dos códigos', async () => {
    const c = montar();
    respuestas[DESDE_US] = () => NEVER;
    await escanear(c, 'perfume');
    await escanear(c, 'perfume');
    await pasar(4_000);
    expect(enPantalla(c)).toEqual(['US$ 27,26']);
  });

  it('lo que el lector va escribiendo no se borra cuando sale el precio anterior', async () => {
    const c = montar();
    respuestas[DESDE_US] = () => NEVER;
    await escanear(c, 'perfume');
    c.texto.set('cerv');
    await pasar(4_000);
    expect(c.texto()).toBe('cerv');
  });

  it('tocar el botón de escanear durante la espera no deja dos cámaras en cadena', async () => {
    const c = montar('camara');
    codigos = ['perfume'];
    respuestas[DESDE_US] = () => NEVER;
    await pasar(1_000);
    escanearCamara.mockImplementation(() => new Promise(() => undefined));
    void c.escanear();
    await pasar(10_000);
    expect(escanearCamara).toHaveBeenCalledTimes(2);
    c.salir();
  });

  it('en guaraníes, la cámara no tapa los reales y dólares que están llegando', async () => {
    const c = montar('camara');
    codigos = ['cerveza'];
    const respuesta = new Subject<PreciosEnMoneda[]>();
    respuestas[DESDE_GS] = () => respuesta;
    await pasar(3_500);
    expect(escanearCamara).toHaveBeenCalledTimes(1);
    respuesta.next(filas([4500, 51000], [4.5, 51], [0.75, 8.5]));
    respuesta.complete();
    await pasar(2_400);
    expect(escanearCamara).toHaveBeenCalledTimes(1);
    await pasar(100);
    expect(escanearCamara).toHaveBeenCalledTimes(2);
    c.salir();
  });

  it('el campo queda vacío aunque el Enter llegue antes de que se redibuje', async () => {
    montar();
    await pasar(100);
    const campo = document.querySelector<HTMLInputElement>('.campo')!;
    respuestas[DESDE_US] = () => NEVER;
    campo.value = 'perfume';
    campo.dispatchEvent(new Event('input', { bubbles: true }));
    campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await pasar(100);
    expect(campo.value).toBe('');
  });

  it('la línea de tiempo arranca de nuevo al tocar otra presentación y se va con el producto', async () => {
    const c = montar();
    const linea = () => document.querySelector<HTMLElement>('.tiempo-resta');
    await pasar(100);
    expect(linea()).toBeNull();

    await escanear(c, 'cerveza');
    await pasar(15_000);
    const primera = linea();
    expect(primera?.style.getPropertyValue('--duracion')).toBe('20000ms');

    c.elegir(c.presentaciones()[1]);
    await pasar(19_900);
    expect(linea()).not.toBeNull();
    expect(linea()).not.toBe(primera);

    await pasar(200);
    expect(linea()).toBeNull();
  });
});
