import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { Cliente } from 'src/app/domains/cliente/cliente.model';
import { clienteCreditoPorPersonaId } from './graphql-query';

export interface Response {
  data?: Cliente;
}


@Injectable({
  providedIn: 'root',
})
export class ClienteCreditoPorPersonaIdGQL extends Query<Response> {
  document = clienteCreditoPorPersonaId;
}
