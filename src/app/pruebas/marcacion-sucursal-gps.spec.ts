import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { GeoService } from '../core/dispositivo/geo.service';
import { DialogoService } from '../core/ui/dialogo.service';
import { SucursalService } from '../domains/empresarial/sucursal/sucursal.service';
import {
  AccionMarcacionPendiente,
  EstadoMarcacionUsuario,
  MarcacionInput,
  MetodoMarcacion,
} from '../domains/marcacion/marcacion.model';
import { Usuario } from '../domains/personas/usuario.model';
import {
  MarcacionPage,
  TITULO_CAMBIO_SUCURSAL,
  TITULO_SIN_UBICACION,
  TOMAS_MAXIMAS,
  VIGENCIA_ROSTRO_MS,
} from '../pages/marcacion/marcacion.page';
import { MarcacionService } from '../pages/marcacion/marcacion.service';
import {
  coordenadasDe,
  detectarSucursal,
  DISTANCIA_MAXIMA_M,
  estaLejos,
  SucursalUbicable,
} from '../pages/marcacion/deteccion-sucursal.util';
import { APOLLO_DE_PRUEBA } from './apollo-de-prueba';

/**
 * La sucursal de una marcación sale de la posición, no de una lista.
 *
 * Elegirla de un desplegable vaciaba de sentido a la distancia: alcanzaba con
 * seleccionar la sucursal donde uno *dice* estar. Ver la issue #15.
 */

/** Punto de referencia. ~0,0009° de latitud son ~100 m. */
const AQUI = { latitud: -25.5, longitud: -54.6 };

/** Devuelve la localización de una sucursal a `metros` al sur de {@link AQUI}. */
function aMetros(metros: number): string {
  return `${AQUI.latitud - (metros * 0.0009) / 100},${AQUI.longitud}`;
}

function sucursal(parcial: Partial<SucursalUbicable>): SucursalUbicable {
  return { id: 1, nombre: 'SUC', deposito: true, activo: true, ...parcial };
}

describe('Coordenadas de una sucursal', () => {
  it('lee el "lat,lng" que guarda el central', () => {
    expect(coordenadasDe('-25.5,-54.6')).toEqual({ lat: -25.5, lng: -54.6 });
  });

  it('tolera los espacios que el dato trae cargado a mano', () => {
    expect(coordenadasDe(' -25.5 , -54.6 ')).toEqual({ lat: -25.5, lng: -54.6 });
  });

  it('sin localización no hay coordenadas', () => {
    expect(coordenadasDe(null)).toBeNull();
    expect(coordenadasDe(undefined)).toBeNull();
    expect(coordenadasDe('')).toBeNull();
  });

  it('un texto que no son coordenadas se descarta, no se interpreta', () => {
    expect(coordenadasDe('atrás del depósito')).toBeNull();
  });

  it('media coordenada no es una coordenada', () => {
    // Un `-25.5` suelto con un `NaN` de longitud ubicaría la sucursal en
    // cualquier lado; peor que no tener el dato.
    expect(coordenadasDe('-25.5')).toBeNull();
  });
});

