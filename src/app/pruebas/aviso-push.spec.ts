import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PushService, EstadoPush } from '../core/notificaciones/push.service';
import { NotificacionService } from '../core/ui/notificacion.service';
import {
  AVISO_PUSH_POSPUESTO_KEY,
  AvisoPushComponent,
  AvisoPushDialogComponent,
  reiniciarAvisoPush,
} from '../pages/inicio/aviso-push.component';

/**
 * Issue central #718: el permiso de push solo se pedía desde Mi cuenta y casi
 * nadie lo activaba. Al entrar a Inicio se pregunta con un diálogo
 * «Activar / No activar», sin pedir nunca el permiso solo.
 */
describe('Inicio · aviso para activar el push', () => {
  let estado: ReturnType<typeof signal<EstadoPush>>;
  let sincronizado: ReturnType<typeof signal<boolean>>;
  let activar: ReturnType<typeof vi.fn>;
  let requestPermission: ReturnType<typeof vi.fn>;
  let abrir: ReturnType<typeof vi.fn>;
  let notificacion: { ok: ReturnType<typeof vi.fn>; warn: ReturnType<typeof vi.fn> };
  let cerrar: ReturnType<typeof vi.fn>;

  const conPermiso = (permission: NotificationPermission) => {
    requestPermission = vi.fn();
    vi.stubGlobal('Notification', { permission, requestPermission });
  };

  const entrarAInicio = () => {
    const f = TestBed.createComponent(AvisoPushComponent);
    f.detectChanges();
    TestBed.tick();
    return f;
  };

  beforeEach(() => {
    localStorage.clear();
    reiniciarAvisoPush();
    conPermiso('default');
    estado = signal<EstadoPush>('desactivado');
    sincronizado = signal(false);
    activar = vi.fn(() => Promise.resolve(true));
    abrir = vi.fn();
    cerrar = vi.fn();
    notificacion = { ok: vi.fn(), warn: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: PushService,
          useValue: {
            estado,
            sincronizado,
            activar,
            trabajando: signal(false),
            error: signal<string | null>(null),
          },
        },
        { provide: MatDialog, useValue: { open: abrir } },
        { provide: MatDialogRef, useValue: { close: cerrar } },
        { provide: NotificacionService, useValue: notificacion },
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  describe('cuándo pregunta', () => {
    it('sin permiso pedido abre el aviso, y no pide el permiso solo', () => {
      entrarAInicio();

      expect(abrir).toHaveBeenCalledWith(AvisoPushDialogComponent, expect.anything());
      expect(requestPermission).not.toHaveBeenCalled();
      expect(activar).not.toHaveBeenCalled();
    });

    it('pregunta una sola vez por apertura de la app, aunque se vuelva a Inicio', () => {
      entrarAInicio();
      entrarAInicio();

      expect(abrir).toHaveBeenCalledTimes(1);
    });

    it('con el push activo no pregunta', () => {
      estado.set('activo');
      entrarAInicio();

      expect(abrir).not.toHaveBeenCalled();
    });

    it('con el permiso concedido espera a que termine la resincronización', () => {
      conPermiso('granted');
      entrarAInicio();
      expect(abrir).not.toHaveBeenCalled();

      sincronizado.set(true);
      TestBed.tick();

      expect(abrir).toHaveBeenCalledTimes(1);
    });

    it('si la resincronización lo deja activo, no pregunta', () => {
      conPermiso('granted');
      entrarAInicio();

      estado.set('activo');
      sincronizado.set(true);
      TestBed.tick();

      expect(abrir).not.toHaveBeenCalled();
    });

    it('bloqueado, iPhone sin instalar o sin configurar no preguntan', () => {
      for (const e of ['bloqueado', 'requiereInstalar', 'sinConfigurar'] as EstadoPush[]) {
        reiniciarAvisoPush();
        estado.set(e);
        entrarAInicio();
      }

      expect(abrir).not.toHaveBeenCalled();
    });

    it('después de «No activar» no vuelve a preguntar hasta que pase el plazo', () => {
      localStorage.setItem(AVISO_PUSH_POSPUESTO_KEY, String(Date.now() + 60_000));
      entrarAInicio();
      expect(abrir).not.toHaveBeenCalled();

      reiniciarAvisoPush();
      localStorage.setItem(AVISO_PUSH_POSPUESTO_KEY, String(Date.now() - 1000));
      entrarAInicio();
      expect(abrir).toHaveBeenCalledTimes(1);
    });
  });

  describe('el diálogo', () => {
    const crearDialogo = () => {
      const f = TestBed.createComponent(AvisoPushDialogComponent);
      f.detectChanges();
      return f;
    };
    const boton = (f: { nativeElement: HTMLElement }, etiqueta: string) =>
      Array.from(f.nativeElement.querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => b.textContent?.trim() === etiqueta,
      );

    it('dice «Activar» y «No activar»', () => {
      const f = crearDialogo();

      expect(boton(f, 'Activar')).toBeDefined();
      expect(boton(f, 'No activar')).toBeDefined();
    });

    it('«Activar» pide el permiso en el mismo toque, cierra y avisa', async () => {
      const f = crearDialogo();

      boton(f, 'Activar')!.click();
      expect(activar).toHaveBeenCalledTimes(1);
      await Promise.resolve();
      await Promise.resolve();

      expect(cerrar).toHaveBeenCalledWith(true);
      expect(notificacion.ok).toHaveBeenCalled();
    });

    it('«No activar» cierra y deja de preguntar unos días', () => {
      const f = crearDialogo();

      boton(f, 'No activar')!.click();

      expect(activar).not.toHaveBeenCalled();
      expect(cerrar).toHaveBeenCalledWith(false);
      expect(Number(localStorage.getItem(AVISO_PUSH_POSPUESTO_KEY))).toBeGreaterThan(Date.now());
    });
  });
});
