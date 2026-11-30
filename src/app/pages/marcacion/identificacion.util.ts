import {
  MARGEN_MINIMO_IDENTIFICACION,
  UMBRAL_SIMILITUD_FACIAL,
  UMBRAL_SIMILITUD_VERIFICACION,
  mejorSimilitudConGaleria,
  parsearGaleriaFacial,
} from 'src/app/domains/marcacion/embedding-galeria.util';

/**
 * El aviso del central cuando la sesión agotó sus intentos de reconocimiento
 * facial («Demasiados intentos de verificación…»), o `null`.
 *
 * ⚠️ No es un corte de red: reintentar enseguida no sirve, hay que esperar.
 *
 * ⚠️ **Se reconoce por el texto del central** (`UsuarioGraphQL`): cambiarlo
 * allá sin cambiarlo acá lo vuelve un error cualquiera. Si vienen varios
 * errores juntos (`DatosService` los une con « · »), se toma solo este.
 */
export function avisoDeTopeDeIntentos(err: unknown): string | null {
  const mensaje = err instanceof Error ? err.message : '';
  return mensaje.split(' · ').find((m) => /^Demasiados intentos de verificaci/.test(m.trim()))?.trim() ?? null;
}

/** Lo mínimo que hace falta del usuario que devuelve el central. */
export interface UsuarioIdentificable {
  id?: number | string;
  nickname?: string;
  persona?: {
    id?: number;
    nombre?: string;
    imagenes?: unknown;
    embeddingFacial?: string | null;
  } | null;
}

/** Lo que devuelve `usuarioPorEmbedding`. */
export interface RespuestaIdentificacion {
  usuario?: UsuarioIdentificable | null;
  similitud?: number | null;
  similitudSegundo?: number | null;
  /** Cuánto le sacó al segundo. `undefined` contra un central sin el campo. */
  margen?: number | null;
}

export interface Identificacion {
  usuario: UsuarioIdentificable;
  /** Lo que dijo el central, sobre su caché de galerías. */
  similitudCentral: number;
  /** Lo recalculado acá contra la galería que vino en la respuesta. */
  similitudLocal: number;
  /**
   * Cuánto le sacó al segundo candidato, si el central lo informa.
   *
   * Decide desde el issue #144, con el número medido sobre las marcaciones
   * reales: ver {@link MARGEN_MINIMO_IDENTIFICACION}. Contra un central sin el
   * campo (`null`) no se exige: no se puede pedir lo que no se informa.
   */
  margen: number | null;
  /** Si las dos similitudes superan su umbral y el margen alcanza. Solo con esto en `true` se marca. */
  confiable: boolean;
}

/**
 * Comprueba a quién dijo el central que reconoció.
 *
 * ⚠️ **Son tres controles independientes y los tres tienen que pasar.**
 * 1. Lo que dijo el central para el mejor candidato (`0.70`).
 * 2. Lo recalculado acá contra la galería que vino (`0.75`, el de verificación).
 * 3. El **margen** contra el segundo candidato (`0.05`), si el central lo
 *    informa. Un `0.80` contra un segundo de `0.79` es una moneda al aire: sin
 *    esto, alcanzaba con parecerse a un compañero casi tanto como a uno mismo.
 *    El número salió de las marcaciones reales (issue #144).
 *
 * ⚠️ **El umbral local es el de verificación (`0.75`), no el de búsqueda.**
 * `frc-mobile` acepta con `0.55` en las dos puntas
 * (`buscarYValidarUsuario`), pero lo usa para **elegir** a quién marcar en una
 * pantalla donde después hay una verificación 1:1. Acá el 1:N es la única
 * puerta y el dispositivo es compartido: un rechazo de más cuesta un
 * reintento, un falso positivo deja una marcación a nombre de otra persona en
 * el registro de asistencia.
 *
 * Devuelve `null` cuando el central no reconoció a nadie —que es distinto de
 * reconocer a alguien sin confianza suficiente, y se dice distinto.
 */
export function validarIdentificacion(
  embedding: number[],
  respuesta: RespuestaIdentificacion | null | undefined,
  umbralLocal = UMBRAL_SIMILITUD_VERIFICACION,
): Identificacion | null {
  const usuario = respuesta?.usuario;
  if (!usuario?.id) {
    return null;
  }

  const similitudCentral = respuesta?.similitud ?? 0;
  const galeria = parsearGaleriaFacial(usuario.persona?.embeddingFacial);

  // Sin galería en la respuesta no hay nada que recalcular. No se cae al
  // veredicto del central: quedarse con un solo control es justamente lo que
  // esta función existe para evitar.
  const similitudLocal = galeria ? mejorSimilitudConGaleria(embedding, galeria) : 0;

  return {
    usuario,
    similitudCentral,
    similitudLocal,
    margen: respuesta?.margen ?? null,
    confiable:
      similitudCentral >= UMBRAL_SIMILITUD_FACIAL &&
      similitudLocal >= umbralLocal &&
      (respuesta?.margen == null || respuesta.margen >= MARGEN_MINIMO_IDENTIFICACION),
  };
}
