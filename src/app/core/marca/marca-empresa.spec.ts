import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { aplicarMarca, marcaDeEmpresa, marcaInicial, tituloDeMarca } from './marca-empresa';

describe('marca-empresa', () => {
  afterEach(() => {
    localStorage.removeItem('frc.marcaEmpresa');
    localStorage.removeItem('frc.serverBaseUrl');
  });

  it('elige farmacia si el nombre lo dice, bodega en cualquier otro caso', () => {
    expect(marcaDeEmpresa('FARMACIA FRANCO AREVALOS S.A')).toBe('farmacia');
    expect(marcaDeEmpresa('Farmacia Franco')).toBe('farmacia');
    expect(marcaDeEmpresa('BODEGA FRANCO')).toBe('bodega');
    expect(marcaDeEmpresa(null)).toBe('bodega');
  });

  it('sin servidor elegido ni marca guardada usa el host', () => {
    expect(marcaInicial('farmacia.app.frcsuite.com')).toBe('farmacia');
    expect(marcaInicial('beta.app.frcsuite.com')).toBe('farmacia');
    expect(marcaInicial('bodega.app.frcsuite.com')).toBe('bodega');
    expect(marcaInicial('localhost')).toBe('bodega');
  });

  it('el servidor elegido a mano manda sobre el host y sobre la marca guardada', () => {
    localStorage.setItem('frc.marcaEmpresa', 'farmacia');
    localStorage.setItem('frc.serverBaseUrl', 'https://bodega-api.frcsuite.com');
    expect(marcaInicial('farmacia.app.frcsuite.com')).toBe('bodega');
    localStorage.setItem('frc.marcaEmpresa', 'bodega');
    localStorage.setItem('frc.serverBaseUrl', 'https://farmacia-api.frcsuite.com');
    expect(marcaInicial('bodega.app.frcsuite.com')).toBe('farmacia');
  });

  it('una marca guardada vieja no le gana al servidor de la puerta', () => {
    localStorage.setItem('frc.marcaEmpresa', 'farmacia');
    expect(marcaInicial('bodega.app.frcsuite.com')).toBe('bodega');
  });

  it('si el servidor no dice la empresa, vale la guardada y después el host', () => {
    localStorage.setItem('frc.serverBaseUrl', 'http://172.25.1.200:8081');
    expect(marcaInicial('farmacia.app.frcsuite.com')).toBe('farmacia');
    localStorage.setItem('frc.marcaEmpresa', 'bodega');
    expect(marcaInicial('farmacia.app.frcsuite.com')).toBe('bodega');
    localStorage.removeItem('frc.serverBaseUrl');
    localStorage.setItem('frc.marcaEmpresa', 'farmacia');
    expect(marcaInicial('alpha.app.frcsuite.com')).toBe('farmacia');
  });

  it('cambia íconos, manifiesto y título de la app instalada', () => {
    const doc = document.implementation.createHTMLDocument('x');
    doc.head.innerHTML = `
      <link rel="icon" type="image/png" href="assets/images/frc.png" />
      <link rel="icon" type="image/x-icon" href="favicon.ico" />
      <link rel="apple-touch-icon" href="icons/icon-192x192.png" />
      <link rel="manifest" href="manifest.webmanifest" />
      <meta name="apple-mobile-web-app-title" content="Bodega Franco" />`;
    aplicarMarca('farmacia', doc);
    const hrefs = Array.from(doc.querySelectorAll('link')).map((l) => l.getAttribute('href'));
    expect(hrefs).toEqual([
      'assets/images/frc-farmacia.png',
      'icons/farmacia/favicon.ico',
      'icons/farmacia/icon-192x192.png',
      'manifest-farmacia.webmanifest',
    ]);
    expect(doc.querySelector('meta')?.getAttribute('content')).toBe('Farmacia Franco');
    expect(doc.title).toBe('Farmacia Franco');
    aplicarMarca('bodega', doc);
    expect(doc.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe('manifest.webmanifest');
    expect(doc.title).toBe('Bodega Franco');
  });

  it('el nombre que muestran el login y el inicio', () => {
    expect(tituloDeMarca('farmacia')).toBe('Farmacia Franco');
    expect(tituloDeMarca('bodega')).toBe('Bodega Franco');
  });

  const publico = (ruta: string) => resolve(process.cwd(), 'public', ruta);

  it.each([
    ['alpha.app.frcsuite.com', 'bodega', 'manifest-alpha.webmanifest', '(Alpha) Bodega Franco'],
    ['alpha.app.frcsuite.com', 'farmacia', 'manifest-alpha-farmacia.webmanifest', '(Alpha) Farmacia Franco'],
    ['beta.app.frcsuite.com', 'farmacia', 'manifest-farmacia.webmanifest', 'Farmacia Franco'],
    ['farmacia.app.frcsuite.com', 'farmacia', 'manifest-farmacia.webmanifest', 'Farmacia Franco'],
    ['bodega.app.frcsuite.com', 'bodega', 'manifest.webmanifest', 'Bodega Franco'],
    ['localhost', 'bodega', 'manifest.webmanifest', 'Bodega Franco'],
  ] as const)('%s · %s: manifiesto, nombre e íconos del canal, y los archivos existen', (host, marca, manifiesto, titulo) => {
    const doc = document.implementation.createHTMLDocument('x');
    doc.head.innerHTML = `
      <link rel="icon" type="image/png" />
      <link rel="icon" type="image/x-icon" />
      <link rel="apple-touch-icon" />
      <link rel="manifest" />`;
    aplicarMarca(marca, doc, host);
    const hrefs = Array.from(doc.querySelectorAll('link')).map((l) => l.getAttribute('href') ?? '');
    expect(hrefs[3]).toBe(manifiesto);
    expect(doc.title).toBe(titulo);
    expect(tituloDeMarca(marca, host)).toBe(titulo);

    const json = JSON.parse(readFileSync(publico(manifiesto), 'utf8')) as { name: string; icons: { src: string }[] };
    expect(json.name).toBe(titulo);
    // `_redirects` responde index.html con 200 si falta un archivo: sin esto el error no se ve.
    const archivos = [...hrefs, ...json.icons.map((i) => i.src)];
    expect(archivos.filter((a) => !existsSync(publico(a)))).toEqual([]);
    const deAlpha = [...hrefs.slice(0, 3), ...json.icons.map((i) => i.src)].map((a) => a.startsWith('icons/alpha/'));
    expect(new Set(deAlpha)).toEqual(new Set([host.startsWith('alpha.')]));
  });

  // Las rutas están escritas en `FCMService` del central.
  it.each(['icons', 'icons/farmacia'])('%s: el ícono y el badge que pide el push existen, y el badge es transparente', (carpeta) => {
    expect(existsSync(publico(`${carpeta}/icon-192x192.png`))).toBe(true);
    // Byte 25 de un PNG: tipo de color. 6 es RGBA; sin alfa Android pinta un cuadrado lleno.
    expect(readFileSync(publico(`${carpeta}/badge-96x96.png`))[25]).toBe(6);
  });
});
