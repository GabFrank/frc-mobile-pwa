/**
 * Compras desde el celular: la factura del proveedor (KuDE) cargada al
 * pedido. Son los tipos `…Mobile` del central (`compras-mobile.graphqls`).
 *
 * ⚠️ **Cantidades y precios de la nota van en unidades base**, y los precios
 * **con IVA incluido**, como los cargan hoy los compradores en el desktop.
 * Todo monto y toda diferencia la calcula el central: acá solo se muestra.
 *
 * Las fechas llegan como texto `yyyy-MM-dd HH:mm`: pasan por `fechaLegible`.
 */

export interface CompraPedidoResumen {
  pedidoId: number;
  proveedorId?: number | null;
  proveedorNombre?: string | null;
  proveedorRuc?: string | null;
  fecha?: string | null;
  monedaSimbolo?: string | null;
  totalPedido?: number | null;
  cantidadItems?: number | null;
  itemsPendientes?: number | null;
  cantidadNotas?: number | null;
  /** Estado de la etapa de notas: PENDIENTE, EN_PROCESO, COMPLETADA… */
  estadoEtapa?: string | null;
  /** Dónde está la compra: CREACION, RECEPCION_NOTA, RECEPCION_MERCADERIA, SOLICITUD_PAGO o CONCLUIDA. */
  etapaActual?: string | null;
  etapaEtiqueta?: string | null;
}

export interface CompraPedidoItem {
  pedidoItemId: number;
  productoId?: number | null;
  descripcion?: string | null;
  presentacionDescripcion?: string | null;
  presentacionCantidad?: number | null;
  cantidadSolicitada?: number | null;
  cantidadFacturada?: number | null;
  cantidadPendiente?: number | null;
  precioUnitario?: number | null;
  esBonificacion?: boolean | null;
  pendienteTexto?: string | null;
}

export interface CompraNota {
  id: number;
  numero?: number | null;
  numeroCompleto?: string | null;
  timbrado?: number | null;
  cdc?: string | null;
  electronica?: boolean | null;
  fecha?: string | null;
  estado?: string | null;
  estadoEtiqueta?: string | null;
  valor?: number | null;
  monedaSimbolo?: string | null;
  cantidadItems?: number | null;
  itemsSinDistribuir?: number | null;
  puedeEliminar?: boolean | null;
}

export interface CompraPedido {
  pedidoId: number;
  proveedorId?: number | null;
  proveedorNombre?: string | null;
  proveedorRuc?: string | null;
  fecha?: string | null;
  monedaDenominacion?: string | null;
  monedaSimbolo?: string | null;
  cotizacion?: number | null;
  estadoEtapa?: string | null;
  puedeCargarFacturas?: boolean | null;
  puedeFinalizar?: boolean | null;
  motivoNoOpera?: string | null;
  totalPedido?: number | null;
  totalFacturado?: number | null;
  itemsPendientes?: number | null;
  items: CompraPedidoItem[];
  notas: CompraNota[];
}

/** INFO, ADVERTENCIA o BLOQUEO (no deja confirmar). */
export type NivelAviso = 'INFO' | 'ADVERTENCIA' | 'BLOQUEO';

export interface AvisoFactura {
  /** IVA, PROVEEDOR, TOTAL, DUPLICADA, MONEDA, PRODUCTOS, CANCELADA, DISTRIBUCION, ETAPA */
  tipo: string;
  nivel: NivelAviso | string;
  mensaje: string;
}

export interface SugerenciaProducto {
  productoId: number;
  presentacionId: number;
  descripcion?: string | null;
  presentacionDescripcion?: string | null;
  factor?: number | null;
  codigo?: string | null;
  /** APRENDIDO_DESCRIPCION, CODIGO_PARECIDO, DESCRIPCION, PROVEEDOR */
  tipo?: string | null;
  motivo?: string | null;
  /**
   * La descripción del renglón ya se vinculó antes a este producto, sin
   * ambigüedad: se ofrece para confirmar con un toque. Lo decide el central.
   */
  preseleccionada?: boolean | null;
}

