import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { misVacacionPeriodosMobileQuery } from './graphql-query';

export interface Response { data: any; }

@Injectable({ providedIn: 'root' })
export class MisVacacionPeriodosMobileGQL extends Query<Response> { document = misVacacionPeriodosMobileQuery; }
