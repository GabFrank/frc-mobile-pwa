import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { acotarEncuadre, ladoDeSalida, ZOOM_MAXIMO } from '../core/dispositivo/encuadre';
import { DatosService } from '../core/graphql/datos.service';
import { DialogoService } from '../core/ui/dialogo.service';
import { NotificacionService } from '../core/ui/notificacion.service';
import { type ImagenSugerida, textoDeTitulo } from '../domains/productos/imagen-sugerida.model';
import { DescargarImagenSugeridaGQL } from '../graphql/productos/descargarImagenSugerida';
import * as docs from '../graphql/productos/graphql-query';
import { ImagenesParecidasDeGQL } from '../graphql/productos/imagenesParecidasDe';
import { PresentacionesMiniaturasGQL } from '../graphql/productos/presentacionesMiniaturas';
import { SaveImagenPresentacionGQL } from '../graphql/productos/saveImagenPresentacion';
import { SugerenciasImagenPresentacionGQL } from '../graphql/productos/sugerenciasImagenPresentacion';
import { BuscarImagenDialogComponent } from '../pages/producto/editar/buscar-imagen-dialog.component';
import { PresentacionFotoService } from '../pages/producto/editar/presentacion-foto.service';
import { ProductoEditarPage } from '../pages/producto/editar/producto-editar.page';
import { ProductoEditarService } from '../pages/producto/editar/producto-editar.service';

const FOTO = 'data:image/jpg;base64,foto';
const NUEVA = 'data:image/jpeg;base64,nueva';
const SIN_FOTO = 'data:image/png;base64,generica';

describe('Encuadre de la foto', () => {
  it('con zoom 1 la foto queda entera y centrada: no se puede correr', () => {
    expect(acotarEncuadre(300, 600, { zoom: 1, dx: 0.4, dy: -0.4 })).toEqual({ zoom: 1, dx: 0, dy: 0 });
  });

  it('solo se corre en el eje en que la foto desborda, y hasta su borde', () => {
    // 300×600 con zoom 2: ocupa 1×2 lados. De ancho entra justa; de alto sobra medio lado por punta.
    expect(acotarEncuadre(300, 600, { zoom: 2, dx: 0.3, dy: 0.9 })).toEqual({ zoom: 2, dx: 0, dy: 0.5 });
  });

  it('acota el zoom', () => {
    expect(acotarEncuadre(10, 10, { zoom: 99, dx: 0, dy: 0 }).zoom).toBe(ZOOM_MAXIMO);
    expect(acotarEncuadre(10, 10, { zoom: 0.1, dx: 0, dy: 0 }).zoom).toBe(1);
  });

  it('guarda hasta 1200 px y no agranda una foto chica', () => {
    expect(ladoDeSalida(2400, 1800, 1)).toBe(1200);
    expect(ladoDeSalida(2400, 1800, 4)).toBe(600);
    expect(ladoDeSalida(300, 200, 1)).toBe(300);
  });
});

describe('textoDeTitulo', () => {
  it('saca el sitio, los emojis y los puntos suspensivos', () => {
    expect(textoDeTitulo('Cerveza Munich 350 ml 🍺 | CASA YUGOVICH')).toBe('Cerveza Munich 350 ml');
    expect(textoDeTitulo('Coca Cola 1.5 L...')).toBe('Coca Cola 1.5 L');
  });

  it('una sola palabra no sirve para buscar', () => {
    expect(textoDeTitulo('Baratote')).toBe('');
    expect(textoDeTitulo(null)).toBe('');
  });
});

describe('Las operaciones de foto', () => {
  it.each([
    'presentacionesMiniaturasQuery',
    'saveImagenPresentacionMutation',
    'sugerenciasImagenPresentacionQuery',
    'imagenesParecidasDeQuery',
    'descargarImagenSugeridaQuery',
  ] as const)('%s aliasea su campo raíz a data', (nombre) => {
    expect(docs[nombre].loc!.source.body).toMatch(/\bdata:\s*\w+/);
  });
});

