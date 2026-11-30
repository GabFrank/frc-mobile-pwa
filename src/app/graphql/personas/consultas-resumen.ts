import { Injectable } from '@angular/core';
import { gql } from 'apollo-angular';
import { Query } from 'src/app/core/graphql/gql-base';
import { ErrorDatos } from 'src/app/core/graphql/datos.service';
import type { PageInfo } from 'src/app/domains/page-info.model';
import type { Persona } from 'src/app/domains/personas/persona.model';
import type { Usuario } from 'src/app/domains/personas/usuario.model';
import type { UsuarioSimilitud } from './usuario/graphql/usuarioPorEmbedding';

/*
 * Usuarios y personas para buscadores y selectores: lo de elegir, nada más
 * (id, nickname, nombre y el final del documento).
 *
 * `documento: documentoParcial` mantiene el nombre del campo de las consultas
 * de antes, así las pantallas leen el mismo. Es solo para distinguir dos
 * homónimos: nunca vuelve al central como dato.
 *
 * Cada una tiene su consulta de antes, para un central que todavía no las
 * tiene: ver `DatosService.consultarConRespaldo` y
 * {@link esCentralSinConsultasResumen}.
 */

const usuariosResumenQuery = gql`
  query usuariosResumen($texto: String) {
    data: usuariosResumen(texto: $texto) {
      id
      nickname
      activo
      persona {
        id
        nombre
      }
    }
  }
`;

const personasResumenQuery = gql`
  query personasResumen($texto: String, $page: Int, $size: Int) {
    data: personasResumen(texto: $texto, page: $page, size: $size) {
      hasNext
      getContent {
        id
        nombre
        documento: documentoParcial
      }
    }
  }
`;

const usuarioPorEmbeddingResumenQuery = gql`
  query usuarioPorEmbeddingResumen($embedding: [Float], $excludeIds: [Int]) {
    data: usuarioPorEmbeddingResumen(embedding: $embedding, excludeIds: $excludeIds) {
      similitud
      similitudSegundo
      margen
      usuario {
        id
        nickname
        activo
        persona {
          id
          nombre
        }
      }
    }
  }
`;

@Injectable({ providedIn: 'root' })
export class UsuariosResumenGQL extends Query<{ data?: Usuario[] }> {
  document = usuariosResumenQuery;
}

@Injectable({ providedIn: 'root' })
export class PersonasResumenGQL extends Query<{ data?: PageInfo<Persona> }> {
  document = personasResumenQuery;
}

@Injectable({ providedIn: 'root' })
export class UsuarioPorEmbeddingResumenGQL extends Query<{ data?: UsuarioSimilitud }> {
  document = usuarioPorEmbeddingResumenQuery;
}

/**
 * `true` si el central rechazó la consulta porque todavía no la tiene
 * («Validation error … FieldUndefined: Field 'usuariosResumen' …»). Solo eso
 * habilita la consulta de antes: un corte, un timeout o el tope de intentos no.
 *
 * Se mira el mensaje y la causa: `DatosService` arma el suyo y guarda el error
 * original del central en `causa`.
 */
export function esCentralSinConsultasResumen(err: unknown): boolean {
  const textos: string[] = [];
  if (err instanceof Error) {
    textos.push(err.message);
  }
  const causa = err instanceof ErrorDatos ? err.causa : undefined;
  const mensajeCausa = (causa as { message?: unknown } | undefined)?.message;
  if (typeof mensajeCausa === 'string') {
    textos.push(mensajeCausa);
  }
  return textos.some((t) => /FieldUndefined|Cannot query field|UnknownType/.test(t) && /[Rr]esumen/.test(t));
}
