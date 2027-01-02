import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, Subscription, tap, throwError, timeout } from 'rxjs';

import { DatosService, esFalloDeTransporte, type OpcionesOperacion } from 'src/app/core/graphql/datos.service';
import type { ParecidasImagen, SugerenciasImagen } from 'src/app/domains/productos/imagen-sugerida.model';
import { DescargarImagenSugeridaGQL } from 'src/app/graphql/productos/descargarImagenSugerida';
import { ImagenesParecidasDeGQL } from 'src/app/graphql/productos/imagenesParecidasDe';
import { PresentacionesMiniaturasGQL } from 'src/app/graphql/productos/presentacionesMiniaturas';
import { SaveImagenPresentacionGQL } from 'src/app/graphql/productos/saveImagenPresentacion';
import { SugerenciasImagenPresentacionGQL } from 'src/app/graphql/productos/sugerenciasImagenPresentacion';
import { imagenDePresentacion } from 'src/app/shared/producto/presentacion.util';

/** La pantalla que llama muestra su propia espera y su propio error. */
const EN_PANTALLA: OpcionesOperacion = { mostrarCarga: false, notificarError: false };
const ESPERA_BUSQUEDA_MS = 30_000;

/** Un corte de red llega con el texto crudo de Angular («Http failure response…»). */
function conAvisoDeRed<T>(origen: Observable<T>): Observable<T> {
  return origen.pipe(
    catchError((e: unknown) =>
      throwError(() =>
        esFalloDeTransporte(e)
          ? new Error('No se pudo conectar con el servidor. Revisá la conexión y probá de nuevo.')
          : e,
      ),
    ),
  );
}

/**
 * Las fotos de las presentaciones del producto que se está editando.
 *
 * Buscar en internet, bajar la foto y guardarla lo hace el central, con las
 * mismas operaciones que usa el escritorio.
 */
@Injectable({ providedIn: 'root' })
export class PresentacionFotoService {
  private readonly datos = inject(DatosService);
  private readonly miniaturasGQL = inject(PresentacionesMiniaturasGQL);
  private readonly saveGQL = inject(SaveImagenPresentacionGQL);
  private readonly sugerenciasGQL = inject(SugerenciasImagenPresentacionGQL);
  private readonly parecidasGQL = inject(ImagenesParecidasDeGQL);
  private readonly descargarGQL = inject(DescargarImagenSugeridaGQL);

  private readonly _fotos = signal<ReadonlyMap<number, string> | null>(null);
  private readonly _error = signal(false);
  private productoId: number | null = null;
  private carga?: Subscription;

  /** Foto por id de presentación. `null` mientras no se sabe; sin foto, no está. */
  readonly fotos = this._fotos.asReadonly();
  /** La consulta falló: no es lo mismo que «sin foto». */
  readonly error = this._error.asReadonly();

  cargar(productoId: number): void {
    if (!Number.isFinite(productoId) || productoId <= 0) return;
    if (productoId !== this.productoId) {
      this._fotos.set(null);
    }
    this.productoId = productoId;
    this._error.set(false);
    this.carga?.unsubscribe();
    this.carga = this.datos.consultar(this.miniaturasGQL, { id: productoId }, EN_PANTALLA).subscribe({
      next: (filas) => {
        const fotos = new Map<number, string>();
        for (const fila of filas ?? []) {
          const foto = imagenDePresentacion(fila.imagenPrincipal);
          // Number(): el id llega como string desde GraphQL.
          if (foto && fila.id != null) fotos.set(Number(fila.id), foto);
        }
        this._fotos.set(fotos);
      },
      error: () => this._error.set(true),
    });
  }

  /** Guarda la foto (JPEG en data URI) y reemplaza la que hubiera. */
  guardar(presentacionId: number, imagen: string): Observable<void> {
    return this.datos
      .mutar<boolean>(
        this.saveGQL,
        { image: imagen, filename: `${presentacionId}.jpg` },
        { mostrarCarga: false, notificarError: false, mensajeExito: 'Foto guardada' },
      )
      .pipe(
        map((ok) => {
          if (ok !== true) throw new Error('El servidor no pudo guardar la foto.');
        }),
        tap(() => {
          // Una consulta en vuelo traería la foto anterior y taparía la nueva.
          this.carga?.unsubscribe();
          // Sin la lista cargada no se inventa una de un solo elemento: se pide.
          const actuales = this._fotos();
          if (actuales == null) {
            if (this.productoId != null) this.cargar(this.productoId);
            return;
          }
          this._fotos.set(new Map(actuales).set(presentacionId, imagen));
        }),
        conAvisoDeRed,
      );
  }

  /** Sin `codigo` ni `texto`, los elige el central. */
  buscar(presentacionId: number, codigo?: string, texto?: string): Observable<SugerenciasImagen> {
    return this.conTope(
      this.datos.consultar(this.sugerenciasGQL, { presentacionId, codigo, texto }, EN_PANTALLA),
    );
  }

  parecidas(url: string, texto: string, similares?: string | null): Observable<ParecidasImagen> {
    return this.conTope(
      this.datos.consultar(this.parecidasGQL, { url, texto, similares }, EN_PANTALLA),
    );
  }

  /**
   * La foto elegida, como data URI. Si el sitio no entrega la original, la
   * miniatura: es mejor que nada.
   */
  descargar(url: string, miniatura: string): Observable<{ imagen: string; reducida: boolean }> {
    const original = this.bajar(url).pipe(map((imagen) => ({ imagen, reducida: false })));
    if (!miniatura || miniatura === url) return original;
    return original.pipe(
      catchError(() => this.bajar(miniatura).pipe(map((imagen) => ({ imagen, reducida: true })))),
    );
  }

  private bajar(url: string): Observable<string> {
    return this.conTope(this.datos.consultar(this.descargarGQL, { url }, EN_PANTALLA));
  }

  private conTope<T>(origen: Observable<T>): Observable<T> {
    return origen.pipe(
      conAvisoDeRed,
      timeout({
        each: ESPERA_BUSQUEDA_MS,
        with: () => throwError(() => new Error('El servidor tardó demasiado. Probá de nuevo.')),
      }),
      map((r) => {
        if (r == null) throw new Error('El servidor no devolvió nada. Probá de nuevo.');
        return r;
      }),
    );
  }
}
