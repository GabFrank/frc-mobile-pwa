import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';

import { AuthService } from 'src/app/core/auth/auth.service';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import type {
  CompraPedido,
  FacturaPendiente,
  RenglonPendiente,
  SugerenciaProducto,
} from 'src/app/domains/compras/compras.model';
import { PERMISOS } from 'src/app/domains/personas/roles/permisos';
import { RoleService } from 'src/app/domains/personas/roles/role.service';
import { EstadoErrorComponent } from 'src/app/shared/estados-ui/estado-error.component';
import { SkeletonComponent } from 'src/app/shared/estados-ui/skeleton.component';
import { ImporteComponent } from 'src/app/shared/importe/importe.component';
import { SeccionComponent } from 'src/app/shared/layout/seccion.component';
import { cantidadPorPrecio, cuantosRenglones } from './compras-reglas';
import { ComprasService } from './compras.service';
import {
  RepartirRenglonData,
  RepartirRenglonDialogComponent,
  RepartirRenglonResultado,
} from './repartir-renglon-dialog.component';
import { SugerenciasRenglonComponent } from './sugerencias-renglon.component';
import {
  VincularRenglonData,
  VincularRenglonDialogComponent,
  VincularRenglonResultado,
} from './vincular-renglon-dialog.component';

/**
 * Los renglones de la factura que quedaron afuera al crear la compra con solo
 * los productos reconocidos (#124). Cada uno se carga —el central crea su ítem
 * en el pedido— o se marca «No cargar» con el motivo; mientras quede alguno
 * pendiente, el central no deja finalizar la planificación.
 *
 * Solo se muestra con el pedido en planificación. Si no hay ninguno, no ocupa
 * lugar: es lo normal en casi todos los pedidos.
 */
