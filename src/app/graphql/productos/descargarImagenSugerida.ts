import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';

import { descargarImagenSugeridaQuery } from './graphql-query';

@Injectable({ providedIn: 'root' })
export class DescargarImagenSugeridaGQL extends Query<{ data?: string }> {
  document = descargarImagenSugeridaQuery;
}
