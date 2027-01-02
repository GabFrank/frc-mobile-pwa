import { Injectable } from '@angular/core';
import { Query } from 'src/app/core/graphql/gql-base';
import { convenioRedMisComprasQuery, convenioRedMisCreditosQuery } from './graphql-query';

/** Crédito en una empresa de la red, como lo devuelve el central. */
export interface ConvenioRemoto {
  empresa?: string;
  /** `null` si la empresa no lo tiene cargado. */
  limite?: number | null;
  utilizado?: number;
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
