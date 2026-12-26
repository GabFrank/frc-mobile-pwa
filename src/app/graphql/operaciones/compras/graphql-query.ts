import { gql } from 'apollo-angular';

/**
 * Compras desde el celular: cargar la factura del proveedor al pedido
 * escaneando el KuDE.
 *
 * Todas son `…Mobile` y **no las usa el desktop**: el central las agregó en
 * paralelo a las de `gestion-compras` para aplicar en el servidor las reglas
 * que allá viven en la pantalla (`compras-mobile.graphqls`).
 */

const CAMPOS_ITEM = `
  pedidoItemId
  productoId
  descripcion
  presentacionDescripcion
  presentacionCantidad
  cantidadSolicitada
  cantidadFacturada
  cantidadPendiente
  precioUnitario
  esBonificacion
  pendienteTexto
`;

const CAMPOS_NOTA = `
  id
  numero
  numeroCompleto
  timbrado
  cdc
  electronica
  fecha
  estado
  estadoEtiqueta
  valor
  monedaSimbolo
  cantidadItems
  itemsSinDistribuir
  puedeEliminar
`;

const CAMPOS_RESUMEN = `
  pedidoId
  proveedorId
  proveedorNombre
  proveedorRuc
  fecha
  monedaSimbolo
  totalPedido
  cantidadItems
  itemsPendientes
  cantidadNotas
  estadoEtapa
  etapaActual
  etapaEtiqueta
`;

const CAMPOS_PEDIDO = `
  pedidoId
  proveedorId
  proveedorNombre
  proveedorRuc
  fecha
  monedaDenominacion
  monedaSimbolo
  cotizacion
  estadoEtapa
  puedeCargarFacturas
  puedeFinalizar
  motivoNoOpera
  totalPedido
  totalFacturado
  itemsPendientes
  items { ${CAMPOS_ITEM} }
  notas { ${CAMPOS_NOTA} }
`;

const CAMPOS_SUGERENCIA = `
  productoId
  presentacionId
  descripcion
  presentacionDescripcion
  factor
  codigo
  tipo
  motivo
  preseleccionada
`;

const CAMPOS_FACTURA = `
  id
  modo
  formaPagoId
  formaPagoDescripcion
  tipoPagoFactura
  plazoCredito
  pedidoId
  cdc
  origen
  tipoDocumento
  tipoDocumentoDescripcion
  emisorRuc
  emisorNombre
  receptorRuc
  receptorNombre
  timbrado
  establecimiento
  puntoExpedicion
  numero
  numeroCompleto
  fechaEmision
  condicion
  moneda
  monedaId
  monedaSimbolo
  cotizacion
  subtotalExenta
  subtotalIva5
  subtotalIva10
  totalDescuento
  totalGeneral
  totalIva5
  totalIva10
  totalIva
  totalNota
  puedeCrearSoloReconocidos
  renglonesReconocidos
  montoReconocido
  montoSinCargar
  consultadaEn
  proveedorId
  proveedorNombre
  renglonesOk
  renglonesConDiferencia
  renglonesFueraDePedido
  renglonesSinProducto
  renglonesSinObservacion
  puedeConfirmar
  motivoNoConfirma
  notaRecepcionId
  avisos { tipo nivel mensaje }
  renglones {
    id
    orden
    codigoProveedor
    gtin
    gtinPaquete
    descripcion
    unidadMedida
    cantidad
    precioUnitario
    descuentoUnitario
    porcentajeDescuento
    total
    tasaIva
    ivaTexto
    lote
    vencimiento
    esBonificacion
    estado
    estadoEtiqueta
    tipoMatch
    tipoMatchEtiqueta
    productoId
    productoDescripcion
    presentacionId
    presentacionDescripcion
    factor
    pedidoItemId
    cantidadBase
    precioUnitarioBase
    pedidoCantidadPendiente
    pedidoPrecioUnitario
    diferencias
    avisosIva
    avisos
    alertas
    requiereObservacion
    observacionFaltante
    observacion
    sugerencias { ${CAMPOS_SUGERENCIA} }
  }
  itemsNoFacturados { ${CAMPOS_ITEM} }
`;

export const pedidosEsperandoFacturaQuery = gql`
  query ($texto: String, $soloEsperandoFactura: Boolean, $page: Int, $size: Int) {
    data: comprasMobile(texto: $texto, soloEsperandoFactura: $soloEsperandoFactura, page: $page, size: $size) {
      getTotalPages
      getTotalElements
      hasNext
      getContent { ${CAMPOS_RESUMEN} }
    }
  }
`;

