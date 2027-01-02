import { inject, Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { DatosService, OpcionesOperacion } from 'src/app/core/graphql/datos.service';
import { Cliente } from 'src/app/domains/cliente/cliente.model';
import type { PageInfo } from 'src/app/domains/page-info.model';
import { EstadoVentaCredito, VentaCredito } from 'src/app/domains/venta-credito/venta-credito.model';
import { Venta } from 'src/app/domains/venta/venta.model';
import {
  ConvenioRedCompra,
  ConvenioRedCompras,
  ConvenioRedMisComprasGQL,
  ConvenioRedMisCreditosGQL,
  ConvenioRemoto,
} from 'src/app/graphql/financiero/venta-credito/convenio-otra-empresa';
import { VentaCreditoPorClientePageGQL } from 'src/app/graphql/financiero/venta-credito/venta-credito-por-cliente-id-page';
import { VentaCreditoQrAuthGQL } from 'src/app/graphql/financiero/venta-credito/venta-credito-qr-auth';
import { VentaPorIdGQL } from 'src/app/graphql/operaciones/venta/graphql/ventaPorId';
import { ClienteCreditoPorPersonaIdGQL } from 'src/app/graphql/personas/cliente/graphql/clienteCreditoPorPersonaId';
import { ClientesSearchByPersonaIdGQL } from 'src/app/graphql/personas/cliente/graphql/clienteSearchByPersonaId';

/** Convenios por página. Un mes de compras entra de sobra en la primera. */
export const TAMANO_PAGINA_CONVENIOS = 10;

/** Compras abiertas en una empresa de la red. */
export interface ComprasRed {
  /** Cuántas hay; si es mayor que `compras.length`, se muestran solo las más recientes. */
  total: number;
  compras: ConvenioRedCompra[];
}

/** Estado del crédito por convenio, listo para mostrar. */
export interface ResumenCredito {
  /** Tope que le asignó la empresa. */
  limite: number;
  /** Lo que ocupa del tope: compras abiertas menos lo que ya se descontó o cobró. */
  utilizado: number;
  /** Lo que le queda. Puede ser negativo si se pasó del tope. */
  disponible: number;
  /** Del 0 al 100, para la barra. Topado arriba: una barra no pasa del 100 %. */
  porcentaje: number;
}

/**
 * Límite que rige para el cliente (#735): el que calcula el central (crédito propio o, sin él, el del grupo de
 * convenio principal). `credito` queda de respaldo para un central que todavía no lo expone.
 */
export function limiteDeCliente(cliente: Pick<Cliente, 'credito' | 'limiteCreditoEfectivo'> | null | undefined): number {
  return cliente?.limiteCreditoEfectivo ?? cliente?.credito ?? 0;
}

/**
 * Resumen del crédito propio con el `saldo` del central, el mismo número que valida la caja.
 *
 * ⚠️ No sumar las compras abiertas: siguen ABIERTO hasta que se paga la liquidación, pero dejan de ocupar
 * crédito cuando se aprueba. Esa suma mostraba sin crédito a quien en la caja ya podía comprar (01/01/2027).
 */
export function resumenDeCliente(cliente: Cliente): ResumenCredito {
  if (cliente.saldo == null) {
    throw new Error('El servidor no informó el saldo del crédito.');
  }
  const limite = limiteDeCliente(cliente);
  return resumenDeTotales(limite, limite - cliente.saldo);
}

/** El resumen a partir del tope y lo utilizado. */
export function resumenDeTotales(limite: number, utilizado: number): ResumenCredito {
  // Sin límite no hay porcentaje que mostrar: dividir por cero daría
  // Infinity y la barra saldría llena, que es justo lo contrario de lo que
  // pasa —un cliente sin tope asignado no gastó de más—.
  const porcentaje = limite > 0 ? Math.min(100, (utilizado / limite) * 100) : 0;
  return { limite, utilizado, disponible: limite - utilizado, porcentaje };
}

/** La empresa no tiene el límite cargado: se sabe lo utilizado, no lo que queda. Nunca es un cero. */
export interface ResumenSinLimite {
  limite: null;
  utilizado: number;
  disponible: null;
  porcentaje: 0;
}

/** Crédito de la persona en la otra empresa (bodega ↔ farmacia), listo para mostrar. */
export interface CreditoOtraEmpresa {
  empresa: string;
  resumen: ResumenCredito | ResumenSinLimite;
}

/**
 * Compras a crédito por convenio del propio funcionario.
 *
 * El circuito: el empleado compra en la empresa firmando un convenio, y el
 * monto se le descuenta en la liquidación mensual o en el finiquito. Esta
 * pantalla es la vista del empleado sobre esa deuda; el cobro vive en el
 * módulo RRHH del central.
 *
 * ⚠️ **El funcionario se resuelve por `persona`, no por usuario.** El
 * convenio cuelga de un `Cliente`, y el vínculo con la cuenta de login es
 * `usuario.persona_id == cliente.persona_id`. Un usuario sin cliente
 * asociado simplemente no tiene convenios: es un caso normal, no un error.
 */
@Injectable({ providedIn: 'root' })
export class MisFinanzasService {
  private readonly datos = inject(DatosService);
  private readonly clienteGQL = inject(ClientesSearchByPersonaIdGQL);
  private readonly paginaGQL = inject(VentaCreditoPorClientePageGQL);
  private readonly creditoGQL = inject(ClienteCreditoPorPersonaIdGQL);
  private readonly ventaGQL = inject(VentaPorIdGQL);
  private readonly qrAuthGQL = inject(VentaCreditoQrAuthGQL);
  private readonly redGQL = inject(ConvenioRedMisCreditosGQL);
  private readonly redComprasGQL = inject(ConvenioRedMisComprasGQL);

  /**
   * Cliente del funcionario.
   *
   * Emite `undefined` si la persona no está registrada como cliente. Es un
   * caso legítimo —no todo empleado compra por convenio—, así que el
   * llamador lo trata como «sin convenios», no como error.
   */
  clientePorPersona(personaId: number): Observable<Cliente> {
    return this.datos.porId<Cliente>(this.clienteGQL, personaId);
  }

  conveniosPagina(
    clienteId: number,
    estado: EstadoVentaCredito | null,
    page: number,
    size = TAMANO_PAGINA_CONVENIOS,
  ): Observable<PageInfo<VentaCredito>> {
    return this.datos.consultar<PageInfo<VentaCredito>>(this.paginaGQL, {
      id: clienteId,
      estado,
      page,
      size,
    });
  }

  /**
   * Resumen del crédito de la persona en sesión, en una sola llamada.
   *
   * Emite `null` cuando la persona no está registrada como cliente: no tiene
   * convenio, así que no hay resumen que mostrar. Es un caso normal —no todo
   * empleado compra por convenio— y el llamador lo trata como «sin crédito»,
   * no como error.
   */
  resumenCredito(
    personaId: number,
    opciones?: OpcionesOperacion,
  ): Observable<ResumenCredito | null> {
    return this.datos
      .porId<Cliente>(this.creditoGQL, personaId, undefined, opciones)
      .pipe(map((cliente) => (cliente?.id == null ? null : resumenDeCliente(cliente))));
  }

  /**
   * Crédito de la persona en sesión en cada empresa de la red de convenios (pwa #191). Es la única fuente del
   * crédito en otra empresa: la conexión vieja (`convenioOtraEmpresa`) se dejó de usar (pwa #197).
   *
   * ⚠️ **Nunca emite error.** Cualquier fallo (un central que todavía no tiene la query, la base, la red) da una
   * lista vacía: así no arrastra a la tarjeta propia, que se pide por separado.
   */
  creditosRed(): Observable<CreditoOtraEmpresa[]> {
    return this.creditosRedEstado().pipe(map((r) => r.lista));
  }

  /**
   * Lo mismo que {@link creditosRed}, pero dice si la consulta falló (pwa #202): el índice de Mis finanzas no
   * puede confundir «no tenés crédito en otra empresa» con «no se pudo averiguar». Tampoco emite error.
   */
  creditosRedEstado(): Observable<{ lista: CreditoOtraEmpresa[]; fallo: boolean }> {
    return this.datos
      .consultar<ConvenioRemoto[] | null>(this.redGQL, undefined, {
        mostrarCarga: false,
        notificarError: false,
      })
      .pipe(
        map((lista) =>
          (lista ?? []).map((c) => ({
            empresa: c.empresa || 'la otra empresa',
            resumen:
              c.limite == null
                ? { limite: null, utilizado: c.utilizado ?? 0, disponible: null, porcentaje: 0 as const }
                : resumenDeTotales(c.limite, c.utilizado ?? 0),
          })),
        ),
        map((lista) => ({ lista, fallo: false })),
        catchError(() => of({ lista: [] as CreditoOtraEmpresa[], fallo: true })),
      );
  }

  /**
   * Compras abiertas en cada empresa de la red, por nombre de empresa (el mismo de {@link creditosRed}).
   *
   * ⚠️ **Nunca emite error**, igual que {@link creditosRed}: si falla (un central sin la query), no hay lista y
   * la tarjeta de crédito se sigue viendo.
   */
  comprasRed(): Observable<Record<string, ComprasRed>> {
    return this.datos
      .consultar<ConvenioRedCompras[] | null>(this.redComprasGQL, undefined, {
        mostrarCarga: false,
        notificarError: false,
      })
      .pipe(
        map((lista) => {
          const r: Record<string, ComprasRed> = {};
          for (const c of lista ?? []) {
            const compras = c.compras ?? [];
            r[c.empresa || 'la otra empresa'] = { total: c.total ?? compras.length, compras };
          }
          return r;
        }),
        catchError(() => of({})),
      );
  }

  /** Venta completa, con sus ítems, para el detalle. */
  venta(id: number, sucId: number): Observable<Venta> {
    return this.datos.consultar<Venta>(this.ventaGQL, { id, sucId });
  }

  /**
   * Autoriza una compra a crédito leyendo el QR que muestra la caja.
   *
   * `id` es el **id de la persona**, no el del usuario ni el del cliente:
   * así lo espera `ventaCreditoQrAuth` en el central.
   */
  autorizarPorQr(
    personaId: number,
    timestamp: string,
    sucursalId: number,
    secretKey: string,
  ): Observable<boolean> {
    return this.datos.consultar<boolean>(this.qrAuthGQL, {
      id: personaId,
      timestamp,
      sucursalId,
      secretKey,
    });
  }
}
