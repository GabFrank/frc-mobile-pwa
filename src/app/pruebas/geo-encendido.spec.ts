import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CALENTAMIENTO_MS,
  GeoService,
  TIEMPO_MAXIMO_MS,
  VENTANA_RECIENTE_MS,
} from '../core/dispositivo/geo.service';

/**
 * El GPS encendido mientras la pantalla de marcación está abierta.
 *
 * Antes cada toma abría el GPS de cero justo después de la verificación
 * facial: descartaba el calentamiento y con ~6 s para juntar dos lecturas
 * buenas, la marcación terminaba en «Ubicación aproximada». Encendido desde
 * que se abre, las lecturas que llegan mientras se muestra la cara alcanzan.
 */
describe('GeoService: GPS encendido', () => {
  const PERMISO_NEGADO = 1;

  /** Los callbacks de cada `watchPosition` abierto, por id. */
  let watches: Map<number, { ok: PositionCallback; error: PositionErrorCallback }>;
  let proximoId: number;
  let clearWatch: ReturnType<typeof vi.fn>;
  /** Lo que responde `getCurrentPosition`: el callback queda para dispararlo a mano. */
  let pedidosInmediatos: PositionCallback[];

  const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');

  const posicion = (precision: number, latitud = -24.0633, longitud = -54.316) =>
    ({ coords: { latitude: latitud, longitude: longitud, accuracy: precision } }) as GeolocationPosition;

  /** El watch abierto más reciente informa una lectura. */
  const leer = (precision: number, latitud?: number) => {
    const ultimo = [...watches.values()].pop();
    ultimo?.ok(posicion(precision, latitud));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    watches = new Map();
    proximoId = 1;
    pedidosInmediatos = [];
    clearWatch = vi.fn((id: number) => watches.delete(id));
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: (ok: PositionCallback, error: PositionErrorCallback) => {
          const id = proximoId++;
          watches.set(id, { ok, error });
          return id;
        },
        getCurrentPosition: (ok: PositionCallback) => {
          pedidosInmediatos.push(ok);
        },
        clearWatch,
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    if (original) {
      Object.defineProperty(navigator, 'geolocation', original);
    } else {
      delete (navigator as { geolocation?: unknown }).geolocation;
    }
  });

  it('con lecturas recientes buenas, la posición sale al instante', async () => {
    const geo = new GeoService();
    geo.mantenerEncendido();
    await vi.advanceTimersByTimeAsync(CALENTAMIENTO_MS + 1);
    leer(12);
    leer(10);

    let resuelta = false;
    const promesa = geo.posicionActual().then((p) => {
      resuelta = true;
      return p;
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(resuelta).toBe(true);
    const p = await promesa;
    expect(p?.lecturas).toBe(2);
    expect(p?.precision).toBe(10);
    // Ni un watch nuevo ni un reloj colgado: usó el que ya estaba encendido.
    expect(watches.size).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('no vuelve a descartar el calentamiento si el GPS ya estaba encendido', async () => {
    const geo = new GeoService();
    geo.mantenerEncendido();
    await vi.advanceTimersByTimeAsync(CALENTAMIENTO_MS + 1);

    const promesa = geo.posicionActual();
    // Sin esperar nada: las dos primeras lecturas ya sirven.
    leer(15);
    leer(14);
    await vi.advanceTimersByTimeAsync(0);

    expect((await promesa)?.lecturas).toBe(2);
  });

  it('las lecturas viejas no cuentan como del momento de marcar', async () => {
    const geo = new GeoService();
    geo.mantenerEncendido();
    await vi.advanceTimersByTimeAsync(CALENTAMIENTO_MS + 1);
    leer(12, -24.05);
    leer(12, -24.05);
    await vi.advanceTimersByTimeAsync(VENTANA_RECIENTE_MS + 1);

    const promesa = geo.posicionActual();
    leer(10);
    leer(10);
    await vi.advanceTimersByTimeAsync(0);

    const p = await promesa;
    expect(p?.lecturas).toBe(2);
    expect(p?.latitud).toBe(-24.0633);
  });

  it('las lecturas del calentamiento del GPS encendido tampoco se usan', async () => {
    const geo = new GeoService();
    geo.mantenerEncendido();
    leer(500);
    leer(12);

    const promesa = geo.posicionActual();
    await vi.advanceTimersByTimeAsync(CALENTAMIENTO_MS + 1);
    leer(11);
    leer(13);
    await vi.advanceTimersByTimeAsync(0);

    const p = await promesa;
    expect(p?.lecturas).toBe(2);
    expect(p?.precision).toBe(11);
  });

  it('pide una lectura en el momento, por si el teléfono está quieto y el watch no avisa', async () => {
    const geo = new GeoService();
    geo.mantenerEncendido();
    await vi.advanceTimersByTimeAsync(CALENTAMIENTO_MS + 1);
    leer(12);

    const promesa = geo.posicionActual();
    expect(pedidosInmediatos).toHaveLength(1);
    pedidosInmediatos[0](posicion(9));
    await vi.advanceTimersByTimeAsync(0);

    const p = await promesa;
    expect(p?.lecturas).toBe(2);
    expect(p?.precision).toBe(9);
  });

  it('sin lecturas buenas sigue rigiendo el tope de siempre', async () => {
    const geo = new GeoService();
    geo.mantenerEncendido();
    await vi.advanceTimersByTimeAsync(CALENTAMIENTO_MS + 1);

    const promesa = geo.posicionActual();
    leer(60);
    await vi.advanceTimersByTimeAsync(TIEMPO_MAXIMO_MS);

    expect((await promesa)?.precision).toBe(60);
    // El GPS de la pantalla sigue encendido después de la toma.
    expect(watches.size).toBe(1);
  });

  it('se apaga recién cuando todos lo soltaron, y soltar dos veces no descuenta de más', () => {
    const geo = new GeoService();
    const soltarA = geo.mantenerEncendido();
    const soltarB = geo.mantenerEncendido();
    expect(watches.size).toBe(1);

    soltarA();
    soltarA();
    expect(geo.encendido).toBe(true);

    soltarB();
    expect(geo.encendido).toBe(false);
    expect(clearWatch).toHaveBeenCalledTimes(1);
  });

  it('con el permiso negado se apaga y la toma lo dice', async () => {
    const geo = new GeoService();
    geo.mantenerEncendido();
    const mensajes: string[] = [];
    const promesa = geo.posicionActual((p) => mensajes.push(p.mensaje));

    [...watches.values()][0].error({ code: PERMISO_NEGADO } as GeolocationPositionError);

    expect(await promesa).toBeNull();
    expect(mensajes[mensajes.length - 1]).toContain('Revisá el permiso');
    expect(geo.encendido).toBe(false);
  });

  it('una toma que terminó no recibe más lecturas', async () => {
    const geo = new GeoService();
    geo.mantenerEncendido();
    await vi.advanceTimersByTimeAsync(CALENTAMIENTO_MS + 1);
    const avances: number[] = [];
    const promesa = geo.posicionActual(() => avances.push(1));
    leer(10);
    leer(10);
    await promesa;
    const antes = avances.length;

    leer(10);

    expect(avances.length).toBe(antes);
  });
});
