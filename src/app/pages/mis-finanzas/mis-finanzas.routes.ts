import { Routes } from '@angular/router';

/**
 * `frc-mobile` registraba `list-convenio` como ruta aparte, con y sin
 * parámetros, y el dashboard era una pantalla con dos tarjetas.
 *
 * Desde pwa #202 hay un índice con una tarjeta por convenio (la empresa propia
 * y cada empresa de la red) y una página de detalle por empresa. Con una sola
 * empresa el índice salta directo a `propia`.
 */
export const rutasMisFinanzas: Routes = [
  {
    path: '',
    loadComponent: () => import('./mis-finanzas-indice.page').then((m) => m.MisFinanzasIndicePage),
  },
  {
    path: 'propia',
    loadComponent: () => import('./mis-finanzas.page').then((m) => m.MisFinanzasPage),
  },
  {
    path: 'red/:empresa',
    loadComponent: () => import('./mis-finanzas-red.page').then((m) => m.MisFinanzasRedPage),
  },
];
