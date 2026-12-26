import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { DatosService } from 'src/app/core/graphql/datos.service';
import type {
  CompraNota,
  CompraPedido,
  CompraPedidoResumen,
  ConversionMoneda,
  KudeProveedor,
  CabeceraFacturaFoto,
  CabeceraFacturaFotoInput,
  FacturaPendiente,
  FacturaProveedor,
  OpcionesNuevaCompra,
  PedidosParaFactura,
  PresentacionCompra,
  RepartoRenglon,
  ResumenFinalizarNotas,
  ProveedorDeFactura,
  RegistrarProveedorFacturaInput,
} from 'src/app/domains/compras/compras.model';
import type { PageInfo } from 'src/app/domains/page-info.model';
import { CargarRenglonFacturaGQL } from 'src/app/graphql/operaciones/compras/cargarRenglonFactura';
import { DescartarRenglonFacturaGQL } from 'src/app/graphql/operaciones/compras/descartarRenglonFactura';
import { RenglonesPendientesGQL } from 'src/app/graphql/operaciones/compras/renglonesPendientes';
import { RestaurarRenglonFacturaGQL } from 'src/app/graphql/operaciones/compras/restaurarRenglonFactura';
import { ConfirmarFacturaGQL } from 'src/app/graphql/operaciones/compras/confirmarFactura';
import { CrearCompraDesdeFacturaGQL } from 'src/app/graphql/operaciones/compras/crearCompraDesdeFactura';
import { FacturaNuevaCompraGQL } from 'src/app/graphql/operaciones/compras/facturaNuevaCompra';
import { LeerFacturaNuevaCompraGQL } from 'src/app/graphql/operaciones/compras/leerFacturaNuevaCompra';
import { OpcionesNuevaCompraGQL } from 'src/app/graphql/operaciones/compras/opcionesNuevaCompra';
import { ConversionMonedaCompraGQL } from 'src/app/graphql/operaciones/compras/conversionMonedaCompra';
import { KudeFacturaProveedorGQL } from 'src/app/graphql/operaciones/compras/kudeFacturaProveedor';
import { EliminarNotaComprasGQL } from 'src/app/graphql/operaciones/compras/eliminarNotaCompras';
import { FacturaProveedorGQL } from 'src/app/graphql/operaciones/compras/facturaProveedor';
import { FinalizarRecepcionNotasGQL } from 'src/app/graphql/operaciones/compras/finalizarRecepcionNotas';
import { LeerFacturaProveedorGQL } from 'src/app/graphql/operaciones/compras/leerFacturaProveedor';
import { ObservarRenglonFacturaGQL } from 'src/app/graphql/operaciones/compras/observarRenglonFactura';
import { PresentacionesCompraGQL } from 'src/app/graphql/operaciones/compras/presentacionesCompra';
import { PedidoComprasGQL } from 'src/app/graphql/operaciones/compras/pedidoCompras';
import { PedidosEsperandoFacturaGQL } from 'src/app/graphql/operaciones/compras/pedidosEsperandoFactura';
import { PedidosParaFacturaGQL } from 'src/app/graphql/operaciones/compras/pedidosParaFactura';
import { ResumenFinalizarNotasGQL } from 'src/app/graphql/operaciones/compras/resumenFinalizarNotas';
import { ConfirmarCabeceraFacturaFotoGQL } from 'src/app/graphql/operaciones/compras/confirmarCabeceraFacturaFoto';
import { FotoFacturaGQL } from 'src/app/graphql/operaciones/compras/fotoFactura';
import { LeerFacturaFotoGQL } from 'src/app/graphql/operaciones/compras/leerFacturaFoto';
import { ProveedorDeFacturaGQL } from 'src/app/graphql/operaciones/compras/proveedorDeFactura';
import { RegistrarProveedorDeFacturaGQL } from 'src/app/graphql/operaciones/compras/registrarProveedorDeFactura';
import { VincularRenglonFacturaGQL } from 'src/app/graphql/operaciones/compras/vincularRenglonFactura';

