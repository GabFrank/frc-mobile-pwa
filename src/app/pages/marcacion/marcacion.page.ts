import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import { AuthService } from 'src/app/core/auth/auth.service';
import { GeoService, Posicion } from 'src/app/core/dispositivo/geo.service';
import { DatosService } from 'src/app/core/graphql/datos.service';
import { IncorporarEmbeddingMarcacionGQL } from 'src/app/graphql/personas/usuario/graphql/incorporarEmbeddingMarcacion';
import {
  DatosVerificacion,
  ResultadoVerificacion,
  VerificacionFacialDialogComponent,
} from './verificacion-facial-dialog.component';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';
import { Sucursal } from 'src/app/domains/empresarial/sucursal/sucursal.model';
import {
  AccionMarcacionPendiente,
  EstadoMarcacionUsuario,
  Marcacion,
  MarcacionInput,
  MetodoMarcacion,
  momentoDeMarcacion,
  TipoMarcacion,
} from 'src/app/domains/marcacion/marcacion.model';
import { convertMsToTime, fechaLegible } from 'src/app/generic/utils/dateUtils';
import { formatearCantidad } from 'src/app/generic/utils/moneda.util';
import { EstadoErrorComponent } from 'src/app/shared/estados-ui/estado-error.component';
import { EstadoVacioComponent } from 'src/app/shared/estados-ui/estado-vacio.component';
import { SkeletonComponent } from 'src/app/shared/estados-ui/skeleton.component';
import { DatoComponent } from 'src/app/shared/layout/dato.component';
import { PaginaComponent } from 'src/app/shared/layout/pagina.component';
import { SeccionComponent } from 'src/app/shared/layout/seccion.component';
import { DeteccionSucursalService } from './deteccion-sucursal.service';
import { DISTANCIA_MAXIMA_M, estaLejos, SucursalDetectada } from './deteccion-sucursal.util';
import { MarcacionService } from './marcacion.service';

/** Qué texto lleva el botón según lo que el backend diga que falta. */
const ETIQUETAS: Readonly<Record<AccionMarcacionPendiente, string>> = {
  [AccionMarcacionPendiente.ENTRADA]: 'Marcar entrada',
  [AccionMarcacionPendiente.SALIDA]: 'Marcar salida',
  [AccionMarcacionPendiente.RETORNO_ALMUERZO]: 'Volver del almuerzo',
  [AccionMarcacionPendiente.SALIDA_DEFINITIVA]: 'Marcar salida',
};

/**
 * Cuántas veces se toma la posición en una misma marcación antes de rendirse.
 *
 * Sin tope, «Reintentar» en un lugar sin señal es un bucle del que solo se
 * sale cancelando.
 */
export const TOMAS_MAXIMAS = 3;

/**
 * Cuánto vale un rostro ya verificado mientras se resuelve la ubicación.
 *
 * Los diálogos de reintento pueden quedar abiertos lo que el usuario quiera,
 * y la marcación se guarda como facial: pasado este tiempo la cara que se
 * verificó ya no dice quién tiene el teléfono en la mano.
 */
export const VIGENCIA_ROSTRO_MS = 120_000;

/** Los títulos de los dos diálogos que pueden salir al tomar la posición. */
export const TITULO_SIN_UBICACION = 'No se pudo obtener la ubicación';
export const TITULO_CAMBIO_SUCURSAL = 'Cambió la sucursal detectada';

