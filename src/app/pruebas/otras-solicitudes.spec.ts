import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { ApolloLink, InMemoryCache } from '@apollo/client';
import { provideApollo } from 'apollo-angular';
import { DatosService } from '../core/graphql/datos.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { DialogoService } from '../core/ui/dialogo.service';
import { Usuario } from '../domains/personas/usuario.model';
import { descripcionDeTipo, TIPOS_SIN_COMENTARIOS } from '../domains/notificacion/notificacion.model';
import { hayRespuestaNueva, idsRespondidas } from '../domains/rrhh/rrhh.model';
import { MiTrabajoPage } from '../pages/mi-trabajo/mi-trabajo.page';
import { hoyLocal, PedidoDialogComponent } from '../pages/mi-trabajo/pedido-dialog.component';
import { RrhhService } from '../pages/mi-trabajo/rrhh.service';

describe('Diálogo de nueva solicitud', () => {
  let close: ReturnType<typeof vi.fn>;
  const abrir = () => {
    close = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: MatDialogRef, useValue: { close } }] });
    const f = TestBed.createComponent(PedidoDialogComponent);
    f.detectChanges();
    return f;
  };
  const fechas = (f: { nativeElement: HTMLElement }) =>
    [...f.nativeElement.querySelectorAll('input[type=date]')].length;

  it('hoy es el del teléfono, no el de UTC', () => {
    expect(hoyLocal(new Date(2026, 11, 20, 23, 30))).toBe('2026-12-20');
  });

  it('cada tipo pide solo sus fechas', () => {
    const f = abrir();
    const c = f.componentInstance;
    const cuantas = (tipo: Parameters<typeof c.elegir>[0]) => {
      c.elegir(tipo);
      f.detectChanges();
      return fechas(f);
    };
    expect(cuantas('UNIFORME')).toBe(0);
    expect(cuantas('PERMISO')).toBe(2);
    expect(cuantas('RECLAMO_MARCACION')).toBe(1);
    expect(cuantas('CAMBIO_HORARIO')).toBe(1);
  });

  it('sin detalle, con rango al revés o con un reclamo futuro no deja enviar', () => {
    const c = abrir().componentInstance;
    c.elegir('PERMISO');
    expect(c.valido()).toBe(false);
    c.detalle.set('Turno médico');
    expect(c.valido()).toBe(true);
    c.hasta.set('2000-01-01');
    expect(c.valido()).toBe(false);
    c.elegir('RECLAMO_MARCACION');
    c.desde.set('2999-01-01');
    expect(c.valido()).toBe(false);
  });

  it('envía el detalle recortado y sin las fechas que el tipo no lleva', () => {
    const c = abrir().componentInstance;
    c.elegir('UNIFORME');
    c.detalle.set('  Remera talle M ');
    c.aceptar();
    expect(close).toHaveBeenCalledWith({ tipo: 'UNIFORME', detalle: 'Remera talle M', fechaDesde: null, fechaHasta: null });
  });
});

