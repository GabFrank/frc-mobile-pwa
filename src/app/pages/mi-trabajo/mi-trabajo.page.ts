import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatTabsModule } from '@angular/material/tabs';
import { firstValueFrom } from 'rxjs';

import { AuthService } from 'src/app/core/auth/auth.service';
import { PdfService } from 'src/app/core/ui/pdf.service';
import { PERMISOS } from 'src/app/domains/personas/roles/permisos';
import { RoleService } from 'src/app/domains/personas/roles/role.service';
import {
  Jornada,
  MisDatos,
  MotivoVale,
  Recibo,
  hayRespuestaNueva,
  idsRespondidas,
  ResumenRrhh,
  SolicitudFuncionario,
  SolicitudFuncionarioInput,
  TIPOS_SOLICITUD,
  Vacacion,
  VacacionPeriodo,
  Vale,
} from 'src/app/domains/rrhh/rrhh.model';
import { convertMsToTime, fechaLegible } from 'src/app/generic/utils/dateUtils';
import { generateUUID } from 'src/app/generic/utils/string-utils';
import { CardComponent } from 'src/app/shared/card/card.component';
import { EstadoChipComponent } from 'src/app/shared/estado/estado-chip.component';
import { EstadoErrorComponent } from 'src/app/shared/estados-ui/estado-error.component';
import { EstadoVacioComponent } from 'src/app/shared/estados-ui/estado-vacio.component';
import { SkeletonComponent } from 'src/app/shared/estados-ui/skeleton.component';
import { ImporteComponent } from 'src/app/shared/importe/importe.component';
import { DatoComponent } from 'src/app/shared/layout/dato.component';
import { PaginaComponent } from 'src/app/shared/layout/pagina.component';
import { SeccionComponent } from 'src/app/shared/layout/seccion.component';
import { DatosDialogComponent, DatosDialogData } from './datos-dialog.component';
import { PedidoDialogComponent } from './pedido-dialog.component';
import { RrhhService, TAMANO_PAGINA } from './rrhh.service';
import {
  SolicitudData,
  SolicitudDialogComponent,
  SolicitudResultado,
  TipoSolicitud,
} from './solicitud-dialog.component';
import { DialogoService } from 'src/app/core/ui/dialogo.service';

type Segmento = 'recibos' | 'vales' | 'vacaciones' | 'marcaciones' | 'solicitudes';

// El orden sigue la frecuencia de consulta: la marcación se mira todos los
// días, las vacaciones un par de veces al año.
const SEGMENTOS: readonly { clave: Segmento; etiqueta: string }[] = [
  { clave: 'marcaciones', etiqueta: 'Marcación' },
  { clave: 'vales', etiqueta: 'Vales' },
  { clave: 'recibos', etiqueta: 'Recibos' },
  { clave: 'vacaciones', etiqueta: 'Vacaciones' },
  { clave: 'solicitudes', etiqueta: 'Solicitudes' },
];

/**
 * Autoservicio de RRHH: el funcionario consulta lo suyo y hace solicitudes.
 *
 * **Carga por segmento, no todo junto.** Solo se consulta la pestaña activa,
 * y una vez consultada queda en caché hasta que se recarga a mano. Abrir la
 * pantalla dispara una query, no cinco — el patrón viene del repo anterior
 * y vale la pena conservarlo.
 */