/**
 * Marcar entrada y salida, con validación de ubicación.
 *
 * ⚠️ **Se ofrece solo lo que el backend habilita.** Mostrar entrada y salida
 * a la vez permite dos entradas seguidas. La excepción es la primera salida
 * del día: ahí el central habilita `puedeMarcarSalida` **y**
 * `puedeMarcarSalidaAlmuerzo` a la vez —la acción `SALIDA` es ambigua a
 * propósito— y quién elige es el funcionario, con `esSalidaAlmuerzo`. Ver
 * {@link puedeElegirSalida}.
 *
 * ⚠️ **Más lejos de `DISTANCIA_MAXIMA_M` (80 m) no se marca.** No hay
 * «Marcar igual»: se ofrece volver a tomar la ubicación y nada más. El central
 * valida lo mismo, así que saltearse esta pantalla no sirve. `precisionGps` y
 * `distanciaSucursalMetros` siguen viajando como evidencia.
 * Tampoco se marca con una lectura peor que `PRECISION_DESCARTE_M`: esa no
 * dice dónde está nadie.
 *
 * ⚠️ **La sucursal sale de la posición, no de una lista.** Mientras se elegía
 * de un desplegable, la distancia no medía nada: alcanzaba con seleccionar la
 * sucursal donde uno *dice* estar, y el aviso de «estás lejos» no aparecía
 * nunca. Por eso **sin posición no se marca**: caer en silencio a la sucursal
 * de la sesión reabriría el mismo agujero por la puerta de atrás —bastaría
 * con negar el permiso de ubicación—. Ver la issue #15.
 */
