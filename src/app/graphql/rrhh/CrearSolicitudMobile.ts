import { Injectable } from '@angular/core';
import { Mutation } from 'src/app/core/graphql/gql-base';
import { crearSolicitudMobileMutation } from './graphql-query';

export interface Response { data: any; }

@Injectable({ providedIn: 'root' })
export class CrearSolicitudMobileGQL extends Mutation<Response> { document = crearSolicitudMobileMutation; }
