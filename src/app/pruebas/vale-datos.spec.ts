import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { GeoService } from '../core/dispositivo/geo.service';
import { DialogoService } from '../core/ui/dialogo.service';
import type { MisDatos } from '../domains/rrhh/rrhh.model';
import { Usuario } from '../domains/personas/usuario.model';
import {
  DatosDialogComponent,
  DatosDialogData,
  enlaceDe,
} from '../pages/mi-trabajo/datos-dialog.component';
import { MiTrabajoPage } from '../pages/mi-trabajo/mi-trabajo.page';
import { RrhhService } from '../pages/mi-trabajo/rrhh.service';
import { SolicitudDialogComponent } from '../pages/mi-trabajo/solicitud-dialog.component';

const COMPLETO: MisDatos = {
  documento: '4043581',
  nacimiento: '1990-05-20',
  sexo: 'F',
  direccion: 'CALLE 1',
  telefono: '0981123456',
  ubicacionUrl: 'https://maps.app.goo.gl/AbC',
  faltantes: [],
};

describe('Enlace de Google Maps', () => {
  it('saca el enlace del texto que comparte Google Maps', () => {
    expect(enlaceDe('Mi casa https://maps.app.goo.gl/AbC?g_st=ic')).toBe(
      'https://maps.app.goo.gl/AbC?g_st=ic',
    );
    expect(enlaceDe('Casa\nhttps://maps.app.goo.gl/AbC\n')).toBe('https://maps.app.goo.gl/AbC');
    expect(enlaceDe(' mi casa ')).toBe('mi casa');
  });
});

describe('Formulario de datos', () => {
  let rrhh: { guardarMisDatos: ReturnType<typeof vi.fn> };
  let geo: { posicionActual: ReturnType<typeof vi.fn> };
  let ref: { close: ReturnType<typeof vi.fn>; disableClose?: boolean };

  const abrir = (data: DatosDialogData) => {
    rrhh = { guardarMisDatos: vi.fn(() => of(COMPLETO)) };
    geo = { posicionActual: vi.fn(async () => null) };
    ref = { close: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: ref },
        { provide: RrhhService, useValue: rrhh },
        { provide: GeoService, useValue: geo },
      ],
    });
    const f = TestBed.createComponent(DatosDialogComponent);
    f.detectChanges();
    return f;
  };
  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

  it('al pedir un vale muestra solo lo que falta', () => {
    const f = abrir({
      datos: { ...COMPLETO, ubicacionUrl: null, faltantes: ['UBICACION'] },
      soloFaltantes: true,
    });
    expect(texto(f)).toContain('Ubicación de tu casa');
    expect(texto(f)).not.toContain('Dirección');
    expect(texto(f)).not.toContain('Teléfono');
    expect(f.componentInstance.valido()).toBe(false);
  });

  it('con el GPS denegado se puede pegar el enlace', async () => {
    const f = abrir({
      datos: { ...COMPLETO, ubicacionUrl: null, faltantes: ['UBICACION'] },
      soloFaltantes: true,
    });
    await f.componentInstance.usarGps();
    expect(f.componentInstance.valido()).toBe(false);
    f.componentInstance.enlace.set('Mi casa https://maps.app.goo.gl/AbC');
    f.componentInstance.guardar();
    expect(rrhh.guardarMisDatos).toHaveBeenCalledWith({
      ubicacionUrl: 'https://maps.app.goo.gl/AbC',
    });
    expect(ref.close).toHaveBeenCalledWith(COMPLETO);
  });

  it('con el GPS manda las coordenadas y no un enlace', async () => {
    const f = abrir({
      datos: { ...COMPLETO, ubicacionUrl: null, faltantes: ['UBICACION'] },
      soloFaltantes: true,
    });
    geo.posicionActual.mockResolvedValue({ latitud: -24.06, longitud: -54.3, precision: 9, lecturas: 2 });
    await f.componentInstance.usarGps();
    f.componentInstance.guardar();
    expect(rrhh.guardarMisDatos).toHaveBeenCalledWith({ latitud: -24.06, longitud: -54.3 });
  });

  it('si el central rechaza, queda abierto con lo escrito', () => {
    const f = abrir({
      datos: { ...COMPLETO, direccion: null, faltantes: ['DIRECCION'] },
      soloFaltantes: true,
    });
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

  it('desde Mi cuenta solo manda lo que cambió', () => {
    const f = abrir({ datos: COMPLETO, soloFaltantes: false });
    expect(texto(f)).not.toContain('cédula');
    expect(texto(f)).not.toContain('Teléfono');
    expect(f.componentInstance.valido()).toBe(false);
    f.componentInstance.sexo.set('M');
    expect(f.componentInstance.cambios()).toEqual({ sexo: 'M' });
  });
});

describe('Pedir un vale', () => {
  let rrhh: Record<string, ReturnType<typeof vi.fn>>;
  let dialogo: { abrir: ReturnType<typeof vi.fn> };
  const motivos = [{ id: 1, nombre: 'OTRO' }];
  const pedido = { monto: 1000, esAdelanto: false, motivoId: 1 };

  beforeEach(() => {
    localStorage.clear();
    rrhh = {
      resumen: vi.fn(() => of({})),
      marcaciones: vi.fn(() => of([])),
      misDatos: vi.fn(() => of(COMPLETO)),
      motivosVale: vi.fn(() => of(motivos)),
      solicitarVale: vi.fn(() => of({ id: 1 })),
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
    expect(rrhh['solicitarVale']).toHaveBeenCalledWith(7, 1000, false, 1, expect.any(String));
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

  it('repetir el mismo pedido tras un corte usa la misma clave; otro pedido, no', async () => {
    const p = pagina();
    rrhh['solicitarVale']!.mockReturnValue(throwError(() => new Error('corte')));
    await p.solicitar('vale');
    await p.solicitar('vale');
    dialogo.abrir.mockResolvedValue({ ...pedido, monto: 2000 });
    await p.solicitar('vale');
    const claves = rrhh['solicitarVale']!.mock.calls.map((c) => c[4]);
    expect(claves[1]).toBe(claves[0]);
    expect(claves[2]).not.toBe(claves[0]);
    expect(dialogo.abrir.mock.calls[1]![1]).toMatchObject({ inicial: pedido });
  });
});
