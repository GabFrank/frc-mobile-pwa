import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { GeoService } from '../core/dispositivo/geo.service';
import { DialogoService } from '../core/ui/dialogo.service';
import { NotificacionService } from '../core/ui/notificacion.service';
import { type DatoPersonal, faltantesLegibles, type MisDatos } from '../domains/rrhh/rrhh.model';
import { ShellComponent } from '../shell/shell.component';
import { APOLLO_DE_PRUEBA } from './apollo-de-prueba';
import { Usuario } from '../domains/personas/usuario.model';
import {
  DatosDialogComponent,
  DatosDialogData,
  telefonoValido,
} from '../pages/mi-trabajo/datos-dialog.component';
import {
  CAPA_INICIAL,
  capasDelMapa,
  coordenadaLegible,
  MapaCasaDialogComponent,
  nombreCorto,
  PAUSA_AL_ESCRIBIR_MS,
  puntoDeEnlace,
} from '../pages/mi-trabajo/mapa-casa-dialog.component';
import { AvisoDatosComponent } from '../pages/inicio/aviso-datos.component';
import { MiTrabajoPage } from '../pages/mi-trabajo/mi-trabajo.page';
import { RrhhService } from '../pages/mi-trabajo/rrhh.service';
import { SolicitudDialogComponent } from '../pages/mi-trabajo/solicitud-dialog.component';

const COMPLETO: MisDatos = {
  documento: '4043581',
  nacimiento: '1990-05-20',
  sexo: 'F',
  direccion: 'CALLE 1',
  ciudad: { id: 5, descripcion: 'SALTO DEL GUAIRA' },
  telefono: '0981123456',
  email: 'ana@correo.com',
  contactoEmergenciaNombre: 'MARIA',
  contactoEmergenciaTelefono: '0981654321',
  tieneFoto: true,
  ubicacionUrl: 'https://www.google.com/maps?q=-24.06,-54.3',
  faltantes: [],
};

describe('Ayudas de los datos', () => {
  it('lee las coordenadas del enlace que arma el central', () => {
    expect(puntoDeEnlace('https://www.google.com/maps?q=-24.0612,-54.3')).toEqual({
      latitud: -24.0612,
      longitud: -54.3,
    });
    expect(puntoDeEnlace('https://maps.app.goo.gl/AbC')).toBeNull();
    expect(puntoDeEnlace(null)).toBeNull();
  });

  it('muestra la coordenada lista para pegar en Google Maps', () => {
    expect(coordenadaLegible({ latitud: -24.06402438, longitud: -54.3 })).toBe('-24.064024, -54.300000');
  });

  it('el mapa tiene las capas del desktop, abre en Google Maps y va todo por https', async () => {
    const modulo = await import('leaflet');
    const L = (modulo as unknown as { default?: typeof modulo }).default ?? modulo;
    const capas = capasDelMapa(L);
    expect(Object.keys(capas)).toEqual(['OpenStreetMap', 'Satelital + Nombres', 'Google Maps']);
    expect(CAPA_INICIAL).toBe('Google Maps');
    const urls = Object.values(capas).flatMap((c) =>
      (c instanceof L.LayerGroup ? c.getLayers() : [c]).map((t) => (t as unknown as { _url: string })._url),
    );
    expect(urls).toHaveLength(6);
    expect(urls.every((u) => u.startsWith('https://'))).toBe(true);
  });

  it('recorta el nombre del buscador del mapa', () => {
    expect(nombreCorto('Calle 1, San Pedro, Salto del Guairá, Canindeyú, Paraguay')).toBe(
      'Calle 1, San Pedro, Salto del Guairá',
    );
  });

  it('nombra lo que falta y omite lo que no conoce', () => {
    expect(faltantesLegibles(['FOTO_PERFIL', 'CIUDAD', 'UBICACION'])).toBe(
      'foto de perfil, ciudad y ubicación de tu casa',
    );
    expect(faltantesLegibles(['CIUDAD', 'OTRO_DATO'])).toBe('ciudad');
    expect(faltantesLegibles([])).toBe('');
  });

  it('pide al menos 6 dígitos en un teléfono', () => {
    expect(telefonoValido('0981 123')).toBe(true);
    expect(telefonoValido('12-34')).toBe(false);
  });
});

