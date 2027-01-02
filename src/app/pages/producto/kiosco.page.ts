import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, forkJoin, Observable, of, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';

import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { EscanerService } from 'src/app/core/dispositivo/escaner.service';
import { FORMATOS_PRODUCTO } from 'src/app/core/dispositivo/escaner.types';
import { ProductoBusquedaService, sinImagenes } from 'src/app/domains/productos/producto-busqueda.service';
import { Presentacion } from 'src/app/domains/productos/presentacion.model';
import { Producto } from 'src/app/domains/productos/producto.model';
import { codigosParaBuscar, normalizarCodigo } from 'src/app/generic/utils/barcodeUtils';
import { MonedasSesion } from 'src/app/core/moneda/monedas-sesion';
import { Moneda } from 'src/app/domains/moneda/moneda.model';
import { lineasDePrecio, type PrecioConvertido } from 'src/app/domains/moneda/lineas-precio';
import { agruparPorOrigen, type GrupoOrigen } from 'src/app/domains/moneda/precio-moneda';
import { PrecioMonedaService } from 'src/app/domains/moneda/precio-moneda.service';
import { ConversionPrecioService } from 'src/app/domains/moneda/conversion-precio.service';
import { IconoComponent } from 'src/app/shared/icono/icono.component';
import { etiquetaPresentacion, precioConIdEscogido, precioDe, resolverPresentacionPorCodigo } from 'src/app/shared/producto/presentacion.util';
import { KioscoConfigDialogComponent } from './kiosco-config-dialog.component';
import { KioscoPreciosComponent } from './kiosco-precios.component';
import { KioscoTiraComponent } from './kiosco-tira.component';
import { KioscoConfigService } from './kiosco-config.service';

/** Cuánto queda el precio en pantalla antes de volver a esperar. Ver abajo. */
const MS_ANTES_DE_LIMPIAR = 20_000;

/**
 * Cuánto espera el modo cámara antes de volver a abrir el escáner.
 *
 * Suficiente para leer el precio que quedó en pantalla, y para que quien
 * quiera tocar la configuración alcance a hacerlo antes de que la cámara
 * vuelva a taparla.
 */
const MS_ANTES_DE_REARMAR = 2_500;

/** Letras del nombre que entran en un renglón: la letra crece con el ancho, así que vale en teléfono y tablet. */
const LETRAS_POR_RENGLON = 20;

/**
 * Consulta de precios para el salón.
 *
 * Una tablet o un teléfono fijado a la góndola, con un lector de códigos
 * conectado. El cliente pasa el producto y ve el precio; nadie toca la
 * pantalla. Es el `mostrar-precio` de `frc-mobile`.
 *
 * ⚠️ **Vive fuera del shell, no dentro.** Sin barra inferior ni FAB: es una
 * pantalla que mira un cliente, no un empleado navegando. `frc-mobile`
 * lograba lo mismo listando esta ruta en una condición que escondía el
 * footer (`app.component.ts:392`), que había que acordarse de actualizar
 * cada vez que se agregaba una pantalla de kiosco.
 *
 * ⚠️ **El foco vuelve al campo pase lo que pase.** Es el requisito real del
 * modo: un lector HID escribe donde esté el foco, así que un toque perdido
 * en la pantalla lo deja mudo hasta que alguien se dé cuenta. `frc-mobile`
 * lo resolvía con cuatro `setTimeout` repartidos; acá es un listener de
 * click en el documento más un refoco después de cada búsqueda.
 *
 * **Guaraníes, reales y dólares a la vez, sin selector.** Lo miran clientes
 * paraguayos y brasileños, y nadie toca la pantalla. Las cuentas no se hacen
 * acá (regla 6): `convertirPreciosDesdeMobile` devuelve cada precio ya
 * convertido y redondeado con los decimales de la moneda. El orden y qué va en
 * grande lo decide `lineasDePrecio()`.
 */
