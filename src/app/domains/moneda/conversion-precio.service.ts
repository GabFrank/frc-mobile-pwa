import { inject, Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map, timeout } from 'rxjs/operators';

import { DatosService } from 'src/app/core/graphql/datos.service';
import { ConvertirPreciosDesdeGQL, ConvertirPreciosGQL, PreciosEnMoneda } from 'src/app/graphql/operaciones/moneda/convertirPrecios';

/** Tope de una conversión: hay un cliente esperando el precio. */
export const TOPE_CONVERSION_MS = 4_000;

/**
 * Precios en otras monedas, convertidos por el central.
 *
 * ⚠️ **El cliente no multiplica por la cotización.** `frc-mobile` hacía
 * `precio * (1 / cambio)` en el kiosco, con el redondeo del navegador; acá el
 * importe llega convertido y redondeado con los decimales de la moneda, que
 * es lo que tiene que coincidir con lo que cobra la caja (regla 6).
 *
 * Silencioso: si el central no contesta, falla o tarda más de
 * `TOPE_CONVERSION_MS`, devuelve una lista vacía y la pantalla muestra solo el
 * precio en su moneda.
 */
@Injectable({ providedIn: 'root' })
export class ConversionPrecioService {
  private readonly datos = inject(DatosService);
  private readonly gql = inject(ConvertirPreciosGQL);
  private readonly gqlDesde = inject(ConvertirPreciosDesdeGQL);

  /**
   * Convierte `montos`, que están en `monedaOrigenId` (`null` = la moneda de
   * la empresa).
   *
   * ⚠️ **Ante un error no se reintenta como si fueran de la empresa**: un corte
   * de red convertía US$ 27,26 como ₲ 27.
   */
  convertirDesde(montos: (number | null)[], monedaOrigenId: number | null): Observable<PreciosEnMoneda[]> {
    const opciones = {
      mostrarCarga: false,
      notificarError: false,
      // `network-only`: una cotización cacheada de la mañana no sirve a la
      // tarde, y esta pantalla la mira un cliente. Sin deduplicar: otro
      // escaneo del mismo producto se engancharía a una consulta colgada.
      gql: { fetchPolicy: 'network-only' as const, context: { queryDeduplication: false } },
    };
    const consulta =
      monedaOrigenId == null
        ? this.datos.consultar(this.gql, { montosGs: montos }, opciones)
        : this.datos.consultar(this.gqlDesde, { montos, monedaOrigenId }, opciones);
    return consulta.pipe(
      timeout(TOPE_CONVERSION_MS),
      map((filas) => filas ?? []),
      catchError(() => of([])),
    );
  }
}