@Component({
  selector: 'frc-renglones-pendientes',
  standalone: true,
  imports: [
    SeccionComponent,
    SkeletonComponent,
    EstadoErrorComponent,
    ImporteComponent,
    MatButtonModule,
    SugerenciasRenglonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (cargando() && facturas().length === 0) {
      <frc-skeleton [cantidad]="1" />
    } @else if (error()) {
      <frc-estado-error [detalle]="error()!" (reintentar)="cargar()" />
    } @else {
      @for (f of facturas(); track f.documentoId) {
        <frc-seccion [titulo]="titulo(f)">
          @if (pendientes(f).length > 0) {
            <p class="aviso">
              Falta cargar {{ cuantosRenglones(pendientes(f).length) }} por
              <frc-importe [valor]="f.montoPendiente" [simbolo]="f.monedaSimbolo ?? null" />.
              {{ pendientes(f).length === 1 ? 'Cargalo' : 'Cargalos' }} o marcá «No cargar»: hasta entonces no se puede finalizar la planificación.
            </p>
          }
          @for (r of f.renglones; track r.id) {
            <article class="renglon" [class.descartado]="r.descartado">
              <strong>{{ r.descripcion }}</strong>
              @if (codigos(r); as c) {
                <span class="codigos">{{ c }}</span>
              }
              <span class="linea">
                {{ cantidadPorPrecio(r) }} ·
                <frc-importe [valor]="r.total ?? null" [simbolo]="f.monedaSimbolo ?? null" />
              </span>
              @if (r.descartado) {
                <span class="motivo">
                  No se carga: {{ r.motivoDescarte }}{{ r.descartadoPor ? ' · ' + r.descartadoPor : '' }}
                </span>
              } @else {
                <frc-sugerencias-renglon
                  [sugerencias]="r.sugerencias ?? []"
                  [trabajando]="trabajando()"
                  (usar)="cargarRenglon(f, r, $event)"
                />
              }
              <div class="acciones">
                @if (r.descartado) {
                  <button matButton [disabled]="trabajando()" (click)="restaurar(r)">Restaurar</button>
                } @else {
                  <button matButton [disabled]="trabajando()" (click)="descartar(r)">No cargar</button>
                  @if (puedeCrearProducto()) {
                    <button matButton [disabled]="trabajando()" (click)="darDeAlta(r)">Dar de alta</button>
                  }
                  <button matButton="filled" [disabled]="trabajando()" (click)="cargarRenglon(f, r)">Cargar</button>
                }
              </div>
            </article>
          }
        </frc-seccion>
      }
    }
  `,
  styles: `
    .aviso { margin: 0 0 var(--sp-2); font-size: var(--fs-label); color: var(--warn); }
    .renglon {
      display: flex;
      flex-direction: column;
      gap: var(--sp-1);
      padding: var(--sp-3);
      margin-bottom: var(--sp-3);
      border: 1px solid var(--border);
      border-left: var(--sp-1) solid var(--danger);
      border-radius: var(--radius-md);
      background: var(--surface);
    }
    .renglon.descartado { border-left-color: var(--border); }
    .codigos, .motivo { color: var(--text-soft); font-size: var(--fs-caption); }
    .linea { font-family: var(--font-num); font-size: var(--fs-label); }
    .acciones { display: flex; flex-wrap: wrap; gap: var(--sp-1); justify-content: flex-end; }
  `,
})
export class RenglonesPendientesComponent {
  private readonly servicio = inject(ComprasService);
  private readonly dialogo = inject(DialogoService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly roles = inject(RoleService);

  readonly pedidoId = input.required<number>();
  /** El pedido recalculado después de cargar un renglón. */
  readonly pedidoCambio = output<CompraPedido>();

  readonly facturas = signal<FacturaPendiente[]>([]);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);
  readonly trabajando = signal(false);
  readonly puedeCrearProducto = computed(() =>
    this.roles.tieneAlgunRol(this.auth.roles(), PERMISOS.productoEdicion),
  );

  readonly cuantosRenglones = cuantosRenglones;
  readonly cantidadPorPrecio = cantidadPorPrecio;

  constructor() {
    effect(() => {
      this.pedidoId();
      this.cargar();
    });
  }

  cargar(): void {
    const pedidoId = this.pedidoId();
    this.cargando.set(true);
    this.error.set(null);
    this.servicio.renglonesPendientes(pedidoId).subscribe({
      next: (f) => {
        if (pedidoId !== this.pedidoId()) return;
        this.facturas.set(f ?? []);
        this.cargando.set(false);
        this.trabajando.set(false);
      },
      error: (err: Error) => {
        if (pedidoId !== this.pedidoId()) return;
        this.error.set(err.message);
        this.cargando.set(false);
        this.trabajando.set(false);
      },
    });
  }

  /** Con una sugerencia, el diálogo arranca en ese producto; sin ella, en el buscador. */
  async cargarRenglon(f: FacturaPendiente, r: RenglonPendiente, sugerencia?: SugerenciaProducto): Promise<void> {
    const producto = await this.dialogo.abrir<
      VincularRenglonDialogComponent,
      VincularRenglonData,
      VincularRenglonResultado
    >(VincularRenglonDialogComponent, { renglon: r, sugerencia }, '460px');
    if (!producto) return;
    let partes: RepartirRenglonResultado = [];
    if (f.sucursales.length > 1) {
      const elegidas = await this.dialogo.abrir<
        RepartirRenglonDialogComponent,
        RepartirRenglonData,
        RepartirRenglonResultado
      >(RepartirRenglonDialogComponent, { renglon: r, sucursales: f.sucursales });
      if (!elegidas) return;
      partes = elegidas;
    }
    this.trabajando.set(true);
    this.servicio
      .cargarRenglon({
        renglonId: Number(r.id),
        presentacionId: producto.presentacionId,
        factor: producto.factor,
        recordar: producto.recordar,
        repartos: partes.map((cantidad, i) => ({
          renglonId: Number(r.id),
          sucursalId: Number(f.sucursales[i].id),
          cantidad,
        })),
      })
      .subscribe({
        next: (p) => {
          this.pedidoCambio.emit(p);
          this.cargar();
        },
        error: () => this.trabajando.set(false),
      });
  }

  async descartar(r: RenglonPendiente): Promise<void> {
    const motivo = await this.dialogo.pedirTexto({
      titulo: 'No cargar este renglón',
      etiqueta: 'Por qué no se carga',
      ayuda: r.descripcion ?? '',
      confirmar: 'No cargar',
    });
    if (!motivo) return;
    this.trabajando.set(true);
    this.servicio.descartarRenglon(Number(r.id), motivo).subscribe({
      next: () => this.cargar(),
      error: () => this.trabajando.set(false),
    });
  }

  restaurar(r: RenglonPendiente): void {
    this.trabajando.set(true);
    this.servicio.restaurarRenglon(Number(r.id)).subscribe({
      next: () => this.cargar(),
      error: () => this.trabajando.set(false),
    });
  }

  darDeAlta(r: RenglonPendiente): void {
    void this.router.navigate(['/producto/nuevo'], {
      queryParams: { descripcion: (r.descripcion ?? '').toUpperCase() },
    });
  }

  pendientes(f: FacturaPendiente): RenglonPendiente[] {
    return f.renglones.filter((r) => !r.descartado);
  }

  titulo(f: FacturaPendiente): string {
    const faltan = this.pendientes(f).length;
    const estado = faltan > 0 ? ': sin cargar (' + faltan + ')' : ': no se cargan (' + f.renglones.length + ')';
    return 'Factura ' + (f.numeroCompleto ?? '') + estado;
  }

  codigos(r: RenglonPendiente): string {
    return [r.codigoProveedor ? 'Cód. ' + r.codigoProveedor : null, r.gtin ? 'Barras ' + r.gtin : null]
      .filter(Boolean)
      .join(' · ');
  }
}
