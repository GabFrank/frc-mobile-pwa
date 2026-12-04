import { ChangeDetectionStrategy, Component, computed, effect, inject, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

import { PushService } from 'src/app/core/notificaciones/push.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';

/** Clave de `localStorage` con la fecha (ms) hasta la que no se vuelve a preguntar. */
export const AVISO_PUSH_POSPUESTO_KEY = 'frc.avisoPush.pospuestoHasta';

/** Cuánto se deja de preguntar después de «No activar». */
export const AVISO_PUSH_POSPONER_DIAS = 7;

/**
 * Se pregunta una vez por apertura de la app, no cada vez que se vuelve a
 * Inicio: navegar y volver no es una decisión nueva.
 */
let preguntadoEnEstaSesion = false;

/** Solo para tests: vuelve a habilitar la pregunta. */
export function reiniciarAvisoPush(): void {
  preguntadoEnEstaSesion = false;
}

/**
 * Aviso para activar el push, al entrar a Inicio (issue central #718).
 *
 * El permiso solo se pedía desde «Mi cuenta → Avisos con la app cerrada», y
 * casi nadie entraba ahí: de 157 clientes de convenio con usuario, 56 tenían
 * el push activo (bodega, 2026-12-04).
 *
 * Es un diálogo con «Activar» y «No activar», no un botón fijo en la
 * pantalla (pedido de Diego, 2026-12-04). «No activar» deja de preguntar
 * unos días en este aparato.
 *
 * ⚠️ **El permiso se pide dentro del toque de «Activar»**, no después de
 * cerrar el diálogo: Safari en iPhone solo acepta `requestPermission`
 * dentro del gesto, y pedirlo al cerrar (como haría `DialogoService.confirmar`)
 * arriesga que lo rechace sin preguntar. Tampoco se pide nunca al cargar: un
 * pedido sin gesto lo bloquea para siempre en ese aparato.
 *
 * Aparece si el push se puede activar con un toque: permiso sin pedir, o
 * concedido pero sin token activo después de `sincronizar` (esperar a que
 * termine evita que salte a quien ya lo tiene). Bloqueado, iPhone sin
 * instalar o sin configurar no tienen arreglo con un toque: lo explica Mi
 * cuenta.
 */
@Component({
  selector: 'frc-aviso-push',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class AvisoPushComponent {
  private readonly push = inject(PushService);
  private readonly dialog = inject(MatDialog);

  readonly corresponde = computed(() => {
    if (this.push.estado() !== 'desactivado') {
      return false;
    }
    const permiso = permisoDelNavegador();
    if (permiso === 'default') {
      return true;
    }
    return permiso === 'granted' && this.push.sincronizado();
  });

  constructor() {
    effect(() => {
      if (!this.corresponde() || preguntadoEnEstaSesion || Date.now() < leerPospuesto()) {
        return;
      }
      preguntadoEnEstaSesion = true;
      untracked(() => this.preguntar());
    });
  }

  private preguntar(): void {
    this.dialog.open(AvisoPushDialogComponent, {
      width: '340px',
      maxWidth: '92vw',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
    });
  }
}

/** El diálogo: el toque de «Activar» es el gesto que pide el permiso. */
@Component({
  selector: 'frc-aviso-push-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Activar notificaciones</h2>
    <mat-dialog-content>
      <p class="mensaje">Recibí los avisos en este teléfono aunque la app esté cerrada.</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="noActivar()">No activar</button>
      <button
        matButton="filled"
        type="button"
        cdkFocusInitial
        [disabled]="push.trabajando()"
        (click)="activar()"
      >
        {{ push.trabajando() ? 'Activando…' : 'Activar' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .mensaje {
      margin: 0;
      color: var(--text-soft);
      font-size: var(--fs-body);
      max-width: 40ch;
    }
  `,
})
export class AvisoPushDialogComponent {
  readonly push = inject(PushService);
  private readonly notificacion = inject(NotificacionService);
  private readonly ref = inject(MatDialogRef<AvisoPushDialogComponent>);

  async activar(): Promise<void> {
    const ok = await this.push.activar();
    this.ref.close(ok);
    if (ok) {
      this.notificacion.ok('Vas a recibir avisos aunque la app esté cerrada.');
    } else if (this.push.error()) {
      this.notificacion.warn(this.push.error()!);
    }
  }

  noActivar(): void {
    const hasta = Date.now() + AVISO_PUSH_POSPONER_DIAS * 24 * 60 * 60 * 1000;
    try {
      localStorage.setItem(AVISO_PUSH_POSPUESTO_KEY, String(hasta));
    } catch {
      // Sin almacenamiento (modo privado): no se vuelve a preguntar en esta visita igual.
    }
    this.ref.close(false);
  }
}

function leerPospuesto(): number {
  try {
    const valor = Number(localStorage.getItem(AVISO_PUSH_POSPUESTO_KEY));
    return Number.isFinite(valor) ? valor : 0;
  } catch {
    return 0;
  }
}

function permisoDelNavegador(): NotificationPermission | null {
  return typeof Notification === 'undefined' ? null : Notification.permission;
}