describe('PresentacionFotoService', () => {
  let datos: { consultar: ReturnType<typeof vi.fn>; mutar: ReturnType<typeof vi.fn> };
  let servicio: PresentacionFotoService;

  beforeEach(() => {
    datos = { consultar: vi.fn(), mutar: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: DatosService, useValue: datos },
        ...[
          PresentacionesMiniaturasGQL,
          SaveImagenPresentacionGQL,
          SugerenciasImagenPresentacionGQL,
          ImagenesParecidasDeGQL,
          DescargarImagenSugeridaGQL,
        ].map((t) => ({ provide: t, useValue: {} })),
      ],
    });
    servicio = TestBed.inject(PresentacionFotoService);
  });

  it('guarda las fotos por id numérico y deja afuera la genérica', () => {
    datos.consultar.mockReturnValue(
      of([{ id: '7', imagenPrincipal: FOTO }, { id: '8', imagenPrincipal: SIN_FOTO }]),
    );
    servicio.cargar(1);
    expect([...servicio.fotos()!]).toEqual([[7, FOTO]]);
  });

  it('si la consulta falla no dice «sin foto»: queda en error', () => {
    datos.consultar.mockReturnValue(throwError(() => new Error('sin red')));
    servicio.cargar(1);
    expect(servicio.fotos()).toBeNull();
    expect(servicio.error()).toBe(true);
  });

  it('al cambiar de producto no muestra las fotos del anterior', () => {
    datos.consultar.mockReturnValueOnce(of([{ id: '7', imagenPrincipal: FOTO }])).mockReturnValue(NEVER);
    servicio.cargar(1);
    servicio.cargar(2);
    expect(servicio.fotos()).toBeNull();
  });

  it('guarda como {id}.jpg y la foto nueva no la tapa una consulta en vuelo', () => {
    const enVuelo = new Subject<unknown>();
    datos.consultar
      .mockReturnValueOnce(of([{ id: '7', imagenPrincipal: FOTO }]))
      .mockReturnValueOnce(enVuelo);
    datos.mutar.mockReturnValue(of(true));
    servicio.cargar(1);
    servicio.cargar(1);

    servicio.guardar(7, NUEVA).subscribe();
    enVuelo.next([{ id: '7', imagenPrincipal: FOTO }]);

    expect(datos.mutar.mock.calls[0][1]).toEqual({ image: NUEVA, filename: '7.jpg' });
    expect(servicio.fotos()!.get(7)).toBe(NUEVA);
  });

  it('un false del central es un error y no cambia la foto', () => {
    datos.consultar.mockReturnValue(of([]));
    datos.mutar.mockReturnValue(of(false));
    servicio.cargar(1);
    const error = vi.fn();
    servicio.guardar(7, NUEVA).subscribe({ error });
    expect(error).toHaveBeenCalled();
    expect(servicio.fotos()!.has(7)).toBe(false);
  });

  it('un corte de red se avisa en castellano, no con el texto de Angular', () => {
    datos.mutar.mockReturnValue(
      throwError(() => new Error('Http failure response for http://x/graphql: 0 Unknown Error')),
    );
    const error = vi.fn();
    servicio.guardar(7, NUEVA).subscribe({ error });
    expect(error.mock.calls[0][0].message).toContain('No se pudo conectar');
  });

  it('un rechazo del central conserva su motivo', () => {
    datos.consultar.mockReturnValue(throwError(() => new Error('La imagen es demasiado pesada.')));
    const error = vi.fn();
    servicio.descargar('a', 'a').subscribe({ error });
    expect(error.mock.calls[0][0].message).toBe('La imagen es demasiado pesada.');
  });

  it('si el sitio no entrega la original, baja la miniatura y lo dice', () => {
    datos.consultar
      .mockReturnValueOnce(throwError(() => new Error('403')))
      .mockReturnValueOnce(of(FOTO));
    const next = vi.fn();
    servicio.descargar('grande', 'chica').subscribe(next);
    expect(next).toHaveBeenCalledWith({ imagen: FOTO, reducida: true });
  });
});