/**
 * Compras: la factura del proveedor cargada al pedido desde el celular.
 *
 * ⚠️ **Solo transporta.** El cruce con el pedido, las diferencias, los avisos
 * de IVA, qué exige observación y si se puede confirmar lo decide el central;
 * la pantalla muestra lo que vuelve. Por eso cada escritura sobre la factura
 * devuelve la factura entera recalculada.
 */
@Injectable({ providedIn: 'root' })
export class ComprasService {
  private readonly datos = inject(DatosService);
  private readonly pedidosGQL = inject(PedidosEsperandoFacturaGQL);
  private readonly pedidoGQL = inject(PedidoComprasGQL);
  private readonly paraFacturaGQL = inject(PedidosParaFacturaGQL);
  private readonly facturaGQL = inject(FacturaProveedorGQL);
  private readonly resumenGQL = inject(ResumenFinalizarNotasGQL);
  private readonly leerGQL = inject(LeerFacturaProveedorGQL);
  private readonly vincularGQL = inject(VincularRenglonFacturaGQL);
  private readonly observarGQL = inject(ObservarRenglonFacturaGQL);
  private readonly confirmarGQL = inject(ConfirmarFacturaGQL);
  private readonly eliminarGQL = inject(EliminarNotaComprasGQL);
  private readonly finalizarGQL = inject(FinalizarRecepcionNotasGQL);
  private readonly facturaNuevaGQL = inject(FacturaNuevaCompraGQL);
  private readonly opcionesGQL = inject(OpcionesNuevaCompraGQL);
  private readonly conversionGQL = inject(ConversionMonedaCompraGQL);
  private readonly kudeGQL = inject(KudeFacturaProveedorGQL);
  private readonly leerNuevaGQL = inject(LeerFacturaNuevaCompraGQL);
  private readonly crearCompraGQL = inject(CrearCompraDesdeFacturaGQL);
  private readonly presentacionesGQL = inject(PresentacionesCompraGQL);
  private readonly leerFotoGQL = inject(LeerFacturaFotoGQL);
  private readonly confirmarFotoGQL = inject(ConfirmarCabeceraFacturaFotoGQL);
  private readonly fotoGQL = inject(FotoFacturaGQL);
  private readonly proveedorDeFacturaGQL = inject(ProveedorDeFacturaGQL);
  private readonly registrarProveedorGQL = inject(RegistrarProveedorDeFacturaGQL);
  private readonly pendientesGQL = inject(RenglonesPendientesGQL);
  private readonly cargarRenglonGQL = inject(CargarRenglonFacturaGQL);
  private readonly descartarGQL = inject(DescartarRenglonFacturaGQL);
  private readonly restaurarGQL = inject(RestaurarRenglonFacturaGQL);

  // ────────────────────────────────────────────────────────────── Lecturas ──

  /** Las compras, la última primero. Con `soloEsperandoFactura`, solo las de la etapa de notas abierta. */
  pedidos(
    texto: string,
    page = 0,
    size = 20,
    soloEsperandoFactura = false,
  ): Observable<PageInfo<CompraPedidoResumen>> {
    return this.datos.consultar<PageInfo<CompraPedidoResumen>>(this.pedidosGQL, {
      texto: texto.trim() || null,
      soloEsperandoFactura,
      page,
      size,
    });
  }

  pedido(pedidoId: number): Observable<CompraPedido> {
    return this.datos.consultar<CompraPedido>(
      this.pedidoGQL,
      { pedidoId },
    );
  }

  /** Los renglones de la factura que no se cargaron en la compra. Consulta secundaria: la pantalla muestra el error. */
  renglonesPendientes(pedidoId: number): Observable<FacturaPendiente[]> {
    return this.datos.consultar<FacturaPendiente[]>(this.pendientesGQL, { pedidoId }, { notificarError: false });
  }

  /** De qué proveedor es la factura escaneada y qué pedidos suyos la esperan. */
  pedidosParaFactura(qr: string): Observable<PedidosParaFactura> {
    return this.datos.consultar<PedidosParaFactura>(
      this.paraFacturaGQL,
      { qr },
    );
  }

