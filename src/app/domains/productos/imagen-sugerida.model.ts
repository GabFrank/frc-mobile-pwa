/** Foto de internet que sugiere el central para una presentación. */
export interface ImagenSugerida {
  url: string;
  miniatura: string;
  ancho?: number | null;
  alto?: number | null;
  titulo?: string | null;
  sitio?: string | null;
  fuente?: string;
  /** La foto o su página nombran el código de barras buscado. */
  exacta?: boolean | null;
  /** Se devuelve tal cual a `imagenesParecidasDe`. */
  similares?: string | null;
}

export interface SugerenciasImagen {
  codigo?: string | null;
  /** Código interno: no existe fuera del local y no se buscó. */
  codigoDescartado?: string | null;
  texto: string;
  /** «pack x 12» si la presentación es de varias unidades. */
  pack?: string | null;
  porCodigo: ImagenSugerida[];
  porPack: ImagenSugerida[];
  porDescripcion: ImagenSugerida[];
  avisos: string[];
}

export interface ParecidasImagen {
  imagenes: ImagenSugerida[];
  /** La foto no estaba en el buscador: son parecidas a otra similar. */
  aproximada: boolean;
  /** No hubo búsqueda visual: son del título de la foto. */
  porTexto: boolean;
}

/**
 * El título de la página de la foto sin el sitio («… | CASA YUGOVICH»), emojis
 * ni puntos suspensivos, y hasta 10 palabras. Vacío si no queda nada útil.
 *
 * Misma regla que el escritorio (`sugerencias-imagen-panel.component.ts`).
 */
export function textoDeTitulo(titulo: string | null | undefined): string {
  let s = (titulo ?? '')
    .replace(/[^\p{L}\p{N}\s.,/()%×|–—-]/gu, ' ')
    .replace(/\.{2,}/g, ' ')
    .trim();
  const corte = s.search(/\s[|–—-]\s/);
  if (corte > 0 && s.slice(0, corte).trim().split(/\s+/).length >= 2) {
    s = s.slice(0, corte);
  }
  const palabras = s.replace(/[|–—]/g, ' ').trim().split(/\s+/);
  // Una sola palabra suele ser el nombre de la tienda, no el producto.
  return palabras.length >= 2 ? palabras.slice(0, 10).join(' ') : '';
}
