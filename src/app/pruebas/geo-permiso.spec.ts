import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GeoService, ProgresoGeo, TIEMPO_MAXIMO_MS } from '../core/dispositivo/geo.service';

/**
 * El reloj del GPS no corre mientras el teléfono pregunta el permiso.
 *
 * Probado en un Android el 18/12/2026 (#794): con el permiso ya dado la
 * primera lectura llega a los 2 s, pero la primera vez el cartel de
 * «permitir ubicación» se comía los 6,3 s y salía «revisá que la ubicación
 * del teléfono esté encendida» sin haber recibido nada.
 */
describe('GeoService: el permiso pendiente no consume el tiempo', () => {
  let alLeer: PositionCallback;
  let progresos: ProgresoGeo[];
  let permiso: EventTarget & { state: PermissionState };

  const geoOriginal = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
  const permisosOriginal = Object.getOwnPropertyDescriptor(navigator, 'permissions');

  const leer = (precision: number) =>
    alLeer({ coords: { latitude: -24.06, longitude: -54.3, accuracy: precision } } as GeolocationPosition);

  beforeEach(() => {
    vi.useFakeTimers();
    progresos = [];
    permiso = Object.assign(new EventTarget(), { state: 'prompt' as PermissionState });
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: (ok: PositionCallback) => {
          alLeer = ok;
          return 3;
        },
        clearWatch: vi.fn(),
      },
    });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: { query: async () => permiso },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    for (const [clave, original] of [
      ['geolocation', geoOriginal],
      ['permissions', permisosOriginal],
    ] as const) {
      if (original) {
        Object.defineProperty(navigator, clave, original);
      } else {
        delete (navigator as unknown as Record<string, unknown>)[clave];
      }
    }
  });

  it('tardar en aceptar el permiso no agota el tiempo', async () => {
    const promesa = new GeoService().posicionActual((p) => progresos.push(p));

    // La persona lee el cartel del permiso durante 10 s.
    await vi.advanceTimersByTimeAsync(10_000);
    permiso.state = 'granted';
    permiso.dispatchEvent(new Event('change'));

    await vi.advanceTimersByTimeAsync(2_000);
    leer(58);
    await vi.advanceTimersByTimeAsync(TIEMPO_MAXIMO_MS);

    const p = await promesa;
    expect(p?.precision).toBe(58);
    expect(progresos[progresos.length - 1].estado).toBe('listo');
  });

  it('con el permiso ya dado el tiempo corre desde el pedido, como siempre', async () => {
    permiso.state = 'granted';
    const promesa = new GeoService().posicionActual((p) => progresos.push(p));

    await vi.advanceTimersByTimeAsync(TIEMPO_MAXIMO_MS + 1);

    expect(await promesa).toBeNull();
    expect(progresos[progresos.length - 1].mensaje).toContain('esté encendida');
  });
});