export const pedidoComprasQuery = gql`
  query ($pedidoId: ID!) {
    data: pedidoComprasMobile(pedidoId: $pedidoId) { ${CAMPOS_PEDIDO} }
  }
`;

export const pedidosParaFacturaQuery = gql`
  query ($qr: String!) {
    data: pedidosParaFacturaMobile(qr: $qr) {
      cdc
      tipoDocumentoDescripcion
      numeroCompleto
      proveedorRuc
      proveedorId
      proveedorNombre
      pedidos { ${CAMPOS_RESUMEN} }
    }
  }
`;

export const facturaProveedorQuery = gql`
  query ($id: ID!, $pedidoId: ID) {
    data: facturaProveedorMobile(id: $id, pedidoId: $pedidoId) { ${CAMPOS_FACTURA} }
  }
`;

export const resumenFinalizarNotasQuery = gql`
  query ($pedidoId: ID!) {
    data: resumenFinalizarNotasMobile(pedidoId: $pedidoId) {
      pedidoId
      puedeFinalizar
      motivo
      cantidadNotas
      totalFacturado
      notasPendientes
      itemsSinFacturar { ${CAMPOS_ITEM} }
      avisos
    }
  }
`;

export const leerFacturaProveedorMutation = gql`
  mutation ($pedidoId: ID!, $qr: String!) {
    data: leerFacturaProveedorMobile(pedidoId: $pedidoId, qr: $qr) { ${CAMPOS_FACTURA} }
  }
`;

export const vincularRenglonFacturaMutation = gql`
  mutation ($renglonId: ID!, $presentacionId: ID!, $factor: Float, $recordar: Boolean) {
    data: vincularRenglonFacturaMobile(
      renglonId: $renglonId
      presentacionId: $presentacionId
      factor: $factor
      recordar: $recordar
    ) { ${CAMPOS_FACTURA} }
  }
`;

export const observarRenglonFacturaMutation = gql`
  mutation ($renglonId: ID!, $observacion: String) {
    data: observarRenglonFacturaMobile(renglonId: $renglonId, observacion: $observacion) { ${CAMPOS_FACTURA} }
  }
`;

export const confirmarFacturaMutation = gql`
  mutation ($documentoId: ID!, $pedidoId: ID!) {
    data: confirmarFacturaMobile(documentoId: $documentoId, pedidoId: $pedidoId) { ${CAMPOS_NOTA} }
  }
`;

export const eliminarNotaComprasMutation = gql`
  mutation ($notaId: ID!) {
    data: eliminarNotaComprasMobile(notaId: $notaId) { ${CAMPOS_PEDIDO} }
  }
`;

export const finalizarRecepcionNotasMutation = gql`
  mutation ($pedidoId: ID!) {
    data: finalizarRecepcionNotasMobile(pedidoId: $pedidoId) { ${CAMPOS_PEDIDO} }
  }
`;

export const facturaNuevaCompraQuery = gql`
  query ($id: ID!) {
    data: facturaNuevaCompraMobile(id: $id) { ${CAMPOS_FACTURA} }
  }
`;

export const opcionesNuevaCompraQuery = gql`
  query {
    data: opcionesNuevaCompraMobile {
      formasPago { id descripcion }
      sucursales { id descripcion }
      monedas { id descripcion }
    }
  }
`;

export const kudeFacturaProveedorMutation = gql`
  mutation ($qr: String!) {
    data: kudeFacturaProveedorMobile(qr: $qr) {
      documentoId
      cdc
      tipoDocumentoDescripcion
      numeroCompleto
      emisorNombre
      emisorRuc
      fechaEmision
      condicion
      monedaSimbolo
      totalGeneral
      cantidadRenglones
      cancelada
      nombreArchivo
      pdf
    }
  }
`;

export const conversionMonedaCompraQuery = gql`
  query ($documentoId: ID!, $monedaId: ID!) {
    data: conversionMonedaCompraMobile(documentoId: $documentoId, monedaId: $monedaId) {
      monedaId
      monedaSimbolo
      mismaMoneda
      factor
      totalPedido
      texto
    }
  }
`;

export const leerFacturaNuevaCompraMutation = gql`
  mutation ($qr: String!) {
    data: leerFacturaNuevaCompraMobile(qr: $qr) { ${CAMPOS_FACTURA} }
  }
`;

