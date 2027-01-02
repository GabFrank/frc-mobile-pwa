import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import type { ParecidasImagen } from 'src/app/domains/productos/imagen-sugerida.model';
import { imagenesParecidasDeQuery } from './graphql-query';

@Injectable({ providedIn: 'root' })
export class ImagenesParecidasDeGQL extends Query<{ data?: ParecidasImagen }> {
  document = imagenesParecidasDeQuery;
}
