import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AUTH_TOKEN_KEY, AUTH_USER_ID_KEY } from '../auth/auth.tokens';
import { ServerConfigService } from './server-config.service';

describe('ServerConfigService', () => {
  let config: ServerConfigService;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({});
    config = TestBed.inject(ServerConfigService);
  });

  afterEach(() => sessionStorage.clear());

  it('arma las URLs a partir de la base', () => {
    config.cambiarServidor('https://alpha.ejemplo.com');
    expect(config.graphqlUrl()).toBe('https://alpha.ejemplo.com/graphql');
    expect(config.loginUrl()).toBe('https://alpha.ejemplo.com/login');
  });

  it('convierte http/https a ws/wss en las suscripciones', () => {
    config.cambiarServidor('https://alpha.ejemplo.com');
    expect(config.subscriptionsUrl()).toBe('wss://alpha.ejemplo.com/subscriptions');

    config.cambiarServidor('http://192.168.0.10:8083');
    expect(config.subscriptionsUrl()).toBe('ws://192.168.0.10:8083/subscriptions');
  });

  it('normaliza la barra final', () => {
    config.cambiarServidor('https://alpha.ejemplo.com///');
    expect(config.baseUrl()).toBe('https://alpha.ejemplo.com');
  });

  it('invalida la sesión al cambiar de instancia', () => {
    localStorage.setItem(AUTH_TOKEN_KEY, 'token-viejo');
    localStorage.setItem(AUTH_USER_ID_KEY, '42');

    config.cambiarServidor('https://otra.ejemplo.com');

    // El token de una instancia no vale en otra: seguir mandándolo produce
    // 401 que parecen "contraseña incorrecta".
    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem(AUTH_USER_ID_KEY)).toBeNull();
  });

  it('invalida también la sesión que vive en sessionStorage', () => {
    // Sin «mantenerme conectado» la sesión no está en `localStorage`.
    sessionStorage.setItem(AUTH_TOKEN_KEY, 'token-viejo');
    sessionStorage.setItem(AUTH_USER_ID_KEY, '42');

    config.cambiarServidor('https://otra.ejemplo.com');

    expect(sessionStorage.getItem(AUTH_TOKEN_KEY)).toBeNull();
    expect(sessionStorage.getItem(AUTH_USER_ID_KEY)).toBeNull();
  });

  it('no invalida la sesión si el servidor no cambió', () => {
    const actual = config.baseUrl();
    localStorage.setItem(AUTH_TOKEN_KEY, 'token');
    config.cambiarServidor(actual);
    expect(localStorage.getItem(AUTH_TOKEN_KEY)).toBe('token');
  });

  it('cambia la marca en el momento, sin esperar al login', () => {
    config.cambiarServidor('https://farmacia-api.frcsuite.com');
    expect(document.title).toBe('Farmacia Franco');
    expect(localStorage.getItem('frc.marcaEmpresa')).toBe('farmacia');

    // Una IP local no dice de qué empresa es: queda la que estaba.
    config.cambiarServidor('http://172.25.1.200:8081');
    expect(document.title).toBe('Farmacia Franco');

    config.cambiarServidor('https://bodega-api.frcsuite.com');
    expect(document.title).toBe('Bodega Franco');
    expect(localStorage.getItem('frc.marcaEmpresa')).toBe('bodega');
  });
});