describe('Detectar la sucursal por la posición', () => {
  let distancia: (latA: number, lngA: number, latB: number, lngB: number) => number;

  beforeEach(() => {
    // El haversine real, no un doble: lo que se prueba es qué sucursal gana
    // con distancias de verdad.
    const geo = new GeoService();
    distancia = geo.distanciaMetros.bind(geo);
  });

  it('elige la más cercana', () => {
    const cerca = sucursal({ id: 3, nombre: 'SUC. ROTONDA', localizacion: aMetros(50) });
    const lejos = sucursal({ id: 4, nombre: 'SUC. KM 7', localizacion: aMetros(5000) });

    const detectada = detectarSucursal([lejos, cerca], AQUI, distancia);

    expect(detectada?.sucursal.id).toBe(3);
  });

  it('informa a qué distancia quedó', () => {
    const cerca = sucursal({ id: 3, localizacion: aMetros(50) });

    const detectada = detectarSucursal([cerca], AQUI, distancia);

    expect(Math.round(detectada!.metros)).toBeGreaterThan(45);
    expect(Math.round(detectada!.metros)).toBeLessThan(55);
  });

  it('una sucursal sin depósito no se elige, aunque esté encima', () => {
    // `SERVIDOR` y `COMPRAS` son virtuales y comparten las coordenadas del
    // central: sin este filtro se llevarían todas las marcaciones.
    const virtual = sucursal({ id: 0, nombre: 'SERVIDOR', deposito: false, localizacion: aMetros(1) });
    const real = sucursal({ id: 3, nombre: 'SUC. ROTONDA', localizacion: aMetros(200) });

    const detectada = detectarSucursal([virtual, real], AQUI, distancia);

    expect(detectada?.sucursal.id).toBe(3);
  });

  it('una sucursal cerrada no se elige, aunque esté encima', () => {
    const cerrada = sucursal({ id: 9, nombre: 'SUC. VIEJA', activo: false, localizacion: aMetros(1) });
    const abierta = sucursal({ id: 3, localizacion: aMetros(200) });

    const detectada = detectarSucursal([cerrada, abierta], AQUI, distancia);

    expect(detectada?.sucursal.id).toBe(3);
  });

  it('una sucursal sin coordenadas no compite', () => {
    const sinCoords = sucursal({ id: 7, localizacion: null });
    const conCoords = sucursal({ id: 3, localizacion: aMetros(800) });

    const detectada = detectarSucursal([sinCoords, conCoords], AQUI, distancia);

    expect(detectada?.sucursal.id).toBe(3);
  });

  it('si ninguna tiene coordenadas, no se detecta nada', () => {
    const sinCoords = sucursal({ id: 7, localizacion: null });

    expect(detectarSucursal([sinCoords], AQUI, distancia)).toBeNull();
  });

  it('sin sucursales, no se detecta nada', () => {
    expect(detectarSucursal([], AQUI, distancia)).toBeNull();
  });

  it('la más cercana se elige aunque quede lejos: la distancia se informa, no bloquea', () => {
    // El corte por radio es decisión de la pantalla, que avisa y deja marcar.
    // Devolver `null` acá convertiría un GPS malo en «no podés marcar».
    const unica = sucursal({ id: 3, localizacion: aMetros(4000) });

    const detectada = detectarSucursal([unica], AQUI, distancia);

    expect(detectada?.sucursal.id).toBe(3);
    expect(Math.round(detectada!.metros)).toBeGreaterThan(3900);
  });
});

/**
 * Hasta dónde se puede marcar.
 *
 * Más allá de 80 m no se marca. Es el mismo número que valida el central.
 */
describe('Distancia máxima para marcar', () => {
  it('es de 80 m', () => {
    expect(DISTANCIA_MAXIMA_M).toBe(80);
  });

  it('justo en el límite todavía se puede marcar', () => {
    expect(estaLejos(DISTANCIA_MAXIMA_M)).toBe(false);
  });

  it('un metro más allá del límite ya no', () => {
    expect(estaLejos(DISTANCIA_MAXIMA_M + 1)).toBe(true);
  });

  it('decide con la distancia redondeada, que es la que se guarda y la que mide el central', () => {
    expect(estaLejos(DISTANCIA_MAXIMA_M + 0.4)).toBe(false);
    expect(estaLejos(DISTANCIA_MAXIMA_M + 0.6)).toBe(true);
  });

  it('las marcaciones desde afuera de producción (160 a 400 m) quedan bloqueadas', () => {
    expect(estaLejos(163)).toBe(true);
    expect(estaLejos(409)).toBe(true);
  });
});

/**
 * La pantalla de marcación, sin desplegable.
 *
 * Lo que se prueba acá es la consecuencia operativa de la issue #15: que la
 * sucursal salga de la posición, que sin posición no se marque, y que la
 * evidencia que viaja con la marcación sea la del momento de marcar y no la
 * de cuando se abrió la pantalla.
 */
