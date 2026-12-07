import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { DatosService } from 'src/app/core/graphql/datos.service';
import { esCentralSinConsultasResumen, UsuariosResumenGQL } from 'src/app/graphql/personas/consultas-resumen';
import { UsuarioSearchGQL } from 'src/app/graphql/personas/usuario/graphql/usuarioSearch';
import { Usuario } from './usuario.model';

/**
 * Usuarios del sistema. Reescrito sobre `DatosService`, igual que
 * {@link SucursalService}.
 */
@Injectable({ providedIn: 'root' })
export class UsuarioService {
  private readonly datos = inject(DatosService);
  private readonly buscarGQL = inject(UsuarioSearchGQL);
  private readonly resumenGQL = inject(UsuariosResumenGQL);

  /**
   * Búsqueda por texto.
   *
   * ⚠️ **Devuelve la lista entera, no una página.** A diferencia de
   * `SucursalService.buscar()`, `usuarioSearch` no envuelve el resultado en un
   * `getContent`: buscar ese campo acá devolvería vacío siempre.
   *
   * Trae solo lo de elegir (`usuariosResumen`: id, nickname y nombre), con
   * `usuarioSearch` de respaldo contra un central que no la tiene. El central
   * pide al menos dos caracteres y corta en 50.
   */
  buscar(texto: string): Observable<Usuario[]> {
    return this.datos.consultarConRespaldo<Usuario[]>(
      this.resumenGQL,
      this.buscarGQL,
      esCentralSinConsultasResumen,
      { texto },
      { mostrarCarga: false },
    );
  }
}