@Component({
  selector: 'frc-mi-trabajo',
  standalone: true,
  imports: [
    PaginaComponent,
    SeccionComponent,
    DatoComponent,
    CardComponent,
    ImporteComponent,
    EstadoChipComponent,
    SkeletonComponent,
    EstadoVacioComponent,
    EstadoErrorComponent,
    MatTabsModule,
    MatButtonModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* El slot va a todo el ancho y alinea a la derecha: es para botones. */
    .motivo { width: 100%; overflow-wrap: anywhere; }
    .detalle { overflow-wrap: anywhere; white-space: pre-line; }
    .aprobar { --mat-button-text-label-text-color: var(--on-brand); }
    /*
      La barra reparte el ancho entre sus hijos, pero el botón de Material
      trae ancho automático: sin esto queda chico dentro de su celda.
    */
    .mas { align-self: center; margin-top: var(--sp-3); }
    /* Punto de novedades: el mismo del menú de Cuenta (shell). */
    .marco { position: relative; }
    .punto {
      position: absolute;
      top: 0;
      right: calc(-1 * var(--sp-2));
      width: var(--sp-2);
      height: var(--sp-2);
      border-radius: var(--radius-full);
      background: var(--danger-fill);
    }
  `,
  template: `
    <frc-pagina titulo="Mi trabajo" [conVolver]="true" [conEscaner]="false">
      @if (puedeAprobar()) {
        <button accionBarra matButton class="aprobar" (click)="irAAprobaciones()">
          Aprobaciones
        </button>
      }

      @if (resumen(); as r) {
        <frc-seccion titulo="Resumen" [panel]="true">
          <frc-dato etiqueta="Saldo de vacaciones" [valor]="dias(r.saldoVacacionesDias)" />
          <frc-dato etiqueta="Vales pendientes">
            <frc-importe [valor]="r.valesPendientesMonto ?? 0" moneda="Guaraní" simbolo="₲" />
          </frc-dato>
          @if (r.ultimoReciboPeriodo) {
            <frc-dato [etiqueta]="'Último recibo · ' + r.ultimoReciboPeriodo">
              <frc-importe [valor]="r.ultimoReciboNeto ?? 0" moneda="Guaraní" simbolo="₲" />
            </frc-dato>
          }
        </frc-seccion>
      }

      <mat-tab-group
        [selectedIndex]="indice()"
        (selectedIndexChange)="cambiarSegmento($event)"
        animationDuration="120ms"
      >
        @for (s of segmentos; track s.clave) {
          <mat-tab [aria-label]="conNovedad(s.clave) ? s.etiqueta + ', con novedades' : s.etiqueta">
            <ng-template mat-tab-label>
              <span class="marco">
                {{ s.etiqueta }}
                @if (conNovedad(s.clave)) { <span class="punto" aria-hidden="true"></span> }
              </span>
            </ng-template>
          </mat-tab>
        }
      </mat-tab-group>

      @if (cargando()) {
        <frc-skeleton [cantidad]="3" />
      } @else if (error()) {
        <frc-estado-error [detalle]="error()!" (reintentar)="cargarSegmento(true)" />
      } @else {
        @switch (segmento()) {
          @case ('recibos') {
            @for (r of recibos(); track r.id) {
              <frc-card
                [titulo]="r.periodo ?? 'Recibo ' + r.id"
                [subtitulo]="r.fechaPago ? 'Pagado el ' + fecha(r.fechaPago) : 'Sin fecha de pago'"
                icono="documento"
                (abrir)="verRecibo(r)"
              >
                <frc-estado-chip pie enumerado="LiquidacionSueldoEstado" [valor]="r.estado ?? null" />
                <frc-importe aparte [valor]="r.totalNeto ?? 0" moneda="Guaraní" simbolo="₲" />
              </frc-card>
            } @empty {
              <frc-estado-vacio
                titulo="No tenés recibos"
                detalle="Aparecen acá cuando el sueldo ya fue pagado. Una liquidación aprobada pero sin pagar todavía no se muestra."
                icono="documento"
              />
            }
          }

          @case ('vales') {
            @for (v of vales(); track v.id) {
              <frc-card
                titulo="Vale"
                [subtitulo]="fecha(v.fecha) ?? ''"
                icono="dinero"
                [clickable]="false"
              >
                @if ((v.montoSolicitado ?? 0) > (v.monto ?? 0)) {
                  <div pie>
                    Pediste <frc-importe [valor]="v.montoSolicitado!" moneda="Guaraní" simbolo="₲" />
                  </div>
                }
                @if (v.motivoRechazo) {
                  <div botonera class="motivo"><strong>Motivo:</strong> {{ v.motivoRechazo }}</div>
                }
                <frc-importe aparte [valor]="v.monto ?? 0" moneda="Guaraní" simbolo="₲" />
                <frc-estado-chip
                  aparte
                  enumerado="ValeEstado"
                  [valor]="v.estado ?? null"
                  [etiqueta]="v.motivoRechazo ? 'Rechazado' : null"
                  tono="danger"
                />
              </frc-card>
            } @empty {
              <frc-estado-vacio
                titulo="No tenés vales"
                detalle="Solicitá un vale con el botón de abajo."
                icono="dinero"
              />
            }
          }

          @case ('vacaciones') {
            @for (v of vacaciones(); track v.id) {
              <frc-card
                [titulo]="'Año de servicio ' + (v.anioServicio ?? '—')"
                [subtitulo]="disponibles(v) + ' disponibles de ' + (v.diasGenerados ?? 0)"
                icono="reloj"
                [clickable]="false"
              />
            }
            @for (p of pedidosVacacion(); track p.id) {
              <frc-card
                titulo="Pedido de vacaciones"
                [subtitulo]="rango(p.fechaDesde, p.fechaHasta)"
                icono="calendario"
                [clickable]="false"
              >
                <frc-estado-chip aparte enumerado="VacacionPeriodoEstado" [valor]="p.estado ?? null" />
              </frc-card>
            }
            @if (!vacaciones().length && !pedidosVacacion().length) {
              <frc-estado-vacio
                titulo="Sin saldo vacacional"
                detalle="El saldo se genera al cumplir años de servicio."
                icono="reloj"
              />
            }
          }

          @case ('solicitudes') {
            @for (s of solicitudes(); track s.id) {
              <frc-card
                [titulo]="nombreTipo(s)"
                [subtitulo]="fecha(s.creadoEn) ?? ''"
                icono="documento"
                [clickable]="false"
              >
                <div pie class="detalle">
                  @if (s.fechaDesde) {
                    <div>{{ rango(s.fechaDesde, s.fechaHasta) }}</div>
                  }
                  {{ s.detalle }}
                </div>
                @if (s.respuesta) {
                  <div botonera class="motivo"><strong>Respuesta:</strong> {{ s.respuesta }}</div>
                }
                <frc-estado-chip aparte enumerado="SolicitudFuncionarioEstado" [valor]="s.estado ?? null" />
              </frc-card>
            } @empty {
              <frc-estado-vacio
                titulo="No pediste nada"
                detalle="Uniforme, constancia, permiso, cambio de horario o un reclamo de marcación: pedilo con el botón de abajo."
                icono="documento"
              />
            }
          }

          @case ('marcaciones') {
            @for (j of marcaciones(); track j.id) {
              <frc-card
                [titulo]="fecha(j.fecha) ?? 'Sin fecha'"
                [subtitulo]="detalleJornada(j)"
                icono="reloj"
                [clickable]="false"
              >
                <!-- Sin estado no hay chip: uno vacío ocupa lugar sin decir nada. -->
                @if (j.estado) {
                  <frc-estado-chip pie enumerado="EstadoJornada" [valor]="j.estado" />
                }
              </frc-card>
            } @empty {
              <frc-estado-vacio
                titulo="Sin marcaciones"
                detalle="Aparecen acá una vez que el sistema consolida el día."
                icono="reloj"
              />
            }

          }
        }

        @if (hayMas()) {
          <button matButton="outlined" class="mas" [disabled]="cargandoMas()" (click)="cargarMas()">
            {{ cargandoMas() ? 'Cargando…' : 'Cargar más' }}
          </button>
        }
      }

      @if (accion(); as a) {
        <div acciones>
          <button matButton="filled" [disabled]="preparando()" (click)="accionar(a.tipo)">
            {{ a.etiqueta }}
          </button>
        </div>
      }
    </frc-pagina>
  `,
})
export class MiTrabajoPage {
  private readonly rrhh = inject(RrhhService);
  private readonly auth = inject(AuthService);
  private readonly roleService = inject(RoleService);
  private readonly pdf = inject(PdfService);
  private readonly dialogo = inject(DialogoService);
  private readonly router = inject(Router);

  readonly segmentos = SEGMENTOS;

  readonly resumen = signal<ResumenRrhh | null>(null);
  readonly recibos = signal<Recibo[]>([]);
  readonly vales = signal<Vale[]>([]);
  readonly vacaciones = signal<Vacacion[]>([]);
  readonly marcaciones = signal<Jornada[]>([]);
  readonly solicitudes = signal<SolicitudFuncionario[]>([]);
  /** Algún pedido fue respondido desde la última vez que se abrió Solicitudes. */
  readonly novedadSolicitudes = signal(false);
  /** Si tocaron una pestaña, la novedad no los cambia de lugar. */
  private eligioPestana = false;
  readonly pedidosVacacion = signal<VacacionPeriodo[]>([]);

  readonly indice = signal(0);
  readonly segmento = computed<Segmento>(() => SEGMENTOS[this.indice()]!.clave);
  readonly cargando = signal(true);
  readonly error = signal<string | null>(null);

  /** Segmentos ya traídos: no se vuelve a consultar al cambiar de pestaña. */
  private readonly traidos = new Set<Segmento>();

  /**
   * Página actual de cada lista paginada.
   *
   * Vacaciones queda afuera: es un registro por año de servicio, así que ni
   * una carrera entera llena una página.
   */
  private readonly pagina: Record<'marcaciones' | 'recibos' | 'vales' | 'solicitudes', number> = {
    marcaciones: 0,
    recibos: 0,
    vales: 0,
    solicitudes: 0,
  };

  /**
   * Si el segmento activo puede tener más filas.
   *
   * Se deduce de que la última página haya venido completa: el central
   * devuelve una lista, no un `Page`, así que no hay total con el que
   * comparar. El costo es una consulta de más cuando el total es múltiplo
   * exacto del tamaño de página.
   */
  readonly hayMas = signal(false);
  /** Lo que vale `hayMas` en cada pestaña: al volver a una ya traída se restaura. */
  private readonly masPorSegmento = new Map<Segmento, boolean>();
  readonly cargandoMas = signal(false);

  /** Mientras se consulta antes de abrir el pedido: dos toques no abren dos. */
  readonly preparando = signal(false);

  /**
   * El vale que se mandó y no se sabe si llegó.
   *
   * Repetir el mismo pedido usa la misma clave, y el central devuelve el vale
   * que ya creó en vez de crear otro.
   */
  private valeSinConfirmar: { pedido: SolicitudResultado; clave: string } | null = null;

  /** La acción del pie depende del segmento: no hay una sola para toda la pantalla. */
  readonly accion = computed<{ tipo: TipoSolicitud | 'pedido'; etiqueta: string } | null>(() => {
    switch (this.segmento()) {
      case 'vales':
        return { tipo: 'vale', etiqueta: 'Solicitar vale' };
      case 'vacaciones':
        return { tipo: 'vacacion', etiqueta: 'Solicitar vacaciones' };
      case 'solicitudes':
        return { tipo: 'pedido', etiqueta: 'Nueva solicitud' };
      default:
        return null;
    }
  });

  constructor() {
    this.cargarResumen();
    this.cargarSegmento();
    this.buscarNovedades();
  }

  conNovedad(clave: Segmento): boolean {
    return clave === 'solicitudes' && this.novedadSolicitudes();
  }

  /** Lo visto se guarda por usuario: el teléfono puede ser compartido. */
  private claveVistas(): string | null {
    const id = this.auth.usuario()?.id;
    return id == null ? null : 'frc.solicitudes-vistas.' + id;
  }

  private vistas(): string[] {
    const clave = this.claveVistas();
    try {
      const v: unknown = clave ? JSON.parse(localStorage.getItem(clave) ?? '[]') : [];
      return Array.isArray(v) ? v.map(String) : [];
    } catch {
      return [];
    }
  }

  // shortcut: compara solo la primera página (los 10 más nuevos); un pedido más viejo respondido tarde no marca punto. Si pasa seguido, que el central cuente las respuestas no vistas.
  private buscarNovedades(): void {
    if (this.segmento() === 'solicitudes') return;
    this.rrhh.solicitudesRecientes().subscribe({
      next: (d) => {
        const nueva = hayRespuestaNueva(d ?? [], this.vistas());
        this.novedadSolicitudes.set(nueva);
        // En el teléfono la quinta pestaña no entra en la barra: con una
        // respuesta sin ver se abre directo, salvo que ya hayan elegido otra.
        if (nueva && !this.eligioPestana) {
          this.indice.set(SEGMENTOS.findIndex((s) => s.clave === 'solicitudes'));
          this.cargarSegmento();
        }
      },
      error: () => this.novedadSolicitudes.set(false),
    });
  }

  private marcarVistas(lista: readonly SolicitudFuncionario[]): void {
    const clave = this.claveVistas();
    if (clave) {
      localStorage.setItem(clave, JSON.stringify(idsRespondidas(lista)));
    }
    this.novedadSolicitudes.set(false);
  }

  cambiarSegmento(indice: number): void {
    // El grupo de pestañas también avisa los cambios hechos por código.
    if (indice === this.indice()) return;
    this.eligioPestana = true;
    this.indice.set(indice);
    this.cargarSegmento();
  }

  nombreTipo(s: SolicitudFuncionario): string {
    return TIPOS_SOLICITUD.find((t) => t.valor === s.tipo)?.texto ?? 'Pedido';
  }

  /** «20/12/2026», o «Del 20/12/2026 al 22/12/2026». */
  rango(desde: string | null | undefined, hasta: string | null | undefined): string {
    const d = fechaLegible(desde, { conHora: false }) ?? '—';
    const h = fechaLegible(hasta, { conHora: false });
    return h == null || h === d ? d : `Del ${d} al ${h}`;
  }

  accionar(tipo: TipoSolicitud | 'pedido'): void {
    void (tipo === 'pedido' ? this.nuevoPedido() : this.solicitar(tipo));
  }

  /**
   * Un pedido a RRHH. El central devuelve el que ya existe si se repite uno
   * igual pendiente, así que un reintento tras un corte no lo duplica.
   */
  async nuevoPedido(): Promise<void> {
    if (this.preparando()) {
      return;
    }
    const input = await this.dialogo.abrir<PedidoDialogComponent, undefined, SolicitudFuncionarioInput>(
      PedidoDialogComponent,
      undefined,
    );
    if (!input) {
      return;
    }
    this.preparando.set(true);
    this.rrhh.crearSolicitud(input).subscribe({
      next: () => {
        this.preparando.set(false);
        this.traidos.delete('solicitudes');
        this.cargarSegmento();
      },
      error: () => this.preparando.set(false),
    });
  }

  dias(n: number | undefined): string {
    return n == null ? '—' : `${n} ${n === 1 ? 'día' : 'días'}`;
  }

  disponibles(v: Vacacion): number {
    // Resta de dos campos que el backend ya calculó, no una regla de negocio.
    return (v.diasGenerados ?? 0) - (v.diasGozados ?? 0);
  }

  fecha(valor: string | undefined): string | null {
    return fechaLegible(valor);
  }

  detalleJornada(j: Jornada): string {
    const partes = [`Trabajadas ${this.horas(j.minutosTrabajados)}`];
    if (j.minutosExtras) {
      partes.push(`extras ${this.horas(j.minutosExtras)}`);
    }
    if (j.minutosLlegadaTardia) {
      partes.push(`tardanza ${this.horas(j.minutosLlegadaTardia)}`);
    }
    return partes.join(' · ');
  }

  private horas(minutos: number | undefined): string {
    return convertMsToTime((minutos ?? 0) * 60_000);
  }

  /**
   * Abre el recibo en PDF.
   *
   * ⚠️ La ventana se abre **después** de la respuesta del servidor, así que
   * el bloqueador de popups puede cortarla. `PdfService` cae a una descarga
   * en ese caso, que es lo que el usuario espera igual.
   */
  async verRecibo(recibo: Recibo): Promise<void> {
    if (recibo.id == null) {
      return;
    }
    const base64 = await firstValueFrom(this.rrhh.reciboEnPdf(recibo.id));
    if (base64) {
      this.pdf.abrirBase64(base64, `recibo-${recibo.periodo ?? recibo.id}.pdf`);
    }
  }

  async solicitar(tipo: TipoSolicitud): Promise<void> {
    const usuarioId = this.auth.usuario()?.id;
    if (usuarioId == null) {
      return;
    }

    let motivos: MotivoVale[] = [];
    if (tipo === 'vale') {
      if (this.preparando()) {
        return;
      }
      this.preparando.set(true);
      try {
        if (!(await this.datosCompletos())) {
          return;
        }
        motivos = (await firstValueFrom(this.rrhh.motivosVale())) ?? [];
      } catch {
        // El aviso ya lo mostró la capa de datos.
        return;
      } finally {
        this.preparando.set(false);
      }
    }

    const resultado = await this.dialogo.abrir<
      SolicitudDialogComponent,
      SolicitudData,
      SolicitudResultado
    >(SolicitudDialogComponent, {
      tipo,
      diasDisponibles: this.resumen()?.saldoVacacionesDias,
      motivos,
      inicial: tipo === 'vale' ? this.valeSinConfirmar?.pedido : undefined,
    });

    if (!resultado) {
      return;
    }

    // El segmento cambió en el servidor: se vuelve a traer.
    const alGuardar = () => {
      this.traidos.delete(this.segmento());
      this.cargarSegmento();
      this.cargarResumen();
    };

    if (tipo === 'vale') {
      const previo = this.valeSinConfirmar;
      const repetido =
        previo != null && JSON.stringify(previo.pedido) === JSON.stringify(resultado);
      const clave = repetido ? previo.clave : generateUUID();
      this.valeSinConfirmar = { pedido: resultado, clave };
      this.rrhh
        .solicitarVale(
          usuarioId,
          resultado.monto ?? 0,
          resultado.motivoId,
          clave,
        )
        .subscribe({
          next: () => {
            this.valeSinConfirmar = null;
            alGuardar();
          },
          error: () => undefined,
        });
    } else {
      this.rrhh
        .solicitarVacacion(usuarioId, resultado.desde ?? '', resultado.hasta ?? '')
        .subscribe({ next: alGuardar, error: () => undefined });
    }
  }

  /**
   * `true` si se puede pedir el vale. Con datos faltantes abre el formulario,
   * también cuando el central todavía no los exige: así se completan antes.
   */
  private async datosCompletos(): Promise<boolean> {
    let datos: MisDatos | undefined = await firstValueFrom(this.rrhh.misDatos());
    if (datos.faltantes.length) {
      datos = await this.dialogo.abrir<DatosDialogComponent, DatosDialogData, MisDatos>(
        DatosDialogComponent,
        { datos, soloFaltantes: true },
      );
    }
    return datos != null && datos.faltantes.length === 0;
  }

  private cargarResumen(): void {
    const usuarioId = this.auth.usuario()?.id;
    if (usuarioId == null) {
      return;
    }
    this.rrhh.resumen(usuarioId).subscribe({
      next: (r) => this.resumen.set(r),
      // El resumen es un extra: si falla, la pantalla sigue siendo útil.
      error: () => this.resumen.set(null),
    });
  }

  cargarSegmento(forzar = false): void {
    const usuarioId = this.auth.usuario()?.id ?? this.auth.usuarioIdGuardado;
    if (usuarioId == null) {
      this.error.set('No se pudo identificar al usuario en sesión.');
      this.cargando.set(false);
      return;
    }

    const segmento = this.segmento();
    if (!forzar && this.traidos.has(segmento)) {
      this.hayMas.set(this.masPorSegmento.get(segmento) ?? false);
      this.cargando.set(false);
      this.error.set(null);
      return;
    }

    this.cargando.set(true);
    this.error.set(null);

    const listo = (filas: unknown[], tamano?: number) => {
      this.masPorSegmento.set(segmento, tamano != null && filas.length === tamano);
      this.traidos.add(segmento);
      // Una respuesta que llega tarde no toca la pestaña que se está mirando.
      if (this.segmento() === segmento) {
        this.hayMas.set(this.masPorSegmento.get(segmento)!);
        this.cargando.set(false);
      }
    };
    const fallo = (err: Error) => {
      this.error.set(err.message);
      this.cargando.set(false);
    };

    // Un caso por segmento en vez de un mapa: TypeScript no puede relacionar
    // la clave con el tipo de la señal destino, y el mapa obligaba a castear.
    switch (segmento) {
      case 'marcaciones':
        this.pagina.marcaciones = 0;
        this.rrhh.marcaciones(usuarioId, 0).subscribe({
          next: (d) => { this.marcaciones.set(d ?? []); listo(d ?? [], TAMANO_PAGINA.marcaciones); },
          error: fallo,
        });
        break;
      case 'vales':
        this.pagina.vales = 0;
        this.rrhh.vales(usuarioId, 0).subscribe({
          next: (d) => { this.vales.set(d ?? []); listo(d ?? [], TAMANO_PAGINA.vales); },
          error: fallo,
        });
        break;
      case 'recibos':
        this.pagina.recibos = 0;
        this.rrhh.recibos(usuarioId, 0).subscribe({
          next: (d) => { this.recibos.set(d ?? []); listo(d ?? [], TAMANO_PAGINA.recibos); },
          error: fallo,
        });
        break;
      case 'vacaciones':
        this.rrhh.vacaciones(usuarioId).subscribe({
          next: (d) => { this.vacaciones.set(d ?? []); listo(d ?? []); },
          error: fallo,
        });
        this.rrhh.pedidosVacacion().subscribe({
          next: (d) => this.pedidosVacacion.set(d ?? []),
          // Contra un central sin la consulta, o sin red: se ve el saldo igual.
          error: () => this.pedidosVacacion.set([]),
        });
        break;
      case 'solicitudes':
        this.pagina.solicitudes = 0;
        this.rrhh.solicitudes(0).subscribe({
          next: (d) => {
            this.solicitudes.set(d ?? []);
            this.marcarVistas(d ?? []);
            listo(d ?? [], TAMANO_PAGINA.solicitudes);
          },
          error: fallo,
        });
        break;
    }
  }

  /**
   * Trae la página siguiente del segmento activo y la agrega al final.
   *
   * Se corta cuando el servidor devuelve menos de una página completa.
   */
  cargarMas(): void {
    const usuarioId = this.auth.usuario()?.id ?? this.auth.usuarioIdGuardado;
    const segmento = this.segmento();
    if (usuarioId == null || this.cargandoMas() || segmento === 'vacaciones') {
      return;
    }

    const siguiente = this.pagina[segmento] + 1;
    const tamano = TAMANO_PAGINA[segmento];
    this.cargandoMas.set(true);

    const alLlegar = (filas: unknown[]) => {
      this.pagina[segmento] = siguiente;
      this.masPorSegmento.set(segmento, filas.length === tamano);
      if (this.segmento() === segmento) {
        this.hayMas.set(filas.length === tamano);
      }
      this.cargandoMas.set(false);
    };
    const alFallar = () => this.cargandoMas.set(false);

    switch (segmento) {
      case 'marcaciones':
        this.rrhh.marcaciones(usuarioId, siguiente).subscribe({
          next: (d) => { this.marcaciones.update((p) => [...p, ...(d ?? [])]); alLlegar(d ?? []); },
          error: alFallar,
        });
        break;
      case 'vales':
        this.rrhh.vales(usuarioId, siguiente).subscribe({
          next: (d) => { this.vales.update((p) => [...p, ...(d ?? [])]); alLlegar(d ?? []); },
          error: alFallar,
        });
        break;
      case 'recibos':
        this.rrhh.recibos(usuarioId, siguiente).subscribe({
          next: (d) => { this.recibos.update((p) => [...p, ...(d ?? [])]); alLlegar(d ?? []); },
          error: alFallar,
        });
        break;
      case 'solicitudes':
        this.rrhh.solicitudes(siguiente).subscribe({
          next: (d) => { this.solicitudes.update((p) => [...p, ...(d ?? [])]); alLlegar(d ?? []); },
          error: alFallar,
        });
        break;
    }
  }

  /**
   * `true` si el usuario puede entrar a la bandeja de aprobaciones.
   *
   * ⚠️ Antes pedía `DIRECTIVO`, que **no existe en `personas.role`**: el
   * chequeo daba siempre falso y la bandeja quedaba solo para ADMIN, sin
   * forma de delegarla. Ver `permisos.ts`.
   */
  readonly puedeAprobar = computed(() =>
    this.roleService.tieneAlgunRol(this.auth.roles(), PERMISOS.aprobacionesRrhh),
  );

  irAAprobaciones(): void {
    void this.router.navigate(['/mi-trabajo/aprobaciones']);
  }
}
