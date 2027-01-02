import { DestroyRef, inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { timeout } from 'rxjs/operators';

import { DatosService, esCampoDesconocido } from 'src/app/core/graphql/datos.service';
import { MonedasSesion } from 'src/app/core/moneda/monedas-sesion';
import type { Moneda } from 'src/app/domains/moneda/moneda.model';
import {
  MonedaDePreciosDeProductoGQL,
  PreciosEnOtraMonedaGQL,
  type PrecioEnOtraMoneda,
  type ProductoConMonedaDePrecios,
} from 'src/app/graphql/operaciones/moneda/convertirPrecios';
import { monedasDePreciosDeProducto, monedasPorPrecio } from './precio-moneda';

/**
 * Qué precios están en otra moneda que la de la empresa.
 *
 * Se pide al entrar, tras guardar un precio, cada `REFRESCO_MS` y al volver la
 * app al primer plano: una tablet queda días con la misma sesión (#178). En una
 * base donde todo está en la moneda de la empresa la lista llega vacía.
 *
 * Aun así, un precio que **no está** puede ser uno recién creado en otra
 * moneda: quien no pueda equivocarse pregunta con `monedasDeProducto()`.
 *
 * Silencioso y sin lanzar. Dos fallos distintos (#139):
 * - **el central no la conoce** (uno viejo, rechazo por esquema): `soportado`
 *   en `false` y el mapa vacío, todo en la moneda de la empresa, como siempre;
 * - **no hubo respuesta que sirva** (red, timeout, 5xx, 401 o una excepción del
 *   central, #209): `sinRespuesta` en `true`. La lista no se sabe; `listo()` la
 *   vuelve a pedir.
 *
 * El estado vive en `MonedasSesion`, que se limpia al salir.
 */
/** Tope de la lectura de la lista: pasado esto, «no hubo respuesta». */
export const TOPE_LISTA_MS = 8000;

/** Cada cuánto se vuelve a pedir la lista con la sesión abierta. */
export const REFRESCO_MS = 15 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class PrecioMonedaService {
  private readonly datos = inject(DatosService);
  private readonly sesion = inject(MonedasSesion);
  private readonly gql = inject(PreciosEnOtraMonedaGQL);
  private readonly deProductoGql = inject(MonedaDePreciosDeProductoGQL);

  private carga: Promise<void> | null = null;
  /** La lectura que todavía no terminó, si hay una. */
  private enCurso: Promise<void> | null = null;
  private generacion = 0;

  constructor() {
    const refrescar = () => this.refrescar();
    const reloj = setInterval(refrescar, REFRESCO_MS);
    document.addEventListener('visibilitychange', refrescar);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', refrescar);
    });
  }

  /** Pide la lista (de nuevo). Sirve para el login y para refrescar tras guardar. */
  cargar(): Promise<void> {
    const generacion = ++this.generacion;
    const carga: Promise<void> = this.pedir(generacion).finally(() => {
      if (this.enCurso === carga) this.enCurso = null;
    });
    this.carga = carga;
    this.enCurso = carga;
    return carga;
  }

  /**
   * Espera a que la lista esté resuelta. Si hay una lectura en curso, esa (dos
   * llamadas no hacen dos pedidos); si nadie la pidió o la última quedó sin
   * respuesta, la vuelve a pedir.
   */
  listo(): Promise<void> {
    if (this.enCurso) return this.enCurso;
    if (this.carga == null || this.sesion.preciosMonedaSinRespuesta()) return this.cargar();
    return this.carga;
  }

  /** La moneda propia de un precio; `null` = la de la empresa. */
  monedaDe(precioId: number | string | null | undefined): Moneda | null {
    return precioId != null ? (this.sesion.preciosOtraMoneda().get(String(precioId)) ?? null) : null;
  }

  /**
   * La moneda de cada precio del producto, recién leída (`null` = la de la
   * empresa). Devuelve `null` si no se pudo saber. Nunca lanza.
   */
  async monedasDeProducto(id: number): Promise<Map<string, Moneda | null> | null> {
    try {
      const producto = await firstValueFrom(
        this.datos
          .consultar<ProductoConMonedaDePrecios>(this.deProductoGql, { id }, {
            mostrarCarga: false,
            notificarError: false,
            // Sin deduplicar: un reintento se engancharía a la consulta colgada.
            gql: { fetchPolicy: 'network-only', context: { queryDeduplication: false } },
          })
          .pipe(timeout(TOPE_LISTA_MS)),
      );
      return monedasDePreciosDeProducto(producto);
    } catch {
      return null;
    }
  }

  /** `preciosMonedaListos` se apaga al salir: sin sesión no se pide nada. */
  private refrescar(): void {
    if (document.hidden || this.enCurso || !this.sesion.preciosMonedaListos()) return;
    void this.pedir(++this.generacion, true);
  }

  /**
   * Un `refresco` solo aplica si respondió bien. Un error pasajero de fondo no
   * puede vaciar la lista: pondría todo en la moneda de la empresa.
   */
  private async pedir(generacion: number, refresco = false): Promise<void> {
    let porPrecio = new Map<string, Moneda>();
    let resultado: 'ok' | 'sinConsulta' | 'sinRespuesta';
    try {
      const filas = await firstValueFrom(
        this.datos
          .consultar<PrecioEnOtraMoneda[]>(this.gql, undefined, {
            mostrarCarga: false,
            notificarError: false,
            // Tras guardar hay que ver la moneda recién escrita: ni caché ni
            // engancharse a un refresco que salió antes.
            gql: { fetchPolicy: 'network-only', context: { queryDeduplication: false } },
          })
          // Una red colgada (portal cautivo) no responde nunca: sin tope, el
          // kiosco esperaría para siempre.
          .pipe(timeout(TOPE_LISTA_MS)),
      );
      porPrecio = monedasPorPrecio(filas);
      resultado = 'ok';
    } catch (err) {
      resultado = esCampoDesconocido(err) ? 'sinConsulta' : 'sinRespuesta';
    }
    if (generacion !== this.generacion) {
      return;
    }
    if (refresco && (resultado !== 'ok' || !this.sesion.preciosMonedaListos())) {
      return;
    }
    if (resultado === 'sinRespuesta') {
      // No se sabe: lo que había queda, pero marcado; nadie debe confiar en él.
      this.sesion.preciosMonedaSinRespuesta.set(true);
    } else {
      // `sinConsulta`: un central sin la consulta, todo en la moneda de la empresa.
      this.sesion.preciosOtraMoneda.set(porPrecio);
      this.sesion.preciosMonedaSoportado.set(resultado === 'ok');
      this.sesion.preciosMonedaSinRespuesta.set(false);
    }
    this.sesion.preciosMonedaListos.set(true);
  }
}
