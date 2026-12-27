import { apiParaHost, servidorElegido } from '../config/api-por-host';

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

/** La empresa de un servidor conocido. `null` si la dirección no la dice (alpha, una IP local). */
function marcaDeServidor(baseUrl: string | null): MarcaEmpresa | null {
  if (baseUrl?.includes('farmacia-api')) return 'farmacia';
  if (baseUrl?.includes('bodega-api')) return 'bodega';
  return null;
}

/**
 * La marca a usar antes de hablar con el central. Manda el servidor al que va
 * la app (el elegido a mano o el del host); si su dirección no dice la empresa,
 * la última guardada en este dispositivo y, por último, la del host.
 */
export function marcaInicial(hostname = location.hostname): MarcaEmpresa {
  const delHost = apiParaHost(hostname);
  return marcaDeServidor(servidorElegido() ?? delHost) ?? leerGuardada() ?? marcaDeServidor(delHost) ?? 'bodega';
}

/** Al cambiar de servidor. Si la dirección no dice la empresa, queda la marca que estaba hasta el login. */
export function aplicarMarcaDeServidor(baseUrl: string): void {
  const marca = marcaDeServidor(baseUrl);
  if (!marca) return;
  guardarMarca(marca);
  aplicarMarca(marca);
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
