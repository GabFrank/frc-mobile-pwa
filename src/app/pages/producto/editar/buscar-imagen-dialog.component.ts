import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import type { Subscription } from 'rxjs';

import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';
import { type ImagenSugerida, textoDeTitulo } from 'src/app/domains/productos/imagen-sugerida.model';
import { EstadoErrorComponent } from 'src/app/shared/estados-ui/estado-error.component';
import { EstadoVacioComponent } from 'src/app/shared/estados-ui/estado-vacio.component';
import { SkeletonComponent } from 'src/app/shared/estados-ui/skeleton.component';
import { EncuadrarFotoDialogComponent, type EncuadrarFotoData } from './encuadrar-foto-dialog.component';
import { PresentacionFotoService } from './presentacion-foto.service';

export interface BuscarImagenData {
  presentacionId: number;
  producto: string;
}

interface Grupo {
  titulo: string;
  imagenes: ImagenSugerida[];
}

function enMayuscula(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Lo que había en pantalla, para volver de «Parecidas» sin buscar de nuevo. */
interface Resultado {
  grupos: Grupo[];
  avisos: string[];
}

/**
 * Fotos de internet para una presentación, como el panel del escritorio: por
 * código de barras, por pack y por descripción, con «Parecidas».
 *
 * La foto elegida se encuadra encima de este diálogo: si se cancela, los
 * resultados siguen acá. Cierra con `true` si se guardó una.
 */
@Component({
  selector: 'frc-buscar-imagen-dialog',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    SkeletonComponent,
    EstadoErrorComponent,
    EstadoVacioComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Buscar foto en internet</h2>
    <mat-dialog-content>
      <p class="producto">{{ data.producto }}</p>
      <form class="busqueda" (submit)="$event.preventDefault(); buscar()">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Descripción</mat-label>
          <input matInput autocomplete="off" [value]="texto()" (input)="texto.set(valor($event))" />
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Código de barras</mat-label>
          <input
            matInput
            autocomplete="off"
            inputmode="numeric"
            [value]="codigo()"
            (input)="codigo.set(valor($event))"
          />
        </mat-form-field>
        <button matButton="tonal" type="submit" [disabled]="buscando()">
          {{ buscando() ? 'Buscando…' : 'Buscar' }}
        </button>
      </form>

      @if (buscando()) {
        <frc-skeleton [cantidad]="4" />
      } @else if (error()) {
        <frc-estado-error [detalle]="error()!" (reintentar)="reintentar()" />
      } @else if (resultado(); as r) {
        @if (anterior()) {
          <button matButton type="button" (click)="volver()">Volver a los resultados anteriores</button>
        }
        @for (aviso of r.avisos; track aviso) {
          <p class="aviso">{{ aviso }}</p>
        }
        @for (g of grupos(); track g.titulo) {
          <h3>{{ g.titulo }}</h3>
          <div class="grilla">
            @for (img of g.imagenes; track img.url) {
              <ng-container [ngTemplateOutlet]="celda" [ngTemplateOutletContext]="{ $implicit: img }" />
            }
          </div>
        } @empty {
          <frc-estado-vacio
            titulo="No se encontraron fotos"
            detalle="Probá cambiando la descripción, o sacale una foto al producto."
          />
        }
      }
    </mat-dialog-content>

    @if (elegida(); as img) {
      <div class="elegida">
        <img [src]="img.miniatura" referrerpolicy="no-referrer" alt="Foto elegida" />
        <div class="datos">
          <span class="titulo">{{ img.titulo || img.sitio }}</span>
          <span class="sitio">{{ img.sitio }}</span>
          @if (errorDescarga()) {
            <span class="error" role="alert">{{ errorDescarga() }}</span>
          }
        </div>
      </div>
    }
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="cerrar()">Cerrar</button>
      @if (elegida()) {
        <button matButton type="button" [disabled]="bajando()" (click)="buscarParecidas()">
          Parecidas
        </button>
        <button matButton="filled" type="button" [disabled]="bajando()" (click)="usar()">
          {{ bajando() ? 'Bajando…' : 'Usar esta' }}
        </button>
      }
    </mat-dialog-actions>

    <ng-template #celda let-img>
      <button
        type="button"
        class="celda"
        [class.activa]="elegida() === img"
        [attr.aria-pressed]="elegida() === img"
        [attr.aria-label]="img.titulo || img.sitio || 'Foto'"
        [disabled]="bajando()"
        (click)="elegir(img)"
      >
        <img
          [src]="img.miniatura"
          loading="lazy"
          referrerpolicy="no-referrer"
          alt=""
          (error)="descartar(img)"
        />
        @if (img.exacta) {
          <span class="exacta">Exacta</span>
        }
      </button>
    </ng-template>
  `,
  styles: `
    :host { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    mat-dialog-content { flex: 1; min-height: 0; max-height: none; }
    .producto { margin: 0 0 var(--sp-3); font-weight: var(--fw-medium); color: var(--text); }
    .busqueda { display: flex; flex-direction: column; gap: var(--sp-2); margin-bottom: var(--sp-3); }
    h3 { margin: var(--sp-4) 0 var(--sp-2); font-size: var(--fs-label); font-weight: var(--fw-medium); color: var(--text); }
    .aviso { margin: var(--sp-1) 0; font-size: var(--fs-caption); color: var(--text-soft); }
    .grilla {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
      gap: var(--sp-2);
    }
    .celda {
      position: relative;
      aspect-ratio: 1;
      padding: 0;
      overflow: hidden;
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--vitrina-fondo);
      cursor: pointer;
    }
    .celda.activa { outline: 3px solid var(--brand-fill); }
    .celda img { display: block; width: 100%; height: 100%; object-fit: contain; }
    .exacta {
      position: absolute;
      left: var(--sp-1);
      bottom: var(--sp-1);
      padding: 0 var(--sp-1);
      border-radius: var(--radius-sm);
      background: var(--ok-fill);
      color: var(--on-tono);
      font-size: var(--fs-caption);
    }
    .elegida {
      display: flex;
      gap: var(--sp-3);
      padding: var(--sp-3) var(--sp-4) 0;
      border-top: 1px solid var(--border);
    }
    .elegida img {
      width: 96px;
      height: 96px;
      flex-shrink: 0;
      object-fit: contain;
      border-radius: var(--radius-sm);
      background: var(--vitrina-fondo);
    }
    .datos { display: flex; flex-direction: column; gap: var(--sp-1); min-width: 0; font-size: var(--fs-label); }
    .titulo {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
      color: var(--text);
    }
    .sitio { color: var(--text-soft); font-size: var(--fs-caption); }
    .error { color: var(--danger); }
  `,
})
export class BuscarImagenDialogComponent {
  readonly data = inject<BuscarImagenData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<BuscarImagenDialogComponent, boolean>>(MatDialogRef);
  private readonly servicio = inject(PresentacionFotoService);
  private readonly dialogo = inject(DialogoService);
  private readonly notificacion = inject(NotificacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly codigo = signal('');
  readonly texto = signal('');
  readonly buscando = signal(false);
  readonly error = signal<string | null>(null);
  readonly resultado = signal<Resultado | null>(null);
  readonly anterior = signal<Resultado | null>(null);
  readonly elegida = signal<ImagenSugerida | null>(null);
  readonly bajando = signal(false);
  readonly errorDescarga = signal<string | null>(null);

  /** Las que no cargan: el sitio bloquea el enlace o borró la foto. */
  private readonly rotas = signal<ReadonlySet<string>>(new Set());

  readonly grupos = computed<Grupo[]>(() =>
    (this.resultado()?.grupos ?? [])
      .map((g) => ({ ...g, imagenes: g.imagenes.filter((i) => !this.rotas().has(i.url)) }))
      .filter((g) => g.imagenes.length > 0),
  );

  private busqueda?: Subscription;
  /** Lo último que se pidió, para «Reintentar». */
  private ultima: () => void = () => this.buscar(true);

  constructor() {
    // La primera vez el código y el texto los elige el central.
    this.buscar(true);
  }

  buscar(inicial = false): void {
    this.ultima = () => this.buscar(inicial);
    const codigo = inicial ? undefined : this.codigo().trim();
    const texto = inicial ? undefined : this.texto().trim() || undefined;
    this.empezar();
    this.busqueda = this.servicio
      .buscar(this.data.presentacionId, codigo, texto)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          this.codigo.set(r.codigo ?? r.codigoDescartado ?? '');
          this.texto.set(r.texto);
          const avisos = [...(r.avisos ?? [])];
          if (r.codigoDescartado) {
            avisos.unshift(`El código ${r.codigoDescartado} es interno: se busca solo por descripción.`);
          }
          this.anterior.set(null);
          this.resultado.set({
            avisos,
            grupos: [
              { titulo: `Por código de barras ${r.codigo ?? ''}`.trim(), imagenes: r.porCodigo ?? [] },
              // «pack x 4» o «caja x 6»: la palabra ya viene del central.
              { titulo: enMayuscula(r.pack ?? 'pack'), imagenes: r.porPack ?? [] },
              { titulo: 'Por descripción', imagenes: r.porDescripcion ?? [] },
            ],
          });
          this.buscando.set(false);
        },
        error: (e: Error) => this.fallar(e),
      });
  }

  buscarParecidas(): void {
    const img = this.elegida();
    if (img == null || this.buscando()) return;
    this.pedirParecidas(img);
  }

  private pedirParecidas(img: ImagenSugerida): void {
    this.ultima = () => this.pedirParecidas(img);
    const previo = this.resultado();
    const vistas = new Set(previo?.grupos.flatMap((g) => g.imagenes.map((i) => i.url)) ?? []);
    this.empezar();
    this.busqueda = this.servicio
      // Sin título útil, lo que se buscó: el respaldo del central necesita un texto.
      .parecidas(img.url, textoDeTitulo(img.titulo) || this.texto().trim(), img.similares)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (r) => {
          const nuevas = r.imagenes.filter((i) => !vistas.has(i.url));
          const titulo = r.porTexto
            ? 'Relacionadas con la elegida'
            : r.aproximada
              ? 'Parecidas a una foto similar'
              : 'Parecidas a la elegida';
          this.anterior.set(previo);
          this.resultado.set({
            avisos: [],
            grupos: [{ titulo, imagenes: nuevas.length > 0 ? nuevas : r.imagenes }],
          });
          this.buscando.set(false);
        },
        error: (e: Error) => this.fallar(e),
      });
  }

  volver(): void {
    this.resultado.set(this.anterior());
    this.anterior.set(null);
    this.elegir(null);
  }

  reintentar(): void {
    this.ultima();
  }

  elegir(img: ImagenSugerida | null): void {
    this.elegida.set(img);
    this.errorDescarga.set(null);
  }

  descartar(img: ImagenSugerida): void {
    this.rotas.update((r) => new Set(r).add(img.url));
    if (this.elegida() === img) this.elegir(null);
  }

  usar(): void {
    const img = this.elegida();
    if (img == null || this.bajando()) return;
    this.bajando.set(true);
    this.errorDescarga.set(null);
    this.servicio
      .descargar(img.url, img.miniatura)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ imagen, reducida }) => {
          this.bajando.set(false);
          if (reducida) {
            this.notificacion.warn('El sitio no entregó la foto original: se usa una más chica.');
          }
          void this.encuadrar(imagen);
        },
        error: (e: Error) => {
          this.bajando.set(false);
          this.errorDescarga.set(e.message);
        },
      });
  }

  cerrar(): void {
    this.ref.close(false);
  }

  valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  private async encuadrar(imagen: string): Promise<void> {
    const guardada = await this.dialogo.abrir<
      EncuadrarFotoDialogComponent,
      EncuadrarFotoData,
      boolean
    >(EncuadrarFotoDialogComponent, { presentacionId: this.data.presentacionId, imagen });
    if (guardada) this.ref.close(true);
  }

  private empezar(): void {
    this.busqueda?.unsubscribe();
    this.elegir(null);
    this.error.set(null);
    this.buscando.set(true);
  }

  private fallar(e: Error): void {
    this.buscando.set(false);
    this.error.set(e.message);
  }
}
