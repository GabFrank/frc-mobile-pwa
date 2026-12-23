import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, tap } from 'rxjs';

import { DatosService } from 'src/app/core/graphql/datos.service';
import {
  DatoPersonal,
  hayRespuestaNueva,
  idsRespondidas,
  Jornada,
  MisDatos,
  MisDatosInput,
  MotivoVale,
  Recibo,
  ResumenRrhh,
  SolicitudFuncionario,
  SolicitudFuncionarioInput,
  Vacacion,
  VacacionPeriodo,
  Vale,
} from 'src/app/domains/rrhh/rrhh.model';
import { CrearSolicitudMobileGQL } from 'src/app/graphql/rrhh/CrearSolicitudMobile';
import { MisSolicitudesMobileGQL } from 'src/app/graphql/rrhh/MisSolicitudesMobile';
import { MisVacacionPeriodosMobileGQL } from 'src/app/graphql/rrhh/MisVacacionPeriodosMobile';
import { CiudadesSearchGQL } from 'src/app/graphql/rrhh/CiudadesSearch';
import { MiFotoPerfilMobileGQL } from 'src/app/graphql/rrhh/MiFotoPerfilMobile';
import { AprobarVacacionMobileGQL } from 'src/app/graphql/rrhh/AprobarVacacionMobile';
import { GuardarMisDatosMobileGQL } from 'src/app/graphql/rrhh/GuardarMisDatosMobile';
import { ImprimirReciboLiquidacionGQL } from 'src/app/graphql/rrhh/ImprimirReciboLiquidacion';
import { MiResumenRrhhMobileGQL } from 'src/app/graphql/rrhh/MiResumenRrhhMobile';
import { MisDatosMobileGQL } from 'src/app/graphql/rrhh/MisDatosMobile';
import { MisMarcacionesMobileGQL } from 'src/app/graphql/rrhh/MisMarcacionesMobile';
import { MisRecibosMobileGQL } from 'src/app/graphql/rrhh/MisRecibosMobile';
import { MisVacacionesMobileGQL } from 'src/app/graphql/rrhh/MisVacacionesMobile';
import { MisValesMobileGQL } from 'src/app/graphql/rrhh/MisValesMobile';
import { MotivosValeActivosGQL } from 'src/app/graphql/rrhh/MotivosValeActivos';
import { SolicitarVacacionMobileGQL } from 'src/app/graphql/rrhh/SolicitarVacacionMobile';
import { SolicitarValeMobileGQL } from 'src/app/graphql/rrhh/SolicitarValeMobile';
import { VacacionesPendientesAprobacionMobileGQL } from 'src/app/graphql/rrhh/VacacionesPendientesAprobacionMobile';
import { ValesPendientesAprobacionMobileGQL } from 'src/app/graphql/rrhh/ValesPendientesAprobacionMobile';

/**
 * Autoservicio de RRHH.
 *
 * Todas las operaciones llevan sufijo `Mobile`: son endpoints paralelos a los
 * del desktop, que está en producción en farmacias y bodegas. Ver
 * `docs/REGLAS_DESARROLLO.md`.
 *
 * ⚠️ Devuelve tipos concretos. En `frc-mobile` todos los métodos devolvían
 * `any` y los componentes usaban `any[]`.
 */
/**
 * Filas por página, por lista.
 *
 * No son todas iguales porque la unidad natural de cada una es distinta: un
 * mes de trabajo son ~22 jornadas, un año de sueldos son 12 recibos. Elegir
 * el tamaño así hace que el caso habitual —"lo del mes", "lo del año"— entre
 * en la primera página y nadie tenga que tocar "Cargar más".
 */
export const TAMANO_PAGINA = {
  marcaciones: 30,
  recibos: 12,
  vales: 10,
  solicitudes: 10,
} as const;

const CLAVE_VISTAS = 'frc.solicitudes-vistas.';

function leerVistas(usuarioId: number): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CLAVE_VISTAS + usuarioId) ?? '[]');
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

@Injectable({ providedIn: 'root' })
export class RrhhService {
  private readonly datos = inject(DatosService);
  private readonly resumenGQL = inject(MiResumenRrhhMobileGQL);
  private readonly recibosGQL = inject(MisRecibosMobileGQL);
  private readonly valesGQL = inject(MisValesMobileGQL);
  private readonly vacacionesGQL = inject(MisVacacionesMobileGQL);
  private readonly marcacionesGQL = inject(MisMarcacionesMobileGQL);
  private readonly imprimirReciboGQL = inject(ImprimirReciboLiquidacionGQL);
  private readonly solicitarValeGQL = inject(SolicitarValeMobileGQL);
  private readonly solicitarVacacionGQL = inject(SolicitarVacacionMobileGQL);
  private readonly misDatosGQL = inject(MisDatosMobileGQL);
  private readonly guardarMisDatosGQL = inject(GuardarMisDatosMobileGQL);
  private readonly miFotoGQL = inject(MiFotoPerfilMobileGQL);
  private readonly ciudadesGQL = inject(CiudadesSearchGQL);
  private readonly motivosValeGQL = inject(MotivosValeActivosGQL);
  private readonly valesPendientesGQL = inject(ValesPendientesAprobacionMobileGQL);
  private readonly vacacionesPendientesGQL = inject(VacacionesPendientesAprobacionMobileGQL);
  private readonly aprobarVacacionGQL = inject(AprobarVacacionMobileGQL);
  private readonly solicitudesGQL = inject(MisSolicitudesMobileGQL);
  private readonly crearSolicitudGQL = inject(CrearSolicitudMobileGQL);
  private readonly periodosGQL = inject(MisVacacionPeriodosMobileGQL);