export type EstadoRenglon = 'OK' | 'DIFERENCIA' | 'FUERA_DE_PEDIDO' | 'SIN_PRODUCTO';

export interface RenglonFactura {
  id: number;
  orden?: number | null;
  codigoProveedor?: string | null;
  gtin?: string | null;
  gtinPaquete?: string | null;
  descripcion?: string | null;
  unidadMedida?: string | null;
  cantidad?: number | null;
  precioUnitario?: number | null;
  descuentoUnitario?: number | null;
  porcentajeDescuento?: number | null;
  total?: number | null;
  tasaIva?: number | null;
  ivaTexto?: string | null;
  lote?: string | null;
  vencimiento?: string | null;
  esBonificacion?: boolean | null;
  estado: EstadoRenglon | string;
  estadoEtiqueta?: string | null;
  tipoMatch?: string | null;
  tipoMatchEtiqueta?: string | null;
  productoId?: number | null;
  productoDescripcion?: string | null;
  presentacionId?: number | null;
  presentacionDescripcion?: string | null;
  factor?: number | null;
  pedidoItemId?: number | null;
  cantidadBase?: number | null;
  precioUnitarioBase?: number | null;
  pedidoCantidadPendiente?: number | null;
  pedidoPrecioUnitario?: number | null;
  diferencias: string[];
  avisosIva: string[];
  avisos: string[];
  /** No bloquean, pero mandan el renglón a «Para revisar» (código de otro producto, producto repetido). */
  alertas?: string[];
  requiereObservacion?: boolean | null;
  observacionFaltante?: boolean | null;
  observacion?: string | null;
  sugerencias: SugerenciaProducto[];
}

export interface FacturaProveedor {
  id: number;
  /** PEDIDO: se carga a un pedido existente. NUEVA_COMPRA: la factura crea el pedido. */
  modo?: 'PEDIDO' | 'NUEVA_COMPRA' | string | null;
  /** Solo si la factura la trae (pago al contado con su tipo). Si no, la elige el comprador. */
  formaPagoId?: number | null;
  formaPagoDescripcion?: string | null;
  /** Cómo lo escribió el proveedor: «Cheque», «Efectivo»… */
  tipoPagoFactura?: string | null;
  /** Días de crédito, solo si la factura los trae. */
  plazoCredito?: number | null;
  pedidoId?: number | null;
  /** `null` en una factura en papel (no tiene CDC). */
  cdc: string | null;
  /** SIFEN: leída del QR. FOTO: leída de una foto de la factura en papel. */
  origen?: 'SIFEN' | 'FOTO' | null;
  tipoDocumento?: number | null;
  tipoDocumentoDescripcion?: string | null;
  emisorRuc?: string | null;
  emisorNombre?: string | null;
  receptorRuc?: string | null;
  receptorNombre?: string | null;
  timbrado?: number | null;
  establecimiento?: string | null;
  puntoExpedicion?: string | null;
  numero?: string | null;
  numeroCompleto?: string | null;
  fechaEmision?: string | null;
  condicion?: string | null;
  moneda?: string | null;
  /** La moneda del sistema que corresponde a la de la factura. */
  monedaId?: number | string | null;
  monedaSimbolo?: string | null;
  cotizacion?: number | null;
  subtotalExenta?: number | null;
  subtotalIva5?: number | null;
  subtotalIva10?: number | null;
  totalDescuento?: number | null;
  totalGeneral?: number | null;
  totalIva5?: number | null;
  totalIva10?: number | null;
  totalIva?: number | null;
  totalNota?: number | null;
  /** Hay renglones sin producto, pero la compra se puede crear con los demás. Solo en la factura nueva. */
  puedeCrearSoloReconocidos?: boolean | null;
  renglonesReconocidos?: number | null;
  montoReconocido?: number | null;
  /** Lo que suman los renglones sin producto. */
  montoSinCargar?: number | null;
  consultadaEn?: string | null;
  proveedorId?: number | null;
  proveedorNombre?: string | null;
  renglonesOk?: number | null;
  renglonesConDiferencia?: number | null;
  renglonesFueraDePedido?: number | null;
  renglonesSinProducto?: number | null;
  renglonesSinObservacion?: number | null;
  puedeConfirmar?: boolean | null;
  motivoNoConfirma?: string | null;
  notaRecepcionId?: number | null;
  avisos: AvisoFactura[];
  renglones: RenglonFactura[];
  itemsNoFacturados: CompraPedidoItem[];
}

