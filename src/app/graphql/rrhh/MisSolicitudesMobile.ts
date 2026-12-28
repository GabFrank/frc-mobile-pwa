import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { misSolicitudesMobileQuery } from './graphql-query';

export interface Response { data: any; }

@Injectable({ providedIn: 'root' })
export class MisSolicitudesMobileGQL extends Query<Response> { document = misSolicitudesMobileQuery; }
