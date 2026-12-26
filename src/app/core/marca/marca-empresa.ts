import { apiParaHost } from '../config/api-por-host';

/**
 * Logo de la empresa: farmacia o bodega.
 *
 * Una sola compilación sirve a las dos empresas, así que el logo se elige al
 * correr, por `configuracion_general.nombre_empresa` del central (igual que el
 * desktop). Las imágenes viven en la app, no se piden al servidor.
 *
 * Cambia el ícono y el título de la pestaña, el `apple-touch-icon` y el
 * manifiesto (el ícono y el nombre de la app instalada).
 *
 * En el canal alpha cada empresa usa otro juego, con «Alpha» en el ícono y en
 * el nombre, para no confundir la app instalada con la de beta o producción.
 */
export type MarcaEmpresa = 'bodega' | 'farmacia';

const CLAVE = 'frc.marcaEmpresa';

interface Recursos {
  png: string;
  ico: string;
  appleTouch: string;
  manifiesto: string;
  titulo: string;
}

const RECURSOS: Record<MarcaEmpresa, Recursos> = {
  bodega: {
    png: 'assets/images/frc.png',
    ico: 'favicon.ico',
    appleTouch: 'icons/icon-192x192.png',
    manifiesto: 'manifest.webmanifest',
    titulo: 'Bodega Franco',
  },
  farmacia: {
    png: 'assets/images/frc-farmacia.png',
    ico: 'icons/farmacia/favicon.ico',
    appleTouch: 'icons/farmacia/icon-192x192.png',
    manifiesto: 'manifest-farmacia.webmanifest',
    titulo: 'Farmacia Franco',
  },
};

const RECURSOS_ALPHA: Record<MarcaEmpresa, Recursos> = {
  bodega: {
    png: 'icons/alpha/icon-512x512.png',
    ico: 'icons/alpha/favicon.ico',
    appleTouch: 'icons/alpha/icon-192x192.png',
    manifiesto: 'manifest-alpha.webmanifest',
    titulo: '(Alpha) Bodega Franco',
  },
  farmacia: {
    png: 'icons/alpha/farmacia/icon-512x512.png',
    ico: 'icons/alpha/farmacia/favicon.ico',
    appleTouch: 'icons/alpha/farmacia/icon-192x192.png',
    manifiesto: 'manifest-alpha-farmacia.webmanifest',
    titulo: '(Alpha) Farmacia Franco',
  },
};

function recursosDe(marca: MarcaEmpresa, hostname: string): Recursos {
  return (apiParaHost(hostname)?.includes('alpha-api') ? RECURSOS_ALPHA : RECURSOS)[marca];
}

export function marcaDeEmpresa(nombreEmpresa: string | null | undefined): MarcaEmpresa {
  return (nombreEmpresa ?? '').toUpperCase().includes('FARMACIA') ? 'farmacia' : 'bodega';
}

/**
 * La marca a usar antes de hablar con el central: la última guardada en este
 * dispositivo o, si nunca entró nadie, la que sugiere el host (las puertas que
 * van a `farmacia-api` son de la farmacia).
 */
export function marcaInicial(hostname = location.hostname): MarcaEmpresa {
  const guardada = leerGuardada();
  if (guardada) return guardada;
  return apiParaHost(hostname)?.includes('farmacia-api') ? 'farmacia' : 'bodega';
}

export function tituloDeMarca(marca: MarcaEmpresa, hostname = location.hostname): string {
  return recursosDe(marca, hostname).titulo;
}

export function guardarMarca(marca: MarcaEmpresa): void {
  try {
    localStorage.setItem(CLAVE, marca);
  } catch {
    // Sin almacenamiento (modo privado): se vuelve a elegir en el próximo login.
  }
}

function leerGuardada(): MarcaEmpresa | null {
  try {
    const valor = localStorage.getItem(CLAVE);
    return valor === 'farmacia' || valor === 'bodega' ? valor : null;
  } catch {
    return null;
  }
}

export function aplicarMarca(marca: MarcaEmpresa, doc: Document = document, hostname = location.hostname): void {
  const r = recursosDe(marca, hostname);
  doc.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach((link) => {
    cambiarHref(link, link.type === 'image/x-icon' ? r.ico : r.png);
  });
  doc.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-icon"]').forEach((l) => cambiarHref(l, r.appleTouch));
  doc.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]').forEach((l) => cambiarHref(l, r.manifiesto));
  doc.title = r.titulo;
  doc
    .querySelectorAll<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]')
    .forEach((m) => m.setAttribute('content', r.titulo));
}

function cambiarHref(link: HTMLLinkElement, href: string): void {
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
}