export const crearCompraDesdeFacturaMutation = gql`
  mutation (
    $documentoId: ID!
    $formaPagoId: ID
    $plazoCredito: Int
    $sucursalIds: [ID!]
    $repartos: [RepartoRenglonMobileInput!]
    $monedaId: ID
    $soloReconocidos: Boolean
  ) {
    data: crearCompraDesdeFacturaMobile(
      documentoId: $documentoId
      formaPagoId: $formaPagoId
      plazoCredito: $plazoCredito
      sucursalIds: $sucursalIds
      repartos: $repartos
      monedaId: $monedaId
      soloReconocidos: $soloReconocidos
    ) { ${CAMPOS_PEDIDO} }
  }
`;

export const presentacionesCompraQuery = gql`
  query ($productoId: ID!, $renglonId: ID) {
    data: presentacionesCompraMobile(productoId: $productoId, renglonId: $renglonId) {
      id
      descripcion
      cantidad
      codigo
      sugerida
      motivo
      precioPorUnidad
      comparacion
      cierraConUltimaCompra
      factorSugerido
    }
  }
`;

export const fotoFacturaQuery = gql`
  query ($documentoId: ID!, $orden: Int!) {
    data: fotoFacturaMobile(documentoId: $documentoId, orden: $orden)
  }
`;

export const leerFacturaFotoMutation = gql`
  mutation ($fotos: [String!]!, $pedidoId: ID) {
    data: leerFacturaFotoMobile(fotos: $fotos, pedidoId: $pedidoId) {
      documentoId
      pedidoId
      cantidadFotos
      emisorRuc
      emisorNombre
      rucValido
      proveedorId
      proveedorNombre
      receptorRuc
      receptorEsEmpresa
      timbrado
      establecimiento
      puntoExpedicion
      numero
      fechaEmision
      condicion
      moneda
      totalGeneral
      sumaRenglones
      totalesCuadran
      cantidadRenglones
      dudosos
      avisos
    }
  }
`;

export const confirmarCabeceraFacturaFotoMutation = gql`
  mutation ($input: CabeceraFacturaFotoInput!) {
    data: confirmarCabeceraFacturaFotoMobile(input: $input) { ${CAMPOS_FACTURA} }
  }
`;

const CAMPOS_PROVEEDOR_DE_FACTURA = `
  documentoId
  origen
  ruc
  dv
  rucValido
  nombre
  nombreFantasia
  direccion
  ciudad
  telefono
  email
  credito
  proveedorId
  proveedorNombre
  personaId
  personaNombre
  datosDePersona {
    campo
    actual
    factura
  }
  puedeRegistrar
  motivo
`;

/** Es mutation porque con `qr` el central puede consultar SIFEN y guardar la factura. */
export const proveedorDeFacturaMutation = gql`
  mutation ($qr: String, $documentoId: ID) {
    data: proveedorDeFacturaMobile(qr: $qr, documentoId: $documentoId) { ${CAMPOS_PROVEEDOR_DE_FACTURA} }
  }
`;

export const registrarProveedorDeFacturaMutation = gql`
  mutation ($input: RegistrarProveedorFacturaInput!) {
    data: registrarProveedorDeFacturaMobile(input: $input) { ${CAMPOS_PROVEEDOR_DE_FACTURA} }
  }
`;

/** Los renglones de la factura que quedaron afuera de la compra: los pendientes y los marcados «No cargar». */
export const renglonesPendientesQuery = gql`
  query ($pedidoId: ID!) {
    data: renglonesFacturaPendientesPedido(pedidoId: $pedidoId) {
      documentoId
      numeroCompleto
      monedaSimbolo
      montoPendiente
      montoDescartado
      sucursales { id descripcion }
      renglones {
        id
        orden
        codigoProveedor
        gtin
        descripcion
        cantidad
        unidadMedida
        precioUnitario
        total
        descartado
        motivoDescarte
        descartadoPor
        sugerencias { ${CAMPOS_SUGERENCIA} }
      }
    }
  }
`;

export const cargarRenglonFacturaMutation = gql`
  mutation (
    $renglonId: ID!
    $presentacionId: ID!
    $factor: Float
    $recordar: Boolean
    $repartos: [RepartoRenglonMobileInput!]
  ) {
    data: cargarRenglonFacturaMobile(
      renglonId: $renglonId
      presentacionId: $presentacionId
      factor: $factor
      recordar: $recordar
      repartos: $repartos
    ) { ${CAMPOS_PEDIDO} }
  }
`;

export const descartarRenglonFacturaMutation = gql`
  mutation ($renglonId: ID!, $motivo: String!) {
    data: descartarRenglonFactura(renglonId: $renglonId, motivo: $motivo)
  }
`;

export const restaurarRenglonFacturaMutation = gql`
  mutation ($renglonId: ID!) {
    data: restaurarRenglonFactura(renglonId: $renglonId)
  }
`;