describe('Formulario de datos', () => {
  let rrhh: { guardarMisDatos: ReturnType<typeof vi.fn>; ciudades: ReturnType<typeof vi.fn> };
  let geo: { posicionActual: ReturnType<typeof vi.fn> };
  let ref: { close: ReturnType<typeof vi.fn>; disableClose?: boolean };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let rrhhCiudades: { id: string; descripcion: string }[] = [];
  let notificacion: { ok: ReturnType<typeof vi.fn> };

  const abrir = (data: DatosDialogData) => {
    rrhh = { guardarMisDatos: vi.fn(() => of(COMPLETO)), ciudades: vi.fn(() => of(rrhhCiudades)) };
    geo = { posicionActual: vi.fn(async () => null) };
    ref = { close: vi.fn() };
    dialog = { open: vi.fn(() => ({ afterClosed: () => of(undefined) })) };
    notificacion = { ok: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: ref },
        { provide: RrhhService, useValue: rrhh },
        { provide: GeoService, useValue: geo },
        { provide: AuthService, useValue: { sucursal: signal({ localizacion: '-24.1,-54.2' }) } },
        { provide: MatDialog, useValue: dialog },
        { provide: NotificacionService, useValue: notificacion },
      ],
    });
    const f = TestBed.createComponent(DatosDialogComponent);
    f.detectChanges();
    return f;
  };
  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';
  const falta = (...faltantes: MisDatos['faltantes']): DatosDialogData => ({
    datos: {
      ...COMPLETO,
      ciudad: null,
      contactoEmergenciaNombre: null,
      contactoEmergenciaTelefono: null,
      ubicacionUrl: null,
      tieneFoto: false,
      faltantes,
    },
    soloFaltantes: true,
  });

  it('con la casa ya guardada no ofrece los botones hasta tocar Cambiar mi ubicación', () => {
    const f = abrir({ datos: COMPLETO, soloFaltantes: false });
    expect(texto(f)).toContain('Ubicación guardada');
    expect(texto(f)).not.toContain('Estoy en mi casa');
    f.componentInstance.cambiarUbicacion.set(true);
    f.detectChanges();
    expect(texto(f)).toContain('Estoy en mi casa');
    expect(texto(f)).toContain('marcarla en el mapa');
  });

  it('al pedir un vale muestra solo lo que falta', () => {
    const f = abrir(falta('UBICACION'));
    expect(texto(f)).toContain('Estoy en mi casa');
    expect(texto(f)).toContain('marcarla en el mapa');
    expect(texto(f)).not.toContain('Dirección');
    expect(texto(f)).not.toContain('Correo');
    expect(f.componentInstance.valido()).toBe(false);
  });

  it('con el GPS manda las coordenadas, el origen y el margen', async () => {
    const f = abrir(falta('UBICACION'));
    geo.posicionActual.mockResolvedValue({ latitud: -24.06, longitud: -54.3, precision: 9, lecturas: 2 });
    await f.componentInstance.usarGps();
    f.detectChanges();
    // Tomada bien: snack, y nada pendiente dentro del diálogo.
    expect(notificacion.ok).toHaveBeenCalledWith('Ubicación detectada correctamente');
    expect((f.nativeElement as HTMLElement).querySelector('.estado')).toBeNull();
    f.componentInstance.guardar();
    expect(rrhh.guardarMisDatos).toHaveBeenCalledWith({
      latitud: -24.06,
      longitud: -54.3,
      origenUbicacion: 'GPS',
      precision: 9,
    });
  });

  it('con el GPS denegado se puede marcar en el mapa, que se acerca a donde está el teléfono', async () => {
    const f = abrir(falta('UBICACION'));
    await f.componentInstance.usarGps();
    expect(f.componentInstance.valido()).toBe(false);
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('.estado.t-error')?.textContent).toContain(
      'No se pudo obtener la ubicación',
    );
    dialog.open.mockReturnValue({ afterClosed: () => of({ latitud: -24.07, longitud: -54.31 }) });
    await f.componentInstance.marcarEnMapa();
    // Sin casa cargada: arranca en la sucursal y se acerca solo a donde está el teléfono.
    expect(dialog.open.mock.calls[0][1].data).toEqual({
      inicio: { latitud: -24.1, longitud: -54.2 },
      irAMiUbicacion: true,
    });
    // Con la casa ya marcada, vuelve a abrir ahí, sin moverse.
    await f.componentInstance.marcarEnMapa();
    expect(dialog.open.mock.calls[1][1].data).toEqual({
      inicio: { latitud: -24.07, longitud: -54.31, origen: 'MAPA' },
      irAMiUbicacion: false,
    });
    f.detectChanges();
    expect(texto(f)).toContain('-24.070000, -54.310000');
    f.componentInstance.guardar();
    expect(rrhh.guardarMisDatos).toHaveBeenCalledWith({
      latitud: -24.07,
      longitud: -54.31,
      origenUbicacion: 'MAPA',
    });
  });

  it('cancelar el mapa no carga nada', async () => {
    const f = abrir(falta('UBICACION'));
    await f.componentInstance.marcarEnMapa();
    expect(f.componentInstance.ubicacion()).toBeNull();
  });

  it('la foto, la ciudad y el contacto de emergencia completan lo que falta', () => {
    const f = abrir(falta('FOTO_PERFIL', 'CIUDAD', 'EMERGENCIA_NOMBRE', 'EMERGENCIA_TELEFONO'));
    const c = f.componentInstance;
    expect(texto(f)).toContain('Sacar foto');
    expect(texto(f)).toContain('Contacto de emergencia');
    c.foto.set('data:image/jpeg;base64,AAA');
    c.ciudad.set({ id: 9, descripcion: 'KATUETE' });
    c.emergenciaNombre.set('Juana');
    expect(c.valido()).toBe(false);
    c.emergenciaTelefono.set('12');
    expect(c.valido()).toBe(false);
    c.emergenciaTelefono.set('0981 111222');
    expect(c.valido()).toBe(true);
    expect(c.cambios()).toEqual({
      fotoBase64: 'data:image/jpeg;base64,AAA',
      ciudadId: 9,
      contactoEmergenciaNombre: 'Juana',
      contactoEmergenciaTelefono: '0981 111222',
    });
  });

  it('la ciudad se elige de una lista, sin escribir', () => {
    rrhhCiudades = [
      { id: '3', descripcion: 'KATUETE' },
      { id: '1', descripcion: 'SALTO DEL GUAIRA' },
    ];
    const f = abrir(falta('CIUDAD'));
    expect(rrhh.ciudades).toHaveBeenCalledWith('');
    expect(f.componentInstance.opcionesCiudad().map((o) => o.texto)).toEqual(['KATUETE', 'SALTO DEL GUAIRA']);
    expect(f.componentInstance.valido()).toBe(false);
    f.componentInstance.elegirCiudad('1');
    expect(f.componentInstance.valido()).toBe(true);
    expect(f.componentInstance.cambios()).toEqual({ ciudadId: '1' });
    rrhhCiudades = [];
  });

  it('un dato que esta versión no conoce no traba el guardado', () => {
    const f = abrir(falta('SEXO', 'DATO_NUEVO' as never));
    f.componentInstance.sexo.set('M');
    expect(f.componentInstance.valido()).toBe(true);
  });

  it('si el central rechaza, queda abierto con lo escrito', () => {
    const f = abrir(falta('DIRECCION'));
    rrhh.guardarMisDatos.mockReturnValue(throwError(() => new Error('no')));
    f.componentInstance.direccion.set('Calle 2');
    f.componentInstance.guardar();
    expect(ref.close).not.toHaveBeenCalled();
    expect(f.componentInstance.direccion()).toBe('Calle 2');
    expect(f.componentInstance.guardando()).toBe(false);
  });

  it('sin documento avisa que lo carga RRHH y deja guardar el resto', () => {
    const f = abrir({
      datos: { ...COMPLETO, documento: null, sexo: null, faltantes: ['DOCUMENTO', 'SEXO'] },
      soloFaltantes: true,
    });
    expect(texto(f)).toContain('Lo carga RRHH');
    expect(f.componentInstance.valido()).toBe(false);
    f.componentInstance.sexo.set('F');
    expect(f.componentInstance.valido()).toBe(true);
  });

  it('desde Mi cuenta solo manda lo que cambió y no ofrece lo que corrige RRHH', () => {
    const f = abrir({ datos: COMPLETO, soloFaltantes: false });
    expect(texto(f)).not.toContain('cédula');
    expect(texto(f)).not.toContain('Fecha de nacimiento');
    expect(texto(f)).not.toContain('Sacar foto');
    expect(texto(f)).not.toContain('Correo');
    expect(f.componentInstance.valido()).toBe(false);
    f.componentInstance.sexo.set('M');
    expect(f.componentInstance.cambios()).toEqual({ sexo: 'M' });
  });

  it('el correo se ofrece en Mi cuenta solo si no tiene, y tiene que ser válido', () => {
    const f = abrir({ datos: { ...COMPLETO, email: null }, soloFaltantes: false });
    expect(texto(f)).toContain('Correo (opcional)');
    f.componentInstance.email.set('ana@');
    expect(f.componentInstance.valido()).toBe(false);
    f.componentInstance.email.set('ana@correo.com');
    expect(f.componentInstance.cambios()).toEqual({ email: 'ana@correo.com' });
  });
});

