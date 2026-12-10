import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatMenuModule } from '@angular/material/menu';
import { MatInputModule } from '@angular/material/input';

import { InventarioProductoItem } from 'src/app/domains/inventario/inventario.model';
import { ESTADO_LOTE_TEXTO, EstadoLote } from 'src/app/domains/lote/lote.model';
import { fechaLegible } from 'src/app/generic/utils/dateUtils';
import { formatearExistencia } from 'src/app/generic/utils/moneda.util';
import { CampoFechaComponent } from 'src/app/shared/campos/campo-fecha.component';
import { IconoComponent } from 'src/app/shared/icono/icono.component';
import { OpcionSeleccion, SelectorComponent } from 'src/app/shared/selector/selector.component';
import { origenDeSugerencia, type SugerenciaVencimiento } from './vencimiento-sugerido';

/** El lote de un renglón, ya resuelto por la pantalla. */
export interface FilaLote {
  id: number;
  numeroLote: string;
  estado?: EstadoLote;
  /** El lote no está liberado: se cuenta igual, pero no se vende. */
  bloqueado: boolean;
}

/** Un renglón del conteo, ya resuelto por la pantalla. */
export interface FilaConteo {
  itemId: number;
  /** Descripción del producto. Cuelga de la presentación: la zona tiene varios. */
  etiqueta: string;
  presentacion: string;
  /** Stock del sistema, ya formateado. */
  sistema: string;
  /** El producto se vende por peso: cantidades con los gramos (#170). */
  pesable: boolean;
  contado: number | null;
  /** Contado − sistema. `null` mientras nadie contó, que no es cero. */
  diferencia: number | null;
  /** `yyyy-MM-dd`, o vacío. */
  vencimiento: string;
  /**
   * El lote de este renglón, ya resuelto. `null` en los productos sin control
   * de lote y en la mercadería que todavía no se atribuyó a ninguno.
   *
   * ⚠️ Con lote, `sistema` es el saldo DE ESE LOTE: la diferencia del renglón
   * se mide contra el lote, no contra la existencia del producto.
   */
  lote: FilaLote | null;
  /** El producto lleva control de lote. Sin lote asignado, no se puede contar. */
  productoConLote: boolean;
  /** `yyyy-MM-dd`, o vacío. Solo tiene sentido con lote. */
  fechaRetiro: string;
  /**
   * Lo que el central sabe de esta presentación, **exista o no** una fecha
   * cargada en el ítem. Es lo que deja comparar contra lo que dice el envase.
   */
  conocido: SugerenciaVencimiento | null;
  /** La fecha que está en el campo ya pasó. */
  vencido: boolean;
  estado: unknown;
  original: InventarioProductoItem;
}

/**
 * Un ítem del conteo: cabecera siempre visible, formulario al desplegar.
 *
 * ⚠️ **La cabecera tiene que alcanzar para decidir si abrir.** Antes los tres
 * campos estaban siempre abiertos y una góndola de treinta ítems eran noventa
 * campos apilados: había que scrollear la zona entera para saber qué faltaba
 * contar. Por eso arriba van, en este orden, lo contado (el tilde), si hay
 * mercadería vencida y la diferencia con el sistema.
 *
 * ⚠️ **No reutiliza `frc-producto-card`.** Esa expande a las
 * **presentaciones** de un producto; acá cada fila **ya es** una presentación
 * y expande a un **formulario**. Meter los dos comportamientos en un
 * componente es exactamente lo que llevó el buscador de `frc-mobile` a 442
 * líneas y forzó la copia entera de la pantalla en transferencias. Lo que sí
 * se comparte es el vocabulario visual —miniatura, cabecera como botón,
 * chevron, superficie hundida al abrir— para que se lean de la misma familia.
 *
 * No guarda estado: quién está abierto y qué se editó viven en la pantalla.
 */
