import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthService } from 'src/app/core/auth/auth.service';
import { PERMISOS } from 'src/app/domains/personas/roles/permisos';
import { RoleService } from 'src/app/domains/personas/roles/role.service';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';
import { Transferencia, TransferenciaItem } from 'src/app/domains/transferencia/transferencia.model';
import { formatearCantidad } from 'src/app/generic/utils/moneda.util';
import { CardComponent } from 'src/app/shared/card/card.component';
import { EstadoErrorComponent } from 'src/app/shared/estados-ui/estado-error.component';
import { EstadoVacioComponent } from 'src/app/shared/estados-ui/estado-vacio.component';
import { SkeletonComponent } from 'src/app/shared/estados-ui/skeleton.component';
import { DatoComponent } from 'src/app/shared/layout/dato.component';
import { PaginaComponent } from 'src/app/shared/layout/pagina.component';
import { SeccionComponent } from 'src/app/shared/layout/seccion.component';
import { BuscadorProductoDialogComponent } from 'src/app/shared/producto/buscador-producto-dialog.component';
import { OpcionesBuscador, SeleccionProducto } from 'src/app/shared/producto/buscador.types';
import { etiquetaPresentacion } from 'src/app/shared/producto/presentacion.util';
import {
  esBorrador,
  itemDePreTransferencia,
  loteDePreTransferencia,
  puedeFinalizar,
  unidadesDelBorrador,
} from './transferencia-alta';
import {
  TransferenciaItemData,
  TransferenciaItemDialogComponent,
  TransferenciaItemDraft,
} from './transferencia-item-dialog.component';
import { decidirAvisoStock, formatearStockAviso, mensajeAvisoStock } from './aviso-stock';
import { TransferenciaService } from './transferencia.service';

/**
 * Los ítems se traen todos de una: son los que se van a mandar, y el botón de
 * finalizar necesita saber si hay alguno. Un borrador con más de 500 renglones
 * no es un caso que exista en el depósito.
 */
const TODOS = 500;

/**
 * Cargar los productos de una transferencia recién creada.
 *
 * Es el segundo paso del alta, y la única pantalla donde una transferencia se
 * edita: en cuanto se finaliza pasa a `PRE_TRANSFERENCIA_ORIGEN` y sigue por
 * el detalle, con las etapas y su verificación ítem por ítem.
 *
 * ⚠️ **Cada ítem se guarda al agregarlo.** No hay una lista en memoria que se
 * confirme al final: cargar cuarenta renglones escaneando y perderlos porque
 * el service worker se actualizó, o porque alguien tocó atrás, es lo que la
 * persistencia inmediata evita. El costo es que un borrador abandonado queda
 * en la lista como `ABIERTA`, que es lo mismo que hace `frc-mobile`.
 *
 * ⚠️ **Solo escribe el grupo `PreTransferencia`.** Las otras tres etapas son
 * la razón de ser del módulo; ver [`transferencia-alta.ts`](./transferencia-alta.ts).
 */
