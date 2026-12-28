import gql from 'graphql-tag';

export const miResumenRrhhMobileQuery = gql`
  query ($usuarioId: ID!) {
    data: miResumenRrhhMobile(usuarioId: $usuarioId) {
      funcionarioId nombre saldoVacacionesDias
      valesPendientesCantidad valesPendientesMonto
      ultimoReciboPeriodo ultimoReciboNeto
    }
  }
`;

export const misRecibosMobileQuery = gql`
  query ($usuarioId: ID!, $page: Int, $size: Int) {
    data: misRecibosMobile(usuarioId: $usuarioId, page: $page, size: $size) {
      id periodo totalNeto estado fechaPago
    }
  }
`;

export const misValesMobileQuery = gql`
  query ($usuarioId: ID!, $page: Int, $size: Int) {
    data: misValesMobile(usuarioId: $usuarioId, page: $page, size: $size) {
      id monto montoSolicitado fecha estado motivo { id } motivoRechazo
    }
  }
`;

export const misVacacionesMobileQuery = gql`
  query ($usuarioId: ID!) {
    data: misVacacionesMobile(usuarioId: $usuarioId) {
      id anioServicio diasGenerados diasGozados
    }
  }
`;

export const imprimirReciboLiquidacionQuery = gql`
  query ($id: ID!) { data: imprimirReciboLiquidacion(id: $id) }
`;

export const solicitarValeMobileMutation = gql`
  mutation ($usuarioId: ID!, $motivoId: ID, $monto: Float!, $esAdelanto: Boolean, $claveIdempotencia: String) {
    data: solicitarValeMobile(usuarioId: $usuarioId, motivoId: $motivoId, monto: $monto, esAdelanto: $esAdelanto, claveIdempotencia: $claveIdempotencia) {
      id monto estado
    }
  }
`;

export const motivosValeActivosQuery = gql`
  query { data: motivosValeActivos { id nombre } }
`;

export const misDatosMobileQuery = gql`
  query {
    data: misDatosMobile {
      documento nacimiento sexo direccion ciudad { id descripcion } telefono email contactoEmergenciaNombre contactoEmergenciaTelefono tieneFoto ubicacionUrl faltantes
    }
  }
`;

/** Aparte de misDatosMobile: esa corre en Inicio y antes de cada vale, y no tiene que cargar la foto. */
export const miFotoPerfilMobileQuery = gql`
  query {
    data: miFotoPerfilMobile
  }
`;

/** Desde 2 letras: con el texto vacío el central falla. */
export const ciudadesSearchQuery = gql`
  query ($texto: String) {
    data: ciudadesSearch(texto: $texto) {
      id descripcion
    }
  }
`;

export const guardarMisDatosMobileMutation = gql`
  mutation ($input: MisDatosMobileInput!) {
    data: guardarMisDatosMobile(input: $input) {
      documento nacimiento sexo direccion ciudad { id descripcion } telefono email contactoEmergenciaNombre contactoEmergenciaTelefono tieneFoto ubicacionUrl faltantes
    }
  }
`;

export const solicitarVacacionMobileMutation = gql`
  mutation ($usuarioId: ID!, $desde: String!, $hasta: String!) {
    data: solicitarVacacionMobile(usuarioId: $usuarioId, desde: $desde, hasta: $hasta) {
      id fechaDesde fechaHasta diasUsados estado
    }
  }
`;

export const valesPendientesAprobacionMobileQuery = gql`
  query {
    data: valesPendientesAprobacionMobile {
      id monto fecha funcionario { id persona { id nombre } }
    }
  }
`;

// ⚠️ NO pidas `vacacion` acá. El tipo `VacacionPeriodo` del central no tiene
// ese campo —ni ningún otro que lleve al funcionario—, así que la query
// portada de `frc-mobile` fallaba entera con
// "Field 'vacacion' in type 'VacacionPeriodo' is undefined": la bandeja de
// aprobaciones de vacaciones no podía funcionar.
//
// Consecuencia operativa: **el servidor no dice de quién es cada pedido**.
// La pantalla lo aclara en vez de mostrar un nombre inventado. Resolverlo
// requiere agregar el vínculo al funcionario en el schema del central.
export const vacacionesPendientesAprobacionMobileQuery = gql`
  query {
    data: vacacionesPendientesAprobacionMobile {
      id fechaDesde fechaHasta diasUsados estado observacion
    }
  }
`;

export const aprobarVacacionMobileMutation = gql`
  mutation ($periodoId: ID!, $aprobadorUsuarioId: ID) {
    data: aprobarVacacionMobile(periodoId: $periodoId, aprobadorUsuarioId: $aprobadorUsuarioId) { id estado }
  }
`;

// `page`/`size` son opcionales en el schema para no romper clientes viejos,
// pero acá se mandan siempre: sin ellos el central devuelve una fila por cada
// día trabajado desde que el funcionario entró.
export const misMarcacionesMobileQuery = gql`
  query ($usuarioId: ID!, $page: Int, $size: Int) {
    data: misMarcacionesMobile(usuarioId: $usuarioId, page: $page, size: $size) {
      id fecha minutosTrabajados minutosExtras minutosLlegadaTardia estado
    }
  }
`;

const SOLICITUD = 'id tipo detalle fechaDesde fechaHasta estado respuesta creadoEn';

export const misSolicitudesMobileQuery = gql`
  query ($page: Int, $size: Int) {
    data: misSolicitudesMobile(page: $page, size: $size) { ${SOLICITUD} }
  }
`;

// Un pedido igual que sigue pendiente no se duplica: el central devuelve el que ya existe.
export const crearSolicitudMobileMutation = gql`
  mutation ($input: SolicitudFuncionarioInput!) {
    data: crearSolicitudMobile(input: $input) { ${SOLICITUD} }
  }
`;

export const misVacacionPeriodosMobileQuery = gql`
  query {
    data: misVacacionPeriodosMobile { id fechaDesde fechaHasta diasUsados estado }
  }
`;