  factura(documentoId: number, pedidoId: number): Observable<FacturaProveedor> {
    return this.datos.consultar<FacturaProveedor>(
      this.facturaGQL,
      { id: documentoId, pedidoId },
    );
  }

  resumenFinalizar(pedidoId: number): Observable<ResumenFinalizarNotas> {
    return this.datos.consultar<ResumenFinalizarNotas>(
      this.resumenGQL,
      { pedidoId },
    );
  }

  // ───────────────────────────────────────────────────────────── Escrituras ──

  /**
   * Trae la factura de SIFEN (o de la caché del central) y la cruza con el
   * pedido. Es una mutation porque guarda la factura y el cruce.
   */
  leerFactura(pedidoId: number, qr: string): Observable<FacturaProveedor> {
    return this.datos.mutar<FacturaProveedor>(this.leerGQL, { pedidoId, qr });
  }

  vincularRenglon(
    renglonId: number,
    presentacionId: number,
    factor: number | null,
    recordar: boolean,
  ): Observable<FacturaProveedor> {
    return this.datos.mutar<FacturaProveedor>(
      this.vincularGQL,
      { renglonId, presentacionId, factor, recordar },
      { mensajeExito: 'Producto vinculado' },
    );
  }

  observarRenglon(renglonId: number, observacion: string | null): Observable<FacturaProveedor> {
    return this.datos.mutar<FacturaProveedor>(this.observarGQL, { renglonId, observacion });
  }

  /**
   * Carga en el pedido un renglón que quedó afuera: el central crea el ítem con
   * su cantidad, su precio y su reparto, igual que al crear la compra.
   */
  cargarRenglon(datos: {
    renglonId: number;
    presentacionId: number;
    factor: number | null;
    recordar: boolean;
    /** Solo con varias sucursales de entrega. */
    repartos: RepartoRenglon[];
  }): Observable<CompraPedido> {
    return this.datos.mutar<CompraPedido>(this.cargarRenglonGQL, datos, {
      mensajeExito: 'Renglón cargado en el pedido',
    });
  }

  /** «No cargar»: el renglón queda afuera de la nota, con el motivo. */
  descartarRenglon(renglonId: number, motivo: string): Observable<boolean> {
    return this.datos.mutar<boolean>(this.descartarGQL, { renglonId, motivo }, {
      mensajeExito: 'El renglón no se va a cargar',
    });
  }

  restaurarRenglon(renglonId: number): Observable<boolean> {
    return this.datos.mutar<boolean>(this.restaurarGQL, { renglonId }, {
      mensajeExito: 'El renglón vuelve a estar pendiente',
    });
  }

  confirmarFactura(documentoId: number, pedidoId: number): Observable<CompraNota> {
    return this.datos.mutar<CompraNota>(
      this.confirmarGQL,
      { documentoId, pedidoId },
      { mensajeExito: 'Factura cargada al pedido' },
    );
  }

  eliminarNota(notaId: number): Observable<CompraPedido> {
    return this.datos.mutar<CompraPedido>(
      this.eliminarGQL,
      { notaId },
      { mensajeExito: 'Nota eliminada' },
    );
  }

  finalizar(pedidoId: number): Observable<CompraPedido> {
    return this.datos.mutar<CompraPedido>(
      this.finalizarGQL,
      { pedidoId },
      { mensajeExito: 'Conciliación finalizada: el pedido pasa a recepción de mercadería' },
    );
  }

  /** Las presentaciones del producto para vincular un renglón, con la sugerida marcada por el central. */
  presentaciones(productoId: number, renglonId: number): Observable<PresentacionCompra[]> {
    return this.datos.consultar<PresentacionCompra[]>(this.presentacionesGQL, { productoId, renglonId });
  }

  // ──────────────────────────────────────────────────── Factura en papel ──

  /** La IA lee las fotos (data URI) y devuelve la cabecera para revisar. Con `pedidoId`, la factura va a ese pedido. */
  leerFacturaFoto(fotos: string[], pedidoId: number | null): Observable<CabeceraFacturaFoto> {
    return this.datos.mutar<CabeceraFacturaFoto>(this.leerFotoGQL, { fotos, pedidoId });
  }

