import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { PushService } from 'src/app/core/notificaciones/push.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';
import { IconoComponent } from 'src/app/shared/icono/icono.component';

/**
 * Botón para activar los avisos push, en Inicio (issue central #718).
 *
 * El permiso solo se pedía desde «Mi cuenta → Avisos con la app cerrada», y
 * casi nadie entraba ahí: de 157 clientes de convenio con usuario, 56 tenían
 * el push activo (bodega, 2026-12-04). Al resto no le llegaba el aviso de su
 * compra a crédito.
 *
 * Aparece solo cuando se puede activar desde acá. Bloqueado por el navegador,
 * iPhone sin instalar o sin configurar en el servidor no tienen arreglo con
 * un toque: eso lo explica Mi cuenta, y acá no se ocupa lugar.
 *
 * ⚠️ **El permiso se pide con el toque, nunca al cargar.** Un navegador que
 * recibe el pedido sin que la persona haya hecho nada lo bloquea para siempre
 * en ese aparato (ver `PushService.activar`).
 *
 * ⚠️ **Con el permiso ya concedido no aparece.** `PushService` arranca en
 * `desactivado` hasta que `sincronizar` reenvía el token, y eso tarda un
 * momento después de entrar: mostrarlo ahí lo haría parpadear a quien ya lo
 * tiene activo.
 */
@Component({
  selector: 'frc-aviso-push',
  standalone: true,
  imports: [MatButtonModule, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <button
        matButton="filled"
        type="button"
        class="activar"
        [disabled]="push.trabajando()"
        (click)="activar()"
      >
        <frc-icono nombre="bandeja" [tamano]="20" />
        {{ push.trabajando() ? 'Activando…' : 'Activar notificaciones' }}
      </button>
    }
  `,
  styles: `
    :host { display: block; }
    .activar {
      width: 100%;
      margin-bottom: var(--sp-4);
    }
    .activar frc-icono { margin-right: var(--sp-2); }
  `,
})
export class AvisoPushComponent {
  readonly push = inject(PushService);
  private readonly notificacion = inject(NotificacionService);

  readonly visible = computed(
    () => this.push.estado() === 'desactivado' && permisoDelNavegador() !== 'granted',
  );

  async activar(): Promise<void> {
    const ok = await this.push.activar();
    if (ok) {
      this.notificacion.ok('Vas a recibir avisos aunque la app esté cerrada.');
    } else if (this.push.error()) {
      this.notificacion.warn(this.push.error()!);
    }
  }
}

function permisoDelNavegador(): NotificationPermission | null {
  return typeof Notification === 'undefined' ? null : Notification.permission;
}
