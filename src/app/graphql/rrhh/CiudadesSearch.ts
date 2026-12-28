import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { ciudadesSearchQuery } from './graphql-query';

export interface Response { data: any; }

@Injectable({ providedIn: 'root' })
export class CiudadesSearchGQL extends Query<Response> { document = ciudadesSearchQuery; }
