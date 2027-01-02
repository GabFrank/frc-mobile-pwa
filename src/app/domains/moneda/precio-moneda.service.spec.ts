import { TestBed } from '@angular/core/testing';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DatosService } from 'src/app/core/graphql/datos.service';
import { MonedasSesion } from 'src/app/core/moneda/monedas-sesion';
import { MonedaDePreciosDeProductoGQL, PreciosEnOtraMonedaGQL } from 'src/app/graphql/operaciones/moneda/convertirPrecios';
import { PrecioMonedaService, REFRESCO_MS, TOPE_LISTA_MS } from './precio-moneda.service';

describe('PrecioMonedaService', () => {
  const gql = { document: 'precios' };
  let respuesta: () => Observable<unknown>;
  let consultar: ReturnType<typeof vi.fn>;
  let servicio: PrecioMonedaService;
  let sesion: MonedasSesion;

  const centralViejo = () =>
    throwError(
      () => new Error(
        "Validation error of type FieldUndefined: Field 'preciosEnOtraMoneda' in type 'Query' is undefined @ 'preciosEnOtraMoneda'",
      ),
    );

  beforeEach(() => {
    respuesta = () => of([{ precioId: '10', moneda: { id: '2', denominacion: 'DOLAR', simbolo: 'US$', decimales: 2 } }]);
    consultar = vi.fn(() => respuesta());
    TestBed.configureTestingModule({
      providers: [
        { provide: DatosService, useValue: { consultar } },
        { provide: PreciosEnOtraMonedaGQL, useValue: gql },
        { provide: MonedaDePreciosDeProductoGQL, useValue: { document: 'producto' } },
      ],
    });
    servicio = TestBed.inject(PrecioMonedaService);
    sesion = TestBed.inject(MonedasSesion);
  });

  it('carga la lista una vez, en silencio y sin caché', async () => {
    await servicio.cargar();
    expect(consultar).toHaveBeenCalledTimes(1);
    expect(consultar.mock.calls[0][2]).toEqual({
      mostrarCarga: false,
      notificarError: false,
      gql: { fetchPolicy: 'network-only', context: { queryDeduplication: false } },
    });
    expect(sesion.preciosMonedaSoportado()).toBe(true);
    expect(sesion.preciosMonedaListos()).toBe(true);
    expect(servicio.monedaDe(10)?.id).toBe(2);
    expect(servicio.monedaDe('99')).toBeNull();
    expect(servicio.monedaDe(null)).toBeNull();
  });

  it('lista vacía (bodega): soportado y todo en la moneda de la empresa', async () => {
    respuesta = () => of([]);
    await servicio.cargar();
    expect(sesion.preciosMonedaSoportado()).toBe(true);
    expect(servicio.monedaDe(10)).toBeNull();
  });

  it('central viejo: no soportado, mapa vacío y sin lanzar', async () => {
    respuesta = centralViejo;
    await expect(servicio.cargar()).resolves.toBeUndefined();
    expect(sesion.preciosMonedaSoportado()).toBe(false);
    expect(sesion.preciosMonedaListos()).toBe(true);
    expect(sesion.preciosOtraMoneda().size).toBe(0);
  });

  it('listo() espera la carga en curso y no pide otra', async () => {
    const carga = servicio.cargar();
    await servicio.listo();
    await carga;
    expect(consultar).toHaveBeenCalledTimes(1);
    expect(sesion.preciosMonedaListos()).toBe(true);
  });

  it('listo() sin carga previa la pide', async () => {
    await servicio.listo();
    expect(consultar).toHaveBeenCalledTimes(1);
  });

  it('limpiar la sesión borra la lista', async () => {
    await servicio.cargar();
    sesion.limpiar();
    expect(sesion.preciosOtraMoneda().size).toBe(0);
    expect(sesion.preciosMonedaListos()).toBe(false);
  });

  it('una carga vieja que termina tarde no pisa a la nueva', async () => {
    let liberar!: (v: unknown) => void;
    respuesta = () => new Observable((s) => { liberar = (v) => { s.next(v); s.complete(); }; });
    const vieja = servicio.cargar();
    respuesta = () => of([]);
    await servicio.cargar();
    liberar([{ precioId: '10', moneda: { id: '2' } }]);
    await vieja;
    expect(sesion.preciosOtraMoneda().size).toBe(0);
  });

  // #139: «no hubo respuesta» no es «central viejo».

  const sinRed = () => throwError(() => Object.assign(new Error('Http failure response'), { statusCode: 504 }));

  it('un fallo de transporte deja la lista sin respuesta y conserva lo que había', async () => {
    await servicio.cargar();
    respuesta = sinRed;
    await servicio.cargar();

    expect(sesion.preciosMonedaSinRespuesta()).toBe(true);
    expect(sesion.preciosMonedaSoportado()).toBe(true);
    expect(sesion.preciosOtraMoneda().size).toBe(1);
    expect(sesion.preciosMonedaListos()).toBe(true);
  });

  it('un rechazo por esquema es un central viejo, no «sin respuesta»', async () => {
    respuesta = centralViejo;
    await servicio.cargar();

    expect(sesion.preciosMonedaSinRespuesta()).toBe(false);
    expect(sesion.preciosMonedaSoportado()).toBe(false);
  });

  it('listo() vuelve a pedir tras un fallo de transporte, y no tras un central viejo', async () => {
    respuesta = sinRed;
    await servicio.cargar();
    respuesta = () => of([]);
    await servicio.listo();
    expect(consultar).toHaveBeenCalledTimes(2);
    expect(sesion.preciosMonedaSinRespuesta()).toBe(false);
    expect(sesion.preciosMonedaSoportado()).toBe(true);

    respuesta = centralViejo;
    await servicio.cargar();
    await servicio.listo();
    expect(consultar).toHaveBeenCalledTimes(3);
  });

  // #209: un central que falla no es un central viejo.
  it.each([
    ['una excepción del resolver', () => throwError(() => new Error('could not extract ResultSet'))],
    ['un 401', () => throwError(() => Object.assign(new Error('Unauthorized'), { statusCode: 401 }))],
  ])('%s al entrar no pone todo en la moneda de la empresa, y listo() la vuelve a pedir', async (_, fallo) => {
    respuesta = fallo;
    await servicio.cargar();
    expect(sesion.preciosMonedaSinRespuesta()).toBe(true);

    respuesta = () => of([{ precioId: '10', moneda: { id: '2' } }]);
    await servicio.listo();
    expect(sesion.preciosMonedaSinRespuesta()).toBe(false);
    expect(sesion.preciosMonedaSoportado()).toBe(true);
    expect(servicio.monedaDe(10)?.id).toBe(2);
  });

  it('una excepción del resolver tras guardar conserva la lista, marcada', async () => {
    await servicio.cargar();
    respuesta = () => throwError(() => new Error('could not extract ResultSet'));
    await servicio.cargar();

    expect(sesion.preciosMonedaSinRespuesta()).toBe(true);
    expect(servicio.monedaDe(10)?.id).toBe(2);
  });

  it('dos listo() mientras reintenta hacen un solo pedido', async () => {
    respuesta = sinRed;
    await servicio.cargar();
    respuesta = () => of([]);
    await Promise.all([servicio.listo(), servicio.listo()]);

    expect(consultar).toHaveBeenCalledTimes(2);
  });

  it('una red colgada vence a los 8 s y queda sin respuesta', async () => {
    vi.useFakeTimers();
    try {
      respuesta = () => NEVER;
      const carga = servicio.cargar();
      await vi.advanceTimersByTimeAsync(TOPE_LISTA_MS);
      await carga;

      expect(sesion.preciosMonedaSinRespuesta()).toBe(true);
      expect(sesion.preciosMonedaListos()).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  // #178: la tablet queda días con la misma sesión.

  describe('refresco con la sesión abierta', () => {
    const dolar = { id: '2', denominacion: 'DOLAR', simbolo: 'US$', decimales: 2 };
    const conPrecioNuevo = () => of([{ precioId: '10', moneda: dolar }, { precioId: '17564', moneda: dolar }]);
    const volverAlFrente = () => document.dispatchEvent(new Event('visibilitychange'));
    /** Deja terminar el pedido, que no usa temporizadores. */
    const asentar = async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    };

    it('a los 15 minutos trae el precio creado después de entrar', async () => {
      vi.useFakeTimers();
      try {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
          providers: [
            { provide: DatosService, useValue: { consultar } },
            { provide: PreciosEnOtraMonedaGQL, useValue: gql },
            { provide: MonedaDePreciosDeProductoGQL, useValue: {} },
          ],
        });
        // De nuevo, para que el reloj del servicio sea el falso.
        const conReloj = TestBed.inject(PrecioMonedaService);
        await conReloj.cargar();
        expect(conReloj.monedaDe(17564)).toBeNull();

        respuesta = conPrecioNuevo;
        await vi.advanceTimersByTimeAsync(REFRESCO_MS);

        expect(conReloj.monedaDe(17564)?.id).toBe(2);
      } finally {
        vi.useRealTimers();
      }
    });

    it('al volver al primer plano, también; oculta, no', async () => {
      await servicio.cargar();
      respuesta = conPrecioNuevo;
      const oculta = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      volverAlFrente();
      expect(consultar).toHaveBeenCalledTimes(1);

      oculta.mockRestore();
      volverAlFrente();
      await asentar();
      expect(servicio.monedaDe(17564)?.id).toBe(2);
    });

    it('recupera una primera carga que falló', async () => {
      respuesta = () => throwError(() => new Error('could not extract ResultSet'));
      await servicio.cargar();
      expect(sesion.preciosMonedaSinRespuesta()).toBe(true);
      respuesta = conPrecioNuevo;
      volverAlFrente();
      await asentar();

      expect(sesion.preciosMonedaSinRespuesta()).toBe(false);
      expect(servicio.monedaDe(10)?.id).toBe(2);
    });

    it('sin sesión no pide nada', async () => {
      await servicio.cargar();
      sesion.limpiar();
      volverAlFrente();
      expect(consultar).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['un corte', () => sinRed()],
      ['un error de GraphQL', () => throwError(() => new Error('Internal Server Error(s) while executing query'))],
    ])('si falla por %s, la lista queda como estaba', async (_, fallo) => {
      await servicio.cargar();
      respuesta = fallo;
      volverAlFrente();
      await asentar();

      expect(consultar).toHaveBeenCalledTimes(2);
      expect(servicio.monedaDe(10)?.id).toBe(2);
      expect(sesion.preciosMonedaSoportado()).toBe(true);
      expect(sesion.preciosMonedaSinRespuesta()).toBe(false);
    });

    it('la respuesta que llega después de salir se descarta', async () => {
      await servicio.cargar();
      let liberar!: () => void;
      respuesta = () => new Observable((s) => { liberar = () => { s.next([{ precioId: '10', moneda: dolar }]); s.complete(); }; });
      volverAlFrente();
      sesion.limpiar();
      liberar();
      await asentar();

      expect(sesion.preciosOtraMoneda().size).toBe(0);
      expect(sesion.preciosMonedaListos()).toBe(false);
    });

    it('no pisa una carga en curso', async () => {
      await servicio.cargar();
      let liberar!: () => void;
      respuesta = () => new Observable((s) => { liberar = () => { s.next([{ precioId: '99', moneda: dolar }]); s.complete(); }; });
      const trasGuardar = servicio.cargar();
      volverAlFrente();
      expect(consultar).toHaveBeenCalledTimes(2);
      liberar();
      await trasGuardar;

      expect(servicio.monedaDe(99)?.id).toBe(2);
    });
  });

  describe('monedasDeProducto()', () => {
    it('trae la moneda de cada precio; null es la de la empresa', async () => {
      respuesta = () => of({ presentaciones: [{ precios: [{ id: '1', moneda: { id: '2' } }, { id: '3', moneda: null }] }] });
      const monedas = await servicio.monedasDeProducto(5);

      expect(consultar.mock.calls[0][1]).toEqual({ id: 5 });
      // Deduplicada, un reintento quedaría enganchado a una consulta colgada.
      expect(consultar.mock.calls[0][2].gql.context).toEqual({ queryDeduplication: false });
      expect(monedas?.get('1')?.id).toBe(2);
      expect(monedas?.get('3')).toBeNull();
    });

    it('sin respuesta devuelve null, no lanza', async () => {
      respuesta = sinRed;
      await expect(servicio.monedasDeProducto(5)).resolves.toBeNull();
    });
  });
});