  // ───────────────────────────────────────────────────────────── Consultas ──

  resumen(usuarioId: number): Observable<ResumenRrhh> {
    return this.datos.consultar<ResumenRrhh>(this.resumenGQL, { usuarioId });
  }

  /** Recibos pagados, del más reciente al más antiguo. Siempre paginado. */
  recibos(usuarioId: number, page = 0, size = TAMANO_PAGINA.recibos): Observable<Recibo[]> {
    return this.datos.consultar<Recibo[]>(this.recibosGQL, { usuarioId, page, size });
  }

  /** Vales, del más reciente al más antiguo. Siempre paginado. */
  vales(usuarioId: number, page = 0, size = TAMANO_PAGINA.vales): Observable<Vale[]> {
    return this.datos.consultar<Vale[]>(this.valesGQL, { usuarioId, page, size });
  }

  vacaciones(usuarioId: number): Observable<Vacacion[]> {
    return this.datos.consultar<Vacacion[]>(this.vacacionesGQL, { usuarioId });
  }

  /**
   * Marcaciones, de la más reciente a la más antigua.
   *
   * ⚠️ **Siempre paginado.** Hay una jornada por día trabajado —unas 250 al
   * año— y sin `page`/`size` el servidor las devuelve todas: el costo de
   * abrir la pestaña crecería con la antigüedad del empleado.
   */
  marcaciones(usuarioId: number, page = 0, size = TAMANO_PAGINA.marcaciones): Observable<Jornada[]> {
    return this.datos.consultar<Jornada[]>(this.marcacionesGQL, { usuarioId, page, size });
  }

  /** Pedidos a RRHH, del más reciente al más antiguo. Siempre paginado. */
  solicitudes(page = 0, size = TAMANO_PAGINA.solicitudes): Observable<SolicitudFuncionario[]> {
    return this.datos.consultar<SolicitudFuncionario[]>(this.solicitudesGQL, { page, size });
  }

  /**
   * Los pedidos de vacaciones con su estado. Es un extra de la pestaña: si
   * falla no avisa, y el saldo se ve igual.
   */
  pedidosVacacion(): Observable<VacacionPeriodo[]> {
    return this.datos.consultar<VacacionPeriodo[]>(
      this.periodosGQL,
      {},
      { notificarError: false, mostrarCarga: false },
    );
  }

  /**
   * La primera página de pedidos, para el punto de novedades de Mi trabajo.
   * Si falla no avisa ni muestra carga: el punto es un extra.
   */
  solicitudesRecientes(): Observable<SolicitudFuncionario[]> {
    return this.datos.consultar<SolicitudFuncionario[]>(
      this.solicitudesGQL,
      { page: 0, size: TAMANO_PAGINA.solicitudes },
      { notificarError: false, mostrarCarga: false },
    );
  }

  /** El recibo en PDF, en base64. El prefijo lo limpia `PdfService`. */
  reciboEnPdf(id: number): Observable<string> {
    return this.datos.consultar<string>(this.imprimirReciboGQL, { id });
  }

  // ──────────────────────────────────────────────────────────── Mis datos ──

  /**
   * Falla para un usuario que no es funcionario. `avisar: false` si eso es
   * esperable: tampoco muestra la barra de carga, porque es de fondo.
   */
  misDatos(avisar = true): Observable<MisDatos> {
    return this.datos
      .consultar<MisDatos>(this.misDatosGQL, {}, { notificarError: avisar, mostrarCarga: avisar })
      .pipe(tap((d) => this._faltantes.set(d?.faltantes ?? [])));
  }

  guardarMisDatos(input: MisDatosInput): Observable<MisDatos> {
    return this.datos
      .mutar<MisDatos>(this.guardarMisDatosGQL, { input }, { mensajeExito: 'Datos guardados' })
      .pipe(tap((d) => this._faltantes.set(d?.faltantes ?? [])));
  }