@Component({
  selector: 'frc-inventario-item-card',
  standalone: true,
  imports: [
    MatFormFieldModule,
    MatInputModule,
    MatMenuModule,
    IconoComponent,
    SelectorComponent,
    CampoFechaComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card" [class.abierta]="abierta()">
     <div class="fila">
      <button
        type="button"
        class="cabecera"
        [attr.aria-expanded]="abierta()"
        (click)="alternar.emit()"
      >
        <span class="thumb" [class.contado]="fila().contado !== null">
          <frc-icono [nombre]="fila().contado !== null ? 'check' : 'producto'" [tamano]="22" />
        </span>

        <span class="datos">
          <span class="fila-1">
            <span class="titulo">{{ fila().etiqueta }}</span>
            @if (fila().vencido) {
              <frc-icono class="marca-vencido" nombre="vencido" [tamano]="16" />
            }
          </span>
          <span class="fila-2">
            <span class="sistema">
              @if (fila().lote; as l) {
                Lote {{ l.numeroLote }} ·
              } @else if (fila().productoConLote) {
                <span class="falta-lote">Sin lote</span> ·
              }
              {{ fila().presentacion }} · Sistema: {{ fila().sistema }}
            </span>
            <span class="dif" [class.falta]="esFalta()" [class.sobra]="esSobra()">
              {{ textoDiferencia() }}
            </span>
          </span>
        </span>

        <span class="chevron" [class.girado]="abierta()">
          <frc-icono nombre="chevronAbajo" [tamano]="20" />
        </span>
      </button>

      <!--
        ⚠️ Hermano del botón de la cabecera, no anidado: un botón dentro de
        otro es HTML inválido, y el clic del menú burbujearía al cuerpo
        desplegando la tarjeta cada vez que se abre el menú. Es la misma
        razón por la que frc-producto-card los tiene separados.
      -->
      @if (puedeQuitar()) {
        <button
          type="button"
          class="menu-btn"
          [matMenuTriggerFor]="menu"
          aria-label="Más opciones"
        >
          <frc-icono nombre="masOpciones" [tamano]="20" />
        </button>

        <mat-menu #menu="matMenu">
          @if (fila().productoConLote) {
            <!--
              Sin lote asignado, «Agregar lote» completa ESTE renglón. Con uno
              ya asignado abre otro: es cómo se cuentan dos lotes del mismo
              producto en la misma zona sin volver a «Agregar producto».
            -->
            <button mat-menu-item [disabled]="ocupado()" (click)="agregarLote.emit()">
              <frc-icono nombre="buscar" [tamano]="18" />
              <span class="etiqueta-menu">
                {{ fila().lote ? 'Agregar otro lote' : 'Agregar lote' }}
              </span>
            </button>
            <button mat-menu-item [disabled]="ocupado()" (click)="crearLote.emit()">
              <frc-icono nombre="producto" [tamano]="18" />
              <span class="etiqueta-menu">Crear nuevo lote</span>
            </button>
          }
          <button mat-menu-item [disabled]="ocupado()" (click)="quitar.emit()">
            <frc-icono nombre="tirar" [tamano]="18" />
            <span class="etiqueta-menu">Quitar del conteo</span>
          </button>
        </mat-menu>
      }
     </div>

      @if (abierta()) {
        <div class="cuerpo">
          <!--
            ⚠️ **Sin lote, el conteo queda bloqueado.** Un número contado contra
            un producto con control de lote pero sin lote asignado no se puede
            atribuir a nada: iría entero al bucket «SIN LOTE» y el conteo, que
            es justo lo que viene a arreglar la trazabilidad, la empeoraría.
          -->
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>Contado</mat-label>
            <input
              #campoContado
              matInput
              class="entrada-num"
              type="number"
              inputmode="decimal"
              [value]="fila().contado ?? ''"
              [disabled]="!puedeContar() || soloLectura()"
              (input)="contado.emit($event)"
            />
          </mat-form-field>

          @if (!puedeContar() && !soloLectura()) {
            <div class="sin-lote">
              <span>
                Este producto lleva control de lote. Elegí o creá el lote para
                poder contarlo.
              </span>
              <span class="sin-lote-acciones">
                <button type="button" class="usar" [disabled]="ocupado()" (click)="agregarLote.emit()">
                  Buscar lote
                </button>
                <button type="button" class="usar" [disabled]="ocupado()" (click)="crearLote.emit()">
                  Crear lote
                </button>
              </span>
            </div>
          }

          <frc-campo-fecha
            [etiqueta]="fila().lote ? 'Vencimiento del lote' : 'Vencimiento'"
            [valor]="fila().vencimiento || null"
            [deshabilitado]="soloLectura()"
            (valorChange)="vencimiento.emit($event ?? '')"
          />

          @if (fila().lote; as l) {
            <!--
              La fecha de retiro es la que ordena FEFO —no el vencimiento—, y
              vive en el maestro del lote, que es uno solo en toda la red. Por
              eso se avisa: quien la corrige acá cambia el orden de salida en
              todas las sucursales, no solo en esta góndola.
            -->
            <frc-campo-fecha
              etiqueta="Fecha de retiro"
              [valor]="fila().fechaRetiro || null"
              [deshabilitado]="soloLectura()"
              (valorChange)="fechaRetiro.emit($event ?? '')"
            />
            <p class="aviso-lote">
              <frc-icono nombre="reloj" [tamano]="14" />
              <span>
                Las dos fechas son del lote {{ l.numeroLote }} y valen para todas
                las sucursales.
                @if (l.bloqueado) {
                  Este lote está {{ textoEstado(l) }}: se cuenta igual, pero no se vende.
                }
              </span>
            </p>
          }

          <!--
            ⚠️ Sin lote no hay maestro que consultar, así que el vencimiento
            conocido se ofrece como siempre. CON lote la caja desaparece: la
            fecha del lote ES la verdad, y sugerir otra al lado sería
            contradecirla en la misma pantalla.
          -->
          @if (!fila().lote && fila().conocido; as c) {
            <!--
              Lo que el central sabe, ofrecido y no impuesto. El campo queda
              vacío hasta que alguien decide: una fecha puesta por el sistema
              se lee como cargada por una persona, y si ya venció el renglón
              aparece en rojo sin que nadie haya mirado el envase.
            -->
            <div class="anterior" [class.alerta]="c.vencido">
              <frc-icono nombre="reloj" [tamano]="16" />
              <span class="anterior-texto">
                <span class="anterior-fecha">Anterior {{ legible(c.fecha) }}</span>
                <span class="anterior-fuente">{{ origen(c) }}</span>
              </span>
              @if (fila().vencimiento !== c.fecha && !soloLectura()) {
                <button type="button" class="usar" (click)="usarConocido.emit(c.fecha)">usar</button>
              }
            </div>
          }

          <frc-selector
            etiqueta="Estado"
            [opciones]="estados()"
            [valor]="fila().estado"
            [deshabilitado]="soloLectura()"
            (valorChange)="estado.emit($event)"
          />
        </div>
      }
    </article>
  `,
  styles: `
    .card {
      background: var(--surface);
      border: 1px solid var(--border-light);
      border-radius: var(--radius-md);
      overflow: hidden;
    }
    .card.abierta {
      border-color: var(--border);
      box-shadow: var(--elev-1);
    }
    .fila {
      display: flex;
      align-items: stretch;
    }
    .cabecera {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: var(--sp-3);
      padding: var(--sp-3);
      background: none;
      border: none;
      font: inherit;
      color: var(--text);
      text-align: left;
      cursor: pointer;
    }
    .cabecera:hover { background: var(--surface-sunken); }
    .thumb {
      width: 40px;
      height: 40px;
      border-radius: var(--radius-sm);
      background: var(--surface-sunken);
      display: grid;
      place-items: center;
      color: var(--text-mute);
      flex-shrink: 0;
    }
    /* El tilde marca lo ya contado, que es lo que se busca de un vistazo. */
    .thumb.contado {
      background: var(--ok-bg);
      color: var(--ok);
    }
    .datos {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .fila-1 {
      display: flex;
      align-items: center;
      gap: var(--sp-2);
      min-width: 0;
    }
    /*
      La descripción baja a las líneas que necesite: truncada con «…», dos
      productos que comparten el principio del nombre no se distinguían.
      anywhere corta también un código sin espacios, que con min-width: 0
      en el contenedor se saldría de la card.
    */
    .titulo {
      font-weight: var(--fw-medium);
      overflow-wrap: anywhere;
    }
    .marca-vencido { color: var(--danger); flex-shrink: 0; line-height: 0; }
    .fila-2 {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: var(--sp-3);
    }
    .sistema {
      font-size: var(--fs-label);
      color: var(--text-soft);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .dif {
      flex-shrink: 0;
      font-family: var(--font-num);
      font-variant-numeric: tabular-nums;
      font-weight: var(--fw-bold);
      font-size: var(--fs-label);
      color: var(--text-mute);
    }
    .dif.falta { color: var(--danger); }
    .dif.sobra { color: var(--warn); }
    .chevron {
      flex-shrink: 0;
      color: var(--text-mute);
      line-height: 0;
      transition: transform 120ms ease;
    }
    .chevron.girado { transform: rotate(180deg); }
    .menu-btn {
      flex-shrink: 0;
      padding: 0 var(--sp-3);
      background: none;
      border: none;
      border-left: 1px solid var(--border-light);
      color: var(--text-mute);
      cursor: pointer;
      line-height: 0;
    }
    .menu-btn:hover { background: var(--surface-sunken); color: var(--brand-text); }
    .etiqueta-menu { margin-left: var(--sp-2); }

    .cuerpo {
      display: flex;
      flex-direction: column;
      gap: var(--sp-3);
      padding: var(--sp-3);
      border-top: 1px solid var(--border-light);
      background: var(--surface-sunken);
    }
    .entrada-num {
      font-family: var(--font-num);
      font-variant-numeric: tabular-nums;
    }
    .anterior {
      display: flex;
      align-items: center;
      gap: var(--sp-2);
      padding: var(--sp-2);
      border: 1px dashed var(--border);
      border-radius: var(--radius-sm);
      color: var(--text-soft);
    }
    .anterior.alerta { color: var(--danger); border-color: var(--danger); }
    .anterior frc-icono { flex-shrink: 0; line-height: 0; }
    .anterior-texto {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .anterior-fecha {
      font-size: var(--fs-label);
      font-variant-numeric: tabular-nums;
    }
    .anterior-fuente {
      font-size: var(--fs-caption);
      color: var(--text-mute);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .usar {
      flex-shrink: 0;
      padding: var(--sp-1) var(--sp-3);
      background: none;
      border: 1px solid currentColor;
      border-radius: var(--radius-full);
      font: inherit;
      font-size: var(--fs-caption);
      color: var(--brand-text);
      cursor: pointer;
    }
    .usar:hover { background: var(--surface); }
    .falta-lote { color: var(--warn); }
    .sin-lote {
      display: flex;
      flex-direction: column;
      gap: var(--sp-2);
      padding: var(--sp-3);
      border: 1px dashed var(--warn);
      border-radius: var(--radius-sm);
      font-size: var(--fs-label);
      color: var(--text-soft);
    }
    .sin-lote-acciones { display: flex; gap: var(--sp-2); }
    .aviso-lote {
      display: flex;
      align-items: flex-start;
      gap: var(--sp-2);
      margin: 0;
      font-size: var(--fs-caption);
      color: var(--text-mute);
    }
    .aviso-lote frc-icono { flex-shrink: 0; line-height: 0; }
  `,
})
export class InventarioItemCardComponent {
  readonly fila = input.required<FilaConteo>();
  readonly abierta = input(false);
  readonly estados = input<OpcionSeleccion[]>([]);
  /**
   * El menú aparece solo si se puede sacar el renglón — es decir, con la toma
   * abierta. Cerrada, el alcance del conteo ya es un hecho histórico.
   */
  readonly puedeQuitar = input(false);
  /**
   * La toma ya no está abierta: el renglón se mira, no se edita. En una
   * finalizada el stock ya se ajustó, y un conteo cambiado después dejaría el
   * registro diciendo otra cosa que el ajuste aplicado.
   */
  readonly soloLectura = input(false);
  /**
   * La pantalla está agregando, aplicando un lote o quitando: las acciones de
   * lote y «Quitar» esperan. Un doble toque creaba dos lotes o dos renglones.
   */
  readonly ocupado = input(false);
  /**
   * El renglón recién agregado: al pintarse se lleva a la vista y, si hay que
   * contarlo, pone el foco en «Contado».
   */
  readonly enfocar = input(false);
  /** Ya se usó `enfocar`: la pantalla limpia la marca. */
  readonly enfocado = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly campoContado = viewChild<ElementRef<HTMLInputElement>>('campoContado');

  constructor() {
    /*
     * ⚠️ **Una sola vez por instancia, no un `effect`.** Un `effect` leería
     * `fila()`, que la pantalla reconstruye con cada tecla, y devolvería el
     * foco en cada pulsación. Y que no vuelva con cada recarga de la lista lo
     * asegura la pantalla, que limpia la marca al recibir `enfocado`: la
     * recarga recrea todas las cards.
     *
     * El foco va solo a un campo habilitado y vacío. Un producto con lote sin
     * lote todavía tiene el campo bloqueado, y a la vista queda el aviso de
     * elegirlo; un pesable nace con el peso ya contado.
     *
     * En iOS el teclado no sube: el foco llega después de un viaje a la red y
     * Safari ya no lo toma como un gesto del usuario.
     */
    afterNextRender({
      write: () => {
        if (!this.enfocar() || !this.abierta()) {
          return;
        }
        this.host.nativeElement.scrollIntoView?.({ block: 'nearest' });
        const campo = this.campoContado()?.nativeElement;
        if (campo && !campo.disabled && this.fila().contado === null) {
          campo.focus({ preventScroll: true });
        }
        this.enfocado.emit();
      },
    });
  }

  readonly alternar = output<void>();
  readonly contado = output<Event>();
  /** `yyyy-MM-dd`, o vacío al borrar la fecha. */
  readonly vencimiento = output<string>();
  readonly estado = output<unknown>();
  /** La fecha del «Anterior», para copiarla al campo. */
  readonly usarConocido = output<string>();
  /** `yyyy-MM-dd`, o vacío al borrarla. Solo se emite en renglones con lote. */
  readonly fechaRetiro = output<string>();
  /** Elegir un lote existente: completa este renglón, o abre otro si ya tiene. */
  readonly agregarLote = output<void>();
  /** Registrar un lote que el sistema no tenía y usarlo en este renglón. */
  readonly crearLote = output<void>();

  /**
   * ⚠️ **Un producto con control de lote no se cuenta hasta tener lote.**
   * Los demás se cuentan siempre, como toda la vida.
   */
  readonly puedeContar = computed(() => !this.fila().productoConLote || this.fila().lote != null);
  readonly quitar = output<void>();

  readonly esFalta = computed(() => (this.fila().diferencia ?? 0) < 0);
  readonly esSobra = computed(() => (this.fila().diferencia ?? 0) > 0);

  /**
   * Sin contar no hay diferencia, y cero **sí** es una diferencia: el guion
   * dice «nadie fue a la góndola», el 0 dice «coincide».
   */
  readonly textoDiferencia = computed(() => {
    const dif = this.fila().diferencia;
    if (dif == null) {
      return '—';
    }
    // ⚠️ **No concatenar el número crudo.** `String(dif)` no lleva separador
    // de miles —quedaba «+601253» pegado a un «Sistema: -601.243» que sí lo
    // tiene— y en una diferencia fraccionada muestra el punto flotante entero
    // y con punto decimal inglés: 70,1 − 70 salía «+0.09999999999999432».
    // `formatearExistencia` resuelve las dos cosas con la misma regla que el
    // resto del conteo.
    return (dif > 0 ? '+' : '') + formatearExistencia(dif, this.fila().pesable);
  });

  legible(fecha: string): string {
    return fechaLegible(fecha, { conHora: false }) ?? fecha;
  }

  textoEstado(lote: FilaLote): string {
    return lote.estado ? ESTADO_LOTE_TEXTO[lote.estado].toLowerCase() : 'no liberado';
  }

  origen(sugerencia: SugerenciaVencimiento): string {
    const origen = origenDeSugerencia(sugerencia);
    return sugerencia.vencido ? origen + ' · ya vencido' : origen;
  }
}
