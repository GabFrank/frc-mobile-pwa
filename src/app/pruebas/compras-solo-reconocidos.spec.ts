import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { MonedasSesion } from '../core/moneda/monedas-sesion';
import { DialogoService } from '../core/ui/dialogo.service';
import type { FacturaPendiente, FacturaProveedor, RenglonFactura } from '../domains/compras/compras.model';
import { ComprasService } from '../pages/operaciones/compras/compras.service';
import { FacturaProveedorPage } from '../pages/operaciones/compras/factura-proveedor.page';
import { RenglonesPendientesComponent } from '../pages/operaciones/compras/renglones-pendientes.component';
import { RepartirRenglonDialogComponent } from '../pages/operaciones/compras/repartir-renglon-dialog.component';

const texto = (f: { nativeElement: HTMLElement }) =>
  (f.nativeElement.textContent ?? '').replace(/\s+/g, ' ');

function renglon(id: number, estado: string): RenglonFactura {
  return {
    id, orden: id, estado, cantidad: 4, descripcion: 'RENGLON ' + id,
    productoId: estado === 'SIN_PRODUCTO' ? null : id * 10,
    diferencias: [], avisosIva: [], avisos: [], sugerencias: [],
  };
}

function factura(cambios: Partial<FacturaProveedor> = {}): FacturaProveedor {
  return {
    id: 5, cdc: null, origen: 'FOTO', proveedorNombre: 'CHS', monedaId: 1, monedaSimbolo: 'Gs.', formaPagoId: 2,
    totalNota: 300, renglonesOk: 2, renglonesSinProducto: 1,
    puedeConfirmar: false, motivoNoConfirma: 'Falta vincular 1 producto.',
    puedeCrearSoloReconocidos: true, renglonesReconocidos: 2, montoReconocido: 200, montoSinCargar: 100,
    avisos: [], itemsNoFacturados: [],
    renglones: [renglon(1, 'OK'), renglon(2, 'SIN_PRODUCTO'), renglon(3, 'OK')],
    ...cambios,
  };
}

function base(compras: object, dialogo: object) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      { provide: ComprasService, useValue: compras },
      { provide: DialogoService, useValue: dialogo },
      { provide: AuthService, useValue: { roles: signal(['ADMIN']) } },
      {
        provide: MonedasSesion,
        useValue: { catalogo: signal([]), empresa: signal(null), paraImporte: () => null },
      },
    ],
  });
}

function montarFactura(f: FacturaProveedor, sucursales = [{ id: 20, descripcion: 'CENTRO' }]) {
  const compras = {
    facturaNuevaCompra: vi.fn(() => of(f)),
    opcionesNuevaCompra: vi.fn(() => of({ formasPago: [{ id: 2, descripcion: 'CONTADO' }], sucursales, monedas: [] })),
    crearCompraDesdeFactura: vi.fn(() => of({ pedidoId: 77 })),
    vincularRenglon: vi.fn(),
  };
  const dialogo = { confirmar: vi.fn(async (_: { mensaje: string }) => true) };
  base(compras, dialogo);
  const fx = TestBed.createComponent(FacturaProveedorPage);
  fx.componentRef.setInput('modo', 'nueva');
  fx.componentRef.setInput('documentoId', '5');
  fx.detectChanges();
  fx.detectChanges();
  return { fx, c: fx.componentInstance, compras, dialogo };
}

