import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

import {
  acotarEncuadre,
  dibujarEncuadre,
  ENCUADRE_INICIAL,
  type Encuadre,
  exportarEncuadre,
  ZOOM_MAXIMO,
} from 'src/app/core/dispositivo/encuadre';
import { PresentacionFotoService } from './presentacion-foto.service';

export interface EncuadrarFotoData {
  presentacionId: number;
  /** Data URI. */
  imagen: string;
}

/**
 * Encuadra la foto en un cuadrado y la guarda. Cierra con `true` si se guardó.
 *
 * Arranca con la foto entera, como el recorte del escritorio: un recorte
 * inicial cortaría arriba y abajo de una botella. Acercar y arrastrar sirve
 * para sacar lo que sobra alrededor de una foto de góndola.
 *
 * El guardado se hace acá y no al cerrar: si falla, la foto sigue en pantalla.
 */
@Component({
  selector: 'frc-encuadrar-foto-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Acomodar la foto</h2>
    <mat-dialog-content>
      @if (errorFoto()) {
        <p class="error" role="alert">No se pudo abrir la foto. Probá con otra.</p>
      } @else {
        <canvas
          #lienzo
          class="lienzo"
          width="640"
          height="640"
          role="img"
          aria-label="Vista previa de la foto"
          (pointerdown)="empezar($event)"
          (pointermove)="mover($event)"
          (pointerup)="soltar()"
          (pointercancel)="soltar()"
        ></canvas>
        <label class="zoom">
          <span>Acercar</span>
          <input
            type="range"
            min="1"
            [max]="zoomMaximo"
            step="0.05"
            [value]="encuadre().zoom"
            [disabled]="guardando()"
            (input)="acercar($event)"
          />
        </label>
        <p class="ayuda">Acercá y arrastrá la foto para centrar el producto.</p>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" [disabled]="guardando()" (click)="cerrar()">Cancelar</button>
      <button
        matButton="filled"
        type="button"
        cdkFocusInitial
        [disabled]="guardando() || !foto()"
        (click)="guardar()"
      >
        {{ guardando() ? 'Guardando…' : 'Guardar foto' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .lienzo {
      display: block;
      width: 100%;
      max-width: 50dvh;
      margin: 0 auto;
      aspect-ratio: 1;
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      cursor: move;
      /* Sin esto, arrastrar la foto hace scroll del diálogo. */
      touch-action: none;
    }
    .zoom {
      display: flex;
      align-items: center;
      gap: var(--sp-3);
      margin-top: var(--sp-3);
      font-size: var(--fs-label);
      color: var(--text);
    }
    .zoom input { flex: 1; min-width: 0; accent-color: var(--brand-fill); }
    .ayuda { margin: var(--sp-2) 0 0; font-size: var(--fs-caption); color: var(--text-soft); }
    .error { margin: var(--sp-2) 0 0; font-size: var(--fs-label); color: var(--danger); }
  `,
})
export class EncuadrarFotoDialogComponent {
  private readonly data = inject<EncuadrarFotoData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<EncuadrarFotoDialogComponent, boolean>>(MatDialogRef);
  private readonly servicio = inject(PresentacionFotoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly lienzo = viewChild<ElementRef<HTMLCanvasElement>>('lienzo');

  readonly zoomMaximo = ZOOM_MAXIMO;
  readonly foto = signal<HTMLImageElement | null>(null);
  readonly errorFoto = signal(false);
  readonly encuadre = signal<Encuadre>(ENCUADRE_INICIAL);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);

  private arrastre: { x: number; y: number; desde: Encuadre } | null = null;

  constructor() {
    const img = new Image();
    img.onload = () => this.foto.set(img);
    img.onerror = () => this.errorFoto.set(true);
    img.src = this.data.imagen;

    effect(() => {
      const foto = this.foto();
      const lienzo = this.lienzo()?.nativeElement;
      const encuadre = this.encuadre();
      if (foto && lienzo) dibujarEncuadre(lienzo, foto, encuadre);
    });
  }

  acercar(evento: Event): void {
    this.aplicar({ ...this.encuadre(), zoom: Number((evento.target as HTMLInputElement).value) });
  }

  empezar(evento: PointerEvent): void {
    if (this.guardando()) return;
    (evento.target as HTMLElement).setPointerCapture(evento.pointerId);
    this.arrastre = { x: evento.clientX, y: evento.clientY, desde: this.encuadre() };
  }

  mover(evento: PointerEvent): void {
    const a = this.arrastre;
    const lado = this.lienzo()?.nativeElement.clientWidth;
    if (a == null || !lado) return;
    this.aplicar({
      zoom: a.desde.zoom,
      dx: a.desde.dx + (evento.clientX - a.x) / lado,
      dy: a.desde.dy + (evento.clientY - a.y) / lado,
    });
  }

  soltar(): void {
    this.arrastre = null;
  }

  cerrar(): void {
    this.ref.close(false);
  }

  guardar(): void {
    const foto = this.foto();
    if (foto == null || this.guardando()) return;
    this.soltar();
    this.error.set(null);

    let imagen: string;
    try {
      imagen = exportarEncuadre(foto, this.encuadre());
    } catch {
      this.error.set('No se pudo procesar la foto. Probá con otra.');
      return;
    }

    this.guardando.set(true);
    this.ref.disableClose = true;
    this.servicio
      .guardar(this.data.presentacionId, imagen)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.ref.close(true),
        error: (e: Error) => {
          this.error.set(`No se guardó la foto: ${e.message}`);
          this.guardando.set(false);
          this.ref.disableClose = false;
        },
      });
  }

  private aplicar(e: Encuadre): void {
    const foto = this.foto();
    if (foto == null) return;
    this.encuadre.set(acotarEncuadre(foto.naturalWidth, foto.naturalHeight, e));
  }
}
