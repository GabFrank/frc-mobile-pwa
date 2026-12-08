import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EscanerService } from '../core/dispositivo/escaner.service';
import {
  esSucursalOperable,
  esSucursalOperableId,
  soloOperables,
} from '../domains/empresarial/sucursal/sucursal.util';
import { DialogoService } from '../core/ui/dialogo.service';
import { NotificacionService } from '../core/ui/notificacion.service';
import { PrecioMonedaService } from '../domains/moneda/precio-moneda.service';
import { ProductoBusquedaService } from '../domains/productos/producto-busqueda.service';
import { Producto } from '../domains/productos/producto.model';
import { BuscadorProductoComponent } from '../shared/producto/buscador-producto.component';
import { OpcionesBuscador } from '../shared/producto/buscador.types';
import {
  etiquetaPresentacion,
  precioDe,
  presentacionesContables,
  resolverPresentacionPorCodigo,
} from '../shared/producto/presentacion.util';

describe('Buscador de producto', () => {
  let busqueda: {
    buscarPorCodigoOTexto: ReturnType<typeof vi.fn>;
    pesable: ReturnType<typeof vi.fn>;
    esPesable: ReturnType<typeof vi.fn>;
    stock: ReturnType<typeof vi.fn>;
    detalle: ReturnType<typeof vi.fn>;
  };
  let escaner: { escanear: ReturnType<typeof vi.fn>; disponible: boolean };
  let notificacion: {
    ok: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    danger: ReturnType<typeof vi.fn>;
  };
  let dialogo: { abrir: ReturnType<typeof vi.fn> };

  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

  const producto = (extra: Partial<Producto> = {}): Producto =>
    Object.assign(new Producto(), {
      id: 1,
      descripcion: 'COCA COLA 2L',
      codigoPrincipal: '7840001',
      ...extra,
    });

  const presentacion = (extra: Record<string, unknown> = {}) => ({
    id: 10,
    cantidad: 1,
    principal: true,
    tipoPresentacion: { descripcion: 'Unidad' },
    precioPrincipal: { precio: 12_000 },
    codigos: [{ id: 1, codigo: '7840001', principal: true }],
    ...extra,
  });

  beforeEach(() => {
    localStorage.clear();
    busqueda = {
      buscarPorCodigoOTexto: vi.fn(() => of([])),
      pesable: vi.fn(() => of(null)),
      esPesable: vi.fn(() => false),
      stock: vi.fn(() => of(24)),
      detalle: vi.fn(() => of(producto({ presentaciones: [presentacion()] as never }))),
    };
    escaner = { escanear: vi.fn(async () => undefined), disponible: true };
    notificacion = { ok: vi.fn(), warn: vi.fn(), danger: vi.fn() };
    dialogo = { abrir: vi.fn(async () => undefined) };

    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ProductoBusquedaService, useValue: busqueda },
        { provide: EscanerService, useValue: escaner },
        { provide: NotificacionService, useValue: notificacion },
        { provide: DialogoService, useValue: dialogo },
        { provide: PrecioMonedaService, useValue: { listo: vi.fn(async () => undefined) } },
      ],
    });
  });

  const montar = (opciones: OpcionesBuscador = {}) => {
    const f = TestBed.createComponent(BuscadorProductoComponent);
    f.componentRef.setInput('opciones', opciones);
    f.detectChanges();
    return f;
  };

  const buscarPor = (f: ReturnType<typeof montar>, consulta: string) => {
    f.componentInstance.texto.set(consulta);
    f.componentInstance.buscar();
    f.detectChanges();
  };

  it('arranca invitando a buscar, no diciendo que no hay resultados', () => {
    const f = montar();

    expect(texto(f)).toContain('Buscá un producto');
    expect(texto(f)).not.toContain('Sin resultados');
    expect(busqueda.buscarPorCodigoOTexto).not.toHaveBeenCalled();
  });

  it('buscar con el campo vacío no llama al servidor', () => {
    const f = montar();
    f.componentInstance.buscar();

    expect(busqueda.buscarPorCodigoOTexto).not.toHaveBeenCalled();
  });

  it('lista los resultados', () => {
    busqueda.buscarPorCodigoOTexto.mockReturnValue(
      of([producto(), producto({ id: 2, descripcion: 'COCA COLA 1L' })]),
    );
    const f = montar();
    buscarPor(f, 'coca');

    expect(texto(f)).toContain('COCA COLA 2L');
    expect(texto(f)).toContain('COCA COLA 1L');
  });

  it('sin resultados dice qué se buscó', () => {
    const f = montar();
    buscarPor(f, 'nohaynada');

    expect(texto(f)).toContain('Sin resultados');
    expect(texto(f)).toContain('nohaynada');
  });

  it('cancela la búsqueda anterior antes de lanzar otra', () => {
    // El repo anterior solo limpiaba el timer del debounce: si dos búsquedas
    // llegaban a salir, ganaba la que contestara última, no la que se pidió
    // última.
    const primera = new Subject<Producto[]>();
    busqueda.buscarPorCodigoOTexto.mockReturnValueOnce(primera);
    const f = montar();
    buscarPor(f, 'coca');

    busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto({ descripcion: 'PEPSI' })]));
    buscarPor(f, 'pepsi');

    // La primera contesta tarde: ya no debe pisar nada.
    primera.next([producto({ descripcion: 'VIEJA' })]);
    f.detectChanges();

    expect(texto(f)).toContain('PEPSI');
    expect(texto(f)).not.toContain('VIEJA');
  });

  it('«Cargar más» aparece solo con una tanda completa', () => {
    busqueda.buscarPorCodigoOTexto.mockReturnValue(
      of(Array.from({ length: 10 }, (_, i) => producto({ id: i + 1 }))),
    );
    const f = montar();
    buscarPor(f, 'coca');

    expect(f.componentInstance.hayMas()).toBe(true);

    busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto({ id: 99 })]));
    f.componentInstance.cargarMas();
    f.detectChanges();

    expect(f.componentInstance.hayMas()).toBe(false);
    expect(f.componentInstance.resultados().length).toBe(11);
    expect(busqueda.buscarPorCodigoOTexto).toHaveBeenLastCalledWith('coca', 10);
  });

  describe('expandir la card', () => {
    it('carga presentaciones recién al abrir, no en la búsqueda', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      const f = montar();
      buscarPor(f, 'coca');

      expect(busqueda.detalle).not.toHaveBeenCalled();

      f.componentInstance.alExpandir(producto());
      f.detectChanges();

      expect(busqueda.detalle).toHaveBeenCalledWith(1);
      expect(f.componentInstance.resultados()[0].presentaciones?.length).toBe(1);
    });

    it('no vuelve a pedir el detalle si ya trae presentaciones', () => {
      const conPresentaciones = producto({ presentaciones: [presentacion()] as never });
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([conPresentaciones]));
      const f = montar();
      buscarPor(f, 'coca');
      f.componentInstance.alExpandir(conPresentaciones);

      expect(busqueda.detalle).not.toHaveBeenCalled();
    });

    it('sin sucursal no consulta stock ni lo muestra', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      const f = montar({});
      buscarPor(f, 'coca');
      f.componentInstance.alExpandir(producto());

      expect(busqueda.stock).not.toHaveBeenCalled();
      expect(f.componentInstance.stockDe(producto())).toBeNull();
    });

    it('con sucursal consulta el stock una sola vez', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      const f = montar({ sucursalId: 3 });
      buscarPor(f, 'coca');

      f.componentInstance.alExpandir(producto());
      f.componentInstance.alExpandir(producto());

      expect(busqueda.stock).toHaveBeenCalledTimes(1);
      expect(busqueda.stock).toHaveBeenCalledWith(1, 3);
      expect(f.componentInstance.stockDe(producto())).toBe(24);
    });

    it('un stock que falla no rompe la card', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      busqueda.stock.mockReturnValue(throwError(() => new Error('caído')));
      const f = montar({ sucursalId: 3 });
      buscarPor(f, 'coca');
      f.componentInstance.alExpandir(producto());
      f.detectChanges();

      expect(texto(f)).toContain('COCA COLA 2L');
      expect(texto(f)).not.toContain('No se pudieron cargar');
    });
  });

  describe('un producto abierto a la vez', () => {
    const cabeceras = (f: ReturnType<typeof montar>) =>
      Array.from((f.nativeElement as HTMLElement).querySelectorAll('.chevron')).map(
        (c) => c.closest('button')!,
      );
    const abiertas = (f: ReturnType<typeof montar>) =>
      cabeceras(f).map((b) => b.getAttribute('aria-expanded'));
    const tocar = (f: ReturnType<typeof montar>, i: number) => {
      cabeceras(f)[i].click();
      f.detectChanges();
    };
    const dos = () => [producto({ id: 1 }), producto({ id: 2, descripcion: 'PEPSI 2L' })];

    it('abrir otro cierra el anterior', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of(dos()));
      const f = montar();
      buscarPor(f, 'coca');

      tocar(f, 0);
      tocar(f, 1);

      expect(abiertas(f)).toEqual(['false', 'true']);
    });

    it('tocar el abierto lo cierra, y el detalle se pide solo al abrir', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of(dos()));
      busqueda.detalle.mockReturnValue(of(producto({ presentaciones: [] as never })));
      const f = montar();
      buscarPor(f, 'coca');

      tocar(f, 0);
      tocar(f, 0);

      expect(abiertas(f)).toEqual(['false', 'false']);
      expect(busqueda.detalle).toHaveBeenCalledTimes(1);
    });

    it('una búsqueda nueva empieza con todo cerrado', () => {
      // Con la marca vieja, la card recreada nacía abierta sin su detalle.
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of(dos()));
      const f = montar();
      buscarPor(f, 'coca');
      tocar(f, 0);

      buscarPor(f, 'coca');

      expect(f.componentInstance.abiertoId()).toBeNull();
      expect(abiertas(f)).toEqual(['false', 'false']);
      expect(texto(f)).not.toContain('Cargando presentaciones');
    });

    it('un id nulo no nace abierto (null === null)', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto({ id: null as never })]));
      const f = montar();
      buscarPor(f, 'coca');

      expect(abiertas(f)).toEqual(['false']);
    });

    it('sin expandir, tocar la card sigue eligiendo el producto', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of(dos()));
      const f = montar({ devuelve: 'producto' });
      const emitido = vi.fn();
      f.componentInstance.seleccion.subscribe(emitido);
      buscarPor(f, 'coca');

      (f.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.cabecera button')!.click();

      expect(emitido).toHaveBeenCalledWith({ producto: expect.objectContaining({ id: 1 }) });
      expect(f.componentInstance.abiertoId()).toBeNull();
    });
  });

  describe('qué devuelve', () => {
    it('modo presentación: emite producto y presentación', () => {
      const f = montar({ devuelve: 'presentacion' });
      const emitido = vi.fn();
      f.componentInstance.seleccion.subscribe(emitido);

      f.componentInstance.elegirPresentacion(producto(), presentacion() as never);

      expect(emitido).toHaveBeenCalledWith(
        expect.objectContaining({ producto: expect.objectContaining({ id: 1 }) }),
      );
      expect(emitido.mock.calls[0][0].presentacion).toBeTruthy();
    });

    it('modo producto: la card no se expande', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      const f = montar({ devuelve: 'producto' });
      buscarPor(f, 'coca');

      // Sin chevron no hay nada que expandir: tocar la card elige y basta.
      expect(f.nativeElement.querySelector('.chevron')).toBeFalsy();
    });

    it('modo presentación: la card sí se expande', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      const f = montar({ devuelve: 'presentacion' });
      buscarPor(f, 'coca');

      expect(f.nativeElement.querySelector('.chevron')).toBeTruthy();
    });
  });

  describe('solo la presentación de 1 (conteo de inventario)', () => {
    const caja = () =>
      presentacion({
        id: 11,
        cantidad: 6,
        principal: false,
        tipoPresentacion: { descripcion: 'Pack' },
        codigos: [{ id: 2, codigo: '7840006', principal: true }],
      });

    const abrirCard = (f: ReturnType<typeof montar>) => {
      (f.nativeElement as HTMLElement).querySelector('.chevron')!.closest('button')!.click();
      f.detectChanges();
    };

    const filas = (f: ReturnType<typeof montar>) =>
      Array.from((f.nativeElement as HTMLElement).querySelectorAll('button.presentacion')).map(
        (b) => b.textContent ?? '',
      );

    it('producto que llega con x1 y x6 ya cargadas (como por código): solo la x1', () => {
      // Es el caso real: escanear la caja trae el producto con todas sus
      // presentaciones, sin pasar por el detalle.
      const conLasDos = producto({ presentaciones: [presentacion(), caja()] as never });
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([conLasDos]));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, '7840006');
      abrirCard(f);

      expect(busqueda.detalle).not.toHaveBeenCalled();
      expect(filas(f)).toHaveLength(1);
      expect(filas(f)[0]).toContain('Cantidad: 1');
      expect(texto(f)).toContain('contá en unidades');
    });

    it('por texto: sigue filtrado después de que llega el detalle', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      busqueda.detalle.mockReturnValue(
        of(producto({ presentaciones: [presentacion(), caja()] as never })),
      );
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(busqueda.detalle).toHaveBeenCalledWith(1);
      expect(filas(f)).toHaveLength(1);
      expect(filas(f)[0]).toContain('Cantidad: 1');
    });

    it('sin la opción se ofrecen todas y no hay aviso', () => {
      // Buscar, transferencias y devoluciones: ahí elegir la caja es legítimo.
      const conLasDos = producto({ presentaciones: [presentacion(), caja()] as never });
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([conLasDos]));
      const f = montar({});
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(filas(f)).toHaveLength(2);
      expect(texto(f)).not.toContain('contá en unidades');
    });

    it('x6 activa y x1 inactiva: ofrece la x6 SIN decir «contá en unidades»', () => {
      // Con el aviso, 12 unidades contadas se cargaban en la x6: 72 en stock.
      const conX1Inactiva = producto({
        presentaciones: [presentacion({ activo: false }), caja()] as never,
      });
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([conX1Inactiva]));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(filas(f)).toHaveLength(1);
      expect(filas(f)[0]).toContain('Cantidad: 6');
      expect(texto(f)).not.toContain('contá en unidades');
    });

    it('esconder solo inactivas no dispara el aviso', () => {
      const x1Doble = producto({
        presentaciones: [presentacion(), presentacion({ id: 12, activo: false })] as never,
      });
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([x1Doble]));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(filas(f)).toHaveLength(1);
      expect(texto(f)).not.toContain('contá en unidades');
    });

    it('sin presentaciones: alerta y nada para elegir', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      busqueda.detalle.mockReturnValue(of(producto({ presentaciones: [] as never })));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(texto(f)).toContain('Este producto no tiene presentaciones.');
      expect(filas(f)).toHaveLength(0);
      expect(f.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
    });

    it('ninguna activa: alerta y nada para elegir', () => {
      const todasInactivas = producto({
        presentaciones: [presentacion({ activo: false }), caja()].map((x) => ({
          ...x,
          activo: false,
        })) as never,
      });
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([todasInactivas]));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(texto(f)).toContain('Este producto no tiene ninguna presentación activa.');
      expect(filas(f)).toHaveLength(0);
    });

    it('sin la opción no hay alerta: Buscar sigue como antes', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      busqueda.detalle.mockReturnValue(of(producto({ presentaciones: [] as never })));
      const f = montar({});
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(texto(f)).toContain('no tiene presentaciones cargadas');
      expect(f.nativeElement.querySelector('[role="alert"]')).toBeFalsy();
    });

    it('un detalle que falla no acusa al catálogo: ofrece reintentar', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      busqueda.detalle.mockReturnValue(throwError(() => new Error('sin red')));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(texto(f)).toContain('No se pudieron cargar las presentaciones');
      expect(texto(f)).not.toContain('no tiene presentaciones');
      expect(f.nativeElement.querySelector('[role="alert"]')).toBeFalsy();

      // Reintentar vuelve a pedir y, si llega, muestra la lista.
      busqueda.detalle.mockReturnValue(of(producto({ presentaciones: [presentacion()] as never })));
      const reintentar = Array.from(
        (f.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find((b) => b.textContent?.includes('Reintentar'))!;
      reintentar.click();
      f.detectChanges();

      expect(busqueda.detalle).toHaveBeenCalledTimes(2);
      expect(filas(f)).toHaveLength(1);
    });

    it('un detalle sin producto es un fallo, no un «no tiene»', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto()]));
      busqueda.detalle.mockReturnValue(of(null));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(texto(f)).toContain('No se pudieron cargar las presentaciones');
      expect(texto(f)).not.toContain('no tiene presentaciones');
    });

    it('un «ninguna» del central no se vuelve a pedir', () => {
      const sinNinguna = producto({ presentaciones: [] as never });
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([sinNinguna]));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(busqueda.detalle).not.toHaveBeenCalled();
      expect(texto(f)).toContain('Este producto no tiene presentaciones.');
    });

    it('un producto sin id no queda «cargando» para siempre', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto({ id: undefined })]));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      // Sin id no hay detalle que pedir: no se abre, en vez de quedar
      // «Cargando…» o acusar al catálogo.
      expect(texto(f)).not.toContain('Cargando presentaciones');
      expect(texto(f)).not.toContain('no tiene');
      expect(f.componentInstance.abiertoId()).toBeNull();
    });

    it('el «cargando» es por producto: la respuesta de A no apaga el de B', () => {
      const a = new Subject<Producto>();
      const b = new Subject<Producto>();
      busqueda.buscarPorCodigoOTexto.mockReturnValue(
        of([producto({ id: 1 }), producto({ id: 2, descripcion: 'PEPSI 2L' })]),
      );
      busqueda.detalle.mockImplementation((id: number) => (id === 1 ? a : b));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');

      const cabeceras = Array.from(
        (f.nativeElement as HTMLElement).querySelectorAll('.chevron'),
      ).map((c) => c.closest('button')!);
      cabeceras[0].click();
      cabeceras[1].click();
      f.detectChanges();

      // Llega A: B tiene que seguir cargando, no pasar a «no tiene».
      a.next(producto({ id: 1, presentaciones: [presentacion()] as never }));
      a.complete();
      f.detectChanges();

      expect(f.componentInstance.cargandoDetalle().has(2)).toBe(true);
      expect(texto(f)).not.toContain('no tiene');
      expect(texto(f)).toContain('Cargando presentaciones');
    });

    it('un producto sin presentación de 1 ofrece todas, sin aviso', () => {
      const soloCaja = producto({ presentaciones: [caja()] as never });
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([soloCaja]));
      const f = montar({ soloPresentacionUnitaria: true });
      buscarPor(f, 'coca');
      abrirCard(f);

      expect(filas(f)).toHaveLength(1);
      expect(filas(f)[0]).toContain('Cantidad: 6');
      expect(texto(f)).not.toContain('contá en unidades');
    });
  });

  describe('menú de acciones', () => {
    it('siempre ofrece ver stock por sucursal', () => {
      const f = montar();
      expect(f.componentInstance.accionesDe().map((a) => a.id)).toContain('stock');
    });

    it('suma las acciones que declaró el llamador, después de las propias', () => {
      const f = montar({ acciones: [{ id: 'ajustar', etiqueta: 'Ajustar stock' }] });
      // Las propias del buscador van primero y las del llamador después:
      // «ver ficha» y «ver stock» están en todas las pantallas que lo montan,
      // así que quedan siempre en el mismo lugar del menú.
      expect(f.componentInstance.accionesDe().map((a) => a.id)).toEqual([
        'ficha',
        'stock',
        'ajustar',
      ]);
    });

    it('«ver stock» lo resuelve el buscador, no el llamador', async () => {
      const f = montar({ sucursalId: 3 });
      const emitido = vi.fn();
      f.componentInstance.seleccion.subscribe(emitido);

      await f.componentInstance.ejecutarAccion('stock', producto());

      expect(dialogo.abrir).toHaveBeenCalled();
      expect(emitido).not.toHaveBeenCalled();
    });

    it('«ver stock» muestra todas las sucursales, aunque la sesión tenga una (#174)', async () => {
      const f = montar({ sucursalId: 3 });

      await f.componentInstance.ejecutarAccion('stock', producto());

      const datos = dialogo.abrir.mock.calls[0]![1] as { sucursalId?: number };
      expect(datos.sucursalId).toBeUndefined();
    });

    it('una acción del llamador sale por (seleccion)', async () => {
      const f = montar();
      const emitido = vi.fn();
      f.componentInstance.seleccion.subscribe(emitido);

      await f.componentInstance.ejecutarAccion('ajustar', producto());

      expect(emitido).toHaveBeenCalled();
    });
  });

  describe('escaneo', () => {
    it('un código común entra por la búsqueda normal', async () => {
      escaner.escanear.mockResolvedValue('7840001234567');
      const f = montar();
      await f.componentInstance.escanear();

      expect(busqueda.pesable).not.toHaveBeenCalled();
      expect(busqueda.buscarPorCodigoOTexto).toHaveBeenCalledWith('7840001234567', 0);
    });

    it('pide los formatos de producto, no solo QR', async () => {
      const f = montar();
      await f.componentInstance.escanear();

      expect(escaner.escanear).toHaveBeenCalledWith(
        expect.objectContaining({ formatos: expect.arrayContaining(['ean_13', 'code_128']) }),
      );
    });

    it('cancelar el escáner no busca nada', async () => {
      escaner.escanear.mockResolvedValue(undefined);
      const f = montar();
      await f.componentInstance.escanear();

      expect(busqueda.buscarPorCodigoOTexto).not.toHaveBeenCalled();
    });

    it('un pesable no entra por la búsqueda común: se perdería el peso', async () => {
      escaner.escanear.mockResolvedValue('2012345015000');
      busqueda.esPesable.mockReturnValue(true);
      busqueda.pesable.mockReturnValue(
        of({
          producto: producto({ descripcion: 'QUESO PARAGUAY', balanza: true }),
          presentacion: { id: 5, precioPrincipal: { precio: 32_000 } },
          peso: 1.5,
        }),
      );

      const f = montar();
      const emitido = vi.fn();
      f.componentInstance.seleccion.subscribe(emitido);

      await f.componentInstance.escanear();
      f.detectChanges();

      expect(busqueda.buscarPorCodigoOTexto).not.toHaveBeenCalled();
      expect(texto(f)).toContain('1,500 kg');
      expect(f.componentInstance.totalPesable()).toBe(48_000);
      // Un pesable ya resolvió presentación y peso: no hay nada que elegir.
      expect(emitido).toHaveBeenCalledWith(expect.objectContaining({ peso: 1.5 }));
    });

    it('un pesable sin producto avisa en vez de quedar en blanco', async () => {
      escaner.escanear.mockResolvedValue('2012345015000');
      busqueda.esPesable.mockReturnValue(true);
      busqueda.pesable.mockReturnValue(of(null));

      const f = montar();
      await f.componentInstance.escanear();

      expect(notificacion.warn).toHaveBeenCalledWith(expect.stringContaining('balanza'));
    });
  });

  describe('la foto del producto', () => {
    // El central manda imagenPrincipalMiniatura como data:image/jpg;base64,… — no una
    // URL—, así que la card lo pone tal cual en el src. Ver ImageService.
    const FOTO = 'data:image/jpg;base64,/9j/4AAQSkZJRg==';

    const miniaturas = (f: { nativeElement: HTMLElement }) =>
      Array.from(f.nativeElement.querySelectorAll<HTMLImageElement>('.thumb img'));

    it('muestra la foto cuando el producto la trae', () => {
      busqueda.buscarPorCodigoOTexto.mockReturnValue(of([producto({ imagenPrincipalMiniatura: FOTO })]));
      const f = montar();
      buscarPor(f, 'coca');

      expect(miniaturas(f).map((i) => i.getAttribute('src'))).toEqual([FOTO]);
    });

    it('sin foto deja el ícono, no una imagen vacía', () => {
      // Un src="" hace que el navegador vuelva a pedir la página actual como
      // si fuera una imagen, así que la cadena vacía tiene que caer al ícono
      // igual que el null.
      busqueda.buscarPorCodigoOTexto.mockReturnValue(
        of([producto(), producto({ id: 2, imagenPrincipalMiniatura: '   ' })]),
      );
      const f = montar();
      buscarPor(f, 'coca');

      expect(miniaturas(f)).toHaveLength(0);
      expect(f.nativeElement.querySelectorAll('.thumb svg')).toHaveLength(2);
    });

    it('una foto rota no apaga la del producto que ocupe esa fila después', () => {
      // @for reusa la instancia de la card entre búsquedas: sin reponer el
      // estado al cambiar de producto, el primer error dejaba sin foto a
      // todos los siguientes.
      busqueda.buscarPorCodigoOTexto.mockReturnValue(
        of([producto({ id: 1, imagenPrincipalMiniatura: 'data:image/jpg;base64,rota' })]),
      );
      const f = montar();
      buscarPor(f, 'coca');
      miniaturas(f)[0].dispatchEvent(new Event('error'));
      f.detectChanges();
      expect(miniaturas(f)).toHaveLength(0);

      busqueda.buscarPorCodigoOTexto.mockReturnValue(
        of([producto({ id: 2, imagenPrincipalMiniatura: FOTO })]),
      );
      buscarPor(f, 'pepsi');

      expect(miniaturas(f).map((i) => i.getAttribute('src'))).toEqual([FOTO]);
    });
  });

  it('propaga el error al estado de error', () => {
    busqueda.buscarPorCodigoOTexto.mockReturnValue(throwError(() => new Error('sin conexión')));
    const f = montar();
    buscarPor(f, 'coca');

    expect(texto(f)).toContain('sin conexión');
  });
});