describe('Compra con solo los productos reconocidos (#124)', () => {
  it('ofrece cargar solo los reconocidos y dice qué entra y qué queda afuera', () => {
    const { fx, c } = montarFactura(factura());
    expect(texto(fx)).toContain('1 renglón sin producto. ¿Cargar solo los 2 reconocidos?');
    expect(texto(fx)).toContain('Entran 2 renglones');
    expect(texto(fx)).toContain('Queda afuera 1 renglón');
    expect(c.faltaParaCrear()).toBe('Falta vincular 1 producto.');
  });

  it('al elegirlo se puede crear, y viaja soloReconocidos', async () => {
    const { c, compras, dialogo } = montarFactura(factura());
    c.soloReconocidos.set(true);
    expect(c.puedeCrear()).toBe(true);
    await c.crearCompra();
    expect(dialogo.confirmar.mock.calls[0][0].mensaje).toContain('queda afuera 1 renglón');
    expect(compras.crearCompraDesdeFactura).toHaveBeenCalledWith(
      expect.objectContaining({ documentoId: 5, soloReconocidos: true }),
    );
  });

  it('con varias sucursales, el reparto de un renglón excluido no traba ni viaja', async () => {
    const { c, compras } = montarFactura(factura(), [
      { id: 20, descripcion: 'CENTRO' },
      { id: 21, descripcion: 'SUR' },
    ]);
    c.elegirSucursales([20, 21]);
    c.editarReparto(c.factura()!.renglones[1], 20, 0);
    c.soloReconocidos.set(true);
    expect(c.puedeCrear()).toBe(true);
    await c.crearCompra();
    const datos = (compras.crearCompraDesdeFactura.mock.calls as unknown as { repartos: { renglonId: number }[] }[][])[0][0];
    expect(datos.repartos.map((r) => r.renglonId)).toEqual([1, 1, 3, 3]);
  });

  it('si después se vinculan todos, vuelve a ser la compra completa', async () => {
    const { c, compras } = montarFactura(factura());
    c.soloReconocidos.set(true);
    c.factura.set(factura({ puedeConfirmar: true, puedeCrearSoloReconocidos: false, renglonesSinProducto: 0 }));
    await c.crearCompra();
    expect(compras.crearCompraDesdeFactura).toHaveBeenCalledWith(expect.objectContaining({ soloReconocidos: false }));
  });

  it('con todo reconocido no aparece la opción', () => {
    const { fx } = montarFactura(
      factura({ puedeConfirmar: true, puedeCrearSoloReconocidos: false, renglonesSinProducto: 0 }),
    );
    expect(texto(fx)).not.toContain('¿Cargar solo');
  });
});

const PENDIENTE: FacturaPendiente = {
  documentoId: 5, numeroCompleto: '001-001-0006917', monedaSimbolo: 'Gs.', montoPendiente: 100, montoDescartado: 50,
  sucursales: [{ id: 20, descripcion: 'CENTRO' }],
  renglones: [
    { id: 2, descripcion: 'MECANO TUERCA', cantidad: 4, total: 100, descartado: false },
    { id: 4, descripcion: 'EXHIBIDOR', cantidad: 1, total: 50, descartado: true, motivoDescarte: 'Es del proveedor' },
  ],
};

function montarPendientes(respuesta: FacturaPendiente[] | Error, dialogo: object = {}) {
  const compras = {
    renglonesPendientes: vi.fn(() => (respuesta instanceof Error ? throwError(() => respuesta) : of(respuesta))),
    cargarRenglon: vi.fn(() => of({ pedidoId: 7, items: [], notas: [] })),
    descartarRenglon: vi.fn(() => of(true)),
    restaurarRenglon: vi.fn(() => of(true)),
  };
  base(compras, dialogo);
  const fx = TestBed.createComponent(RenglonesPendientesComponent);
  fx.componentRef.setInput('pedidoId', 7);
  fx.detectChanges();
  fx.detectChanges();
  return { fx, c: fx.componentInstance, compras };
}