describe('Marcación: la sucursal sale del GPS', () => {
  /** Sobre la sucursal misma. */
  const AQUI_CERCA = { latitud: -25.5, longitud: -54.6, precision: 4, lecturas: 3 };
  /** ~5 km al sur: ahí la más cercana es la otra. */
  const AQUI_LEJOS = { latitud: -25.545, longitud: -54.6, precision: 4, lecturas: 3 };

  const ROTONDA = {
    id: 3,
    nombre: 'SUC. ROTONDA',
    deposito: true,
    activo: true,
    localizacion: '-25.5,-54.6',
  };
  const KM7 = {
    id: 4,
    nombre: 'SUC. KM 7',
    deposito: true,
    activo: true,
    localizacion: '-25.545,-54.6',
  };

  const enJornada: EstadoMarcacionUsuario = {
    accionPendiente: AccionMarcacionPendiente.ENTRADA,
    estaEnJornada: false,
    puedeMarcarEntrada: true,
    puedeMarcarSalida: false,
    puedeMarcarSalidaAlmuerzo: false,
    puedeMarcarEntradaAlmuerzo: false,
  };

  let servicio: { estado: ReturnType<typeof vi.fn>; guardar: ReturnType<typeof vi.fn> };
  let guardado: MarcacionInput | undefined;
  let posicion: { latitud: number; longitud: number; precision: number; lecturas: number } | null;
  let pedidosDePosicion: number;
  let sucursales: unknown[];
  /** Los títulos de cada confirmación que la pantalla pidió, en orden. */
  let confirmaciones: string[];
  /** Qué se responde al aviso de distancia. Al resto, siempre que sí. */
  /** Si se toca «Volver a ubicar» en el diálogo de «fuera de la sucursal». */
  let aceptaMarcarLejos: boolean;
  /** Qué se responde a cada diálogo, por título. Lo que no figura, que sí. */
  let respuestas: Record<string, boolean>;
  /** El botón de confirmar que ofreció cada diálogo, en orden. */
  let botonesOfrecidos: string[];
  /** Corre cada vez que se pide una confirmación: lo que pasa mientras está abierta. */
  let alPreguntar: (titulo: string) => void;
  /** Lo que devuelve la verificación facial. `null` es «sin rostro cargado». */
  let rostro: unknown;
  let verificacionesDeRostro: number;
  /** Cuántas veces la pantalla encendió y soltó el GPS. */
  let gpsEncendidos: number;
  let gpsSoltados: number;

  const AVISO_LEJOS = 'Estás fuera de la sucursal';

  /** Una posición a `metros` al sur de la Rotonda, con buena precisión. */
  const aMetrosDeRotonda = (metros: number) => ({
    ...AQUI_CERCA,
    latitud: AQUI_CERCA.latitud - (metros * 0.0009) / 100,
    precision: 15,
  });

  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

  const botonMarcar = (f: { nativeElement: HTMLElement }) =>
    f.nativeElement.querySelector<HTMLButtonElement>('[acciones] button');

  /**
   * Vacía la cadena de promesas y repinta.
   *
   * ⚠️ **Un solo `setTimeout(0)` no alcanza.** Marcar encadena varios `await`
   * —el diálogo facial, la posición, la confirmación— y con un tick el test
   * termina antes de que la marcación se mande: pasaba en verde sin que el
   * código hiciera nada.
   */
  const asentar = async (f: { detectChanges: () => void }) => {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      f.detectChanges();
    }
  };

  const montar = async () => {
    const f = TestBed.createComponent(MarcacionPage);
    f.detectChanges();
    await asentar(f);
    return f;
  };

  const tocarPorTexto = async (
    f: { nativeElement: HTMLElement; detectChanges: () => void },
    etiqueta: string,
  ) => {
    const boton = Array.from(f.nativeElement.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => (b.textContent ?? '').trim() === etiqueta,
    );
    expect(boton, `no existe el botón «${etiqueta}»`).toBeTruthy();
    boton!.click();
    await asentar(f);
  };

  beforeEach(() => {
    localStorage.clear();
    guardado = undefined;
    posicion = AQUI_CERCA;
    pedidosDePosicion = 0;
    sucursales = [KM7, ROTONDA];
    confirmaciones = [];
    aceptaMarcarLejos = false;
    respuestas = {};
    botonesOfrecidos = [];
    alPreguntar = () => undefined;
    rostro = null;
    verificacionesDeRostro = 0;
    gpsEncendidos = 0;
    gpsSoltados = 0;

    servicio = {
      estado: vi.fn(() => of(enJornada)),
      guardar: vi.fn((input: MarcacionInput) => {
        guardado = input;
        return of({});
      }),
    };

    const haversine = new GeoService();

    TestBed.configureTestingModule({
      imports: APOLLO_DE_PRUEBA,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MarcacionService, useValue: servicio },
        { provide: SucursalService, useValue: { todas: () => of(sucursales) } },
        {
          // Sin rostro cargado, y todo lo que se pregunte se responde que sí:
          // lo que se prueba es la sucursal, no la cara ni los avisos.
          provide: DialogoService,
          useValue: {
            abrir: () => {
              verificacionesDeRostro++;
              return Promise.resolve(rostro);
            },
            confirmar: (datos: { titulo: string; confirmar?: string }) => {
              confirmaciones.push(datos.titulo);
              botonesOfrecidos.push(datos.confirmar ?? '');
              alPreguntar(datos.titulo);
              if (datos.titulo === AVISO_LEJOS) {
                return Promise.resolve(aceptaMarcarLejos);
              }
              return Promise.resolve(respuestas[datos.titulo] ?? true);
            },
          },
        },
        {
          provide: GeoService,
          useValue: {
            mantenerEncendido: () => {
              gpsEncendidos++;
              return () => gpsSoltados++;
            },
            posicionActual: () => {
              pedidosDePosicion++;
              return Promise.resolve(posicion);
            },
            distanciaMetros: haversine.distanciaMetros.bind(haversine),
          },
        },
      ],
    });
    TestBed.inject(AuthService).establecerUsuario(Object.assign(new Usuario(), { id: 42 }));
  });

  it('al abrir, muestra la sucursal detectada', async () => {
    const f = await montar();

    expect(texto(f)).toContain('SUC. ROTONDA');
  });

  describe('el GPS queda encendido mientras la pantalla está abierta', () => {
    const visibilidad = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
    const ponerVisibilidad = (estado: DocumentVisibilityState) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => estado });
      document.dispatchEvent(new Event('visibilitychange'));
    };

    afterEach(() => {
      delete (document as { visibilityState?: unknown }).visibilityState;
      if (visibilidad) {
        Object.defineProperty(Document.prototype, 'visibilityState', visibilidad);
      }
    });

    it('se enciende al abrir, antes de tocar «Marcar»', async () => {
      await montar();

      expect(gpsEncendidos).toBe(1);
      expect(gpsSoltados).toBe(0);
    });

    it('se apaga en segundo plano y se vuelve a encender al volver', async () => {
      const f = await montar();

      ponerVisibilidad('hidden');
      expect(gpsSoltados).toBe(1);

      ponerVisibilidad('visible');
      await asentar(f);
      expect(gpsEncendidos).toBe(2);
    });

    it('dos avisos de «visible» seguidos no encienden dos veces', async () => {
      const f = await montar();

      ponerVisibilidad('visible');
      ponerVisibilidad('visible');
      await asentar(f);

      expect(gpsEncendidos).toBe(1);
    });

    it('se apaga al salir de la pantalla', async () => {
      const f = await montar();

      f.destroy();

      expect(gpsSoltados).toBe(1);
    });
  });

  it('no hay desplegable para elegir la sucursal', async () => {
    const f = await montar();

    expect(f.nativeElement.querySelector('frc-selector')).toBeNull();
  });

  it('detecta la sucursal sin que nadie toque nada', async () => {
    await montar();

    expect(pedidosDePosicion).toBe(1);
  });

  it('parado en la otra punta, detecta la otra sucursal', async () => {
    posicion = AQUI_LEJOS;

    const f = await montar();

    expect(texto(f)).toContain('SUC. KM 7');
  });

  it('sin ubicación no se marca', async () => {
    posicion = null;

    const f = await montar();

    expect(botonMarcar(f)?.disabled).toBe(true);
  });

  it('sin ubicación lo dice, en vez de fallar callado', async () => {
    posicion = null;

    const f = await montar();

    expect(texto(f)).toContain('No se pudo obtener la ubicación');
  });

  it('sin ubicación no cae a la sucursal de la sesión', async () => {
    posicion = null;

    const f = await montar();

    // Caer en silencio a una sucursal cualquiera es justamente el bug: la
    // distancia deja de medir nada porque se mide contra la que se eligió.
    // Se mira la sucursal detectada y no solo la pantalla, porque una que
    // quedara puesta sin mostrarse igual viajaría con la marcación.
    expect(f.componentInstance.sucursalDetectada()).toBeNull();
    expect(texto(f)).not.toContain('SUC.');
  });

  it('«ninguna sucursal tiene coordenadas» es una respuesta distinta de «no hay GPS»', async () => {
    sucursales = [{ id: 3, nombre: 'SUC. ROTONDA', deposito: true, activo: true, localizacion: null }];

    const f = await montar();

    expect(texto(f)).toContain('No se pudo determinar la sucursal');
    expect(texto(f)).not.toContain('No se pudo obtener la ubicación');
  });

  it('Recalcular vuelve a pedir la posición', async () => {
    posicion = null;
    const f = await montar();
    posicion = AQUI_CERCA;

    await tocarPorTexto(f, 'Recalcular');

    expect(texto(f)).toContain('SUC. ROTONDA');
  });

  it('al marcar, la evidencia es la posición del momento y no la de la apertura', async () => {
    const f = await montar();
    // La persona se mueve entre que abrió la pantalla y que marca.
    posicion = { ...AQUI_CERCA, latitud: -25.5005, precision: 9 };

    await tocarPorTexto(f, 'Marcar entrada');

    expect(pedidosDePosicion).toBe(2);
    expect(guardado?.latitud).toBe(-25.5005);
    expect(guardado?.precisionGps).toBe(9);
  });

  it('a 59 m —un iPhone ubicado por Wi-Fi dentro del edificio— marca sin avisar', async () => {
    const f = await montar();
    posicion = aMetrosDeRotonda(59);

    await tocarPorTexto(f, 'Marcar entrada');

    expect(confirmaciones).not.toContain(AVISO_LEJOS);
    // La distancia real viaja igual: que no se avise no es que no se registre.
    expect(Math.round(guardado!.distanciaSucursalMetros!)).toBe(59);
  });

  it('a 80 m todavía marca', async () => {
    const f = await montar();
    posicion = aMetrosDeRotonda(80);

    await tocarPorTexto(f, 'Marcar entrada');

    expect(confirmaciones).not.toContain(AVISO_LEJOS);
    expect(servicio.guardar).toHaveBeenCalled();
  });

  it('a 150 m no marca, y el único camino es volver a ubicar: no hay «Marcar igual»', async () => {
    const f = await montar();
    posicion = aMetrosDeRotonda(150);

    await tocarPorTexto(f, 'Marcar entrada');

    expect(confirmaciones).toContain(AVISO_LEJOS);
    // El «Marcar igual» del rostro no verificado es otro diálogo: se mira solo el de la distancia.
    expect(botonesOfrecidos[confirmaciones.indexOf(AVISO_LEJOS)]).toBe('Volver a ubicar');
    expect(servicio.guardar).not.toHaveBeenCalled();
    expect(f.componentInstance.marcando()).toBe(false);
  });

  it('a 150 m, volviendo a ubicar ya adentro, marca sin pedir el rostro de nuevo', async () => {
    const f = await montar();
    posicion = aMetrosDeRotonda(150);
    aceptaMarcarLejos = true;
    alPreguntar = (titulo) => {
      if (titulo === AVISO_LEJOS) {
        posicion = aMetrosDeRotonda(30);
      }
    };

    await tocarPorTexto(f, 'Marcar entrada');

    expect(confirmaciones.filter((t) => t === AVISO_LEJOS).length).toBe(1);
    expect(Math.round(guardado!.distanciaSucursalMetros!)).toBe(30);
    expect(verificacionesDeRostro).toBe(1);
  });

  it('marca contra la sucursal detectada, no contra la de la sesión', async () => {
    const f = await montar();

    await tocarPorTexto(f, 'Marcar entrada');

    expect(guardado?.sucursalId).toBe(3);
  });

  afterEach(() => vi.restoreAllMocks());

  const ROSTRO = { embedding: [1, 0], score: 0.9, similitud: 0.93, similitudCentral: 0.88, margen: 0.26 };

  /** Ni marcando ni con un botón en «Marcando…»: la pantalla quedó usable. */
  const quedoUsable = (f: { componentInstance: MarcacionPage }) => {
    expect(f.componentInstance.marcando()).toBe(false);
    expect(f.componentInstance.enCurso()).toBeNull();
  };

  it('si al marcar la sucursal cambió a una cercana, ofrece marcar en la nueva y la guarda', async () => {
    const f = await montar();
    rostro = ROSTRO;
    posicion = { ...AQUI_LEJOS, precision: 7 };

    await tocarPorTexto(f, 'Marcar entrada');

    expect(confirmaciones).toContain(TITULO_CAMBIO_SUCURSAL);
    expect(botonesOfrecidos).toContain('Marcar en SUC. KM 7');
    expect(guardado?.sucursalId).toBe(4);
    expect(guardado?.latitud).toBe(AQUI_LEJOS.latitud);
    expect(guardado?.precisionGps).toBe(7);
    expect(guardado?.metodoRegistro).toBe(MetodoMarcacion.FACIAL_1A1);
    expect(verificacionesDeRostro).toBe(1);
  });

  it('si la sucursal cambió y no se acepta la nueva, no marca en ninguna', async () => {
    const f = await montar();
    posicion = AQUI_LEJOS;
    respuestas[TITULO_CAMBIO_SUCURSAL] = false;

    await tocarPorTexto(f, 'Marcar entrada');

    expect(servicio.guardar).not.toHaveBeenCalled();
    expect(texto(f)).toContain('SUC. KM 7');
    quedoUsable(f);
  });

  it('si la sucursal cambió y la nueva queda lejos, no ofrece marcar ahí', async () => {
    const f = await montar();
    // A 150 m del Km 7: es la más cercana, pero lejos.
    posicion = { ...AQUI_LEJOS, latitud: AQUI_LEJOS.latitud - 0.00135, precision: 15 };

    await tocarPorTexto(f, 'Marcar entrada');

    expect(confirmaciones).toContain(TITULO_CAMBIO_SUCURSAL);
    expect(botonesOfrecidos.some((b) => b.startsWith('Marcar en'))).toBe(false);
    expect(confirmaciones).not.toContain(AVISO_LEJOS);
    expect(servicio.guardar).not.toHaveBeenCalled();
    // Aceptando «Volver a ubicar» cada vez, se rinde al agotar las tomas.
    expect(pedidosDePosicion).toBe(1 + TOMAS_MAXIMAS);
    quedoUsable(f);
  });

  it('si la sucursal cambió por una lectura mala y la siguiente vuelve, marca en la de siempre', async () => {
    const f = await montar();
    posicion = { ...AQUI_LEJOS, latitud: AQUI_LEJOS.latitud - 0.00135, precision: 15 };
    alPreguntar = (titulo) => {
      if (titulo === TITULO_CAMBIO_SUCURSAL) {
        posicion = AQUI_CERCA;
      }
    };

    await tocarPorTexto(f, 'Marcar entrada');

    expect(guardado?.sucursalId).toBe(3);
    expect(guardado?.latitud).toBe(AQUI_CERCA.latitud);
  });

  it('si al marcar se pierde la ubicación, reintentando marca sin pedir el rostro de nuevo', async () => {
    const f = await montar();
    rostro = ROSTRO;
    posicion = null;
    alPreguntar = (titulo) => {
      if (titulo === TITULO_SIN_UBICACION) {
        posicion = AQUI_CERCA;
      }
    };

    await tocarPorTexto(f, 'Marcar entrada');

    expect(confirmaciones).toContain(TITULO_SIN_UBICACION);
    expect(guardado?.sucursalId).toBe(3);
    expect(guardado?.metodoRegistro).toBe(MetodoMarcacion.FACIAL_1A1);
    expect(verificacionesDeRostro).toBe(1);
  });

  it('si la ubicación no vuelve, deja de ofrecer reintentar y no marca', async () => {
    const f = await montar();
    posicion = null;

    await tocarPorTexto(f, 'Marcar entrada');

    expect(servicio.guardar).not.toHaveBeenCalled();
    expect(pedidosDePosicion).toBe(1 + TOMAS_MAXIMAS);
    expect(confirmaciones.filter((t) => t === TITULO_SIN_UBICACION).length).toBe(TOMAS_MAXIMAS - 1);
    // Y la pantalla queda usable: si `marcando` se traba en true, el botón
    // se queda en «Marcando…» para siempre y hay que recargar la app.
    quedoUsable(f);
    expect(f.componentInstance.deteccion()).toBe('sin-posicion');
  });

  it('si al marcar se pierde la ubicación y no se reintenta, no se marca', async () => {
    const f = await montar();
    posicion = null;
    respuestas[TITULO_SIN_UBICACION] = false;

    await tocarPorTexto(f, 'Marcar entrada');

    expect(servicio.guardar).not.toHaveBeenCalled();
    expect(pedidosDePosicion).toBe(2);
    quedoUsable(f);
  });

  it('si al marcar faltan las coordenadas de las sucursales, no ofrece reintentar', async () => {
    const rotonda = { ...ROTONDA };
    sucursales = [rotonda];
    const f = await montar();
    // Hay posición, pero ya no hay contra qué compararla: volver a tomarla
    // no lo arregla, así que no se pregunta nada.
    rotonda.localizacion = '';

    await tocarPorTexto(f, 'Marcar entrada');

    expect(f.componentInstance.deteccion()).toBe('sin-coordenadas');
    expect(confirmaciones).not.toContain(TITULO_SIN_UBICACION);
    expect(pedidosDePosicion).toBe(2);
    expect(servicio.guardar).not.toHaveBeenCalled();
    quedoUsable(f);
  });

  it('un rostro verificado hace más de dos minutos ya no vale para marcar', async () => {
    const f = await montar();
    rostro = ROSTRO;
    posicion = null;
    const real = Date.now.bind(Date);
    let desfase = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + desfase);
    // El diálogo de reintento queda abierto más de lo que vale el rostro.
    alPreguntar = (titulo) => {
      if (titulo === TITULO_SIN_UBICACION) {
        desfase = VIGENCIA_ROSTRO_MS + 1000;
        posicion = AQUI_CERCA;
      }
    };

    await tocarPorTexto(f, 'Marcar entrada');

    expect(confirmaciones).toContain(TITULO_SIN_UBICACION);
    expect(servicio.guardar).not.toHaveBeenCalled();
    quedoUsable(f);
  });

  it('sin rostro verificado, la demora no impide marcar: no hay cara que venza', async () => {
    const f = await montar();
    posicion = null;
    const real = Date.now.bind(Date);
    let desfase = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + desfase);
    alPreguntar = (titulo) => {
      if (titulo === TITULO_SIN_UBICACION) {
        desfase = VIGENCIA_ROSTRO_MS + 1000;
        posicion = AQUI_CERCA;
      }
    };

    await tocarPorTexto(f, 'Marcar entrada');

    expect(guardado?.metodoRegistro).toBe(MetodoMarcacion.MANUAL);
  });
});

