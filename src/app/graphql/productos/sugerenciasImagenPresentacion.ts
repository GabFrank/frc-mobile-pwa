import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import type { SugerenciasImagen } from 'src/app/domains/productos/imagen-sugerida.model';
import { sugerenciasImagenPresentacionQuery } from './graphql-query';

@Injectable({ providedIn: 'root' })
export class SugerenciasImagenPresentacionGQL extends Query<{ data?: SugerenciasImagen }> {
  document = sugerenciasImagenPresentacionQuery;
}
