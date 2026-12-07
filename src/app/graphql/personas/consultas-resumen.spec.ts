import { describe, expect, it } from 'vitest';

import { ErrorDatos } from 'src/app/core/graphql/datos.service';
import { esCentralSinConsultasResumen } from './consultas-resumen';

describe('esCentralSinConsultasResumen', () => {
  it('reconoce el rechazo por esquema de un central sin las consultas, en los dos formatos de graphql-java', () => {
    const viejo = "Validation error of type FieldUndefined: Field 'usuariosResumen' in type 'Query' is undefined @ 'usuariosResumen'";
    const nuevo = "Validation error (FieldUndefined@[data]) : Field 'personasResumen' in type 'Query' is undefined";
    expect(esCentralSinConsultasResumen(new ErrorDatos(viejo))).toBe(true);
    expect(esCentralSinConsultasResumen(new ErrorDatos(nuevo))).toBe(true);
  });

  it('lo reconoce también en la causa, si el mensaje ya vino limpio', () => {
    const causa = { message: "Validation error of type FieldUndefined: Field 'usuarioPorEmbeddingResumen' in type 'Query' is undefined" };
    expect(esCentralSinConsultasResumen(new ErrorDatos('No se pudo consultar', causa))).toBe(true);
  });

  it('no confunde otros errores: red, tope de intentos o un campo desconocido de otra consulta', () => {
    expect(esCentralSinConsultasResumen(new ErrorDatos('Http failure response: 0 Unknown Error'))).toBe(false);
    expect(esCentralSinConsultasResumen(new ErrorDatos('Demasiados intentos de verificación facial'))).toBe(false);
    expect(
      esCentralSinConsultasResumen(new ErrorDatos("Validation error (FieldUndefined@[data]) : Field 'monedaEmpresa' in type 'Query' is undefined")),
    ).toBe(false);
    expect(esCentralSinConsultasResumen(null)).toBe(false);
  });
});
