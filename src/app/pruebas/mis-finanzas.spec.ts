import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { EMPTY, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { EscanerService } from '../core/dispositivo/escaner.service';
import { NotificacionService } from '../core/ui/notificacion.service';
import { Cliente } from '../domains/cliente/cliente.model';
import type { PageInfo } from '../domains/page-info.model';
import type { Persona } from '../domains/personas/persona.model';
import { Usuario } from '../domains/personas/usuario.model';
import { EstadoVentaCredito, VentaCredito } from '../domains/venta-credito/venta-credito.model';
import { MisFinanzasPage } from '../pages/mis-finanzas/mis-finanzas.page';
import { MisFinanzasService } from '../pages/mis-finanzas/mis-finanzas.service';

describe('Mis finanzas · convenios', () => {
  let servicio: {
    clientePorPersona: ReturnType<typeof vi.fn>;
    conveniosPagina: ReturnType<typeof vi.fn>;
    conveniosAbiertos: ReturnType<typeof vi.fn>;
    venta: ReturnType<typeof vi.fn>;
    autorizarPorQr: ReturnType<typeof vi.fn>;
    creditoOtraEmpresa: ReturnType<typeof vi.fn>;
    creditosRed: ReturnType<typeof vi.fn>;
    comprasRed: ReturnType<typeof vi.fn>;
  };
  let escaner: { escanear: ReturnType<typeof vi.fn>; disponible: boolean };
  let notificacion: {
    ok: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    danger: ReturnType<typeof vi.fn>;
  };

  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';

  const cliente = (extra: Partial<Cliente> = {}): Cliente =>
    Object.assign(new Cliente(), { id: 7, credito: 2_000_000, ...extra });

  const convenio = (extra: Partial<VentaCredito> = {}): VentaCredito =>
    Object.assign(new VentaCredito(), {
      id: 1,
      valorTotal: 150_000,
      estado: EstadoVentaCredito.ABIERTO,
      venta: { id: 900, sucursalId: 3 },
      sucursal: { id: 3, nombre: 'Bodega' },
      ...extra,
    });

  const pagina = (
    contenido: VentaCredito[],
    extra: Partial<PageInfo<VentaCredito>> = {},
  ): PageInfo<VentaCredito> => ({
    getContent: contenido,
    getTotalElements: contenido.length,
    getTotalPages: 1,
    ...extra,
  });

  beforeEach(() => {
    localStorage.clear();
    servicio = {
      clientePorPersona: vi.fn(() => of(cliente())),
      conveniosPagina: vi.fn(() => of(pagina([]))),
      conveniosAbiertos: vi.fn(() => of([])),
      venta: vi.fn(() => of({})),
      autorizarPorQr: vi.fn(() => of(true)),
      creditoOtraEmpresa: vi.fn(() => of(null)),
      creditosRed: vi.fn(() => of([])),
      comprasRed: vi.fn(() => of({})),
    };
    escaner = { escanear: vi.fn(async () => undefined), disponible: true };
    notificacion = { ok: vi.fn(), warn: vi.fn(), danger: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MisFinanzasService, useValue: servicio },
        { provide: EscanerService, useValue: escaner },
        { provide: NotificacionService, useValue: notificacion },
      ],
    });
    TestBed.inject(AuthService).establecerUsuario(
      Object.assign(new Usuario(), {
        id: 42,
        roles: ['ADMIN'],
        persona: { id: 11, nombre: 'GABRIEL' } as Persona,
      }),
    );
  });

  it('busca el cliente por la persona de la sesión, no por el usuario', () => {
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(servicio.clientePorPersona).toHaveBeenCalledWith(11);
  });

  it('sin cliente asociado explica que no hay convenio, no muestra un error', () => {
    servicio.clientePorPersona.mockReturnValue(of(undefined));
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(texto(f)).toContain('No tenés convenio');
    // No llegó a pedir convenios: sin cliente no hay a quién pedírselos.
    expect(servicio.conveniosPagina).not.toHaveBeenCalled();
  });

  it('lista los convenios con su importe y su estado', () => {
    servicio.conveniosPagina.mockReturnValue(of(pagina([convenio(), convenio({ id: 2 })])));
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(texto(f)).toContain('Venta 900');
    expect(texto(f)).toContain('Abierto');
    expect(texto(f)).toContain('150.000');
  });

  it('el disponible es el límite menos la suma de los convenios abiertos', () => {
    servicio.conveniosAbiertos.mockReturnValue(
      of([convenio({ valorTotal: 500_000 }), convenio({ id: 2, valorTotal: 300_000 })]),
    );
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    const pagina1 = f.componentInstance;
    expect(pagina1.resumen()?.utilizado).toBe(800_000);
    expect(pagina1.resumen()?.disponible).toBe(1_200_000);
  });

  it('sin crédito propio usa el límite del grupo de convenio (#735)', () => {
    servicio.clientePorPersona.mockReturnValue(of(cliente({ credito: null as any, limiteCreditoEfectivo: 500_000 })));
    servicio.conveniosAbiertos.mockReturnValue(of([convenio({ valorTotal: 100_000 })]));
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(f.componentInstance.resumen()?.limite).toBe(500_000);
    expect(f.componentInstance.resumen()?.disponible).toBe(400_000);
  });

  it('crédito 0 sigue bloqueado aunque el grupo tenga límite: el central ya lo resolvió (#735)', () => {
    servicio.clientePorPersona.mockReturnValue(of(cliente({ credito: 0, limiteCreditoEfectivo: 0 })));
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(f.componentInstance.resumen()?.limite).toBe(0);
  });

  it('si falla el total utilizado, la lista igual se muestra', () => {
    servicio.conveniosAbiertos.mockReturnValue(throwError(() => new Error('caído')));
    servicio.conveniosPagina.mockReturnValue(of(pagina([convenio()])));
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(texto(f)).toContain('Venta 900');
    expect(texto(f)).not.toContain('No se pudieron cargar');
  });

  describe('crédito en la otra empresa', () => {
    const otra = {
      empresa: 'Bodega',
      resumen: { limite: 1_000_000, utilizado: 250_000, disponible: 750_000, porcentaje: 25 },
    };

    it('sin convenio allá no muestra la sección', () => {
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      expect(texto(f)).not.toContain('Crédito en');
      expect(texto(f)).not.toContain('otra empresa');
    });

    it('muestra límite, utilizado y disponible de la otra empresa', () => {
      servicio.creditoOtraEmpresa.mockReturnValue(of(otra));
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      expect(texto(f)).toContain('Crédito en Bodega');
      expect(texto(f)).toContain('250.000');
      expect(texto(f)).toContain('750.000');
    });

    it('si no se pudo consultar lo dice, y lo propio carga igual', () => {
      servicio.creditoOtraEmpresa.mockReturnValue(throwError(() => new Error('caído')));
      servicio.conveniosPagina.mockReturnValue(of(pagina([convenio()])));
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      expect(texto(f)).toContain('No se pudo consultar el crédito de la otra empresa');
      expect(texto(f)).toContain('Venta 900');
    });

    it('reintentar vuelve a preguntar', () => {
      servicio.creditoOtraEmpresa.mockReturnValueOnce(throwError(() => new Error('caído')));
      servicio.creditoOtraEmpresa.mockReturnValueOnce(of(otra));
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      f.componentInstance.cargarOtraEmpresa();
      f.detectChanges();

      expect(texto(f)).toContain('Crédito en Bodega');
      expect(texto(f)).not.toContain('No se pudo consultar el crédito de la otra empresa');
    });

    it('muestra una sección por cada empresa de la red, además de la vieja (pwa #191)', () => {
      servicio.creditoOtraEmpresa.mockReturnValue(of(otra));
      servicio.creditosRed.mockReturnValue(
        of([
          { empresa: 'DON FRANCO', resumen: { limite: 1_000_000, utilizado: 358_698, disponible: 641_302, porcentaje: 35.9 } },
        ]),
      );
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      expect(texto(f)).toContain('Crédito en Bodega');
      expect(texto(f)).toContain('Crédito en DON FRANCO');
      expect(texto(f)).toContain('641.302');
    });

    it('lista las compras abiertas de cada empresa de la red, con aviso si se cortó', () => {
      servicio.creditosRed.mockReturnValue(
        of([{ empresa: 'DON FRANCO', resumen: { limite: 1_000_000, utilizado: 358_698, disponible: 641_302, porcentaje: 35.9 } }]),
      );
      servicio.comprasRed.mockReturnValue(
        of({
          'DON FRANCO': {
            total: 120,
            compras: [
              { id: 1, fecha: '2026-12-19T12:00:00-03:00', numeroComprobante: '13620', monto: 68_572, montoOriginal: 68_572, estado: 'VIGENTE' },
              { id: 2, fecha: '2026-12-20T12:00:00-03:00', numeroComprobante: '13621', monto: 50_000, montoOriginal: 70_000, estado: 'EN_RECLAMO' },
            ],
          },
        }),
      );
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      expect(texto(f)).toContain('Comprobante 13620');
      expect(texto(f)).toContain('68.572');
      expect(texto(f)).toContain('En reclamo');
      expect(texto(f)).toContain('Se muestran las 2 más recientes de 120');
      expect(texto(f)).not.toContain('Ver detalle');
    });

    it('sin compras allá avisa, y con detalle muestra «Ver detalle»', () => {
      servicio.creditosRed.mockReturnValue(
        of([
          { empresa: 'DON FRANCO', resumen: { limite: 300_000, utilizado: 0, disponible: 300_000, porcentaje: 0 } },
          { empresa: 'OTRA', resumen: { limite: 300_000, utilizado: 1, disponible: 299_999, porcentaje: 0 } },
        ]),
      );
      servicio.comprasRed.mockReturnValue(
        of({
          'DON FRANCO': { total: 0, compras: [] },
          OTRA: { total: 1, compras: [{ id: 9, numeroComprobante: '1', monto: 1, estado: 'VIGENTE', detalle: '{"items":[]}' }] },
        }),
      );
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      expect(texto(f)).toContain('Sin compras abiertas en DON FRANCO.');
      expect(texto(f)).toContain('Ver detalle');
    });

    it('si la vieja falla, la red se muestra igual', () => {
      servicio.creditoOtraEmpresa.mockReturnValue(throwError(() => new Error('caído')));
      servicio.creditosRed.mockReturnValue(
        of([{ empresa: 'DON FRANCO', resumen: { limite: 300_000, utilizado: 0, disponible: 300_000, porcentaje: 0 } }]),
      );
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      expect(texto(f)).toContain('No se pudo consultar el crédito de la otra empresa');
      expect(texto(f)).toContain('Crédito en DON FRANCO');
    });

    it('se muestra aunque acá no sea cliente', () => {
      servicio.clientePorPersona.mockReturnValue(of(undefined));
      servicio.creditoOtraEmpresa.mockReturnValue(of(otra));
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();

      expect(texto(f)).toContain('No tenés convenio');
      expect(texto(f)).toContain('Crédito en Bodega');
    });
  });

  it('cambiar de filtro vuelve a la primera página', () => {
    servicio.conveniosPagina.mockReturnValue(of(pagina([convenio()], { getTotalPages: 4 })));
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    f.componentInstance.irAPagina(2);
    f.detectChanges();
    expect(f.componentInstance.pagina()).toBe(2);

    f.componentInstance.cambiarFiltro(1);
    f.detectChanges();

    expect(f.componentInstance.pagina()).toBe(0);
    // El historial no filtra por estado.
    expect(servicio.conveniosPagina).toHaveBeenLastCalledWith(7, null, 0);
  });

  it('el filtro por defecto pide solo los abiertos', () => {
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(servicio.conveniosPagina).toHaveBeenCalledWith(7, EstadoVentaCredito.ABIERTO, 0);
  });

  it('muestra el skeleton mientras carga y no el estado vacío', () => {
    servicio.conveniosPagina.mockReturnValue(EMPTY);
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(texto(f)).not.toContain('Sin convenios');
  });

  it('propaga el error de la lista al estado de error', () => {
    servicio.conveniosPagina.mockReturnValue(throwError(() => new Error('sin conexión')));
    const f = TestBed.createComponent(MisFinanzasPage);
    f.detectChanges();

    expect(texto(f)).toContain('sin conexión');
  });

  describe('confirmar compra por QR', () => {
    // frc-{sucursal}-{tipoEntidad}-{idOrigen}-{idCentral}-{componente}-{data}-{timestamp}
    const qr = (partes: Partial<Record<'suc' | 'tipo' | 'origen' | 'clave' | 'ts', string>> = {}) =>
      [
        'frc',
        partes.suc ?? '3',
        partes.tipo ?? 'VENTA_CREDITO',
        partes.origen ?? '11',
        '0',
        '',
        partes.clave ?? 'abc123',
        partes.ts ?? '1770000000000',
      ].join('-');

    const montar = (leido: string | undefined) => {
      escaner.escanear.mockResolvedValue(leido);
      const f = TestBed.createComponent(MisFinanzasPage);
      f.detectChanges();
      return f;
    };

    it('pide solo el formato QR', async () => {
      const f = montar(qr());
      await f.componentInstance.confirmarPorQr();

      expect(escaner.escanear).toHaveBeenCalledWith(
        expect.objectContaining({ formatos: ['qr_code'] }),
      );
    });

    it('autoriza con la persona de la sesión y los datos del QR', async () => {
      servicio.autorizarPorQr.mockReturnValue(of(true));
      const f = montar(qr());
      await f.componentInstance.confirmarPorQr();

      expect(servicio.autorizarPorQr).toHaveBeenCalledWith(11, '1770000000000', 3, 'abc123');
      expect(notificacion.ok).toHaveBeenCalled();
    });

    it('rechaza el QR de otra persona sin ir al servidor', async () => {
      const f = montar(qr({ origen: '99' }));
      await f.componentInstance.confirmarPorQr();

      expect(servicio.autorizarPorQr).not.toHaveBeenCalled();
      expect(notificacion.warn).toHaveBeenCalledWith(expect.stringContaining('otra persona'));
    });

    it('rechaza un QR que no es de una compra a crédito', async () => {
      const f = montar(qr({ tipo: 'PRODUCTO' }));
      await f.componentInstance.confirmarPorQr();

      expect(servicio.autorizarPorQr).not.toHaveBeenCalled();
      expect(notificacion.warn).toHaveBeenCalledWith(expect.stringContaining('compra a crédito'));
    });

    it('rechaza un código que no es de esta app', async () => {
      const f = montar('7840001234567');
      await f.componentInstance.confirmarPorQr();

      expect(servicio.autorizarPorQr).not.toHaveBeenCalled();
      expect(notificacion.warn).toHaveBeenCalledWith(expect.stringContaining('no es de esta'));
    });

    it('cancelar el escáner no hace nada', async () => {
      const f = montar(undefined);
      await f.componentInstance.confirmarPorQr();

      expect(servicio.autorizarPorQr).not.toHaveBeenCalled();
      expect(notificacion.warn).not.toHaveBeenCalled();
    });

    it('un false del central se avisa: el QR venció o ya se usó', async () => {
      servicio.autorizarPorQr.mockReturnValue(of(false));
      const f = montar(qr());
      await f.componentInstance.confirmarPorQr();

      expect(notificacion.ok).not.toHaveBeenCalled();
      expect(notificacion.warn).toHaveBeenCalledWith(expect.stringContaining('venció'));
    });
  });
});
