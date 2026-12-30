import { Injectable, computed, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { limpiarSesion } from '../auth/auth.tokens';
import { aplicarMarcaDeServidor } from '../marca/marca-empresa';
import { apiParaHost, guardarServidorElegido, servidorElegido } from './api-por-host';

/**
 * Resuelve contra qué instancia del central habla la app.
 *
 * A diferencia del repo anterior —donde la URI de Apollo se calculaba
 * una sola vez al cargar el módulo y cambiar de servidor obligaba a
 * `window.location.reload()`— acá el valor se lee en cada request.
 *
 * Ver docs/arquitectura/configuracion-servidor.md del repo frc-mobile.
 */
@Injectable({ providedIn: 'root' })
export class ServerConfigService {
  /** URL base actual, sin barra final. Reactiva para la UI. */
  readonly baseUrl = signal<string>(this.leerBaseUrl());

  // Derivadas de `baseUrl` con `computed`: se recalculan solo cuando
  // cambia el servidor y el resto de las lecturas devuelven el valor memoizado.
  readonly graphqlUrl = computed(() => `${this.baseUrl()}/graphql`);
  readonly subscriptionsUrl = computed(
    () => `${this.baseUrl().replace(/^http/, 'ws')}/subscriptions`,
  );
  readonly loginUrl = computed(() => `${this.baseUrl()}/login`);

  /**
   * Cambia la instancia destino. No requiere recargar la app: Apollo
   * resuelve la URI por operación. Sí invalida la sesión, porque el
   * token del servidor viejo no sirve en el nuevo.
   */
  cambiarServidor(baseUrl: string): void {
    const normalizada = baseUrl.replace(/\/+$/, '');
    if (normalizada === this.baseUrl()) {
      return;
    }
    guardarServidorElegido(normalizada);
    // El logo y el nombre siguen al servidor ya, sin esperar al login: si no,
    // quien instala la app antes de entrar se lleva el ícono de la otra empresa.
    // Va antes que `baseUrl.set` para que el login relea el nombre ya cambiado.
    aplicarMarcaDeServidor(normalizada);
    this.baseUrl.set(normalizada);

    // Invalida la sesión: el token de la instancia vieja no vale en la nueva,
    // y seguir mandándolo produce 401 que parecen "contraseña incorrecta".
    //
    // Se limpia con la función de `auth.tokens` en vez de inyectar
    // `AuthService`, porque `AuthService` ya depende de este servicio y
    // habría ciclo. Borra de los dos almacenes: sin «mantenerme conectado»
    // la sesión vive en `sessionStorage`.
    limpiarSesion();
  }

  /**
   * Orden de precedencia, de más específico a más general:
   *
   * 1. Lo que el usuario eligió a mano, que persiste en `localStorage`.
   * 2. La instancia que le corresponde al host desde el que se sirvió la app.
   * 3. El valor de `environment`, que es el de desarrollo.
   */
  private leerBaseUrl(): string {
    return servidorElegido() ?? apiParaHost(location.hostname) ?? environment.defaultServerUrl;
  }
}