describe('Pestaña Solicitudes', () => {
  let rrhh: Record<string, ReturnType<typeof vi.fn>>;
  let dialogo: { abrir: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    localStorage.clear();
    rrhh = {
      resumen: vi.fn(() => of({})),
      marcaciones: vi.fn(() => of([])),
      vacaciones: vi.fn(() => of([{ id: 1, anioServicio: 1, diasGenerados: 12, diasGozados: 2 }])),
      pedidosVacacion: vi.fn(() => of([{ id: 4, fechaDesde: '2026-12-22', fechaHasta: '2026-12-24', estado: 'SOLICITADA' }])),
      solicitudes: vi.fn(() =>
        of([
          { id: 2, tipo: 'UNIFORME', detalle: 'Remera', estado: 'RECHAZADA', respuesta: 'No hay talle', creadoEn: '2026-12-20 10:00' },
          { id: 1, tipo: 'PERMISO', detalle: 'Turno', estado: 'PENDIENTE', fechaDesde: '2026-12-22', fechaHasta: '2026-12-22' },
        ]),
      ),
      crearSolicitud: vi.fn(() => of({ id: 3 })),
      respuestaNueva: vi.fn(() => false),
      refrescarRespuestaNueva: vi.fn(() => of(false)),
      marcarVistas: vi.fn(),
    };
    dialogo = { abrir: vi.fn(async () => ({ tipo: 'OTRO', detalle: 'Casillero' })) };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RrhhService, useValue: rrhh },
        { provide: DialogoService, useValue: dialogo },
        {
          provide: AuthService,
          useValue: { usuario: signal(Object.assign(new Usuario(), { id: 7 })), roles: signal([]) },
        },
      ],
    });
  });

  const abrirEn = async (indice: number) => {
    const f = TestBed.createComponent(MiTrabajoPage);
    f.componentInstance.cambiarSegmento(indice);
    f.detectChanges();
    await f.whenStable();
    return f;
  };
  const tarjetas = (f: { nativeElement: HTMLElement }) =>
    [...f.nativeElement.querySelectorAll('frc-card')].map((c) => c.textContent ?? '');

  it('con una respuesta no vista abre directo en Solicitudes y la da por vista', async () => {
    rrhh['refrescarRespuestaNueva'] = vi.fn(() => of(true));
    const f = TestBed.createComponent(MiTrabajoPage);
    f.detectChanges();
    await f.whenStable();
    expect(rrhh['refrescarRespuestaNueva']).toHaveBeenCalledWith(7);
    expect(f.componentInstance.segmento()).toBe('solicitudes');
    expect(rrhh['solicitudes']).toHaveBeenCalledTimes(1);
    expect(rrhh['marcarVistas']).toHaveBeenCalledWith(7, expect.arrayContaining([expect.objectContaining({ id: 2 })]));
  });

  it('sin novedad abre en Marcación', async () => {
    const f = TestBed.createComponent(MiTrabajoPage);
    f.detectChanges();
    await f.whenStable();
    expect(f.componentInstance.segmento()).toBe('marcaciones');
    expect(rrhh['solicitudes']).not.toHaveBeenCalled();
  });

  it('si ya eligieron otra pestaña no los mueve: queda el punto', async () => {
    const recientes = new Subject<boolean>();
    rrhh['refrescarRespuestaNueva'] = vi.fn(() => recientes);
    rrhh['respuestaNueva'] = vi.fn(() => true);
    rrhh['vales'] = vi.fn(() => of([]));
    const f = TestBed.createComponent(MiTrabajoPage);
    f.componentInstance.cambiarSegmento(1);
    recientes.next(true);
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    expect(f.componentInstance.segmento()).toBe('vales');
    expect(rrhh['solicitudes']).not.toHaveBeenCalled();
    expect(f.nativeElement.querySelectorAll('.punto').length).toBe(1);
  });

  it('es la quinta pestaña y solo consulta al abrirla', async () => {
    const f = TestBed.createComponent(MiTrabajoPage);
    expect(f.componentInstance.segmentos.map((s) => s.etiqueta)).toEqual([
      'Marcación', 'Vales', 'Recibos', 'Vacaciones', 'Solicitudes',
    ]);
    expect(rrhh['solicitudes']).not.toHaveBeenCalled();
  });

  it('muestra tipo, estado, fechas, detalle y la respuesta', async () => {
    const t = tarjetas(await abrirEn(4));
    expect(t[0]).toContain('Uniforme');
    expect(t[0]).toContain('Rechazado');
    expect(t[0]).toContain('Respuesta: No hay talle');
    expect(t[1]).toContain('Pendiente');
    expect(t[1]).toContain('22/12/2026');
    expect(t[1]).not.toContain('Respuesta');
  });

  it('una solicitud nueva va al central y recarga la lista', async () => {
    const f = await abrirEn(4);
    await f.componentInstance.nuevoPedido();
    expect(rrhh['crearSolicitud']).toHaveBeenCalledWith({ tipo: 'OTRO', detalle: 'Casillero' });
    expect(rrhh['solicitudes']).toHaveBeenCalledTimes(2);
  });

  it('«Cargar más» vuelve con la pestaña: no se pierde al ir a otra y regresar', async () => {
    rrhh['solicitudes'] = vi.fn(() => of(Array.from({ length: 10 }, (_, i) => ({ id: i + 1, tipo: 'OTRO' }))));
    rrhh['vales'] = vi.fn(() => of([]));
    const f = await abrirEn(4);
    const p = f.componentInstance;
    expect(p.hayMas()).toBe(true);
    p.cambiarSegmento(1);
    expect(p.hayMas()).toBe(false);
    p.cambiarSegmento(4);
    expect(p.hayMas()).toBe(true);
    expect(rrhh['solicitudes']).toHaveBeenCalledTimes(1);
  });

  it('cancelar el diálogo no manda nada', async () => {
    dialogo.abrir.mockResolvedValueOnce(undefined);
    const f = await abrirEn(4);
    await f.componentInstance.nuevoPedido();
    expect(rrhh['crearSolicitud']).not.toHaveBeenCalled();
  });

  it('vacaciones muestra los pedidos con su estado; si esa consulta falla, el saldo igual', async () => {
    const t = tarjetas(await abrirEn(3));
    expect(t[1]).toContain('Del 22/12/2026 al 24/12/2026');
    expect(t[1]).toContain('Solicitada');

    TestBed.resetTestingModule();
    rrhh['pedidosVacacion'] = vi.fn(() => throwError(() => new Error('central viejo')));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RrhhService, useValue: rrhh },
        { provide: DialogoService, useValue: dialogo },
        {
          provide: AuthService,
          useValue: { usuario: signal(Object.assign(new Usuario(), { id: 7 })), roles: signal([]) },
        },
      ],
    });
    const f = await abrirEn(3);
    expect(tarjetas(f)).toHaveLength(1);
    expect(f.componentInstance.error()).toBeNull();
  });
});