@Component({
  selector: 'frc-marcacion',
  standalone: true,
  imports: [
    PaginaComponent,
    SeccionComponent,
    DatoComponent,
    SkeletonComponent,
    EstadoErrorComponent,
    EstadoVacioComponent,
    MatButtonModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <frc-pagina titulo="Marcación" [conVolver]="true">
      @if (accion(); as a) {
        <div acciones>
          @if (puedeElegirSalida()) {
            <button matButton [disabled]="!puedeMarcar()" (click)="marcar(true)">
              {{ enCurso() === true ? 'Marcando…' : 'Salir a almorzar' }}
            </button>
          }
          <button matButton="filled" [disabled]="!puedeMarcar()" (click)="marcar(false)">
            {{ enCurso() === false ? 'Marcando…' : ETIQUETAS[a] }}
          </button>
        </div>
      }

      @if (cargando()) {
        <frc-skeleton [cantidad]="3" />
      } @else if (error()) {
        <frc-estado-error [detalle]="error()!" (reintentar)="cargar()" />
      } @else {
        <frc-seccion titulo="Dónde estás" [panel]="true">
          @switch (deteccion()) {
            @case ('buscando') {
              <frc-dato etiqueta="Sucursal" [valor]="progreso()?.mensaje ?? 'Buscando tu ubicación…'" />
            }
            @case ('ok') {
              <frc-dato etiqueta="Sucursal" [valor]="nombreDetectada()" />
              <frc-dato etiqueta="Distancia" [valor]="distanciaLegible()" />
              @if (progreso()?.precisionActual; as p) {
                <frc-dato etiqueta="Precisión" [valor]="'±' + redondear(p) + ' m'" />
              }
            }
            @case ('sin-posicion') {
              <frc-estado-vacio
                titulo="No se pudo obtener la ubicación"
                [detalle]="detalleSinPosicion()"
              />
            }
            @case ('sin-coordenadas') {
              <frc-estado-vacio
                titulo="No se pudo determinar la sucursal"
                detalle="Ninguna sucursal operable tiene sus coordenadas cargadas, así que no hay contra qué comparar. Avisá a sistemas."
              />
            }
          }
          <div class="recalcular">
            <button matButton [disabled]="deteccion() === 'buscando'" (click)="detectar()">
              Recalcular
            </button>
          </div>
        </frc-seccion>

        <frc-seccion titulo="Hoy" [panel]="true">
          <frc-dato etiqueta="Estado" [valor]="resumenEstado()" />
          @if (jornada(); as j) {
            <frc-dato etiqueta="Entrada" [valor]="hora(j.marcacionEntrada)" />
            @if (j.marcacionSalidaAlmuerzo) {
              <frc-dato etiqueta="Salió a almorzar" [valor]="hora(j.marcacionSalidaAlmuerzo)" />
            }
            @if (j.marcacionEntradaAlmuerzo) {
              <frc-dato etiqueta="Volvió" [valor]="hora(j.marcacionEntradaAlmuerzo)" />
            }
            @if (j.marcacionSalida) {
              <frc-dato etiqueta="Salida" [valor]="hora(j.marcacionSalida)" />
            }
            <frc-dato etiqueta="Trabajadas" [valor]="trabajadas()" />
          }
        </frc-seccion>

      }
    </frc-pagina>
  `,
  styles: `
    /* El cuerpo de frc-seccion es una columna flex y estira a sus hijos: sin
       este contenedor el botón ocuparía todo el ancho del panel. */
    .recalcular {
      display: flex;
      justify-content: flex-end;
    }
  `,
})
export class MarcacionPage {
  private readonly servicio = inject(MarcacionService);
  private readonly det = inject(DeteccionSucursalService);
  private readonly geo = inject(GeoService);
  /** Suelta el GPS que encendió esta pantalla, o `null` si está apagado. */
  private soltarGps: (() => void) | null = null;

  private readonly datos = inject(DatosService);
  private readonly incorporarGQL = inject(IncorporarEmbeddingMarcacionGQL);

  /** Lo que devolvió la verificación facial de esta marcación, si hubo. */
  private readonly verificacion = signal<ResultadoVerificacion | null>(null);
  private readonly auth = inject(AuthService);
  private readonly dialogo = inject(DialogoService);
  private readonly notificacion = inject(NotificacionService);

  readonly ETIQUETAS = ETIQUETAS;

  readonly estado = signal<EstadoMarcacionUsuario | null>(null);
  /** Dónde está el dispositivo. La regla vive en el servicio, no acá. */
  readonly deteccion = this.det.estado;
  readonly sucursalDetectada = this.det.sucursal;
  readonly progreso = this.det.progreso;
  readonly distancia = this.det.distancia;
  readonly cargando = signal(true);
  readonly marcando = signal(false);
  /**
   * `esSalidaAlmuerzo` de la marcación en vuelo, o `null` si no hay ninguna.
   *
   * Existe solo para que «Marcando…» aparezca en el botón que se tocó y no
   * en los dos a la vez.
   */
  readonly enCurso = signal<boolean | null>(null);
  readonly error = signal<string | null>(null);

  readonly jornada = computed(() => this.estado()?.jornadaRelevante ?? null);
  readonly accion = computed(() => this.estado()?.accionPendiente ?? null);
  /**
   * `true` cuando el central acepta las dos salidas y la elección es del
   * funcionario: irse a almorzar —la jornada sigue abierta— o cerrar el día.
   *
   * ⚠️ **Se lee de los dos flags, no de la acción.** `accionPendiente` vale
   * `SALIDA` en ese estado, así que deducir el tipo de ahí marcaba siempre
   * salida de almuerzo y dejaba al funcionario obligado a marcar el retorno.
   * Los flags son justamente lo que el central manda para desambiguar.
   */
  readonly puedeElegirSalida = computed(() => {
    const e = this.estado();
    return e?.puedeMarcarSalida === true && e?.puedeMarcarSalidaAlmuerzo === true;
  });
  /** Solo se marca con una sucursal detectada y sin otra marcación en vuelo. */
  readonly puedeMarcar = computed(() => !this.marcando() && this.sucursalDetectada() != null);
  readonly nombreDetectada = computed(() => {
    const s = this.sucursalDetectada();
    return s ? String(s.nombre ?? `Sucursal ${s.id}`) : '—';
  });
  readonly distanciaLegible = computed(() => {
    const m = this.distancia();
    if (m == null) {
      return '—';
    }
    // Cuatro mil metros se lee peor que 4 km, y es la escala en la que uno
    // entiende de una que está en otra sucursal.
    return m >= 1000 ? `${formatearCantidad(m / 1000, 2)} km` : `${this.redondear(m)} m`;
  });
  /**
   * Por qué no hay ubicación.
   *
   * Se prefiere el mensaje del `GeoService` —que distingue el permiso negado
   * del tiempo agotado— antes que un texto propio que diría menos.
   */
  readonly detalleSinPosicion = computed(
    () =>
      this.progreso()?.mensaje ??
      'Revisá que el permiso de ubicación esté dado y que el GPS esté encendido, y tocá Recalcular.',
  );
  readonly resumenEstado = computed(() => {
    const e = this.estado();
    if (!e) {
      return '—';
    }
    if (!e.estaEnJornada) {
      return 'Fuera de jornada';
    }
    // Con las dos salidas habilitadas no «falta» una: hay dos posibles, y
    // anunciar una de las dos empuja a marcar la que no era.
    if (this.puedeElegirSalida() || !e.accionPendiente) {
      return 'En jornada';
    }
    return `En jornada · falta ${ETIQUETAS[e.accionPendiente].toLowerCase()}`;
  });
  readonly trabajadas = computed(() => {
    const min = this.jornada()?.minutosTrabajados;
    return min != null ? convertMsToTime(min * 60_000) : '—';
  });

  /** Número del último pedido de estado: solo se aplica esa respuesta. */
  private pedidoEstado = 0;

  constructor() {
    // ⚠️ **El GPS queda encendido mientras la pantalla está abierta**, desde
    // antes de la primera detección. Así, al tocar «Marcar» ya está estable y
    // las lecturas que llegan durante la verificación facial alcanzan, en vez
    // de despertarlo recién después de la cara y caer en «Ubicación
    // aproximada». Ver `GeoService.mantenerEncendido`.
    this.encenderGps();
    this.cargar();
    this.cargarSucursales();

    // ⚠️ **iOS deja la pantalla viva en segundo plano, a veces por días.** Sin
    // esto, al volver se veía el estado y la ubicación de cuando se abrió, y
    // se ofrecía marcar una acción que el central ya no acepta (28/10).
    //
    // En segundo plano el GPS se apaga: no se usa, gasta batería, y iOS puede
    // dejar el watch muerto sin avisar. Al volver se prende uno nuevo.
    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') {
        this.encenderGps();
        this.alVolverAlFrente();
      } else {
        this.apagarGps();
      }
    };
    document.addEventListener('visibilitychange', alCambiarVisibilidad);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
      this.apagarGps();
    });
  }

  private encenderGps(): void {
    this.soltarGps ??= this.geo.mantenerEncendido();
  }

  private apagarGps(): void {
    this.soltarGps?.();
    this.soltarGps = null;
  }

  /**
   * Pide el estado del día.
   *
   * @param silenciosa Las recargas que nadie pidió —al volver a la app, tras
   *   un rechazo— no avisan ni ponen la pantalla en error: si fallan queda lo
   *   que había. Volver con la red todavía caída es lo normal en iOS, y el
   *   aviso de la recarga taparía el del central (se ve uno solo a la vez).
   */
  cargar(silenciosa = false): void {
    const pedido = ++this.pedidoEstado;
    const usuarioId = this.auth.usuario()?.id;
    if (usuarioId == null) {
      if (!silenciosa) {
        this.error.set('La sesión no tiene usuario.');
        this.cargando.set(false);
      }
      return;
    }
    if (!silenciosa) {
      this.cargando.set(true);
      this.error.set(null);
    }

    const opciones = silenciosa ? { notificarError: false, mostrarCarga: false } : undefined;
    this.servicio.estado(usuarioId, opciones).subscribe({
      next: (estado) => {
        if (pedido !== this.pedidoEstado) {
          return;
        }
        this.estado.set(estado ?? null);
        this.error.set(null);
        this.cargando.set(false);
      },
      error: (err: Error) => {
        if (pedido !== this.pedidoEstado) {
          return;
        }
        this.cargando.set(false);
        if (silenciosa && this.estado()) {
          return;
        }
        this.error.set(err.message);
      },
    });
  }

  /**
   * La app volvió al frente: el estado y la ubicación pueden tener días.
   *
   * ⚠️ **No con una marcación en curso.** `detectar()` borra la posición al
   * empezar, y `marcar()` lee la suya después de su propio `detectar()`: una
   * detección cruzada la dejaría sin posición. Tampoco se apila sobre una
   * detección que ya está buscando, ni pisa una carga normal en vuelo: una
   * recarga silenciosa que fallara después la dejaría sin aplicar.
   */
  private alVolverAlFrente(): void {
    if (this.enCurso() != null || this.marcando()) {
      return;
    }
    if (!this.cargando()) {
      this.cargar(true);
    }
    if (this.det.estado() !== 'buscando') {
      void this.det.detectar();
    }
  }

  private cargarSucursales(): void {
    this.det.cargar(() => this.notificacion.warn('No se pudieron cargar las sucursales.'));
  }

  /** **Recalcular**: vuelve a tomar la posición. */
  detectar(): Promise<unknown> {
    return this.det.detectar();
  }

  /**
   * La hora de una marcación, sin elegir el campo por el tipo: una salida
   * marcada desde la PWA la tiene en `fechaEntrada`. Ver `momentoDeMarcacion`.
   */
  hora(m: Marcacion | undefined): string {
    return fechaLegible(momentoDeMarcacion(m)) ?? '—';
  }

  redondear(n: number): string {
    return formatearCantidad(n, 0);
  }

  /**
   * Toma la posición, calcula la distancia y guarda la marcación.
   *
   * La sucursal tiene que tener coordenadas cargadas para poder medir; si no
   * las tiene, se marca igual y la distancia queda sin dato — que es
   * información honesta, no un cero engañoso.
   */
  /**
   * Verifica el rostro contra la galería propia, si la persona tiene una.
   *
   * ⚠️ **No bloquea a quien todavía no enroló.** Hacerlo obligatorio de golpe
   * dejaría sin marcar a toda la gente que hoy marca sin rostro, que es
   * casi toda. Cuando el enrolamiento esté repartido, esto pasa a exigirse.
   */
  private async verificarRostro(usuarioId: number): Promise<boolean> {
    const resultado = await this.dialogo.abrir<
      VerificacionFacialDialogComponent,
      DatosVerificacion,
      ResultadoVerificacion | null
    >(VerificacionFacialDialogComponent, { usuarioId });

    if (resultado) {
      // Se guarda para mandarlo con la marcación: el central incorpora los
      // embeddings buenos a la galería y así el reconocimiento mejora con el
      // uso, en vez de quedarse con las cinco fotos del primer día.
      this.verificacion.set(resultado);
      return true;
    }

    // Cancelar o no tener rostro cargado no es un error: se ofrece marcar
    // igual, y queda registrado que fue sin verificación facial.
    this.verificacion.set(null);
    return this.dialogo.confirmar({
      titulo: 'Sin verificación facial',
      mensaje: 'No se verificó tu rostro. ¿Querés marcar igual?',
      confirmar: 'Marcar igual',
    });
  }

  /**
   * @param esSalidaAlmuerzo Qué salida se está marcando, cuando hay elección.
   *   Irrelevante en una entrada: `AlmuerzoProcessor.handleEntrada()` del
   *   central ignora el flag y decide por posición —si ya hay entrada y hay
   *   salida de almuerzo sin retorno, es el retorno—. Solo pesa en la
   *   salida, que es donde decide si la jornada cierra.
   */
  async marcar(esSalidaAlmuerzo: boolean): Promise<void> {
    const usuarioId = this.auth.usuario()?.id;
    const accion = this.accion();
    const alAbrir = this.sucursalDetectada();
    if (usuarioId == null || !accion || !alAbrir?.id) {
      this.notificacion.warn('Todavía no se sabe en qué sucursal estás. Tocá Recalcular.');
      return;
    }
    this.enCurso.set(esSalidaAlmuerzo);

    // Toda salida sin marcar apaga las dos señales acá, y no a mano en cada
    // rama: si `marcando` queda en true el botón dice «Marcando…» para
    // siempre y hay que recargar la app.
    let enviada = false;
    try {
      // Quién sos, antes de dónde estás. Son dos preguntas independientes y
      // se hacen en ese orden porque la cara es la que puede fallar por gusto
      // del usuario —cancelar, no tener rostro cargado— y no tiene sentido
      // esperar el GPS para descubrirlo.
      if (!(await this.verificarRostro(usuarioId))) {
        return;
      }
      const verificadoEn = Date.now();

      this.marcando.set(true);

      // Lejos no se marca: solo se ofrece volver a ubicar, que es lo que
      // arregla una lectura mala. El rostro ya verificado no se pierde.
      let toma = await this.tomarPosicion(alAbrir);
      while (toma && estaLejos(toma.detectada.metros)) {
        const reintentar = await this.dialogo.confirmar({
          titulo: 'Estás fuera de la sucursal',
          mensaje: `La ubicación da ${Math.round(toma.detectada.metros)} m de ${this.nombreDe(toma.detectada.sucursal)} (±${Math.round(toma.posicion.precision)} m). Solo se puede marcar a ${DISTANCIA_MAXIMA_M} m o menos. No se marcó nada.`,
          confirmar: 'Volver a ubicar',
        });
        if (!reintentar) {
          return;
        }
        toma = await this.tomarPosicion(alAbrir);
      }
      if (!toma) {
        return;
      }
      const { detectada, posicion } = toma;

      // Se mira al final, después de todos los diálogos: cualquiera de ellos
      // puede haber quedado abierto el tiempo que sea.
      if (this.verificacion() && Date.now() - verificadoEn > VIGENCIA_ROSTRO_MS) {
        this.verificacion.set(null);
        this.notificacion.warn(
          'Pasó demasiado tiempo desde que se verificó tu rostro. No se marcó nada; volvé a marcar.',
        );
        return;
      }

      this.enviar(usuarioId, accion, detectada.sucursal, posicion, detectada.metros, esSalidaAlmuerzo);
      // Recién acá: si `enviar` tirara antes de suscribirse, el `finally`
      // tiene que apagar las señales igual.
      enviada = true;
    } finally {
      if (!enviada) {
        this.marcando.set(false);
        this.enCurso.set(null);
      }
    }
  }

  private nombreDe(sucursal: Sucursal): string {
    return String(sucursal.nombre ?? `Sucursal ${sucursal.id}`);
  }

  /**
   * La posición del momento de marcar, y la sucursal que le corresponde.
   *
   * ⚠️ **La posición se vuelve a tomar acá.** La de la apertura sirvió para
   * decir dónde estás y habilitar el botón; entre eso y el toque pueden pasar
   * minutos. Lo que se guarda como evidencia tiene que ser del momento en que
   * se marcó, no de cuando se abrió la pantalla.
   *
   * ⚠️ **Lo que sale mal se dice en un diálogo, y el rostro no se pierde.**
   * Antes era un cartel pasajero que llegaba después de la verificación
   * facial: la persona veía que «cargaba normal» y no se guardaba nada, y al
   * reintentar tenía que mostrar la cara otra vez. Pasó en bodega el
   * 06/10/2026.
   *
   * Devuelve `null` cuando no hay que marcar. **Nunca devuelve la sucursal de
   * la apertura si la posición del momento dice otra.**
   */
  private async tomarPosicion(
    alAbrir: Sucursal,
  ): Promise<{ detectada: SucursalDetectada<Sucursal>; posicion: Posicion } | null> {
    for (let toma = 1; ; toma++) {
      const detectada = await this.det.detectar();
      const posicion = this.det.posicion();
      const quedanTomas = toma < TOMAS_MAXIMAS;

      if (!detectada || !posicion) {
        // Faltan las coordenadas de las sucursales, no la posición: volver a
        // tomarla no cambia nada.
        if (this.deteccion() === 'sin-coordenadas') {
          this.notificacion.warn('No se pudo determinar la sucursal. No se marcó nada.');
          return null;
        }
        if (!quedanTomas) {
          this.notificacion.warn('No se pudo obtener la ubicación. No se marcó nada.');
          return null;
        }
        const reintentar = await this.dialogo.confirmar({
          titulo: TITULO_SIN_UBICACION,
          mensaje: `${this.detalleSinPosicion()} Todavía no se marcó nada.`,
          confirmar: 'Reintentar',
        });
        if (!reintentar) {
          return null;
        }
        continue;
      }

      if (String(detectada.sucursal.id) === String(alAbrir.id)) {
        return { detectada, posicion };
      }

      // La más cercana ya no es la de la apertura: o la persona se movió, o
      // una de las dos lecturas fue mala. El nombre de la anterior sale de lo
      // detectado al abrir; la señal de la pantalla ya muestra la nueva.
      const nueva = this.nombreDe(detectada.sucursal);
      const detalle = `Al abrir la pantalla figurabas en ${this.nombreDe(alAbrir)}. Ahora la ubicación da ${nueva}, a ${Math.round(detectada.metros)} m (±${Math.round(posicion.precision)} m).`;

      // Lejos de la nueva no se ofrece marcar ahí: sería guardar con dos
      // confirmaciones seguidas una sucursal de la que hay motivos para dudar.
      if (estaLejos(detectada.metros)) {
        if (!quedanTomas) {
          this.notificacion.warn(
            `La ubicación da ${nueva}, demasiado lejos para marcar ahí. No se marcó nada.`,
          );
          return null;
        }
        const reintentar = await this.dialogo.confirmar({
          titulo: TITULO_CAMBIO_SUCURSAL,
          mensaje: `${detalle} Queda demasiado lejos para marcar ahí. Todavía no se marcó nada.`,
          confirmar: 'Volver a ubicar',
        });
        if (!reintentar) {
          return null;
        }
        continue;
      }

      const marcarAhi = await this.dialogo.confirmar({
        titulo: TITULO_CAMBIO_SUCURSAL,
        mensaje: detalle,
        confirmar: `Marcar en ${nueva}`,
      });
      return marcarAhi ? { detectada, posicion } : null;
    }
  }

  /**
   * Suma el rostro de esta marcación a la galería del usuario.
   *
   * Es lo que hace que el reconocimiento **mejore con el uso** en vez de
   * quedarse con las cinco fotos del día del enrolamiento: la persona cambia
   * de peinado, de anteojos, de luz. El central decide si lo incorpora — por
   * eso se le manda el `score` y no se insiste si dice que no.
   *
   * ⚠️ **No bloquea ni avisa.** La marcación ya quedó registrada; que la
   * galería no se enriquezca es una mejora perdida, no un fallo que le
   * importe a quien está fichando.
   */
  private incorporarRostro(usuarioId: number): void {
    const verificacion = this.verificacion();
    if (!verificacion) {
      return;
    }
    this.verificacion.set(null);

    this.datos
      .mutar<unknown>(
        this.incorporarGQL,
        { usuarioId, embedding: verificacion.embedding, score: verificacion.score },
        { mostrarCarga: false, notificarError: false },
      )
      .subscribe({ error: () => undefined });
  }

  private enviar(
    usuarioId: number,
    accion: AccionMarcacionPendiente,
    sucursal: Sucursal,
    posicion: Posicion,
    metros: number,
    esSalidaAlmuerzo: boolean,
  ): void {
    // Solo ENTRADA y SALIDA existen como tipo; el matiz de almuerzo va en
    // `esSalidaAlmuerzo`, que es lo que evita que la jornada se parta en dos.
    const esSalida =
      accion === AccionMarcacionPendiente.SALIDA ||
      accion === AccionMarcacionPendiente.SALIDA_DEFINITIVA;

    // Con qué método se identificó a la persona. Es lo que después permite
    // distinguir un falso positivo de un olvido; ver el #217 del central.
    const verificacion = this.verificacion();

    const input: MarcacionInput = {
      usuarioId,
      sucursalId: Number(sucursal.id),
      tipo: esSalida ? TipoMarcacion.SALIDA : TipoMarcacion.ENTRADA,
      esSalidaAlmuerzo,
      metodoRegistro: verificacion ? MetodoMarcacion.FACIAL_1A1 : MetodoMarcacion.MANUAL,
      similitudFacial: verificacion?.similitudCentral,
      margenSegundoCandidato: verificacion?.margen ?? undefined,
      latitud: posicion.latitud,
      longitud: posicion.longitud,
      precisionGps: posicion.precision,
      distanciaSucursalMetros: metros,
      deviceInfo: navigator.userAgent,
    };

    this.marcando.set(true);
    this.servicio.guardar(input).subscribe({
      next: () => {
        this.marcando.set(false);
        this.enCurso.set(null);
        this.notificacion.ok('Marcación registrada.');
        this.incorporarRostro(usuarioId);
        this.cargar();
      },
      error: (err: Error) => {
        this.marcando.set(false);
        this.enCurso.set(null);
        this.notificacion.danger(err.message);
        // Un error no quiere decir que no se guardó: la respuesta pudo
        // perderse con la marcación ya hecha (28/10). Sin recargar, la
        // pantalla volvía a ofrecer lo mismo y el central lo rechazaba.
        this.cargar(true);
      },
    });
  }
}
