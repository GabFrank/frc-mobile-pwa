/** Lado máximo de la foto cuadrada que se guarda: el mismo del escritorio. */
const LADO_MAXIMO = 1200;
const CALIDAD = 0.9;

export const ZOOM_MAXIMO = 4;

/**
 * Cómo se acomoda una foto dentro del cuadrado. `dx` y `dy` son el corrimiento
 * del centro, en fracción del lado: no dependen del tamaño en pantalla, así la
 * vista previa y lo que se guarda salen del mismo cálculo.
 */
export interface Encuadre {
  zoom: number;
  dx: number;
  dy: number;
}

/** Con zoom 1 la foto entra entera; lo que falta para el cuadrado queda blanco. */
export const ENCUADRE_INICIAL: Encuadre = { zoom: 1, dx: 0, dy: 0 };

/** Tamaño de la foto dibujada, en fracción del lado. */
function medidas(ancho: number, alto: number, zoom: number): { w: number; h: number } {
  const mayor = Math.max(ancho, alto);
  return { w: (ancho / mayor) * zoom, h: (alto / mayor) * zoom };
}

/**
 * Acota el encuadre: donde la foto desborda el cuadrado se puede correr hasta
 * su borde, y donde no llega queda centrada.
 */
export function acotarEncuadre(ancho: number, alto: number, e: Encuadre): Encuadre {
  const zoom = Math.min(ZOOM_MAXIMO, Math.max(1, e.zoom));
  const { w, h } = medidas(ancho, alto, zoom);
  const acotar = (d: number, medida: number) => {
    const margen = Math.max(0, (medida - 1) / 2);
    return margen === 0 ? 0 : Math.min(margen, Math.max(-margen, d));
  };
  return { zoom, dx: acotar(e.dx, w), dy: acotar(e.dy, h) };
}

/** Dibuja la foto encuadrada en un canvas cuadrado, sobre blanco. */
export function dibujarEncuadre(
  lienzo: HTMLCanvasElement,
  foto: HTMLImageElement,
  encuadre: Encuadre,
): void {
  const ctx = lienzo.getContext('2d');
  if (!ctx) {
    throw new Error('Este navegador no puede procesar la imagen.');
  }
  const lado = lienzo.width;
  const e = acotarEncuadre(foto.naturalWidth, foto.naturalHeight, encuadre);
  const { w, h } = medidas(foto.naturalWidth, foto.naturalHeight, e.zoom);
  // Blanco y no un token: es parte de la foto guardada, no del tema.
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, lado, lado);
  ctx.drawImage(
    foto,
    ((1 - w) / 2 + e.dx) * lado,
    ((1 - h) / 2 + e.dy) * lado,
    w * lado,
    h * lado,
  );
}

/** Lado de la foto a guardar: los píxeles reales que se ven, sin agrandar. */
export function ladoDeSalida(ancho: number, alto: number, zoom: number): number {
  return Math.max(1, Math.min(LADO_MAXIMO, Math.round(Math.max(ancho, alto) / zoom)));
}

/** La foto encuadrada como JPEG, lista para `saveImagenPresentacion`. */
export function exportarEncuadre(foto: HTMLImageElement, encuadre: Encuadre): string {
  const lienzo = document.createElement('canvas');
  const lado = ladoDeSalida(foto.naturalWidth, foto.naturalHeight, encuadre.zoom);
  lienzo.width = lado;
  lienzo.height = lado;
  dibujarEncuadre(lienzo, foto, encuadre);
  return lienzo.toDataURL('image/jpeg', CALIDAD);
}
