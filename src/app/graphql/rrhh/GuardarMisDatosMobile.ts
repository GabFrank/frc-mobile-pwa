import { Injectable } from '@angular/core';
import { Mutation } from 'src/app/core/graphql/gql-base';
import { guardarMisDatosMobileMutation } from './graphql-query';

export interface Response { data: any; }

@Injectable({ providedIn: 'root' })
export class GuardarMisDatosMobileGQL extends Mutation<Response> { document = guardarMisDatosMobileMutation; }