describe('Buscador del mapa', () => {
  it('busca solo después de una pausa al escribir, y no repite la misma búsqueda', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ lat: '-24.06', lon: '-54.30', display_name: 'Barrio San Pedro, Salto del Guairá, Canindeyú' }],
    });
    vi.stubGlobal('fetch', fetch);
    try {
      TestBed.configureTestingModule({
        providers: [
          { provide: MAT_DIALOG_DATA, useValue: { inicio: null } },
          { provide: MatDialogRef, useValue: { close: vi.fn() } },
        ],
      });
      // Sin detectChanges: no monta Leaflet, que no hace falta para buscar.
      const c = TestBed.createComponent(MapaCasaDialogComponent).componentInstance;

      c.escribir('Sa');
      c.escribir('San Pe');
      c.escribir('San Pedro');
      await vi.advanceTimersByTimeAsync(PAUSA_AL_ESCRIBIR_MS - 100);
      expect(fetch).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(200);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(String(fetch.mock.calls[0][0])).toContain('q=San+Pedro');
      expect(c.resultados()[0].nombre).toBe('Barrio San Pedro, Salto del Guairá, Canindeyú');

      c.escribir('San Pedro ');
      await vi.advanceTimersByTimeAsync(PAUSA_AL_ESCRIBIR_MS + 100);
      expect(fetch).toHaveBeenCalledTimes(1);

      c.escribir('Sa');
      await vi.advanceTimersByTimeAsync(PAUSA_AL_ESCRIBIR_MS + 100);
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

describe('Aviso de datos en Inicio', () => {
  const montar = (faltantes: DatoPersonal[]) => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: RrhhService, useValue: { faltantes: signal(faltantes) } }],
    });
    const f = TestBed.createComponent(AvisoDatosComponent);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  };

  it('invita a completar lo que falta, como alerta', () => {
    const el = montar(['FOTO_PERFIL', 'UBICACION']);
    expect(el.textContent).toContain('te falta cargar foto de perfil y ubicación de tu casa');
    expect(el.querySelector('.alerta')).not.toBeNull();
  });

  it('con todo completo, o sin datos del legajo, no muestra nada', () => {
    expect(montar([]).textContent?.trim()).toBe('');
  });
});