describe('Respuesta nueva (servicio)', () => {
  let consultar: ReturnType<typeof vi.fn>;
  let servicio: RrhhService;
  const pagina = (...lista: { id: number; estado: string }[]) => consultar.mockReturnValue(of(lista));
  const hay = async (usuarioId: number | null) => firstValueFrom(servicio.refrescarRespuestaNueva(usuarioId));

  beforeEach(() => {
    localStorage.clear();
    consultar = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideApollo(() => ({ link: ApolloLink.empty(), cache: new InMemoryCache() })), { provide: DatosService, useValue: { consultar } }],
    });
    servicio = TestBed.inject(RrhhService);
  });

  it('marca hasta que se ve, por usuario, y vuelve con otra respuesta', async () => {
    pagina({ id: 2, estado: 'RECHAZADA' }, { id: 1, estado: 'PENDIENTE' });
    expect(await hay(7)).toBe(true);
    expect(servicio.respuestaNueva()).toBe(true);

    servicio.marcarVistas(7, [{ id: 2, estado: 'RECHAZADA' }, { id: 1, estado: 'PENDIENTE' }]);
    expect(servicio.respuestaNueva()).toBe(false);
    expect(await hay(7)).toBe(false);
    // Otro usuario en el mismo teléfono no heredó lo visto.
    expect(await hay(8)).toBe(true);

    pagina({ id: 2, estado: 'RECHAZADA' }, { id: 1, estado: 'APROBADA' });
    expect(await hay(7)).toBe(true);
  });

  it('sin usuario no consulta; si la consulta falla, no hay punto', async () => {
    expect(await hay(null)).toBe(false);
    expect(consultar).not.toHaveBeenCalled();
    consultar.mockReturnValue(throwError(() => new Error('sin red')));
    expect(await hay(7)).toBe(false);
    expect(servicio.respuestaNueva()).toBe(false);
  });
});

describe('Novedad de solicitudes', () => {
  it('solo cuentan los respondidos que no se vieron', () => {
    const lista = [
      { id: 3, estado: 'PENDIENTE' as const },
      { id: 2, estado: 'APROBADA' as const },
      { id: 1, estado: 'RECHAZADA' as const },
    ];
    expect(idsRespondidas(lista)).toEqual(['2', '1']);
    expect(hayRespuestaNueva(lista, [])).toBe(true);
    expect(hayRespuestaNueva(lista, ['1', '2'])).toBe(false);
    expect(hayRespuestaNueva(lista, ['1'])).toBe(true);
    expect(hayRespuestaNueva([{ id: 3, estado: 'PENDIENTE' }], [])).toBe(false);
  });
});

describe('Aviso de respuesta', () => {
  it('tiene nombre y no admite comentarios', () => {
    expect(descripcionDeTipo('RRHH_SOLICITUD_RESULTADO')).toBe('RRHH respondió tu pedido');
    expect(TIPOS_SIN_COMENTARIOS.has('RRHH_SOLICITUD_RESULTADO')).toBe(true);
  });
});