@Component({
  selector: 'frc-transferencia-borrador',
  standalone: true,
  imports: [
    PaginaComponent,
    SeccionComponent,
    DatoComponent,
    CardComponent,
    SkeletonComponent,
    EstadoVacioComponent,
    EstadoErrorComponent,
    MatButtonModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <frc-pagina titulo="Cargar transferencia" [conVolver]="true" [conEscaner]="false">
      <div acciones class="botonera">
        <button matButton [disabled]="guardando()" (click)="agregar()">Agregar producto</button>
        <button
          matButton="filled"
          [disabled]="!puedeFinalizar() || finalizando()"
          (click)="finalizar()"
        >
          {{ finalizando() ? 'Finalizando…' : 'Finalizar' }}
        </button>
      </div>

      @if (cargando()) {
        <frc-skeleton [cantidad]="3" />
      } @else if (error()) {
        <frc-estado-error [detalle]="error()!" (reintentar)="cargar()" />
      } @else if (transferencia(); as t) {
        <frc-seccion titulo="Transferencia" [panel]="true">
          <frc-dato etiqueta="Sale de" [valor]="t.sucursalOrigen?.nombre ?? '—'" />
          <frc-dato etiqueta="Llega a" [valor]="t.sucursalDestino?.nombre ?? '—'" />
          <frc-dato etiqueta="Número" [valor]="'#' + t.id" />
          <frc-dato etiqueta="Productos" [valor]="items().length" />
          <frc-dato etiqueta="Unidades" [valor]="unidades()" />
        </frc-seccion>

        @if (items().length === 0) {
          <frc-estado-vacio
            titulo="Sin productos"
            detalle="Agregá lo que se va a mandar. Se guarda a medida que lo cargás."
            icono="producto"
            accion="Agregar producto"
            (ejecutar)="agregar()"
          />
        } @else {
          <frc-seccion [titulo]="'Productos (' + items().length + ')'">
            @for (item of items(); track item.id) {
              <frc-card
                [titulo]="item.producto?.descripcion ?? 'Producto'"
                [subtitulo]="detalleDe(item)"
                icono="producto"
                (abrir)="editar(item)"
              >
                <span aparte class="cantidad">{{ cantidadDe(item) }}</span>
                @if (item.observacionPreTransferencia) {
                  <span pie class="observacion">{{ item.observacionPreTransferencia }}</span>
                }
                <button pie matButton [disabled]="guardando()" (click)="quitar(item, $event)">
                  Quitar
                </button>
              </frc-card>
            }
          </frc-seccion>
        }

        <!--
          Qué pasa al finalizar. Es el único momento en que la transferencia
          deja de ser editable, y conviene saberlo antes y no después.
        -->
        <frc-seccion titulo="Al finalizar" [panel]="true">
          <p class="aviso">
            Queda pendiente en origen y deja de poder editarse acá: la sigue
            quien la prepara. El stock se descuenta recién al despacharla.
          </p>
        </frc-seccion>
      }
    </frc-pagina>
  `,
  styles: `
    .botonera {
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      gap: var(--sp-2);
    }
    .cantidad {
      font-family: var(--font-num);
      font-variant-numeric: tabular-nums;
      font-weight: var(--fw-medium);
    }
    .observacion { font-size: var(--fs-caption); color: var(--text-mute); }
    .aviso { margin: 0; font-size: var(--fs-label); color: var(--text-soft); }
  `,
})
export class TransferenciaBorradorPage {
  private readonly servicio = inject(TransferenciaService);
  private readonly auth = inject(AuthService);
  private readonly roles = inject(RoleService);
  private readonly dialogo = inject(DialogoService);
  private readonly notificacion = inject(NotificacionService);
  private readonly router = inject(Router);

  readonly id = input<string>();

  readonly transferencia = signal<Transferencia | null>(null);
  readonly items = signal<TransferenciaItem[]>([]);
  readonly cargando = signal(true);
  readonly guardando = signal(false);
  readonly finalizando = signal(false);
  readonly error = signal<string | null>(null);

  readonly unidades = computed(() => formatearCantidad(unidadesDelBorrador(this.items()), 0));

  readonly puedeFinalizar = computed(() => puedeFinalizar(this.transferencia(), this.items()));

  constructor() {
    effect(() => {
      if (this.id() !== undefined) {
        this.cargar();
      }
    });
  }

  cargar(): void {
    const id = Number(this.id());
    if (!Number.isFinite(id)) {
      this.error.set('Identificador de transferencia inválido.');
      this.cargando.set(false);
      return;
    }
    this.cargando.set(true);
    this.error.set(null);

    this.servicio.porId(id).subscribe({
      next: (t) => {
        this.transferencia.set(t ?? null);
        this.cargando.set(false);
        // Lo que ya salió de creación no se edita acá: sus ítems son los que
        // otra etapa está verificando, y quitarlos por esta pantalla dejaría
        // a alguien preparando mercadería que ya no figura.
        if (t != null && !esBorrador(t)) {
          void this.router.navigate(['/transferencias', id], { replaceUrl: true });
        }
      },
      error: (err: Error) => {
        this.error.set(err.message);
        this.cargando.set(false);
      },
    });

    this.cargarItems();
  }

  cargarItems(): void {
    const id = Number(this.id());
    if (!Number.isFinite(id)) {
      return;
    }
    this.servicio.items(id, 0, TODOS).subscribe({
      next: (lista) => this.items.set(lista),
      // ⚠️ «No pude traerlos» no es «no tiene». Sin este aviso, un borrador ya
      // cargado se ve vacío y el operador lo carga entero de nuevo: la
      // mercadería termina saliendo dos veces.
      error: (err: Error) =>
        this.notificacion.warn('No se pudieron traer los productos cargados: ' + err.message),
    });
  }

  /**
   * ⚠️ **El lote se muestra en el renglón a propósito.** Es lo único que
   * distingue dos cargas del mismo producto, y es la decisión más fácil de
   * olvidar entre cuarenta renglones: sin verla, corregirla exige abrir uno
   * por uno.
   */
  detalleDe(item: TransferenciaItem): string {
    const presentacion = item.presentacionPreTransferencia;
    const lote = loteDePreTransferencia(item);
    return [
      presentacion ? etiquetaPresentacion(presentacion) : '',
      lote ? 'Lote ' + (lote.numeroLote ?? '—') : '',
      item.vencimientoPreTransferencia ? 'Vence ' + item.vencimientoPreTransferencia : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  cantidadDe(item: TransferenciaItem): string {
    const cantidad = item.cantidadPreTransferencia ?? 0;
    return formatearCantidad(cantidad, Number.isInteger(cantidad) ? 0 : 3);
  }

  /**
   * Elegir el producto y después cargar sus datos.
   *
   * ⚠️ **El buscador mira las dos sucursales.** Lo que hay en origen para
   * mandar y lo que ya hay en destino: reponer lo que allá sobra es el error
   * que la segunda columna evita. Es el modo que `ProductoCardComponent` ya
   * soportaba y que hasta ahora no usaba ninguna pantalla.
   */
  async agregar(): Promise<void> {
    const t = this.transferencia();
    // Mientras se verifica el stock o se guarda otro ítem no se abre un
    // segundo alta: el botón se apaga, pero el vacío también llega acá.
    if (t?.id == null || this.guardando()) {
      return;
    }

    const opciones: OpcionesBuscador = {
      devuelve: 'presentacion',
      sucursalId: t.sucursalOrigen?.id,
      sucursalDestinoId: t.sucursalDestino?.id,
      etiquetaStock: 'Origen',
      etiquetaStockDestino: 'Destino',
    };

    const seleccion = await this.dialogo.abrir<
      BuscadorProductoDialogComponent,
      { titulo: string; opciones: OpcionesBuscador },
      SeleccionProducto | undefined
    >(BuscadorProductoDialogComponent, { titulo: 'Producto a transferir', opciones }, '95vw');

    if (!seleccion?.presentacion) {
      return;
    }

    const draft = await this.dialogo.abrir<
      TransferenciaItemDialogComponent,
      TransferenciaItemData,
      TransferenciaItemDraft | undefined
    >(TransferenciaItemDialogComponent, {
      producto: seleccion.producto,
      presentacion: seleccion.presentacion,
      sucursalOrigenId: t.sucursalOrigen?.id,
      sucursalOrigenNombre: t.sucursalOrigen?.nombre,
      // Un pesable ya trae los kilos en el código: no se vuelven a pedir.
      cantidadInicial: seleccion.peso,
      esNuevo: true,
    });

    if (!draft) {
      return;
    }

    const input = itemDePreTransferencia({
      transferenciaId: t.id,
      presentacionId: seleccion.presentacion.id as number,
      cantidad: draft.cantidad,
      vencimiento: draft.vencimiento,
      observacion: draft.observacion,
      lote: draft.lote,
    });
    if (!(await this.puedeCargarse(seleccion.producto?.id, t.sucursalOrigen?.id, t.sucursalOrigen?.nombre))) {
      return;
    }
    this.guardar(input);
  }

  /**
   * Aviso de stock antes de cargar un ítem NUEVO. Editar uno ya cargado no
   * pasa por acá: el control se registra una sola vez, al cargarlo.
   *
   * ⚠️ **Si no se pudo consultar, no se carga.** «No pude preguntar» no es
   * «hay stock»: mismo criterio que el escritorio (frc-sistemas-integrados-angular#390).
   */
  private async puedeCargarse(
    productoId: number | undefined,
    sucursalOrigenId: number | undefined,
    sucursalOrigenNombre?: string,
  ): Promise<boolean> {
    if (productoId == null || sucursalOrigenId == null) {
      return true;
    }
    // Origen COMPRAS sin VER STOCK COMPRAS: el central no manda ese stock (#729)
    // y aplica él la regla de negativo al guardar el ítem.
    if (
      sucursalOrigenNombre === 'COMPRAS' &&
      !this.roles.tieneAlgunRol(this.auth.roles(), PERMISOS.verStockCompras)
    ) {
      return true;
    }

    let stock: number;
    let permitirNegativo = false;
    // El indicador global de carga es solo una barra: no intercepta toques.
    this.guardando.set(true);
    try {
      stock = await firstValueFrom(this.servicio.stockEnOrigen(productoId, sucursalOrigenId));
      if (stock < 0) {
        permitirNegativo = await firstValueFrom(this.servicio.permiteStockNegativo());
      }
    } catch {
      this.notificacion.danger('No se pudo verificar el stock del producto: no se agregó.');
      return false;
    } finally {
      this.guardando.set(false);
    }

    const decision = decidirAvisoStock(stock, permitirNegativo);
    if (decision === 'SEGUIR') {
      return true;
    }
    if (decision === 'BLOQUEAR') {
      this.notificacion.warn(
        'El producto tiene stock negativo (' + formatearStockAviso(stock) + ') y no puede ser transferido.',
      );
      return false;
    }
    return this.dialogo.confirmar({
      titulo: 'Atención',
      mensaje: mensajeAvisoStock(stock) + ' ¿Está seguro de continuar?',
      confirmar: 'Continuar',
    });
  }

  /** Corregir un renglón ya cargado: es el error más común al escanear. */
  async editar(item: TransferenciaItem): Promise<void> {
    const t = this.transferencia();
    const presentacion = item.presentacionPreTransferencia;
    if (t?.id == null || item.id == null || presentacion?.id == null) {
      return;
    }
    const loteAsignado = loteDePreTransferencia(item);

    const draft = await this.dialogo.abrir<
      TransferenciaItemDialogComponent,
      TransferenciaItemData,
      TransferenciaItemDraft | undefined
    >(TransferenciaItemDialogComponent, {
      producto: item.producto ?? presentacion.producto ?? {},
      presentacion,
      sucursalOrigenId: t.sucursalOrigen?.id,
      sucursalOrigenNombre: t.sucursalOrigen?.nombre,
      draft: {
        cantidad: item.cantidadPreTransferencia ?? 0,
        vencimiento: item.vencimientoPreTransferencia ?? null,
        observacion: item.observacionPreTransferencia ?? '',
        // ⚠️ **Sin saldo a propósito.** La asignación guardada dice de qué
        // lote sale el ítem y cuánto se le asignó, pero **no cuánto queda en
        // ese lote**: eso es otra consulta y de otro momento. Rellenarlo con
        // la cantidad asignada mostraría «3 disponible» cuando 3 es lo que se
        // sacó. El saldo aparece cuando se vuelve a abrir el selector.
        lote: loteAsignado
          ? {
              loteId: Number(loteAsignado.loteId),
              numeroLote: loteAsignado.numeroLote ?? '',
            }
          : null,
      },
    });

    if (!draft) {
      return;
    }

    this.guardar(
      itemDePreTransferencia({
        id: item.id,
        transferenciaId: t.id,
        presentacionId: presentacion.id,
        cantidad: draft.cantidad,
        vencimiento: draft.vencimiento,
        observacion: draft.observacion,
        lote: draft.lote,
        loteAnterior: loteAsignado ? Number(loteAsignado.loteId) : null,
      }),
    );
  }

  async quitar(item: TransferenciaItem, evento: Event): Promise<void> {
    // La card entera abre la edición: sin esto, quitar también editaría.
    evento.stopPropagation();
    if (item.id == null) {
      return;
    }

    const ok = await this.dialogo.confirmar({
      titulo: 'Quitar el producto',
      mensaje: 'Se saca de la transferencia. Podés volver a agregarlo.',
      confirmar: 'Quitar',
      destructivo: true,
    });
    if (!ok) {
      return;
    }

    this.guardando.set(true);
    this.servicio.eliminarItem(item.id).subscribe({
      next: () => {
        this.guardando.set(false);
        this.cargarItems();
      },
      error: () => this.guardando.set(false),
    });
  }

  /**
   * Cierra la creación: la transferencia pasa a estar pendiente en origen.
   *
   * ⚠️ **`finalizarTransferencia` devuelve `false` sin error** cuando el
   * estado no es `ABIERTA` —dos toques seguidos, o alguien que la movió desde
   * el escritorio—. Tratar ese `false` como éxito llevaría al detalle
   * anunciando algo que no ocurrió.
   */
  async finalizar(): Promise<void> {
    const t = this.transferencia();
    const usuarioId = this.auth.usuario()?.id;
    if (t?.id == null || usuarioId == null) {
      return;
    }
    if (!this.puedeFinalizar()) {
      this.notificacion.warn('Agregá al menos un producto antes de finalizar.');
      return;
    }

    const ok = await this.dialogo.confirmar({
      titulo: 'Finalizar la transferencia',
      mensaje:
        'Se manda ' +
        this.items().length +
        ' producto(s) de ' +
        (t.sucursalOrigen?.nombre ?? '—') +
        ' a ' +
        (t.sucursalDestino?.nombre ?? '—') +
        '. Queda pendiente en origen y ya no se edita acá.',
      confirmar: 'Finalizar',
    });
    if (!ok) {
      return;
    }

    this.finalizando.set(true);
    this.servicio.finalizar(t.id, usuarioId).subscribe({
      next: (hecho) => {
        this.finalizando.set(false);
        if (!hecho) {
          this.notificacion.danger('El central no pudo finalizarla. Actualizá y revisá su estado.');
          return;
        }
        this.notificacion.ok('Transferencia pendiente en origen.');
        // Al detalle, que ofrece compartirla enseguida: así llega al grupo de
        // la sucursal y la toma el bot que lo atiende.
        void this.router.navigate(['/transferencias', t.id], {
          replaceUrl: true,
          queryParams: { recienFinalizada: 1 },
        });
      },
      error: () => this.finalizando.set(false),
    });
  }

  private guardar(input: ReturnType<typeof itemDePreTransferencia>): void {
    this.guardando.set(true);
    this.servicio.guardarItem(input).subscribe({
      next: () => {
        this.guardando.set(false);
        this.cargarItems();
      },
      error: () => this.guardando.set(false),
    });
  }
}
