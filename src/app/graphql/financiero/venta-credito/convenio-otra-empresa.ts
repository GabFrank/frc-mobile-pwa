import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { convenioOtraEmpresaQuery, convenioRedMisComprasQuery, convenioRedMisCreditosQuery } from './graphql-query';

/** Lo que devuelve el central: `null` si no hay convenio allá o no está configurado. */
export interface ConvenioRemoto {
  empresa?: string;
  limite?: number;
  utilizado?: number;
}

export interface Response {
  data?: ConvenioRemoto | null;
}

@Injectable({
  providedIn: 'root',
})
export class ConvenioOtraEmpresaGQL extends Query<Response> {
  document = convenioOtraEmpresaQuery;
}

export interface ResponseRed {
  data?: ConvenioRemoto[] | null;
}

/** Crédito en cada empresa de la red de convenios (pwa #191). */
@Injectable({
  providedIn: 'root',
})
export class ConvenioRedMisCreditosGQL extends Query<ResponseRed> {
  document = convenioRedMisCreditosQuery;
}

/** Una compra a crédito en otra empresa de la red, con lo que falta descontar. */
export interface ConvenioRedCompra {
  id?: number;
  /** ISO-8601 con zona. */
  fecha?: string;
  numeroComprobante?: string;
  monto?: number;
  montoOriginal?: number;
  /** VIGENTE o EN_RECLAMO. */
  estado?: string;
  periodo?: string;
  fueraTermino?: boolean;
  /** Detalle de la venta tal como lo mandó esa empresa (JSON o texto); hoy no viene. */
  detalle?: string | null;
}

export interface ConvenioRedCompras {
  empresa?: string;
  /** Total de compras abiertas; si supera `compras.length`, la lista se cortó en el tope del central. */
  total?: number;
  compras?: ConvenioRedCompra[] | null;
}

export interface ResponseRedCompras {
  data?: ConvenioRedCompras[] | null;
}

/** Compras abiertas en cada empresa de la red de convenios. */
@Injectable({
  providedIn: 'root',
})
export class ConvenioRedMisComprasGQL extends Query<ResponseRedCompras> {
  document = convenioRedMisComprasQuery;
}
