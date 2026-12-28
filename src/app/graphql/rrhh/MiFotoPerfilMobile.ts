import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { miFotoPerfilMobileQuery } from './graphql-query';

export interface Response { data: any; }

@Injectable({ providedIn: 'root' })
export class MiFotoPerfilMobileGQL extends Query<Response> { document = miFotoPerfilMobileQuery; }
