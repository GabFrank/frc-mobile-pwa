import { Usuario } from 'src/app/domains/personas/usuario.model';

/**
 * Modelos del autoservicio de RRHH.
 *
 * ⚠️ En `frc-mobile` este módulo devolvía `any` en **todos** sus métodos: era
 * el de menos tipado del repo (TODO_TECNICO). Acá se tipa contra el schema
 * del central, así que un campo mal escrito lo detecta el compilador y no
 * un `undefined` en pantalla.
 *
 * Son interfaces y no clases: son datos de lectura, sin `toInput()` ni
 * comportamiento. Las clases del repo anterior existían por costumbre.
 */

export interface Funcionario {
  id?: number;
  persona?: { id?: number; nombre?: string };
}

/** Cabecera del dashboard. Lo calcula el backend. */
export interface ResumenRrhh {
  funcionarioId?: number;
  nombre?: string;
  saldoVacacionesDias?: number;
  valesPendientesCantidad?: number;
  valesPendientesMonto?: number;
  ultimoReciboPeriodo?: string;
  ultimoReciboNeto?: number;
}

export type LiquidacionEstado = 'BORRADOR' | 'APROBADA' | 'PAGADA' | 'ANULADA';

/** Un recibo de sueldo. */
export interface Recibo {
  id?: number;
  periodo?: string;
  totalNeto?: number;
  estado?: LiquidacionEstado;
  fechaPago?: string;
}

/** Lo que el funcionario tiene que tener cargado para pedir un vale. */
export type DatoPersonal =
  | 'DOCUMENTO'
  | 'NACIMIENTO'
  | 'SEXO'
  | 'DIRECCION'
  | 'CIUDAD'
  | 'TELEFONO'
  | 'EMERGENCIA_NOMBRE'
  | 'EMERGENCIA_TELEFONO'
  | 'FOTO_PERFIL'
  | 'UBICACION';

const ETIQUETA_DATO: Record<DatoPersonal, string> = {
  DOCUMENTO: 'cédula',
  NACIMIENTO: 'fecha de nacimiento',
  SEXO: 'sexo',
  DIRECCION: 'dirección',
  CIUDAD: 'ciudad',
  TELEFONO: 'teléfono',
  EMERGENCIA_NOMBRE: 'contacto de emergencia',
  EMERGENCIA_TELEFONO: 'teléfono de emergencia',
  FOTO_PERFIL: 'foto de perfil',
  UBICACION: 'ubicación de tu casa',
};

/** «foto de perfil, ciudad y ubicación de tu casa». Un código que esta versión no conoce se omite. */
export function faltantesLegibles(faltantes: readonly string[]): string {
  const nombres = faltantes.map((f) => ETIQUETA_DATO[f as DatoPersonal]).filter(Boolean);
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : (nombres[0] ?? '');
}

/** Datos propios del funcionario en sesión. Los decide y valida el central. */
export interface MisDatos {
  documento?: string | null;
  /** `yyyy-MM-dd` */
  nacimiento?: string | null;
  sexo?: string | null;
  direccion?: string | null;
  /** Ciudad lleva `descripcion`, no `nombre`. */
  ciudad?: { id: number; descripcion?: string | null } | null;
  telefono?: string | null;
  /** El de la cuenta: a ese llega el código para recuperar la contraseña. */
  email?: string | null;
  contactoEmergenciaNombre?: string | null;
  contactoEmergenciaTelefono?: string | null;
  tieneFoto?: boolean;
  ubicacionUrl?: string | null;
  /** Puede traer códigos que esta versión no conoce: no se exigen. */
  faltantes: DatoPersonal[];
}

/** Solo se guarda lo que viene. El documento lo carga RRHH. La ubicación va en coordenadas: el enlace lo arma el central. */
export interface MisDatosInput {
  nacimiento?: string;
  sexo?: string;
  direccion?: string;
  telefono?: string;
  ciudadId?: number;
  email?: string;
  contactoEmergenciaNombre?: string;
  contactoEmergenciaTelefono?: string;
  /** Data URI JPEG. Si ya hay foto, el central la ignora. */
  fotoBase64?: string;
  latitud?: number;
  longitud?: number;
  origenUbicacion?: OrigenUbicacion;
  /** Margen del GPS en metros: solo con `GPS`. */
  precision?: number;
}

/** GPS: tomada en la casa. MAPA: marcada a mano en el mapa de la app. */
export type OrigenUbicacion = 'GPS' | 'MAPA';

export type ValeEstado = 'SOLICITADO' | 'CONFIRMADO' | 'DESCONTADO' | 'ANULADO';

export interface MotivoVale {
  id?: number;
  nombre?: string;
  descripcion?: string;
}

/**
 * Vale. La app no distingue adelantos: el central marca como adelanto todo
 * lo pedido desde acá, y eso solo cambia el nombre del descuento en el recibo.
 */
