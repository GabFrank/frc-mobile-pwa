import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import type { FacturaPendiente } from 'src/app/domains/compras/compras.model';
import { renglonesPendientesQuery } from './graphql-query';

export interface Response {
  data?: FacturaPendiente[];
}

@Injectable({ providedIn: 'root' })
export class RenglonesPendientesGQL extends Query<Response> {
  document = renglonesPendientesQuery;
}