describe('Presentaciones', () => {
  const conCodigos = (codigos: string[], extra: Record<string, unknown> = {}) => ({
    id: 1,
    codigos: codigos.map((codigo, i) => ({ id: i, codigo })),
    ...extra,
  });

  it('el código elige la presentación, no la primera de la lista', () => {
    const producto = {
      presentaciones: [
        conCodigos(['7840001'], { principal: true, cantidad: 1 }),
        conCodigos(['7840002'], { cantidad: 12 }),
      ],
    } as never;

    // Cobrar la unidad por escanear la caja es el bug que esto evita.
    expect(resolverPresentacionPorCodigo(producto, '7840002')?.cantidad).toBe(12);
  });

  it('sin coincidencia cae en la principal', () => {
    const producto = {
      presentaciones: [
        conCodigos(['A'], { cantidad: 12 }),
        conCodigos(['B'], { principal: true, cantidad: 1 }),
      ],
    } as never;

    expect(resolverPresentacionPorCodigo(producto, 'NOEXISTE')?.cantidad).toBe(1);
  });

  it('compara los códigos normalizados', () => {
    const producto = { presentaciones: [conCodigos([' abc123 '], { cantidad: 6 })] } as never;

    expect(resolverPresentacionPorCodigo(producto, 'ABC123')?.cantidad).toBe(6);
  });

  it('sin presentaciones devuelve null en vez de romper', () => {
    expect(resolverPresentacionPorCodigo({ presentaciones: [] } as never, 'X')).toBeNull();
  });

  describe('las contables en un inventario', () => {
    const p = (id: number, cantidad: number | null, activo?: boolean) =>
      ({ id, cantidad, activo }) as never;
    const ids = (lista: { id?: number }[]) => lista.map((x) => x.id);

    it('deja solo las de cantidad 1', () => {
      expect(ids(presentacionesContables([p(1, 1), p(2, 6), p(3, 12)]))).toEqual([1]);
    });

    it('con varias de 1 deja todas esas', () => {
      expect(ids(presentacionesContables([p(1, 1), p(2, 6), p(3, 1)]))).toEqual([1, 3]);
    });

    it('sin ninguna de 1 devuelve todas', () => {
      expect(ids(presentacionesContables([p(2, 6), p(3, 12)]))).toEqual([2, 3]);
    });

    it('una x1 inactiva no cuenta: cae en las demás activas', () => {
      expect(ids(presentacionesContables([p(1, 1, false), p(2, 6, true)]))).toEqual([2]);
    });

    it('una inactiva no se ofrece nunca, tampoco en el «todas»', () => {
      expect(ids(presentacionesContables([p(1, 6, false), p(2, 12)]))).toEqual([2]);
    });

    it('sin ninguna activa no queda nada', () => {
      expect(presentacionesContables([p(1, 1, false), p(2, 6, false)])).toEqual([]);
    });

    it('un activo ausente cuenta como activo', () => {
      expect(ids(presentacionesContables([p(1, 1, undefined), p(2, 6)]))).toEqual([1]);
    });

    it('una cantidad nula no cuenta como 1: el central no puede multiplicarla', () => {
      expect(ids(presentacionesContables([p(1, null), p(2, 1)]))).toEqual([2]);
    });

    it('una fraccionaria no es unitaria', () => {
      expect(ids(presentacionesContables([p(1, 0.5), p(2, 1.5), p(3, 1)]))).toEqual([3]);
    });

    it('una cantidad nula tampoco entra en el respaldo', () => {
      expect(ids(presentacionesContables([p(1, null), p(2, 6)]))).toEqual([2]);
      expect(presentacionesContables([p(1, null)])).toEqual([]);
    });

    it('una lista vacía queda vacía', () => {
      expect(presentacionesContables([])).toEqual([]);
    });
  });

  it('el precio principal gana sobre el resto', () => {
    expect(
      precioDe({ precioPrincipal: { precio: 5000 }, precios: [{ precio: 9000 }] } as never),
    ).toBe(5000);
  });

  it('sin principal toma el primer precio activo', () => {
    expect(
      precioDe({ precios: [{ precio: 9000, activo: false }, { precio: 7000 }] } as never),
    ).toBe(7000);
  });

  it('la etiqueta lidera con la cantidad, que es el dato principal', () => {
    const tipo = { descripcion: 'Caja' };
    expect(etiquetaPresentacion({ tipoPresentacion: tipo, cantidad: 12 } as never)).toBe(
      'Cantidad: 12 (Caja)',
    );
  });

  it('la descripción propia gana sobre la del tipo', () => {
    expect(
      etiquetaPresentacion({
        descripcion: 'Pack promo',
        tipoPresentacion: { descripcion: 'Caja' },
        cantidad: 6,
      } as never),
    ).toBe('Cantidad: 6 (Pack promo)');
  });

  it('sin descripción no deja un paréntesis vacío', () => {
    expect(etiquetaPresentacion({ cantidad: 1 } as never)).toBe('Cantidad: 1');
  });

  it('una cantidad fraccionada conserva sus decimales, con coma', () => {
    // Coma decimal: es es-PY. Con el pipe `number` de Angular saldría "0.50".
    expect(etiquetaPresentacion({ cantidad: 0.5 } as never)).toBe('Cantidad: 0,50');
  });
});

