import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { NEVER, of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import { DialogoService } from '../core/ui/dialogo.service';
import type { Persona } from '../domains/personas/persona.model';
import { Usuario } from '../domains/personas/usuario.model';
import { MisFinanzasIndicePage } from '../pages/mis-finanzas/mis-finanzas-indice.page';
import { MisFinanzasRedPage } from '../pages/mis-finanzas/mis-finanzas-red.page';
import { MisFinanzasService } from '../pages/mis-finanzas/mis-finanzas.service';

const DON_FRANCO = {
  empresa: 'FRANCO EMPRENDIMIENTOS EAS',
  resumen: { limite: 1_000_000, utilizado: 358_698, disponible: 641_302, porcentaje: 35.9 },
};
const FARMACIA = {
  empresa: 'FARMACIA FRANCO AREVALOS S.A.',
  resumen: { limite: 4_000_000, utilizado: 1_629_840, disponible: 2_370_160, porcentaje: 40.7 },
};

const SIN_LIMITE = {
  empresa: 'FARMACIA FRANCO AREVALOS S.A.',
  resumen: { limite: null, utilizado: 282_162, disponible: null, porcentaje: 0 },
};

describe('Mis finanzas · tarjetas por convenio (pwa #202)', () => {
  let servicio: {
    creditosRed: ReturnType<typeof vi.fn>;
    creditosRedEstado: ReturnType<typeof vi.fn>;
    comprasRed: ReturnType<typeof vi.fn>;
    resumenCredito: ReturnType<typeof vi.fn>;
  };
  let navigate: ReturnType<typeof vi.fn>;
  let dialogo: { confirmar: ReturnType<typeof vi.fn> };

  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';
  const botones = (f: { nativeElement: HTMLElement }) =>
    Array.from(f.nativeElement.querySelectorAll('button')).filter((b) => b.textContent?.includes('Ver detalles'));

  beforeEach(() => {
    localStorage.clear();
    servicio = {
      creditosRed: vi.fn(() => of([])),
      creditosRedEstado: vi.fn(() => of({ lista: [], fallo: false })),
      comprasRed: vi.fn(() => of({})),
      resumenCredito: vi.fn(() => of({ limite: 2_000_000, utilizado: 150_000, disponible: 1_850_000, porcentaje: 7.5 })),
    };
    dialogo = { confirmar: vi.fn(async () => true) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MisFinanzasService, useValue: servicio },
        { provide: DialogoService, useValue: dialogo },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as never;
    TestBed.inject(AuthService).establecerUsuario(
      Object.assign(new Usuario(), { id: 42, roles: ['ADMIN'], persona: { id: 11, nombre: 'MIGUEL' } as Persona }),
    );
  });

  describe('índice', () => {
    it('una tarjeta propia y una por cada empresa de la red, con sus montos', () => {
      servicio.creditosRedEstado.mockReturnValue(of({ lista: [DON_FRANCO, FARMACIA], fallo: false }));
      const f = TestBed.createComponent(MisFinanzasIndicePage);
      f.detectChanges();

      expect(texto(f)).toContain('Bodega Franco');
      expect(texto(f)).toContain('1.850.000');
      expect(texto(f)).toContain('Usado 150.000 de 2.000.000');
      expect(texto(f)).toContain('FRANCO EMPRENDIMIENTOS EAS');
      expect(texto(f)).toContain('641.302');
      expect(texto(f)).toContain('FARMACIA FRANCO AREVALOS S.A.');
      expect(texto(f)).toContain('2.370.160');
      expect(botones(f)).toHaveLength(3);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('sin límite cargado lo dice, con lo utilizado y sin un cero como disponible', () => {
      servicio.resumenCredito.mockReturnValue(of(null));
      servicio.creditosRedEstado.mockReturnValue(of({ lista: [SIN_LIMITE], fallo: false }));
      const f = TestBed.createComponent(MisFinanzasIndicePage);
      f.detectChanges();

      expect(texto(f)).toContain('Sin límite informado · Usado 282.162');
      expect(f.nativeElement.querySelector('frc-importe')).toBeNull();
    });

    it('«Ver detalles» va a la propia o a la empresa de la red, por nombre', () => {
      servicio.creditosRedEstado.mockReturnValue(of({ lista: [FARMACIA], fallo: false }));
      const f = TestBed.createComponent(MisFinanzasIndicePage);
      f.detectChanges();
      const ruta = TestBed.inject(ActivatedRoute);

      botones(f)[0].click();
      expect(navigate).toHaveBeenLastCalledWith(['propia'], { relativeTo: ruta });
      botones(f)[1].click();
      expect(navigate).toHaveBeenLastCalledWith(['red', 'FARMACIA FRANCO AREVALOS S.A.'], { relativeTo: ruta });
    });

    it('sin otra empresa va directo al detalle propio, reemplazando el índice', () => {
      const f = TestBed.createComponent(MisFinanzasIndicePage);
      f.detectChanges();

      expect(navigate).toHaveBeenCalledWith(['propia'], expect.objectContaining({ replaceUrl: true, queryParamsHandling: 'preserve' }));
    });

    it('con QR reenvía al detalle propio de inmediato, sin esperar la red (y conserva el qr)', () => {
      servicio.creditosRedEstado.mockReturnValue(NEVER);
      const f = TestBed.createComponent(MisFinanzasIndicePage);
      f.componentRef.setInput('qr', 'QR-DE-PRUEBA');
      f.detectChanges();

      expect(navigate).toHaveBeenCalledWith(['propia'], expect.objectContaining({ replaceUrl: true, queryParamsHandling: 'preserve' }));
      expect(servicio.creditosRedEstado).not.toHaveBeenCalled();
    });

    it('si falla la red no salta: muestra la tarjeta propia y un aviso con reintentar', () => {
      servicio.creditosRedEstado.mockReturnValue(of({ lista: [], fallo: true }));
      const f = TestBed.createComponent(MisFinanzasIndicePage);
      f.detectChanges();

      expect(navigate).not.toHaveBeenCalled();
      expect(texto(f)).toContain('Bodega Franco');
      expect(texto(f)).toContain('No se pudo consultar el crédito en las otras empresas');

      servicio.creditosRedEstado.mockReturnValue(of({ lista: [DON_FRANCO], fallo: false }));
      f.componentInstance.cargarRed();
      f.detectChanges();
      expect(texto(f)).toContain('FRANCO EMPRENDIMIENTOS EAS');
      expect(texto(f)).not.toContain('No se pudo consultar');
    });

    it('mientras carga la red muestra skeleton y no redirige', () => {
      servicio.creditosRedEstado.mockReturnValue(NEVER);
      const f = TestBed.createComponent(MisFinanzasIndicePage);
      f.detectChanges();

      expect(navigate).not.toHaveBeenCalled();
      expect(botones(f)).toHaveLength(0);
    });
  });

  describe('detalle de una empresa de la red', () => {
    const crear = (empresa: string) => {
      const f = TestBed.createComponent(MisFinanzasRedPage);
      f.componentRef.setInput('empresa', empresa);
      f.detectChanges();
      return f;
    };

    it('encabezado con límite, utilizado y disponible, y sus compras abiertas', () => {
      servicio.creditosRed.mockReturnValue(of([DON_FRANCO, FARMACIA]));
      servicio.comprasRed.mockReturnValue(
        of({
          'FARMACIA FRANCO AREVALOS S.A.': {
            total: 120,
            compras: [
              { id: 1, fecha: '2026-12-19T12:00:00-03:00', numeroComprobante: '13620', monto: 68_572, montoOriginal: 68_572, estado: 'VIGENTE' },
              { id: 2, fecha: '2026-12-20T12:00:00-03:00', numeroComprobante: '13621', monto: 50_000, montoOriginal: 70_000, estado: 'EN_RECLAMO' },
            ],
          },
        }),
      );
      const f = crear('FARMACIA FRANCO AREVALOS S.A.');

      expect(texto(f)).toContain('Crédito en FARMACIA FRANCO AREVALOS S.A.');
      expect(texto(f)).toContain('1.629.840');
      expect(texto(f)).toContain('2.370.160');
      expect(texto(f)).not.toContain('641.302');
      expect(texto(f)).toContain('Comprobante 13620');
      expect(texto(f)).toContain('En reclamo');
      expect(texto(f)).toContain('Se muestran las 2 más recientes de 120');
      expect(texto(f)).not.toContain('Ver detalle');
    });

    it('sin límite cargado: lo dice, muestra lo utilizado y no muestra disponible', () => {
      servicio.creditosRed.mockReturnValue(of([SIN_LIMITE]));
      const f = crear(SIN_LIMITE.empresa);

      expect(texto(f)).toContain('Sin límite informado');
      expect(texto(f)).toContain('282.162');
      expect(texto(f)).not.toContain('Disponible');
    });

    it('sin compras avisa; con detalle muestra «Ver detalle» y lo abre con formato', async () => {
      servicio.creditosRed.mockReturnValue(of([DON_FRANCO]));
      servicio.comprasRed.mockReturnValue(
        of({ 'FRANCO EMPRENDIMIENTOS EAS': { total: 1, compras: [{ id: 9, numeroComprobante: '1', monto: 1, estado: 'VIGENTE', detalle: '{"items":[]}' }] } }),
      );
      const f = crear('FRANCO EMPRENDIMIENTOS EAS');
      const boton = Array.from(f.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((b) =>
        b.textContent?.includes('Ver detalle'),
      )!;
      boton.click();
      await Promise.resolve();
      expect(dialogo.confirmar).toHaveBeenCalledWith(expect.objectContaining({ mensaje: '{\n  "items": []\n}' }));

      servicio.comprasRed.mockReturnValue(of({ 'FRANCO EMPRENDIMIENTOS EAS': { total: 0, compras: [] } }));
      const g = crear('FRANCO EMPRENDIMIENTOS EAS');
      expect(texto(g)).toContain('Sin compras abiertas en FRANCO EMPRENDIMIENTOS EAS.');
    });

    it('una empresa que no está en la red muestra un estado vacío', () => {
      servicio.creditosRed.mockReturnValue(of([DON_FRANCO]));
      const f = crear('OTRA');

      expect(texto(f)).toContain('Sin crédito en esta empresa');
      expect(texto(f)).not.toContain('Crédito en');
    });
  });
});