  /** Confirma la cabecera corregida por el comprador; devuelve la factura entera recalculada. */
  confirmarCabeceraFoto(input: CabeceraFacturaFotoInput): Observable<FacturaProveedor> {
    return this.datos.mutar<FacturaProveedor>(this.confirmarFotoGQL, { input });
  }

  /** Una de las fotos de la factura, como data URI. Consulta secundaria: no avisa sola. */
  fotoFactura(documentoId: number, orden: number): Observable<string> {
    return this.datos.consultar<string>(this.fotoGQL, { documentoId, orden }, { notificarError: false });
  }

  // ───────────────────────────────────────────── La factura crea la compra ──

  /** Trae la factura de SIFEN para crear con ella la compra entera (sin pedido previo). */
  leerFacturaNuevaCompra(qr: string): Observable<FacturaProveedor> {
    return this.datos.mutar<FacturaProveedor>(this.leerNuevaGQL, { qr });
  }

  facturaNuevaCompra(documentoId: number): Observable<FacturaProveedor> {
    return this.datos.consultar<FacturaProveedor>(this.facturaNuevaGQL, { id: documentoId });
  }

  /** Formas de pago y sucursales, para lo que la factura no trae. Consulta secundaria: no avisa sola. */
  opcionesNuevaCompra(): Observable<OpcionesNuevaCompra> {
    return this.datos.consultar<OpcionesNuevaCompra>(this.opcionesGQL, {}, { notificarError: false });
  }

  /** La factura del proveedor en PDF: el central la trae de SIFEN y la arma. Solo consulta. */
  kudeFacturaProveedor(qr: string): Observable<KudeProveedor> {
    return this.datos.mutar<KudeProveedor>(this.kudeGQL, { qr });
  }

  /**
   * El emisor de la factura, para darlo de alta como proveedor. Con `qr` el
   * central trae la factura de SIFEN (o de la caché); con `documentoId` usa la
   * ya guardada (la factura en papel). El diálogo muestra el error: no avisa sola.
   */
  proveedorDeFactura(origen: { qr?: string; documentoId?: number | string }): Observable<ProveedorDeFactura> {
    return this.datos.mutar<ProveedorDeFactura>(
      this.proveedorDeFacturaGQL,
      { qr: origen.qr ?? null, documentoId: origen.documentoId ?? null },
      { notificarError: false },
    );
  }

  /** Alta del proveedor con los datos de la factura. Idempotente por RUC en el central. */
  registrarProveedorDeFactura(input: RegistrarProveedorFacturaInput): Observable<ProveedorDeFactura> {
    return this.datos.mutar<ProveedorDeFactura>(this.registrarProveedorGQL, { input }, { notificarError: false });
  }

  /** Los precios del pedido en otra moneda que la factura. La conversión la hace el central. */
  conversionMoneda(documentoId: number, monedaId: number): Observable<ConversionMoneda> {
    return this.datos.consultar<ConversionMoneda>(this.conversionGQL, { documentoId, monedaId }, { notificarError: false });
  }

  /**
   * Crea el pedido, sus ítems con el reparto, finaliza la planificación y
   * carga la nota. Todo en el central, en una sola transacción.
   *
   * ⚠️ La compra queda **en la recepción documental**: no la finaliza, así la
   * planificación se puede reabrir desde el desktop para corregir un ítem.
   */
  crearCompraDesdeFactura(datos: {
    documentoId: number;
    formaPagoId: number | null;
    plazoCredito: number | null;
    sucursalIds: number[];
    /** Solo con varias sucursales: cuánto de cada renglón va a cada una. */
    repartos: RepartoRenglon[];
    /** La moneda del pedido; sin ella, la de la factura. */
    monedaId: number | null;
    /** Dejar afuera los renglones sin producto: quedan pendientes en el pedido. */
    soloReconocidos: boolean;
  }): Observable<CompraPedido> {
    return this.datos.mutar<CompraPedido>(this.crearCompraGQL, datos, {
      mensajeExito: 'Compra creada con la factura',
    });
  }
}