  /**
   * Lo que le falta cargar a quien está en sesión, según la última consulta o
   * guardado. Lo leen la tarjeta de Inicio y el punto de Cuenta.
   */
  private readonly _faltantes = signal<DatoPersonal[]>([]);
  readonly faltantes = this._faltantes.asReadonly();

  /** Al entrar con sesión. Vacía antes de preguntar: no hereda lo del usuario anterior. */
  private readonly _respuestaNueva = signal(false);
  /**
   * RRHH respondió un pedido que el funcionario no vio: punto en el acceso de
   * Inicio y en la pestaña Solicitudes.
   */
  readonly respuestaNueva = this._respuestaNueva.asReadonly();

  // shortcut: compara solo la primera página (los 10 más nuevos); un pedido más viejo respondido tarde no marca punto. Si pasa seguido, que el central cuente las respuestas no vistas.
  /** Consulta en silencio; si falla, no hay punto. */
  refrescarRespuestaNueva(usuarioId: number | null | undefined): Observable<boolean> {
    if (usuarioId == null) return of(false);
    return this.solicitudesRecientes().pipe(
      map((d) => hayRespuestaNueva(d ?? [], leerVistas(usuarioId))),
      catchError(() => of(false)),
      tap((nueva) => this._respuestaNueva.set(nueva)),
    );
  }

  /** Lo visto se guarda por usuario: el teléfono puede ser compartido. */
  marcarVistas(usuarioId: number | null | undefined, lista: readonly SolicitudFuncionario[]): void {
    if (usuarioId != null) {
      localStorage.setItem(CLAVE_VISTAS + usuarioId, JSON.stringify(idsRespondidas(lista)));
    }
    this._respuestaNueva.set(false);
  }

  refrescarFaltantes(): void {
    this._faltantes.set([]);
    this.misDatos(false).subscribe({ error: () => undefined });
  }

  /** Data URI, o `null` sin foto. */
  miFoto(): Observable<string | null> {
    return this.datos.consultar<string | null>(this.miFotoGQL, {}, { notificarError: false, mostrarCarga: false });
  }

  ciudades(texto: string): Observable<{ id: number; descripcion?: string | null }[]> {
    return this.datos.consultar(this.ciudadesGQL, { texto }, { notificarError: false, mostrarCarga: false });
  }

  motivosVale(): Observable<MotivoVale[]> {
    return this.datos.consultar<MotivoVale[]>(this.motivosValeGQL, {});
  }

  // ─────────────────────────────────────────────────────────── Solicitudes ──

  /**
   * Pide un vale. En la app se dice «vale» siempre; por dentro va marcado
   * como adelanto de sueldo, que es como RRHH carga casi todos, y así figura
   * en el recibo.
   *
   * `claveIdempotencia`: reintentar el mismo pedido con la misma clave no crea
   * un segundo vale.
   */
  solicitarVale(
    usuarioId: number,
    monto: number,
    motivoId: number | undefined,
    claveIdempotencia: string,
  ): Observable<Vale> {
    return this.datos.mutar<Vale>(
      this.solicitarValeGQL,
      { usuarioId, monto, esAdelanto: true, motivoId: motivoId ?? null, claveIdempotencia },
      { mensajeExito: 'Vale solicitado' },
    );
  }

  /** `desde` y `hasta` en `yyyy-MM-dd`, que es lo que espera el central. */
  solicitarVacacion(usuarioId: number, desde: string, hasta: string): Observable<VacacionPeriodo> {
    return this.datos.mutar<VacacionPeriodo>(
      this.solicitarVacacionGQL,
      { usuarioId, desde, hasta },
      { mensajeExito: 'Vacaciones solicitadas' },
    );
  }

  crearSolicitud(input: SolicitudFuncionarioInput): Observable<SolicitudFuncionario> {
    return this.datos.mutar<SolicitudFuncionario>(
      this.crearSolicitudGQL,
      { input },
      { mensajeExito: 'Pedido enviado a RRHH' },
    );
  }

  // ────────────────────────────────────────────────────────── Aprobaciones ──

  valesPendientes(): Observable<Vale[]> {
    return this.datos.consultar<Vale[]>(this.valesPendientesGQL, {});
  }

  vacacionesPendientes(): Observable<VacacionPeriodo[]> {
    return this.datos.consultar<VacacionPeriodo[]>(this.vacacionesPendientesGQL, {});
  }

  /**
   * Aprueba unas vacaciones.
   *
   * ⚠️ **Se aprueba por `periodoId`, no por id de solicitud.** La aprobación
   * ocurre a nivel del período vacacional.
   */
  aprobarVacacion(periodoId: number, aprobadorUsuarioId: number): Observable<VacacionPeriodo> {
    return this.datos.mutar<VacacionPeriodo>(
      this.aprobarVacacionGQL,
      { periodoId, aprobadorUsuarioId },
      { mensajeExito: 'Vacaciones aprobadas' },
    );
  }
}