describe('Los renglones que quedaron afuera, en el pedido', () => {
  it('muestra los pendientes y los descartados con su motivo', () => {
    const { fx } = montarPendientes([PENDIENTE]);
    expect(texto(fx)).toContain('sin cargar (1)');
    expect(texto(fx)).toContain('MECANO TUERCA');
    expect(texto(fx)).toContain('No se carga: Es del proveedor');
  });

  it('si solo quedan descartados, el título no dice «sin cargar (0)»', () => {
    const descartada = { ...PENDIENTE, renglones: PENDIENTE.renglones.filter((r) => r.descartado) };
    const { fx } = montarPendientes([descartada]);
    expect(texto(fx)).toContain('no se cargan (1)');
    expect(texto(fx)).not.toContain('sin cargar');
  });

  it('sin renglones pendientes no ocupa lugar, y si falla lo dice', () => {
    expect(texto(montarPendientes([]).fx).trim()).toBe('');
    expect(texto(montarPendientes(new Error('Sin conexión')).fx)).toContain('Sin conexión');
  });

  it('cargar con una sucursal no pide reparto', async () => {
    const abrir = vi.fn(async () => ({ presentacionId: 30, factor: 12, recordar: true }));
    const { c, compras } = montarPendientes([PENDIENTE], { abrir });
    await c.cargarRenglon(PENDIENTE, PENDIENTE.renglones[0]);
    expect(abrir).toHaveBeenCalledTimes(1);
    expect(compras.cargarRenglon).toHaveBeenCalledWith({
      renglonId: 2, presentacionId: 30, factor: 12, recordar: true, repartos: [],
    });
    expect(compras.renglonesPendientes).toHaveBeenCalledTimes(2);
  });

  it('sugiere productos parecidos y «Usar» abre el diálogo con ese producto', async () => {
    const sugerencia = { productoId: 9, presentacionId: 30, descripcion: 'CHOCOLATE MECANO', motivo: 'Código parecido' };
    const [pendiente, descartado] = PENDIENTE.renglones;
    const conSugerencias = {
      ...PENDIENTE,
      renglones: [{ ...pendiente, sugerencias: [sugerencia] }, { ...descartado, sugerencias: [] }],
    };
    const abrir = vi.fn(async (..._: unknown[]) => undefined);
    const { fx, compras } = montarPendientes([conSugerencias], { abrir });
    expect(texto(fx)).toContain('¿Es alguno de estos?');
    expect(texto(fx)).toContain('Código parecido');
    const usar = [...fx.nativeElement.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Usar');
    expect(usar).toHaveLength(1);
    usar[0].click();
    await Promise.resolve();
    expect(abrir.mock.calls[0][1]).toEqual({ renglon: conSugerencias.renglones[0], sugerencia });
    expect(compras.cargarRenglon).not.toHaveBeenCalled();
  });

  it('cargar con varias sucursales pide el reparto y lo manda', async () => {
    const varias = { ...PENDIENTE, sucursales: [...PENDIENTE.sucursales, { id: 21, descripcion: 'SUR' }] };
    const abrir = vi.fn()
      .mockResolvedValueOnce({ presentacionId: 30, factor: 1, recordar: false })
      .mockResolvedValueOnce([1, 3]);
    const { c, compras } = montarPendientes([varias], { abrir });
    await c.cargarRenglon(varias, varias.renglones[0]);
    expect(compras.cargarRenglon).toHaveBeenCalledWith(expect.objectContaining({
      repartos: [
        { renglonId: 2, sucursalId: 20, cantidad: 1 },
        { renglonId: 2, sucursalId: 21, cantidad: 3 },
      ],
    }));
  });

  it('«No cargar» manda el motivo; cancelar no hace nada', async () => {
    const pedirTexto = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce('No vino');
    const { c, compras } = montarPendientes([PENDIENTE], { pedirTexto });
    await c.descartar(PENDIENTE.renglones[0]);
    expect(compras.descartarRenglon).not.toHaveBeenCalled();
    await c.descartar(PENDIENTE.renglones[0]);
    expect(compras.descartarRenglon).toHaveBeenCalledWith(2, 'No vino');
    c.restaurar(PENDIENTE.renglones[1]);
    expect(compras.restaurarRenglon).toHaveBeenCalledWith(4);
  });

  it('el reparto arranca en partes iguales y no deja cargar si no suma', () => {
    const cerrar = vi.fn();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialogRef, useValue: { close: cerrar } },
        {
          provide: MAT_DIALOG_DATA,
          useValue: { renglon: { cantidad: 5 }, sucursales: [{ id: 20 }, { id: 21 }] },
        },
      ],
    });
    const c = TestBed.createComponent(RepartirRenglonDialogComponent).componentInstance;
    expect(c.valores()).toEqual([3, 2]);
    c.editar(0, '4');
    c.guardar();
    expect(cerrar).not.toHaveBeenCalled();
    c.editar(1, '1');
    c.guardar();
    expect(cerrar).toHaveBeenCalledWith([4, 1]);
  });
});