/** Un renglón de la factura que no se cargó en la compra: falta cargarlo o está marcado «No cargar». */
export interface RenglonPendiente {
  id: number;
  orden?: number | null;
  codigoProveedor?: string | null;
  gtin?: string | null;
  descripcion?: string | null;
  cantidad?: number | null;
  unidadMedida?: string | null;
  precioUnitario?: number | null;
  total?: number | null;
  descartado: boolean;
  motivoDescarte?: string | null;
  descartadoPor?: string | null;
  /** Productos parecidos, los mismos que al revisar la factura; vacío si está descartado. */
  sugerencias?: SugerenciaProducto[];
}

/** Una factura que espera la planificación, con los renglones que no se cargaron. */
export interface FacturaPendiente {
  documentoId: number;
  numeroCompleto?: string | null;
  monedaSimbolo?: string | null;
  montoPendiente: number;
  montoDescartado: number;
  /** Las sucursales de entrega del pedido: con varias, cargar un renglón pide el reparto. */
  sucursales: OpcionCompra[];
  renglones: RenglonPendiente[];
}

export interface ResumenFinalizarNotas {
  pedidoId: number;
  puedeFinalizar?: boolean | null;
  motivo?: string | null;
  cantidadNotas?: number | null;
  totalFacturado?: number | null;
  notasPendientes?: number | null;
  itemsSinFacturar: CompraPedidoItem[];
  avisos: string[];
}

/**
 * El emisor de una factura recibida, para darlo de alta como proveedor. Los
 * datos salen de la factura de SIFEN o de lo que leyó la IA en el papel.
 */
export interface ProveedorDeFactura {
  documentoId?: number | string | null;
  /** SIFEN o FOTO. */
  origen?: string | null;
  /** RUC sin DV. */
  ruc?: string | null;
  dv?: string | null;
  rucValido?: boolean | null;
  nombre?: string | null;
  nombreFantasia?: string | null;
  direccion?: string | null;
  ciudad?: string | null;
  telefono?: string | null;
  email?: string | null;
  credito?: boolean | null;
  /** Ya es proveedor. */
  proveedorId?: number | string | null;
  proveedorNombre?: string | null;
  /** Ya existe una persona con ese documento (por ejemplo, un cliente): el alta la reutiliza. */
  personaId?: number | string | null;
  personaNombre?: string | null;
  /** Con persona existente: los datos que ya tiene cargados (y el de la factura, si es otro). */
  datosDePersona?: DatoDePersona[] | null;
  puedeRegistrar: boolean;
  motivo?: string | null;
}

export interface RegistrarProveedorFacturaInput {
  documentoId: number | string;
  nombre?: string | null;
  nombreFantasia?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  email?: string | null;
  credito?: boolean | null;
  chequeDias?: number | null;
  /** Con persona existente: los campos que se actualizan con lo enviado aunque ya los tenga. */
  actualizarPersona?: CampoPersona[] | null;
}

export type CampoPersona = 'nombre' | 'nombreFantasia' | 'direccion' | 'telefono' | 'email';

/** Un dato que la persona existente ya tiene; `factura` viene si la factura trae otro distinto. */
export interface DatoDePersona {
  campo: CampoPersona;
  actual?: string | null;
  factura?: string | null;
}

export interface PedidosParaFactura {
  cdc?: string | null;
  tipoDocumentoDescripcion?: string | null;
  numeroCompleto?: string | null;
  proveedorRuc?: string | null;
  proveedorId?: number | null;
  proveedorNombre?: string | null;
  pedidos: CompraPedidoResumen[];
}

