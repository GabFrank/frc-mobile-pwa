import { Injectable } from '@angular/core';
import { Mutation } from 'src/app/core/graphql/gql-base';
import { descartarRenglonFacturaMutation } from './graphql-query';

export interface Response {
  data?: boolean;
}

@Injectable({ providedIn: 'root' })
export class DescartarRenglonFacturaGQL extends Mutation<Response> {
  document = descartarRenglonFacturaMutation;
}