/**
 * Con qué método se registró cada marcación.
 *
 * ⚠️ **Sin esto la apuesta del 1:N no se puede evaluar nunca.** Cuando
 * aparezca un caso raro no habrá con qué distinguir un falso positivo de un
 * olvido. Ver `GabFrank/franco-system-backend-servidor#217`.
 */
describe('La marcación registra cómo se identificó a la persona', () => {
  const ROTONDA = {
    id: 3,
    nombre: 'SUC. ROTONDA',
    deposito: true,
    activo: true,
    localizacion: '-25.5,-54.6',
  };

  const enJornada: EstadoMarcacionUsuario = {
    accionPendiente: AccionMarcacionPendiente.ENTRADA,
    estaEnJornada: false,
    puedeMarcarEntrada: true,
    puedeMarcarSalida: false,
    puedeMarcarSalidaAlmuerzo: false,
    puedeMarcarEntradaAlmuerzo: false,
  };

  let guardado: MarcacionInput | undefined;
  let verificacion: unknown;

  const asentar = async (f: { detectChanges: () => void }) => {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      f.detectChanges();
    }
  };

  const marcar = async () => {
    const f = TestBed.createComponent(MarcacionPage);
    f.detectChanges();
    await asentar(f);
    const raiz = f.nativeElement as HTMLElement;
    const boton = Array.from(raiz.querySelectorAll<HTMLButtonElement>('[acciones] button'))[0];
    boton.click();
    await asentar(f);
    return f;
  };

  beforeEach(() => {
    localStorage.clear();
    guardado = undefined;
    verificacion = { embedding: [1, 0], score: 0.9, similitud: 0.93, similitudCentral: 0.88, margen: 0.26 };
    const haversine = new GeoService();

    TestBed.configureTestingModule({
      imports: APOLLO_DE_PRUEBA,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: MarcacionService,
          useValue: {
            estado: () => of(enJornada),
            guardar: (input: MarcacionInput) => {
              guardado = input;
              return of({});
            },
          },
        },
        { provide: SucursalService, useValue: { todas: () => of([ROTONDA]) } },
        {
          provide: DialogoService,
          useValue: {
            abrir: () => Promise.resolve(verificacion),
            confirmar: () => Promise.resolve(true),
          },
        },
        {
          provide: GeoService,
          useValue: {
            mantenerEncendido: () => () => undefined,
            posicionActual: () =>
              Promise.resolve({ latitud: -25.5, longitud: -54.6, precision: 4, lecturas: 3 }),
            distanciaMetros: haversine.distanciaMetros.bind(haversine),
          },
        },
      ],
    });
    TestBed.inject(AuthService).establecerUsuario(Object.assign(new Usuario(), { id: 42 }));
  });

  it('con rostro verificado, queda como facial 1:1', async () => {
    await marcar();

    expect(guardado?.metodoRegistro).toBe(MetodoMarcacion.FACIAL_1A1);
  });

  it('guarda la similitud que informó el central, no la calculada acá', async () => {
    await marcar();

    // Las dos son medidas distintas. Mezclarlas en la misma columna la
    // volvería inservible: nadie sabría después cuál está mirando.
    expect(guardado?.similitudFacial).toBeCloseTo(0.88);
  });

  it('guarda el margen contra el segundo candidato', async () => {
    await marcar();

    expect(guardado?.margenSegundoCandidato).toBeCloseTo(0.26);
  });

  it('sin verificación facial, queda como manual', async () => {
    verificacion = null;

    await marcar();

    expect(guardado?.metodoRegistro).toBe(MetodoMarcacion.MANUAL);
    expect(guardado?.similitudFacial).toBeUndefined();
    expect(guardado?.margenSegundoCandidato).toBeUndefined();
  });

  it('si el central no informó similitud, no se inventa con la local', async () => {
    verificacion = { embedding: [1, 0], score: 0.9, similitud: 0.93 };

    await marcar();

    expect(guardado?.metodoRegistro).toBe(MetodoMarcacion.FACIAL_1A1);
    expect(guardado?.similitudFacial).toBeUndefined();
  });
});