export interface OpcionCompra {
  id: number;
  descripcion?: string | null;
}

/** Lo que se elige al crear la compra desde la factura, cuando la factura no lo trae. */
/** Cuánto de un renglón va a una sucursal, en la unidad de la factura. */
export interface RepartoRenglon {
  renglonId: number;
  sucursalId: number;
  cantidad: number;
}

export interface OpcionesNuevaCompra {
  formasPago: OpcionCompra[];
  /** Sucursales con depósito y activas: las de entrega del desktop. */
  sucursales: OpcionCompra[];
  /** Monedas activas: la compra puede ir en otra que la factura, con los precios convertidos. */
  monedas: OpcionCompra[];
}

/** Una factura de proveedor leída de SIFEN, con su KuDE en PDF (base64). */
export interface KudeProveedor {
  documentoId: number | string;
  cdc: string;
  tipoDocumentoDescripcion?: string | null;
  numeroCompleto?: string | null;
  emisorNombre?: string | null;
  emisorRuc?: string | null;
  fechaEmision?: string | null;
  condicion?: string | null;
  monedaSimbolo?: string | null;
  totalGeneral?: number | null;
  cantidadRenglones?: number | null;
  cancelada?: boolean | null;
  nombreArchivo?: string | null;
  pdf: string;
}

/** Cómo quedan los precios del pedido en otra moneda. Lo calcula el central. */
export interface ConversionMoneda {
  monedaId: number | string;
  monedaSimbolo?: string | null;
  mismaMoneda?: boolean | null;
  factor?: number | null;
  totalPedido?: number | null;
  /** Listo para mostrar debajo del campo. */
  texto?: string | null;
}

/** Una presentación del producto para elegir al vincular un renglón. */
export interface PresentacionCompra {
  id: number;
  descripcion?: string | null;
  /** Unidades base: es el factor por defecto. */
  cantidad?: number | null;
  codigo?: string | null;
  /** La que sugiere el central (bulto de la descripción, código de barras o unidad). */
  sugerida?: boolean | null;
  motivo?: string | null;
  /** Precio de la factura dividido por las unidades de esta presentación (con IVA). Lo calcula el central. */
  precioPorUnidad?: number | null;
  /** «como la última compra (4.729)» o «+400 % sobre la última compra (4.729)». */
  comparacion?: string | null;
  cierraConUltimaCompra?: boolean | null;
  /** En la sugerida: las unidades del bulto cuando son varias veces la presentación (804 = 12 × 67). */
  factorSugerido?: number | null;
}

/** Cabecera leída por IA de la foto de una factura en papel; el comprador la revisa antes de confirmar. */
export interface CabeceraFacturaFoto {
  documentoId: number | string;
  pedidoId?: number | string | null;
  cantidadFotos: number;
  emisorRuc?: string | null;
  emisorNombre?: string | null;
  rucValido: boolean;
  proveedorId?: number | string | null;
  proveedorNombre?: string | null;
  receptorRuc?: string | null;
  receptorEsEmpresa?: boolean | null;
  timbrado?: number | null;
  establecimiento?: string | null;
  puntoExpedicion?: string | null;
  numero?: string | null;
  fechaEmision?: string | null;
  condicion?: string | null;
  moneda?: string | null;
  totalGeneral?: number | null;
  sumaRenglones?: number | null;
  totalesCuadran: boolean;
  cantidadRenglones: number;
  /** Campos que la IA leyó con duda. */
  dudosos: string[];
  avisos: string[];
}

/** Cabecera corregida por el comprador, para confirmar. */
export interface CabeceraFacturaFotoInput {
  documentoId: number | string;
  proveedorId: number | string;
  timbrado: number;
  establecimiento: string;
  puntoExpedicion: string;
  numero: string;
  fechaEmision: string;
  condicion?: string | null;
  totalGeneral: number;
}
