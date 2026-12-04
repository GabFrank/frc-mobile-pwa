import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PushService, EstadoPush } from '../core/notificaciones/push.service';
import { NotificacionService } from '../core/ui/notificacion.service';
import { AvisoPushComponent } from '../pages/inicio/aviso-push.component';

/**
 * Issue central #718: el permiso de push solo se pedía desde Mi cuenta y casi
 * nadie lo activaba. Inicio lo ofrece, sin pedirlo nunca solo.
 */
describe('Inicio · aviso para activar el push', () => {
  let estado: ReturnType<typeof signal<EstadoPush>>;
  let activar: ReturnType<typeof vi.fn>;
  let requestPermission: ReturnType<typeof vi.fn>;
  let notificacion: { ok: ReturnType<typeof vi.fn>; warn: ReturnType<typeof vi.fn> };

  const conPermiso = (permission: NotificationPermission) => {
    requestPermission = vi.fn();
    vi.stubGlobal('Notification', { permission, requestPermission });
  };

  const crear = () => {
    const f = TestBed.createComponent(AvisoPushComponent);
    f.detectChanges();
    return f;
  };
  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';
  const boton = (f: { nativeElement: HTMLElement }, etiqueta: string) =>
    Array.from(f.nativeElement.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes(etiqueta),
    );

  beforeEach(() => {
    conPermiso('default');
    estado = signal<EstadoPush>('desactivado');
    activar = vi.fn(() => Promise.resolve(true));
    notificacion = { ok: vi.fn(), warn: vi.fn() };
    TestBed.configureTestingModule({
      imports: [AvisoPushComponent],
      providers: [
        {
          provide: PushService,
          useValue: { estado, activar, trabajando: signal(false), error: signal<string | null>(null) },
        },
        { provide: NotificacionService, useValue: notificacion },
      ],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('sin permiso pedido ofrece activar, y no pide el permiso al cargar', () => {
    const f = crear();

    expect(texto(f)).toContain('Activar notificaciones');
    expect(requestPermission).not.toHaveBeenCalled();
    expect(activar).not.toHaveBeenCalled();
  });

  it('el botón activa el push y avisa', async () => {
    const f = crear();

    boton(f, 'Activar notificaciones')!.click();
    await Promise.resolve();

    expect(activar).toHaveBeenCalledTimes(1);
    expect(notificacion.ok).toHaveBeenCalled();
  });

  it('con el push activo no aparece', () => {
    estado.set('activo');

    expect(texto(crear())).toBe('');
  });

  it('con el permiso concedido no aparece mientras se resincroniza el token', () => {
    conPermiso('granted');

    expect(texto(crear())).toBe('');
  });

  it('bloqueado no aparece: no se arregla con un toque', () => {
    estado.set('bloqueado');

    expect(texto(crear())).toBe('');
  });

  it('en iPhone sin instalar no aparece', () => {
    estado.set('requiereInstalar');

    expect(texto(crear())).toBe('');
  });

  it('sin configurar en el servidor no molesta a la persona', () => {
    estado.set('sinConfigurar');

    expect(texto(crear())).toBe('');
  });
});
