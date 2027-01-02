import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { Presentacion } from 'src/app/domains/productos/presentacion.model';
import { presentacionesMiniaturasQuery } from './graphql-query';

@Injectable({ providedIn: 'root' })
export class PresentacionesMiniaturasGQL extends Query<{ data?: Pick<Presentacion, 'id' | 'imagenPrincipal'>[] }> {
  document = presentacionesMiniaturasQuery;
}