@Component({
  selector: 'frc-kiosco',
  standalone: true,
  imports: [IconoComponent, KioscoPreciosComponent, KioscoTiraComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="kiosco">
      <header class="barra">
        <input
          #campo
          class="campo"
          type="text"
          inputmode="none"
          autocomplete="off"
          [placeholder]="modoCamara() ? 'Consulta por cámara' : 'Pasá el producto por el lector'"
          aria-label="Código del producto"
          [value]="texto()"
          (input)="texto.set($any($event.target).value)"
          (keydown.enter)="buscar()"
        />
        <button type="button" class="icono-btn" aria-label="Escanear con la cámara" (click)="escanear()">
          <frc-icono nombre="escanear" [tamano]="26" />
        </button>
        <button type="button" class="icono-btn" aria-label="Configurar el kiosco" (click)="configurar()">
          <frc-icono nombre="ajustes" [tamano]="26" />
        </button>
        <button type="button" class="icono-btn" aria-label="Salir del modo kiosco" (click)="salir()">
          <frc-icono nombre="cerrar" [tamano]="26" />
        </button>
      </header>

      <!-- El @for de un solo elemento vuelve a crear la línea en cada vuelta, y así arranca llena. -->
      <div class="tiempo" aria-hidden="true">
        @if (producto() && !buscando()) {
          @for (vuelta of [{ id: vueltaLimpieza() }]; track vuelta.id) {
            <div class="tiempo-resta" [style.--duracion]="duracionLimpieza"></div>
          }
        }
      </div>

      <main class="panel" [style.--renglones]="renglonesNombre()">
        @if (buscando()) {
          <p class="mensaje">Buscando…</p>
        } @else if (error(); as e) {
          <p class="mensaje error">{{ e }}</p>
        } @else if (producto(); as p) {
          @if (seleccionada(); as sel) {
            @let v = vitrina();
            <section class="ficha" [class.unica]="presentaciones().length === 1">
              <h1 class="nombre">{{ p.descripcion }}</h1>

              @if (presentaciones().length > 1) {
                <frc-kiosco-tira
                  class="tira"
                  [presentaciones]="presentaciones()"
                  [seleccionadaId]="sel.id ?? null"
                  [imagenes]="imagenesPorId()"
                  (elegir)="elegir($event)"
                />
              }

              <!--
                Un @for de un solo elemento, con track por id: al cambiar de
                presentación el nodo se vuelve a crear y la animación de
                entrada corre otra vez. Es lo que le muestra al cliente que
                el precio de abajo cambió por su toque.
              -->
              <div class="vitrina">
                @for (actual of [sel]; track actual.id) {
                  @if (v?.imagen; as src) {
                    <img class="foto" [src]="src" [alt]="p.descripcion + ', ' + v?.etiqueta" />
                  } @else {
                    <frc-icono class="sin-foto" nombre="producto" [tamano]="96" />
                  }
                }
              </div>

              <div class="importe" aria-live="polite">
                @for (actual of [sel]; track actual.id) {
                  <frc-kiosco-precios
                    [etiqueta]="v?.etiqueta ?? ''"
                    [lineas]="v?.lineas ?? []"
                    [convirtiendo]="convirtiendo()"
                  />
                }
              </div>
            </section>
          } @else {
            <h1 class="nombre">{{ p.descripcion }}</h1>
            <p class="mensaje">Este producto no tiene precio cargado. Consultá en caja.</p>
          }
        } @else {
          <div class="espera">
            <frc-icono nombre="escanear" [tamano]="64" />
            <p class="mensaje">
              {{
                modoCamara()
                  ? 'Apuntá el código con la cámara para ver el precio'
                  : 'Pasá el producto por el lector para ver su precio'
              }}
            </p>
          </div>
        }
      </main>

    </div>
  `,
  styles: `
    :host { display: block; height: 100dvh; background: var(--bg); }
    .kiosco { position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; }

    .barra {
      display: flex;
      align-items: center;
      gap: var(--sp-2);
      padding: var(--sp-3) var(--sp-4);
      background: var(--brand-fill);
      color: var(--on-brand);
      flex-shrink: 0;
    }
    /*
      inputmode="none" en el HTML: con un lector HID no hace falta teclado en
      pantalla, y si aparece se come media pantalla del kiosco. El campo
      sigue recibiendo texto porque el lector escribe como teclado físico.
    */
    .campo {
      flex: 1;
      min-width: 0;
      font: inherit;
      font-size: var(--fs-title);
      padding: var(--sp-2) var(--sp-3);
      border: none;
      border-radius: var(--radius-sm);
      background: var(--surface);
      color: var(--text);
    }
    .campo:focus { outline: 2px solid var(--brand-accent); }
    .icono-btn {
      background: none;
      border: none;
      color: inherit;
      cursor: pointer;
      padding: var(--sp-2);
      border-radius: var(--radius-sm);
      line-height: 0;
    }
    .icono-btn:hover { background: rgb(255 255 255 / 0.16); }

    /* Cuánto queda del producto en pantalla. El alto está siempre, para que nada salte. */
    .tiempo { flex-shrink: 0; height: var(--sp-2); }
    .tiempo-resta {
      height: 100%;
      background: var(--brand-accent);
      transform-origin: left;
      /*
        !important: con «reducir movimiento», styles.scss lleva toda animación a
        0,01 ms y la línea saldría vacía. Esta no es un adorno, es información.
      */
      animation: agotar var(--duracion) linear both !important;
    }
    @keyframes agotar {
      to { transform: scaleX(0); }
    }

    .panel {
      /*
        El lado máximo de la foto: el alto que queda después de la barra, los
        márgenes, el nombre, la etiqueta y los tres precios. Es lo que hace
        que en una tablet la foto llene la pantalla y en un teléfono no
        empuje los precios fuera de la vista.
      */
      --vitrina-max: max(
        200px,
        calc(
          100dvh - var(--kiosco-alto-barra) - 5 * var(--sp-8)
            - 1.2 * var(--renglones) * var(--fs-kiosco-nombre) - var(--fs-kiosco-precio)
            - 2.6 * var(--fs-kiosco-otra) - 1.5 * var(--fs-kiosco-etiqueta)
        )
      );
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: var(--sp-6) var(--sp-4);
      display: flex;
      flex-direction: column;
      gap: var(--sp-6);
      align-items: center;
      /* «safe»: si la ficha no entra, se corta abajo y no arriba. */
      justify-content: safe center;
      text-align: center;
    }

    /*
      Teléfono en vertical: el nombre arriba, la tira de presentaciones al
      costado de la foto y el precio abajo, a todo el ancho. Con una sola
      presentación no hay tira y la foto ocupa la fila.
    */
    .ficha {
      width: 100%;
      max-width: calc(var(--vitrina-max) + var(--kiosco-miniatura) + var(--sp-3));
      display: grid;
      grid-template-columns: var(--kiosco-miniatura) minmax(0, 1fr);
      grid-template-areas:
        'nombre nombre'
        'tira   vitrina'
        'importe importe';
      gap: var(--sp-6) var(--sp-3);
    }
    .ficha.unica {
      max-width: none;
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas: 'nombre' 'vitrina' 'importe';
    }

    .nombre {
      grid-area: nombre;
      margin: 0;
      font-size: var(--fs-kiosco-nombre);
      font-weight: var(--fw-bold);
      line-height: 1.2;
      text-wrap: balance;
      color: var(--text);
    }

    /* La tira toma la altura de la foto, no la suya: ver KioscoTiraComponent. */
    .tira { grid-area: tira; position: relative; }

    .vitrina {
      grid-area: vitrina;
      width: 100%;
      max-width: var(--vitrina-max);
      justify-self: center;
      aspect-ratio: 1;
      display: grid;
      place-items: center;
      overflow: hidden;
      padding: var(--sp-4);
      background: var(--vitrina-fondo);
      color: var(--vitrina-icono);
      border-radius: var(--radius-md);
      box-shadow: var(--vitrina-sombra);
    }
    .foto { width: 100%; height: 100%; object-fit: contain; }
    .foto, .sin-foto { animation: aparecer var(--kiosco-transicion) both; }

    .importe {
      grid-area: importe;
      display: flex;
      flex-direction: column;
      gap: var(--sp-1);
      /* El precio se mide contra este ancho: ver KioscoPreciosComponent. */
      container-type: inline-size;
    }
    /* Tablet: más aire a los costados; la letra ya creció con los tokens. */
    @media (min-width: 720px) {
      .panel { padding-inline: var(--sp-8); }
      .ficha { column-gap: var(--sp-4); row-gap: var(--sp-8); }
    }

    /*
      Tablet o teléfono acostado: la disposición de una ficha de tienda.
      Tira, foto y, a la derecha, nombre y precio alineados a la izquierda.

      ⚠️ **La foto se mide por el alto, no por la columna.** Acostada, la
      pantalla sobra a lo ancho y falta a lo alto: con columnas proporcionales
      la foto quedaba chica y con aire arriba y abajo. Acá ocupa todo el alto
      libre (sin pasar del 45% del ancho) y el resto es para nombre y precio.
    */
    @media (min-width: 720px) and (orientation: landscape) {
      .panel {
        --vitrina-max: max(
          240px,
          calc(100dvh - var(--kiosco-alto-barra) - 3 * var(--sp-8))
        );
      }
      .ficha,
      .ficha.unica {
        max-width: none;
        grid-template-columns:
          var(--kiosco-miniatura)
          min(var(--vitrina-max), 45vw)
          minmax(0, 1fr);
        grid-template-rows: 1fr auto;
        grid-template-areas:
          'tira vitrina nombre'
          'tira vitrina importe';
        column-gap: var(--sp-8);
        row-gap: var(--sp-6);
        text-align: start;
      }
      .ficha.unica {
        grid-template-columns: min(var(--vitrina-max), 45vw) minmax(0, 1fr);
        grid-template-areas: 'vitrina nombre' 'vitrina importe';
      }
      .nombre { align-self: end; }
      .importe { align-self: start; }
    }

    @keyframes aparecer {
      from { opacity: 0; transform: scale(0.96); }
    }
    @media (prefers-reduced-motion: reduce) {
      .foto, .sin-foto { animation: none; }
    }

    .espera { display: flex; flex-direction: column; align-items: center; gap: var(--sp-4); }
    .espera frc-icono { color: var(--text-mute); }
    .mensaje { margin: 0; font-size: var(--fs-kiosco-etiqueta); color: var(--text-soft); }
    .mensaje.error { color: var(--danger); }
  `,
})
export class KioscoPage implements AfterViewInit {
  private readonly busqueda = inject(ProductoBusquedaService);
  private readonly escaner = inject(EscanerService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  readonly texto = signal('');
  readonly producto = signal<Producto | null>(null);
  readonly escaneadaId = signal<number | null>(null);
  readonly buscando = signal(false);
  readonly error = signal<string | null>(null);

  readonly presentaciones = computed(() => conPrecio(this.producto()));

  /** La que el cliente tocó en la tira. `null` hasta que toque alguna. */
  private readonly elegidaId = signal<number | null>(null);

  /**
   * La presentación en la vitrina: la que se tocó, si no la escaneada, si no
   * la primera.
   *
   * ⚠️ **Arranca en la escaneada, no en la principal.** Un producto con
   * unidad y caja tiene dos precios correctos a la vez; el que importa es el
   * de lo que el cliente tiene en la mano, y eso lo dice el código.
   */
  readonly seleccionada = computed(() => {
    const lista = this.presentaciones();
    return (
      lista.find((p) => p.id === this.elegidaId()) ??
      lista.find((p) => p.id === this.escaneadaId()) ??
      lista[0] ??
      null
    );
  });

  private readonly conversion = inject(ConversionPrecioService);
  private readonly precioMoneda = inject(PrecioMonedaService);
  private readonly monedasSesion = inject(MonedasSesion);
  private readonly empresa = this.monedasSesion.empresa;
  /**
   * La moneda de cada precio del producto en pantalla, por id de precio. Queda
   * fija mientras se muestra: un refresco de la lista no cambia lo que el
   * cliente está leyendo.
   */
  private readonly monedasDelProducto = signal<ReadonlyMap<string, Moneda | null>>(new Map());
  /** Cuenta los escaneos: uno que esperaba una respuesta no pisa a uno más nuevo. */
  private escaneo = 0;

  /** Los precios del producto en pantalla en las demás monedas, por id de presentación. */
  private readonly convertidos = signal<ReadonlyMap<number, PrecioConvertido[]>>(new Map());
  /** Se está mostrando el guaraní y faltan llegar las otras monedas. */
  readonly convirtiendo = signal(false);

  /** Renglones que se le reservan al nombre: la foto cede ese alto para que los precios entren. */
  readonly renglonesNombre = computed(() =>
    Math.max(2, Math.ceil((this.producto()?.descripcion?.length ?? 0) / LETRAS_POR_RENGLON)),
  );

  /**
   * Lo que se muestra de la presentación en la vitrina, armado una vez por
   * cambio de selección, conversión o foto en vez de en cada render.
   */
  readonly vitrina = computed(() => {
    const p = this.seleccionada();
    if (!p) {
      return null;
    }
    return {
      imagen: this.imagen(p),
      etiqueta: etiquetaPresentacion(p),
      lineas: lineasDePrecio({
        monto: precioDe(p),
        propia: this.monedaPropiaDe(p),
        empresa: this.empresa(),
        convertidos: this.convertidos().get(Number(p.id)) ?? [],
      }),
    };
  });

  /**
   * Fotos por id de presentación. Llegan después del precio. La tira usa las
   * miniaturas; la foto grande, la mediana: estirar la miniatura de 250 px
   * hasta el alto de la ficha la deja borrosa.
   */
  private readonly imagenes = signal(sinImagenes());
  readonly imagenesPorId = computed(() => this.imagenes().miniaturas);
  private imagenesSub: Subscription | null = null;
  private conversionSub: Subscription | null = null;

  private limpiezaId: ReturnType<typeof setTimeout> | null = null;
  /** Cambia cada vez que la cuenta de limpieza arranca de nuevo: reinicia la línea de tiempo. */
  readonly vueltaLimpieza = signal(0);
  readonly duracionLimpieza = `${MS_ANTES_DE_LIMPIAR}ms`;
  private rearmeId: ReturnType<typeof setTimeout> | null = null;
  /** Cambia al cancelar el rearme: el escaneo que venía en curso ya no reabre la cámara. */
  private cadenaRearme = 0;
  /** Corta el rearme al salir: sin esto, la cámara se reabre sobre Inicio. */
  private saliendo = false;

  readonly config = inject(KioscoConfigService);
  private readonly dialogo = inject(DialogoService);

  readonly modoCamara = computed(() => this.config.modo() === 'camara');

  constructor() {
    // Cualquier toque en la pantalla devuelve el foco al campo. Sin esto, un
    // cliente que apoya el dedo deja el lector escribiendo en la nada.
    //
    // ⚠️ **Salvo dentro de un overlay.** Los diálogos de Material —el del
    // escáner, sin ir más lejos— se montan en `.cdk-overlay-container`, que
    // está fuera de este componente pero recibe los mismos clicks. Sin esta
    // excepción, tocar «Ingresar a mano» devolvía el foco al campo del
    // kiosco que quedó detrás y el código se escribía ahí, invisible.
    const alTocar = (evento: MouseEvent) => {
      const destino = evento.target as Element | null;
      if (destino?.closest?.('.cdk-overlay-container')) {
        return;
      }
      this.enfocar();
    };
    document.addEventListener('click', alTocar);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('click', alTocar);
      this.imagenesSub?.unsubscribe();
      this.conversionSub?.unsubscribe();
      this.saliendo = true;
      this.cancelarRearme();
      if (this.limpiezaId) {
        clearTimeout(this.limpiezaId);
      }
    });
  }

  ngAfterViewInit(): void {
    this.enfocar();
    if (this.modoCamara()) {
      void this.escanear();
    }
  }

  private enfocar(): void {
    // En modo cámara no hay nada que enfocar: el campo no recibe nada y el
    // foco solo sirve para que el panel salte al tocarlo.
    if (this.modoCamara()) {
      return;
    }
    // Sin `preventScroll` el foco arrastra el panel hacia arriba en cada
    // toque, y el precio se va de la vista.
    this.campo()?.nativeElement.focus({ preventScroll: true });
  }

  /**
   * Abre el escáner y busca lo que se haya leído.
   *
   * ⚠️ **En modo cámara se vuelve a abrir solo.** Un kiosco sin lector es
   * una pantalla que mira un cliente: si hubiera que tocar el ícono de la
   * cámara antes de cada consulta, no es un kiosco, es un teléfono
   * prestado. `frc-mobile` abre el escáner **una sola vez**, al entrar en
   * modo `cam`, y después queda mudo hasta que alguien vuelva a tocar.
   *
   * ⚠️ **El rearme es en cadena, no en bucle.** Se encadena al cierre del
   * diálogo anterior; un `setInterval` abriría escáneres encima del que ya
   * está abierto.
   */
  async escanear(): Promise<void> {
    // Tocar el botón mientras otro escaneo espera: aquel ya no reabre la cámara.
    this.cancelarRearme();
    const cadena = this.cadenaRearme;
    const codigo = await this.escaner.escanear({
      titulo: 'Consultar precio',
      ayuda: 'Apuntá al código de barras',
      formatos: FORMATOS_PRODUCTO,
      etiquetaManual: 'Código del producto',
    });
    this.enfocar();
    if (codigo) {
      this.texto.set(codigo);
      // El rearme cuenta desde que se ve el resultado: antes, el escáner
      // taparía un precio que todavía se está convirtiendo. Con tope, para que
      // una red colgada no deje la cámara sin volver a abrir.
      await Promise.race([
        this.buscar(),
        new Promise((seguir) => setTimeout(seguir, MS_ANTES_DE_LIMPIAR)),
      ]);
    }

    // Si la persona canceló, tampoco se insiste al instante: se le da tiempo
    // de leer el precio que quedó en pantalla o de tocar la configuración.
    if (this.modoCamara() && !this.saliendo && cadena === this.cadenaRearme) {
      this.rearmeId = setTimeout(() => void this.escanear(), MS_ANTES_DE_REARMAR);
    }
  }

  async configurar(): Promise<void> {
    // El rearme se corta mientras la configuración está abierta: si no, la
    // cámara vuelve a taparla a los pocos segundos.
    this.cancelarRearme();
    await this.dialogo.abrir(KioscoConfigDialogComponent);
    this.enfocar();
    if (this.modoCamara()) {
      void this.escanear();
    }
  }

  private cancelarRearme(): void {
    this.cadenaRearme++;
    if (this.rearmeId) {
      clearTimeout(this.rearmeId);
      this.rearmeId = null;
    }
  }

  /** Termina cuando los precios o el aviso ya están en pantalla. */
  async buscar(): Promise<void> {
    const codigo = this.texto().trim();
    if (!codigo) {
      return;
    }

    // Se vacía al leerlo, no al mostrar: el lector escribe a continuación de lo
    // que haya, y un segundo pase durante la espera juntaría los dos códigos.
    this.texto.set('');
    // El campo también a mano: si el Enter llega antes de que se redibuje, para
    // Angular el valor no cambió y no lo toca.
    const campo = this.campo()?.nativeElement;
    if (campo) {
      campo.value = '';
    }
    this.buscando.set(true);
    this.error.set(null);

    const escaneo = ++this.escaneo;
    await new Promise<void>((listo) => {
      this.busqueda.porEscaneo(codigo).subscribe({
        next: (producto) => void this.confirmarYMostrar(producto, codigo, escaneo).finally(listo),
        error: (err: Error) => {
          listo();
          if (this.escaneoViejo(escaneo)) return;
          this.buscando.set(false);
          this.enfocar();
          this.error.set(err.message);
          this.programarLimpieza();
        },
      });
    });
  }

  /** Llegó otro escaneo, o se salió, mientras este esperaba una respuesta. */
  private escaneoViejo(escaneo: number): boolean {
    return escaneo !== this.escaneo || this.saliendo;
  }

  /**
   * Muestra el producto cuando se sabe en qué moneda está cada precio: mejor
   * un instante de demora que un importe en la moneda equivocada ante un
   * cliente.
   */
  private async confirmarYMostrar(producto: Producto | null, codigo: string, escaneo: number): Promise<void> {
    if (this.escaneoViejo(escaneo)) return;
    // La lista se pide al entrar: casi siempre ya está. Si quedó sin
    // respuesta (#139), `listo()` la vuelve a pedir.
    if (!this.monedasSesion.preciosMonedaListos() || this.monedasSesion.preciosMonedaSinRespuesta()) {
      await this.precioMoneda.listo();
      if (this.escaneoViejo(escaneo)) return;
    }
    // Si sigue sin saberse, se pregunta por este producto (#209): negar todos
    // los precios dejaría al kiosco mudo aunque estén todos en guaraníes.
    const sinLista = this.monedasSesion.preciosMonedaSinRespuesta();

    // Un precio que no está en la lista es de la moneda de la empresa o uno
    // creado después de pedirla (#178): hay que preguntarle al central. Con
    // un central viejo no hay qué preguntar.
    const conImporte = (producto?.presentaciones ?? []).filter((p) => precioDe(p) != null);
    const ids = conImporte.map((p) => precioConIdEscogido(p)?.id).filter((id) => id != null);
    if (sinLista && ids.length < conImporte.length) {
      // Un precio sin id no se puede preguntar.
      this.sinMonedaConfirmada();
      return;
    }
    let monedas: ReadonlyMap<string, Moneda | null> = new Map(
      ids.map((id) => [String(id), this.precioMoneda.monedaDe(id)]),
    );
    const faltaAlguna = this.monedasSesion.preciosMonedaSoportado() && [...monedas.values()].includes(null);
    if (ids.length > 0 && (sinLista || faltaAlguna)) {
      const leidas = await this.precioMoneda.monedasDeProducto(Number(producto?.id));
      if (this.escaneoViejo(escaneo)) return;
      if (!leidas || ids.some((id) => !leidas.has(String(id)))) {
        this.sinMonedaConfirmada();
        return;
      }
      monedas = leidas;
    }
    this.monedasDelProducto.set(monedas);

    const grupos = agruparPorOrigen(
      conPrecio(producto).map((p) => ({ monto: precioDe(p), moneda: this.monedaPropiaDe(p) })),
      this.empresa(),
    );
    const conversion = this.convertir(conPrecio(producto), grupos);
    // Un precio en otra moneda espera su guaraní: mostrar los dólares y
    // cambiarlos a la vista del cliente parece otro precio. El tope lo pone
    // `ConversionPrecioService`; pasado, sale el precio en su moneda.
    if (grupos.some((g) => g.monedaOrigenId != null)) {
      const convertidos = await firstValueFrom(conversion);
      if (this.escaneoViejo(escaneo)) return;
      this.mostrar(producto, codigo);
      this.convertidos.set(convertidos);
      return;
    }

    // En guaraníes el precio no espera: las otras monedas llegan después.
    this.mostrar(producto, codigo);
    if (grupos.length > 0) {
      this.convirtiendo.set(true);
      this.conversionSub = conversion.subscribe((convertidos) => {
        this.convertidos.set(convertidos);
        this.convirtiendo.set(false);
      });
      // Termina al llegar o al cortarse: la cámara no tiene que taparlas.
      await new Promise<void>((listo) => this.conversionSub?.add(listo));
    }
  }

  /** No se pudo saber en qué moneda están los precios: el aviso, sin importe (#139). */
  private sinMonedaConfirmada(): void {
    this.buscando.set(false);
    this.enfocar();
    this.producto.set(null);
    this.escaneadaId.set(null);
    this.olvidarImagenes();
    this.error.set('No se pudo confirmar el precio. Probá de nuevo.');
    this.programarLimpieza();
  }

  private mostrar(producto: Producto | null, codigo: string): void {
    this.buscando.set(false);
    this.enfocar();

    if (!producto) {
      this.producto.set(null);
      this.escaneadaId.set(null);
      this.olvidarImagenes();
      this.error.set('Producto no encontrado');
      this.programarLimpieza();
      return;
    }

    this.producto.set(producto);
    this.elegidaId.set(null);
    this.cargarImagenes(producto);
    // Cuál de las presentaciones corresponde al código que se pasó: un
    // producto con unidad y caja tiene dos precios correctos a la vez.
    const referencias = codigosParaBuscar(codigo);
    const normalizado = normalizarCodigo(codigo);
    if (!referencias.includes(normalizado)) {
      referencias.push(normalizado);
    }
    const escaneada = resolverPresentacionPorCodigo(producto, ...referencias);
    this.escaneadaId.set(escaneada?.id ?? null);
    this.programarLimpieza();
  }

  /**
   * El precio no se queda para siempre.
   *
   * Sin esto, el kiosco muestra el último producto consultado hasta que
   * llegue otro, y el próximo cliente lee un precio que no es el suyo. Vuelve
   * a la pantalla de espera, que no afirma nada.
   */
  private programarLimpieza(): void {
    if (this.limpiezaId) {
      clearTimeout(this.limpiezaId);
    }
    this.vueltaLimpieza.update((n) => n + 1);
    this.limpiezaId = setTimeout(() => {
      this.producto.set(null);
      this.escaneadaId.set(null);
      this.elegidaId.set(null);
      this.error.set(null);
      this.olvidarImagenes();
    }, MS_ANTES_DE_LIMPIAR);
  }

  /**
   * Pide las fotos aparte: el precio no espera por ellas.
   *
   * La suscripción anterior se corta antes de pedir otra. Si no, las fotos
   * de un producto lento llegan cuando ya se escaneó el siguiente y se
   * muestran con el precio equivocado.
   */
  private cargarImagenes(producto: Producto): void {
    this.olvidarImagenes();
    if (producto.id == null) {
      return;
    }
    this.imagenesSub = this.busqueda
      .imagenesDePresentaciones(Number(producto.id))
      .subscribe((imagenes) => this.imagenes.set(imagenes));
  }

  private olvidarImagenes(): void {
    this.imagenesSub?.unsubscribe();
    this.imagenesSub = null;
    this.imagenes.set(sinImagenes());
    this.conversionSub?.unsubscribe();
    this.conversionSub = null;
    this.convertidos.set(new Map());
    this.convirtiendo.set(false);
  }

  /**
   * Los precios de las presentaciones en todas las monedas, por id de
   * presentación. Una consulta por moneda de origen: un producto puede tener la
   * unidad en guaraníes y la caja en dólares. Nunca falla: lo que el central no
   * pudo convertir, falta.
   */
  private convertir(
    lista: readonly Presentacion[],
    grupos: readonly GrupoOrigen[],
  ): Observable<ReadonlyMap<number, PrecioConvertido[]>> {
    if (grupos.length === 0) {
      return of(new Map());
    }
    return forkJoin(
      grupos.map((g) =>
        this.conversion.convertirDesde(g.montos, g.monedaOrigenId).pipe(map((filas) => ({ g, filas }))),
      ),
    ).pipe(
      map((resultados) => {
        const porPresentacion = new Map<number, PrecioConvertido[]>();
        for (const { g, filas } of resultados) {
          g.indices.forEach((indice, j) => {
            porPresentacion.set(
              Number(lista[indice].id),
              filas.flatMap(({ moneda, decimales, montos }) => {
                const monto = montos[j];
                return monto == null ? [] : [{ moneda, decimales, monto }];
              }),
            );
          });
        }
        return porPresentacion;
      }),
    );
  }

  /** La moneda propia del precio de la presentación; `null` = la de la empresa. */
  private monedaPropiaDe(p: Presentacion | null): Moneda | null {
    const precioId = precioConIdEscogido(p)?.id;
    const leida = this.monedasDelProducto().get(String(precioId));
    return leida !== undefined ? leida : this.precioMoneda.monedaDe(precioId);
  }

  /**
   * El cliente toca otra presentación en la tira.
   *
   * Reinicia la cuenta de limpieza: alguien que está comparando la unidad
   * con el pack no puede quedarse sin ficha a mitad de camino.
   */
  elegir(p: Presentacion): void {
    this.elegidaId.set(p.id ?? null);
    this.programarLimpieza();
  }

  private imagen(p: Presentacion): string | null {
    if (p.id == null) {
      return null;
    }
    const { medianas, miniaturas } = this.imagenes();
    return medianas.get(Number(p.id)) ?? miniaturas.get(Number(p.id)) ?? null;
  }

  salir(): void {
    this.saliendo = true;
    this.cancelarRearme();
    void this.router.navigate(['/inicio']);
  }
}

/** Solo las que tienen precio: una sin precio no responde la pregunta. */
function conPrecio(producto: Producto | null): Presentacion[] {
  return (producto?.presentaciones ?? []).filter((p) => precioDe(p) != null);
}
