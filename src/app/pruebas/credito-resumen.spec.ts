import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService } from '../core/auth/auth.service';
import type { Persona } from '../domains/personas/persona.model';
import { Usuario } from '../domains/personas/usuario.model';
import { CreditoResumenComponent } from '../pages/inicio/credito-resumen.component';
import {
  CreditoOtraEmpresa,
  MisFinanzasService,
  ResumenCredito,
} from '../pages/mis-finanzas/mis-finanzas.service';

describe('Inicio · crédito en otras empresas (solo red, pwa #197)', () => {
  let servicio: {
    resumenCredito: ReturnType<typeof vi.fn>;
    creditosRed: ReturnType<typeof vi.fn>;
  };

  const propio: ResumenCredito = { limite: 2_000_000, utilizado: 500_000, disponible: 1_500_000, porcentaje: 25 };
  const otra: CreditoOtraEmpresa = {
    empresa: 'Farmacia',
    resumen: { limite: 900_000, utilizado: 870_000, disponible: 30_000, porcentaje: 96.7 },
  };

  const texto = (f: { nativeElement: HTMLElement }) => f.nativeElement.textContent ?? '';
  const boton = (f: { nativeElement: HTMLElement }, etiqueta: string) =>
    f.nativeElement.querySelector<HTMLButtonElement>(`button[aria-label^="${etiqueta}"]`);

  const crear = () => {
    const f = TestBed.createComponent(CreditoResumenComponent);
    f.detectChanges();
    return f;
  };

  beforeEach(() => {
    localStorage.clear();
    servicio = {
      resumenCredito: vi.fn(() => of(propio)),
      creditosRed: vi.fn(() => of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: MisFinanzasService, useValue: servicio },
      ],
    });
    TestBed.inject(AuthService).establecerUsuario(
      Object.assign(new Usuario(), { id: 42, persona: { id: 11, nombre: 'GABRIEL' } as Persona }),
    );
  });

  it('sin crédito en la otra empresa no ofrece el intercambio', () => {
    localStorage.setItem('frc.credito.visible', 'true');
    const f = crear();

    expect(boton(f, 'Ver crédito en')).toBeNull();
    expect(texto(f)).toContain('Crédito disponible');
    expect(texto(f)).toContain('1.500.000');
  });

  it('el intercambio muestra la otra empresa y vuelve, sin navegar', () => {
    localStorage.setItem('frc.credito.visible', 'true');
    servicio.creditosRed.mockReturnValue(of([otra]));
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate');
    const f = crear();

    boton(f, 'Ver crédito en Farmacia')!.click();
    f.detectChanges();
    expect(texto(f)).toContain('Crédito disponible en Farmacia');
    expect(texto(f)).toContain('30.000');
    expect(texto(f)).not.toContain('1.500.000');

    boton(f, 'Ver mi crédito')!.click();
    f.detectChanges();
    expect(texto(f)).not.toContain('en Farmacia');
    expect(texto(f)).toContain('1.500.000');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('la otra empresa sin límite cargado: lo dice, sin importe disponible ni barra', () => {
    localStorage.setItem('frc.credito.visible', 'true');
    servicio.creditosRed.mockReturnValue(
      of([{ empresa: 'Farmacia', resumen: { limite: null, utilizado: 282_162, disponible: null, porcentaje: 0 } }]),
    );
    const f = crear();
    boton(f, 'Ver crédito en Farmacia')!.click();
    f.detectChanges();

    expect(texto(f)).toContain('Sin límite informado');
    expect(texto(f)).toContain('282.162');
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelectorAll('frc-importe')).toHaveLength(1);
    expect(el.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('con los valores ocultos, cambiar de empresa no los muestra', () => {
    servicio.creditosRed.mockReturnValue(of([otra]));
    const f = crear();

    boton(f, 'Ver crédito en Farmacia')!.click();
    f.detectChanges();

    const el = f.nativeElement as HTMLElement;
    expect(texto(f)).toContain('••••••');
    expect(texto(f)).not.toContain('30.000');
    expect(el.querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBeNull();
    const indicador = el.querySelector<HTMLElement>('.indicador')!;
    expect(indicador.style.width).toBe('0%');
    // La otra está al 96 %: con el ojo cerrado no se pinta ni el color de alerta.
    expect(indicador.classList.contains('warn')).toBe(false);
  });

  it('si acá no es cliente pero allá sí, muestra la otra sin botón', () => {
    localStorage.setItem('frc.credito.visible', 'true');
    servicio.resumenCredito.mockReturnValue(of(null));
    servicio.creditosRed.mockReturnValue(of([otra]));
    const f = crear();

    expect(texto(f)).toContain('Crédito disponible en Farmacia');
    expect(texto(f)).toContain('30.000');
    expect(boton(f, 'Ver mi crédito')).toBeNull();
  });

  it('mientras acá no es cliente y la otra no respondió, queda cargando', () => {
    servicio.resumenCredito.mockReturnValue(of(null));
    const pendiente = new Subject<CreditoOtraEmpresa[]>();
    servicio.creditosRed.mockReturnValue(pendiente);
    const f = crear();

    expect((f.nativeElement as HTMLElement).querySelector('.cargando')).not.toBeNull();

    pendiente.next([]);
    pendiente.complete();
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).querySelector('.card')).toBeNull();
  });

  it('si la red no trae nada (también cuando falla: el servicio da lista vacía), lo propio queda igual', () => {
    localStorage.setItem('frc.credito.visible', 'true');
    servicio.creditosRed.mockReturnValue(of([]));
    const f = crear();

    expect(texto(f)).toContain('1.500.000');
    expect(texto(f)).not.toContain('No se pudo');
    expect(boton(f, 'Ver crédito en')).toBeNull();
  });

  it('Enter sobre un botón no navega; sobre la card, sí', () => {
    servicio.creditosRed.mockReturnValue(of([otra]));
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = crear();
    const enter = () => new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });

    boton(f, 'Mostrar valores')!.dispatchEvent(enter());
    boton(f, 'Ver crédito en Farmacia')!.dispatchEvent(enter());
    expect(navegar).not.toHaveBeenCalled();

    (f.nativeElement as HTMLElement).querySelector('.card')!.dispatchEvent(enter());
    expect(navegar).toHaveBeenCalledWith(['/mis-finanzas']);
  });

  it('reintentar lo propio no vuelve a consultar la red', () => {
    servicio.resumenCredito.mockReturnValueOnce(throwError(() => new Error('caído')));
    const f = crear();
    expect(texto(f)).toContain('No se pudo cargar tu crédito');

    f.componentInstance.cargar();
    f.detectChanges();

    expect(servicio.resumenCredito).toHaveBeenCalledTimes(2);
    expect(servicio.creditosRed).toHaveBeenCalledTimes(1);
  });

  describe('red de convenios (pwa #191)', () => {
    const restaurante: CreditoOtraEmpresa = {
      empresa: 'DON FRANCO',
      resumen: { limite: 1_000_000, utilizado: 358_698, disponible: 641_302, porcentaje: 35.9 },
    };

    it('el intercambio recorre la propia y cada empresa de la red, y vuelve', () => {
      localStorage.setItem('frc.credito.visible', 'true');
      servicio.creditosRed.mockReturnValue(of([otra, restaurante]));
      const f = crear();

      boton(f, 'Ver crédito en Farmacia')!.click();
      f.detectChanges();
      expect(texto(f)).toContain('Crédito disponible en Farmacia');

      boton(f, 'Ver crédito en DON FRANCO')!.click();
      f.detectChanges();
      expect(texto(f)).toContain('Crédito disponible en DON FRANCO');
      expect(texto(f)).toContain('641.302');

      boton(f, 'Ver mi crédito')!.click();
      f.detectChanges();
      expect(texto(f)).toContain('1.500.000');
      expect(texto(f)).not.toContain('Crédito disponible en');
    });

    it('una empresa de la red aparece una sola vez en el intercambio (pwa #197)', () => {
      localStorage.setItem('frc.credito.visible', 'true');
      servicio.creditosRed.mockReturnValue(of([otra]));
      const f = crear();

      boton(f, 'Ver crédito en Farmacia')!.click();
      f.detectChanges();
      // Después de Farmacia vuelve a la propia: no hay una segunda tarjeta de Farmacia.
      expect(boton(f, 'Ver mi crédito')).not.toBeNull();
      expect(boton(f, 'Ver crédito en Farmacia')).toBeNull();
    });

    it('alterna entre la propia y la red', () => {
      localStorage.setItem('frc.credito.visible', 'true');
      servicio.creditosRed.mockReturnValue(of([restaurante]));
      const f = crear();

      boton(f, 'Ver crédito en DON FRANCO')!.click();
      f.detectChanges();
      expect(texto(f)).toContain('641.302');
      expect(boton(f, 'Ver mi crédito')).not.toBeNull();
    });

    it('si acá no es cliente y solo hay una de la red, la muestra sin botón', () => {
      localStorage.setItem('frc.credito.visible', 'true');
      servicio.resumenCredito.mockReturnValue(of(null));
      servicio.creditosRed.mockReturnValue(of([restaurante]));
      const f = crear();

      expect(texto(f)).toContain('Crédito disponible en DON FRANCO');
      expect(boton(f, 'Ver')).toBeNull();
    });

    it('la red se pide una sola vez', () => {
      const f = crear();
      f.componentInstance.cargar();
      expect(servicio.creditosRed).toHaveBeenCalledTimes(1);
    });
  });
});
