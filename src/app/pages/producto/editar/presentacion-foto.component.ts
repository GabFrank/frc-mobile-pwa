import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';

import { fotoADataUri } from 'src/app/core/dispositivo/imagen';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';
import { IconoComponent } from 'src/app/shared/icono/icono.component';
import { BuscarImagenDialogComponent, type BuscarImagenData } from './buscar-imagen-dialog.component';
import { EncuadrarFotoDialogComponent, type EncuadrarFotoData } from './encuadrar-foto-dialog.component';
import { PresentacionFotoService } from './presentacion-foto.service';

/** Más que lo que se guarda (1200 px), para poder acercar sin perder detalle. */
const LADO_ORIGINAL = 2400;

/**
 * La foto de una presentación, con las tres formas de cargarla: sacarla con la
 * cámara, elegirla de la galería o buscarla en internet. Sirve igual para
 * ponerla por primera vez y para cambiarla.
 */
@Component({
  selector: 'frc-presentacion-foto',
  standalone: true,
  imports: [MatButtonModule, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="marco">
      @if (foto(); as f) {
        <img [src]="f" alt="Foto de la presentación" />
      } @else {
        <frc-icono nombre="galeria" [tamano]="32" />
        <span>{{ leyenda() }}</span>
      }
    </div>
    @if (servicio.error() && !foto()) {
      <button matButton type="button" (click)="recargar()">Reintentar</button>
    }
    <div class="acciones">
      <button matButton="tonal" type="button" [disabled]="procesando()" (click)="camara.click()">
        Sacar foto
      </button>
      <button matButton="tonal" type="button" [disabled]="procesando()" (click)="galeria.click()">
        Galería
      </button>
      <button matButton="tonal" type="button" class="ancho" [disabled]="procesando()" (click)="buscar()">
        Buscar en internet
      </button>
    </div>
    <!-- Dos entradas: con capture el teléfono abre la cámara y no ofrece la galería. -->
    <input
      #camara
      hidden
      type="file"
      accept="image/*"
      capture="environment"
      (change)="elegir($event)"
    />
    <input #galeria hidden type="file" accept="image/*" (change)="elegir($event)" />
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: center; gap: var(--sp-3); }
    .marco {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: var(--sp-1);
      width: 160px;
      height: 160px;
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-md);
      color: var(--text-soft);
      font-size: var(--fs-caption);
      text-align: center;
    }
    .marco img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: var(--vitrina-fondo);
    }
    .acciones {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--sp-2);
      width: 100%;
    }
    .ancho { grid-column: 1 / -1; }
  `,
})
export class PresentacionFotoComponent {
  readonly productoId = input.required<number>();
  readonly presentacionId = input.required<number>();
  /** Solo para el encabezado de la búsqueda. */
  readonly producto = input('');

  protected readonly servicio = inject(PresentacionFotoService);
  private readonly dialogo = inject(DialogoService);
  private readonly dialog = inject(MatDialog);
  private readonly notificacion = inject(NotificacionService);

  readonly procesando = signal(false);
  readonly foto = computed(() => this.servicio.fotos()?.get(this.presentacionId()) ?? null);
  readonly leyenda = computed(() => {
    if (this.servicio.error()) return 'No se pudo cargar la foto';
    return this.servicio.fotos() == null ? 'Cargando…' : 'Sin foto';
  });

  recargar(): void {
    this.servicio.cargar(this.productoId());
  }

  async elegir(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    // Se limpia siempre: sin esto, elegir la misma foto dos veces no dispara `change`.
    entrada.value = '';
    if (!archivo) return;

    const presentacionId = this.presentacionId();
    this.procesando.set(true);
    try {
      const imagen = await fotoADataUri(archivo, { ladoMaximo: LADO_ORIGINAL, calidad: 0.92 });
      void this.dialogo.abrir<EncuadrarFotoDialogComponent, EncuadrarFotoData, boolean>(
        EncuadrarFotoDialogComponent,
        { presentacionId, imagen },
      );
    } catch {
      this.notificacion.danger('No se pudo procesar la foto. Probá con otra.');
    } finally {
      this.procesando.set(false);
    }
  }

  buscar(): void {
    this.dialog.open<BuscarImagenDialogComponent, BuscarImagenData, boolean>(
      BuscarImagenDialogComponent,
      {
        data: { presentacionId: this.presentacionId(), producto: this.producto() },
        width: '720px',
        maxWidth: '100vw',
        height: '100dvh',
        maxHeight: '100dvh',
        // No al campo: en el teléfono subiría el teclado y taparía los resultados.
        autoFocus: 'dialog',
        restoreFocus: true,
      },
    );
  }
}