describe('Sucursales operables', () => {
  /**
   * Lo que decide es `deposito`: con depósito la sucursal mueve stock y
   * participa de las operaciones; sin depósito es virtual. En la base son
   * exactamente dos las virtuales — SERVIDOR (0) y COMPRAS (999) —, y las dos
   * vienen `activo = true`.
   */
  const SERVIDOR = { id: 0, nombre: 'SERVIDOR', deposito: false, activo: true };
  const COMPRAS = { id: 999, nombre: 'COMPRAS', deposito: false, activo: true };
  const CENTRAL = { id: 1, nombre: 'SUC. CENTRAL', deposito: true, activo: true };
  const CERRADA = { id: 15, nombre: 'SUC. SAN PEDRO', deposito: true, activo: false };

  it('sin depósito no opera, aunque esté activa', () => {
    expect(esSucursalOperable(SERVIDOR)).toBe(false);
    expect(esSucursalOperable(COMPRAS)).toBe(false);
  });

  it('con depósito y activa, sí', () => {
    expect(esSucursalOperable(CENTRAL)).toBe(true);
  });

  it('una sucursal cerrada no recibe operaciones nuevas', () => {
    // `activo` es otra dimensión: hay 8 con depósito que están cerradas.
    expect(esSucursalOperable(CERRADA)).toBe(false);
  });

  it('sin sucursal no hay nada que decidir', () => {
    expect(esSucursalOperable(null)).toBe(false);
    expect(esSucursalOperable(undefined)).toBe(false);
  });

  it('soloOperables deja las que pueden trabajar', () => {
    expect(soloOperables([SERVIDOR, COMPRAS, CERRADA, CENTRAL]).map((s) => s.id)).toEqual([1]);
  });

  it('resolver por id compara por valor: GraphQL manda strings', () => {
    const todas = [SERVIDOR, CENTRAL];
    // La sucursal de la sesión llega como "0": un === contra 0 la dejaría
    // pasar, que es justo el caso a bloquear.
    expect(esSucursalOperableId('0', todas)).toBe(false);
    expect(esSucursalOperableId('1', todas)).toBe(true);
    expect(esSucursalOperableId(1, todas)).toBe(true);
  });

  it('un id que no está en la lista no opera', () => {
    expect(esSucursalOperableId(77, [CENTRAL])).toBe(false);
  });
});
