import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { fechaLegible } from 'src/app/generic/utils/dateUtils';
import { ConvenioRedCompra } from 'src/app/graphql/financiero/venta-credito/convenio-otra-empresa';
import { CardComponent } from 'src/app/shared/card/card.component';
import { EstadoVacioComponent } from 'src/app/shared/estados-ui/estado-vacio.component';
import { SkeletonComponent } from 'src/app/shared/estados-ui/skeleton.component';
import { ImporteComponent } from 'src/app/shared/importe/importe.component';
import { DatoComponent } from 'src/app/shared/layout/dato.component';
import { PaginaComponent } from 'src/app/shared/layout/pagina.component';
import { SeccionComponent } from 'src/app/shared/layout/seccion.component';
import { ComprasRed, CreditoOtraEmpresa, MisFinanzasService } from './mis-finanzas.service';

/** Detalle del crédito en una empresa de la red de convenios (pwa #202): encabezado y compras abiertas allá. */
@Component({
  selector: 'frc-mis-finanzas-red',
  standalone: true,
  imports: [
    PaginaComponent,
    SeccionComponent,
    DatoComponent,
    CardComponent,
    ImporteComponent,
    SkeletonComponent,
    EstadoVacioComponent,
    MatButtonModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <frc-pagina [titulo]="empresa()" [conVolver]="true" [conEscaner]="false">
      @if (cargando()) {
        <frc-skeleton [cantidad]="3" [conMiniatura]="true" />
      } @else if (credito(); as o) {
        <frc-seccion [titulo]="'Crédito en ' + o.empresa" [panel]="true">
          <frc-dato etiqueta="Límite">
            @if (o.resumen.limite !== null) {
              <frc-importe [valor]="o.resumen.limite" moneda="Guaraní" simbolo="₲" />
            } @else {
              Sin límite informado
            }
          </frc-dato>
          <frc-dato etiqueta="Utilizado">
            <frc-importe [valor]="o.resumen.utilizado" moneda="Guaraní" simbolo="₲" />
          </frc-dato>
          @if (o.resumen.disponible !== null) {
            <frc-dato etiqueta="Disponible">
              <frc-importe [valor]="o.resumen.disponible" moneda="Guaraní" simbolo="₲" />
            </frc-dato>
          }
        </frc-seccion>

        @if (compras(); as cr) {
          @if (cr.compras.length === 0) {
            <p class="red-nota">Sin compras abiertas en {{ o.empresa }}.</p>
          } @else {
            @for (c of cr.compras; track c.id) {
              <frc-card
                [titulo]="'Comprobante ' + (c.numeroComprobante || c.id)"
                [subtitulo]="subtituloRed(c)"
                icono="dinero"
              >
                <frc-importe aparte [valor]="c.monto ?? 0" moneda="Guaraní" simbolo="₲" />
                @if (c.detalle) {
                  <button pie matButton (click)="verDetalleRed(c)">Ver detalle</button>
                }
              </frc-card>
            }
            @if (cr.total > cr.compras.length) {
              <p class="red-nota">Se muestran las {{ cr.compras.length }} más recientes de {{ cr.total }}.</p>
            }
          }
        }
      } @else {
        <frc-estado-vacio
          titulo="Sin crédito en esta empresa"
          [detalle]="'No figura crédito tuyo en ' + empresa() + ' dentro de la red de convenios.'"
          icono="dinero"
        />
      }
    </frc-pagina>
  `,
  styles: `
    .red-nota {
      margin: 4px 16px 12px;
      font-size: 0.85rem;
      opacity: 0.75;
    }
  `,
})
export class MisFinanzasRedPage {
  private readonly finanzas = inject(MisFinanzasService);
  private readonly dialogo = inject(DialogoService);

  /** Nombre de la empresa, de la ruta `red/:empresa` (el router ya lo decodifica). */
  readonly empresa = input.required<string>();

  readonly creditos = signal<CreditoOtraEmpresa[]>([]);
  readonly comprasPorEmpresa = signal<Record<string, ComprasRed>>({});
  readonly cargando = signal(true);

  readonly credito = computed(() => this.creditos().find((c) => c.empresa === this.empresa()) ?? null);
  readonly compras = computed(() => this.comprasPorEmpresa()[this.empresa()] ?? null);

  constructor() {
    this.finanzas.creditosRed().subscribe((lista) => {
      this.creditos.set(lista);
      this.cargando.set(false);
    });
    this.finanzas.comprasRed().subscribe((r) => this.comprasPorEmpresa.set(r));
  }

  subtituloRed(c: ConvenioRedCompra): string {
    const partes = [
      fechaLegible(c.fecha, { conHora: false }),
      c.estado === 'EN_RECLAMO' ? 'En reclamo' : null,
      c.fueraTermino ? 'Fuera de término (' + c.periodo + ')' : null,
      c.montoOriginal != null && c.monto != null && c.montoOriginal !== c.monto
        ? 'Original ₲ ' + c.montoOriginal.toLocaleString('es-PY')
        : null,
    ].filter(Boolean);
    return partes.join(' · ');
  }

  /** El detalle llega como lo mandó la otra empresa: JSON con formato si se puede, si no el texto tal cual. */
  async verDetalleRed(c: ConvenioRedCompra): Promise<void> {
    let texto = c.detalle ?? '';
    try {
      texto = JSON.stringify(JSON.parse(texto), null, 2);
    } catch {
      // texto plano
    }
    await this.dialogo.confirmar({
      titulo: 'Comprobante ' + (c.numeroComprobante || c.id),
      mensaje: texto,
      confirmar: 'Cerrar',
    });
  }
}