describe('Buscar foto en internet', () => {
  const img = (url: string): ImagenSugerida => ({ url, miniatura: `${url}-m`, titulo: 'Coca Cola 1.5 L' });
  const respuesta = (...porDescripcion: ImagenSugerida[]) => ({
    codigo: '779', texto: 'COCA COLA', porCodigo: [], porPack: [], porDescripcion, avisos: [],
  });

  function montar(servicio: object, abrir = vi.fn()) {
    const ref = { close: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { presentacionId: 7, producto: 'COCA COLA' } },
        { provide: MatDialogRef, useValue: ref },
        { provide: PresentacionFotoService, useValue: servicio },
        { provide: DialogoService, useValue: { abrir } },
        { provide: NotificacionService, useValue: { warn: vi.fn() } },
      ],
    });
    const f = TestBed.createComponent(BuscarImagenDialogComponent);
    f.detectChanges();
    return { f, c: f.componentInstance, ref };
  }

  it('la primera búsqueda deja que el central elija el código y el texto', () => {
    const buscar = vi.fn().mockReturnValue(of(respuesta(img('a'))));
    const { c, f } = montar({ buscar });
    expect(buscar).toHaveBeenCalledWith(7, undefined, undefined);
    expect(c.texto()).toBe('COCA COLA');
    expect(f.nativeElement.querySelectorAll('.celda')).toHaveLength(1);
  });

  it('el grupo del pack no repite la palabra', () => {
    const { c } = montar({ buscar: () => of({ ...respuesta(), pack: 'pack x 4', porPack: [img('p')] }) });
    expect(c.grupos()[0].titulo).toBe('Pack x 4');
  });

  it('borrar el código busca sin código, no con el de la presentación', () => {
    const buscar = vi.fn().mockReturnValue(of(respuesta()));
    const { c } = montar({ buscar });
    c.codigo.set('');
    c.buscar();
    expect(buscar).toHaveBeenLastCalledWith(7, '', 'COCA COLA');
  });

  it('una miniatura rota sale de la grilla; sin ninguna, avisa que no hay fotos', () => {
    const a = img('a');
    const { c, f } = montar({ buscar: () => of(respuesta(a)) });
    c.descartar(a);
    f.detectChanges();
    expect(f.nativeElement.querySelector('.celda')).toBeNull();
    expect(f.nativeElement.textContent).toContain('No se encontraron fotos');
  });

  it('«Parecidas» no repite lo que ya estaba y se puede volver', () => {
    const a = img('a');
    const { c } = montar({
      buscar: () => of(respuesta(a)),
      parecidas: () => of({ imagenes: [img('a'), img('b')], aproximada: false, porTexto: false }),
    });
    c.elegir(a);
    c.buscarParecidas();
    expect(c.grupos()[0].imagenes.map((i) => i.url)).toEqual(['b']);
    c.volver();
    expect(c.grupos()[0].imagenes.map((i) => i.url)).toEqual(['a']);
  });

  it.each([
    [true, 1],
    [false, 0],
  ])('si el encuadre devuelve %s, se cierra %i veces', async (guardada, veces) => {
    const a = img('a');
    const abrir = vi.fn().mockResolvedValue(guardada);
    const { c, ref } = montar(
      { buscar: () => of(respuesta(a)), descargar: () => of({ imagen: FOTO, reducida: false }) },
      abrir,
    );
    c.elegir(a);
    c.usar();
    await Promise.resolve();
    await Promise.resolve();
    expect(abrir.mock.calls[0][1]).toEqual({ presentacionId: 7, imagen: FOTO });
    expect(ref.close).toHaveBeenCalledTimes(veces);
  });
});

describe('La fila «Fotos» de la edición', () => {
  function fila(presentaciones: object[], fotos: Map<number, string> | null, error = false) {
    const navigate = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { navigate } },
        { provide: AuthService, useValue: { roles: () => [] } },
        {
          provide: ProductoEditarService,
          useValue: {
            producto: () => ({ id: '1', descripcion: 'X' }),
            presentaciones: () => presentaciones,
            totalCodigos: () => 0,
            totalPrecios: () => 0,
          },
        },
        { provide: PresentacionFotoService, useValue: { fotos: () => fotos, error: () => error } },
      ],
    });
    const c = TestBed.runInInjectionContext(() => new ProductoEditarPage());
    return { c, navigate, seccion: c.secciones().find((s) => s.clave === 'fotos')! };
  }

  it('con una sola presentación va derecho a ella', () => {
    const { c, navigate, seccion } = fila([{ id: '5' }], new Map());
    expect(seccion.detalle).toContain('Sin foto');
    c.abrir(seccion);
    expect(navigate.mock.calls[0][0].slice(2)).toEqual(['editar', 'presentacion', '5']);
  });

  it('con varias cuenta las que tienen y abre la lista', () => {
    const { seccion } = fila([{ id: '5' }, { id: '6' }], new Map([[6, FOTO]]));
    expect(seccion.detalle).toContain('1 de 2');
    expect(seccion.ruta).toBe('presentaciones');
  });

  it('si no se pudo consultar no dice «Sin foto»', () => {
    expect(fila([{ id: '5' }], null, true).seccion.detalle).toBe('No se pudieron consultar');
  });
});
