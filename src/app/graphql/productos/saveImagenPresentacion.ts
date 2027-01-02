import { Injectable } from '@angular/core';
import { Mutation } from 'src/app/core/graphql/gql-base';

import { saveImagenPresentacionMutation } from './graphql-query';

@Injectable({ providedIn: 'root' })
export class SaveImagenPresentacionGQL extends Mutation<{ data?: boolean }> {
  document = saveImagenPresentacionMutation;
}