describe('Punto de aviso en Cuenta', () => {
  it('aparece mientras falten datos y se va al completarlos', async () => {
    const faltantes = signal<DatoPersonal[]>(['UBICACION']);
    const refrescarFaltantes = vi.fn();
    TestBed.configureTestingModule({
      imports: APOLLO_DE_PRUEBA,
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RrhhService, useValue: { faltantes, refrescarFaltantes } },
      ],
    });
    const f = TestBed.createComponent(ShellComponent);
    f.detectChanges();
    const cuenta = () =>
      [...(f.nativeElement as HTMLElement).querySelectorAll('a.destino')].find((a) => a.textContent?.includes('Cuenta'))!;

    expect(refrescarFaltantes).toHaveBeenCalledTimes(1);
    expect(cuenta().querySelector('.punto')).not.toBeNull();
    expect(cuenta().getAttribute('aria-label')).toBe('Cuenta, datos por completar');

    faltantes.set([]);
    f.detectChanges();
    expect(cuenta().querySelector('.punto')).toBeNull();
    expect(cuenta().getAttribute('aria-label')).toBeNull();
  });
});

describe('Pedir un vale', () => {
  let rrhh: Record<string, ReturnType<typeof vi.fn>>;
  let dialogo: { abrir: ReturnType<typeof vi.fn> };
  const motivos = [{ id: 1, nombre: 'OTRO' }];
  const pedido = { monto: 1000, motivoId: 1 };

  beforeEach(() => {
    localStorage.clear();
    rrhh = {
      resumen: vi.fn(() => of({})),
      marcaciones: vi.fn(() => of([])),
      misDatos: vi.fn(() => of(COMPLETO)),
      motivosVale: vi.fn(() => of(motivos)),
      solicitarVale: vi.fn(() => of({ id: 1 })),
      respuestaNueva: vi.fn(() => false),
      refrescarRespuestaNueva: vi.fn(() => of(false)),
    };
    dialogo = { abrir: vi.fn(async () => pedido) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RrhhService, useValue: rrhh },
        { provide: DialogoService, useValue: dialogo },
        {
          provide: AuthService,
          useValue: {
            usuario: signal(Object.assign(new Usuario(), { id: 7 })),
            roles: signal([]),
          },
        },
      ],
    });
  });

  const pagina = () => TestBed.createComponent(MiTrabajoPage).componentInstance;

  it('con los datos completos va directo al pedido', async () => {
    await pagina().solicitar('vale');
    expect(dialogo.abrir).toHaveBeenCalledTimes(1);
    expect(dialogo.abrir.mock.calls[0]![0]).toBe(SolicitudDialogComponent);
    expect(rrhh['solicitarVale']).toHaveBeenCalledWith(7, 1000, 1, expect.any(String));
  });

  it('con datos faltantes abre el formulario, y al guardar sigue', async () => {
    rrhh['misDatos']!.mockReturnValue(of({ ...COMPLETO, faltantes: ['UBICACION'] }));
    dialogo.abrir.mockResolvedValueOnce(COMPLETO);
    await pagina().solicitar('vale');
    expect(dialogo.abrir.mock.calls.map((c) => c[0])).toEqual([
      DatosDialogComponent,
      SolicitudDialogComponent,
    ]);
  });

  it('si cancela el formulario no se pide el vale', async () => {
    rrhh['misDatos']!.mockReturnValue(of({ ...COMPLETO, faltantes: ['UBICACION'] }));
    dialogo.abrir.mockResolvedValueOnce(undefined);
    await pagina().solicitar('vale');
    expect(dialogo.abrir).toHaveBeenCalledTimes(1);
    expect(rrhh['solicitarVale']).not.toHaveBeenCalled();
  });

  it('si falla la consulta no abre nada y el botón vuelve a servir', async () => {
    rrhh['misDatos']!.mockReturnValue(throwError(() => new Error('sin red')));
    const p = pagina();
    await p.solicitar('vale');
    expect(dialogo.abrir).not.toHaveBeenCalled();
    expect(p.preparando()).toBe(false);
  });

  it('un vale rechazado muestra el motivo en la tarjeta; uno anulado, no', async () => {
    rrhh['vales'] = vi.fn(() =>
      of([
        { id: 2, monto: 1, estado: 'ANULADO', motivoRechazo: 'Sin fondos' },
        { id: 1, monto: 1, estado: 'ANULADO' },
      ]),
    );
    const f = TestBed.createComponent(MiTrabajoPage);
    f.componentInstance.cambiarSegmento(1);
    f.detectChanges();
    await f.whenStable();
    const cards = [...(f.nativeElement as HTMLElement).querySelectorAll('frc-card')].map((c) => c.textContent);
    expect(cards[0]).toContain('Rechazado');
    expect(cards[0]).toContain('Motivo: Sin fondos');
    expect(cards[1]).toContain('Anulado');
  });

  it('si RRHH aprobó menos, la tarjeta dice también lo que pidió', async () => {
    rrhh['vales'] = vi.fn(() =>
      of([
        { id: 3, monto: 300000, montoSolicitado: 500000, estado: 'SOLICITADO' },
        { id: 2, monto: 500000, montoSolicitado: 500000, estado: 'SOLICITADO' },
        { id: 1, monto: 500000, montoSolicitado: null, estado: 'SOLICITADO' },
      ]),
    );
    const f = TestBed.createComponent(MiTrabajoPage);
    f.componentInstance.cambiarSegmento(1);
    f.detectChanges();
    await f.whenStable();
    const cards = [...(f.nativeElement as HTMLElement).querySelectorAll('frc-card')].map((c) => c.textContent);
    expect(cards[0]).toContain('300.000');
    expect(cards[0]).toMatch(/Pediste\s+₲\s*500\.000/);
    expect(cards[1]).not.toContain('Pediste');
    expect(cards[2]).not.toContain('Pediste');
  });

  it('repetir el mismo pedido tras un corte usa la misma clave; otro pedido, no', async () => {
    const p = pagina();
    rrhh['solicitarVale']!.mockReturnValue(throwError(() => new Error('corte')));
    await p.solicitar('vale');
    await p.solicitar('vale');
    dialogo.abrir.mockResolvedValue({ ...pedido, monto: 2000 });
    await p.solicitar('vale');
    const claves = rrhh['solicitarVale']!.mock.calls.map((c) => c[3]);
    expect(claves[1]).toBe(claves[0]);
    expect(claves[2]).not.toBe(claves[0]);
    expect(dialogo.abrir.mock.calls[1]![1]).toMatchObject({ inicial: pedido });
  });
});
