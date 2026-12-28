import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { motivosValeActivosQuery } from './graphql-query';

export interface Response { data: any; }

@Injectable({ providedIn: 'root' })
export class MotivosValeActivosGQL extends Query<Response> { document = motivosValeActivosQuery; }