export interface Vale {
  id?: number;
  monto?: number;
  /** Lo que pidió desde la app. RRHH puede aprobar menos. */
  montoSolicitado?: number;
  fecha?: string;
  estado?: ValeEstado;
  motivo?: MotivoVale;
  /** Por qué RRHH lo rechazó. Sin motivo, un `ANULADO` se anuló. */
  motivoRechazo?: string;
  funcionario?: Funcionario;
}

/** Saldo vacacional de un año de servicio. */
export interface Vacacion {
  id?: number;
  anioServicio?: number;
  diasGenerados?: number;
  diasGozados?: number;
}

export type VacacionPeriodoEstado =
  | 'SOLICITADA'
  | 'PROGRAMADA'
  | 'EN_CURSO'
  | 'GOZADA'
  | 'CANCELADA';

/**
 * Un pedido concreto de vacaciones: desde, hasta y cuántos días usa.
 *
 * ⚠️ **No trae al funcionario.** El tipo del central no expone ningún vínculo
 * hacia él, así que en la bandeja de aprobaciones no se puede saber de quién
 * es el pedido. Ver el comentario en `graphql/rrhh/graphql-query.ts`.
 */
export interface VacacionPeriodo {
  id?: number;
  fechaDesde?: string;
  fechaHasta?: string;
  diasUsados?: number;
  estado?: VacacionPeriodoEstado;
  observacion?: string;
  autorizadoPor?: Usuario;
}

/** Un día de trabajo ya consolidado por el backend. */
export interface Jornada {
  id?: number;
  fecha?: string;
  minutosTrabajados?: number;
  minutosExtras?: number;
  minutosLlegadaTardia?: number;
  estado?: string;
}

export type SolicitudFuncionarioTipo =
  | 'UNIFORME'
  | 'CONSTANCIA_TRABAJO'
  | 'PERMISO'
  | 'CAMBIO_HORARIO'
  | 'RECLAMO_MARCACION'
  | 'OTRO';

export type SolicitudFuncionarioEstado = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';

/**
 * Lo que se le pide a RRHH y no es vale ni vacaciones. Aprobarlo solo
 * contesta: el horario, la marcación o el permiso los carga RRHH aparte.
 */
export interface SolicitudFuncionario {
  id?: number;
  tipo?: SolicitudFuncionarioTipo;
  detalle?: string;
  /** `yyyy-MM-dd`. */
  fechaDesde?: string | null;
  fechaHasta?: string | null;
  estado?: SolicitudFuncionarioEstado;
  /** Obligatoria al rechazar; opcional al aprobar. */
  respuesta?: string | null;
  creadoEn?: string;
}

/** Sin funcionario: el central lo toma de la sesión. */
export interface SolicitudFuncionarioInput {
  tipo: SolicitudFuncionarioTipo;
  detalle: string;
  fechaDesde?: string | null;
  fechaHasta?: string | null;
}

/**
 * Ids de los pedidos ya respondidos. Es lo que se guarda como «visto» para el
 * punto de la pestaña Solicitudes: la hora de respuesta llega al minuto y no
 * distingue dos respuestas del mismo minuto.
 */
export function idsRespondidas(lista: readonly SolicitudFuncionario[]): string[] {
  return lista.filter((s) => s.id != null && s.estado && s.estado !== 'PENDIENTE').map((s) => String(s.id));
}

/** Hay novedad si algún pedido respondido no estaba entre los vistos. */
export function hayRespuestaNueva(
  lista: readonly SolicitudFuncionario[],
  vistas: readonly string[],
): boolean {
  return idsRespondidas(lista).some((id) => !vistas.includes(id));
}

/** Qué fechas lleva cada pedido. El central rechaza las que sobran. */
export const TIPOS_SOLICITUD: readonly {
  valor: SolicitudFuncionarioTipo;
  texto: string;
  /** Etiqueta de la primera fecha; sin ella, el pedido no lleva fechas. */
  desde?: string;
  /** Solo el permiso tiene fecha de fin. */
  hasta?: string;
  /** No puede ser después de hoy. */
  soloPasado?: boolean;
}[] = [
  { valor: 'UNIFORME', texto: 'Uniforme' },
  { valor: 'CONSTANCIA_TRABAJO', texto: 'Constancia de trabajo' },
  { valor: 'PERMISO', texto: 'Permiso', desde: 'Desde', hasta: 'Hasta' },
  { valor: 'CAMBIO_HORARIO', texto: 'Cambio de horario', desde: 'Desde cuándo' },
  { valor: 'RECLAMO_MARCACION', texto: 'Reclamo de marcación', desde: 'Día de la marcación', soloPasado: true },
  { valor: 'OTRO', texto: 'Otro' },
];
