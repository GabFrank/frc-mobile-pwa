import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router } from '@angular/router';

import { AuthService } from 'src/app/core/auth/auth.service';
import { marcaInicial } from 'src/app/core/marca/marca-empresa';
import { CardComponent } from 'src/app/shared/card/card.component';
import { EstadoErrorComponent } from 'src/app/shared/estados-ui/estado-error.component';
import { SkeletonComponent } from 'src/app/shared/estados-ui/skeleton.component';
import { ImporteComponent } from 'src/app/shared/importe/importe.component';
import { PaginaComponent } from 'src/app/shared/layout/pagina.component';
import { CreditoOtraEmpresa, MisFinanzasService, ResumenCredito } from './mis-finanzas.service';

/** Nombre de la empresa propia según la marca de la app (el central no lo manda en estas consultas). */
export function nombreEmpresaPropia(): string {
  return marcaInicial() === 'farmacia' ? 'Farmacia Franco' : 'Bodega Franco';
}

/**
 * Índice de Mis finanzas (pwa #202): una tarjeta por convenio, la empresa propia y cada empresa de la red, con
 * «Ver detalles». Si no hay otra empresa, va directo al detalle propio.
 *
 * Dos cuidados que pidió la auditoría del plan:
 * - El QR que trae el escáner universal (`?qr=`) se reenvía al detalle propio **de inmediato**, sin esperar la
 *   consulta de la red: una red lenta no puede demorar la confirmación de una compra.
 * - Si la consulta de la red falla, no se salta callado al detalle propio (parecería que no hay crédito en otra
 *   empresa): se muestra la tarjeta propia y un aviso con «Reintentar».
 */
@Component({
  selector: 'frc-mis-finanzas-indice',
  standalone: true,
  imports: [
    PaginaComponent,
    CardComponent,
    ImporteComponent,
    SkeletonComponent,
    EstadoErrorComponent,
    MatButtonModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <frc-pagina titulo="Mis finanzas" [conVolver]="true" [conEscaner]="false">
      @if (cargandoRed()) {
        <frc-skeleton [cantidad]="2" [conMiniatura]="true" />
      } @else {
        <frc-card [titulo]="empresaPropia" [subtitulo]="detalleMontos('Mi empresa', resumenPropio())" icono="dinero">
          @if (resumenPropio(); as r) {
            <frc-importe aparte [valor]="r.disponible" moneda="Guaraní" simbolo="₲" />
          }
          <button pie matButton (click)="verPropia()">Ver detalles</button>
        </frc-card>

        @for (o of creditosRed(); track o.empresa) {
          <frc-card [titulo]="o.empresa" [subtitulo]="detalleMontos('Red de convenios', o.resumen)" icono="dinero">
            @if (o.resumen.disponible !== null) {
              <frc-importe aparte [valor]="o.resumen.disponible" moneda="Guaraní" simbolo="₲" />
            }
            <button pie matButton (click)="verRed(o.empresa)">Ver detalles</button>
          </frc-card>
        }

        @if (falloRed()) {
          <frc-estado-error
            detalle="No se pudo consultar el crédito en las otras empresas de la red."
            (reintentar)="cargarRed()"
          />
        }
      }
    </frc-pagina>
  `,
})
export class MisFinanzasIndicePage {
  private readonly finanzas = inject(MisFinanzasService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);

  /** QR leído por el escáner universal del FAB, si se llegó por ahí. */
  readonly qr = input<string>();

  readonly empresaPropia = nombreEmpresaPropia();
  readonly creditosRed = signal<CreditoOtraEmpresa[]>([]);
  readonly cargandoRed = signal(true);
  readonly falloRed = signal(false);
  readonly resumenPropio = signal<ResumenCredito | null>(null);

  ngOnInit(): void {
    // Antes que cualquier consulta: la confirmación por QR vive en el detalle propio.
    if (this.qr()) {
      this.irAPropia();
      return;
    }
    this.cargarRed();
    const personaId = this.auth.usuario()?.persona?.id;
    if (personaId != null) {
      this.finanzas
        .resumenCredito(personaId, { mostrarCarga: false, notificarError: false })
        .subscribe({ next: (r) => this.resumenPropio.set(r), error: () => this.resumenPropio.set(null) });
    }
  }

  cargarRed(): void {
    this.cargandoRed.set(true);
    this.falloRed.set(false);
    this.finanzas.creditosRedEstado().subscribe(({ lista, fallo }) => {
      this.creditosRed.set(lista);
      this.falloRed.set(fallo);
      this.cargandoRed.set(false);
      // Una sola empresa: directo a su detalle, reemplazando el índice para que «Volver» salga de Mis finanzas.
      if (!fallo && lista.length === 0) {
        this.irAPropia();
      }
    });
  }

  /** Utilizado y límite van en el subtítulo; el disponible, destacado a la derecha de la tarjeta. */
  detalleMontos(origen: string, r: CreditoOtraEmpresa['resumen'] | null): string {
    // Corto a propósito: la tarjeta corta el subtítulo en una línea.
    if (!r) return origen;
    const gs = (v: number) => v.toLocaleString('es-PY');
    if (r.limite === null) return 'Sin límite informado · Usado ' + gs(r.utilizado);
    return 'Usado ' + gs(r.utilizado) + ' de ' + gs(r.limite);
  }

  verPropia(): void {
    void this.router.navigate(['propia'], { relativeTo: this.ruta });
  }

  verRed(empresa: string): void {
    void this.router.navigate(['red', empresa], { relativeTo: this.ruta });
  }

  private irAPropia(): void {
    void this.router.navigate(['propia'], {
      relativeTo: this.ruta,
      replaceUrl: true,
      queryParamsHandling: 'preserve',
    });
  }
}
