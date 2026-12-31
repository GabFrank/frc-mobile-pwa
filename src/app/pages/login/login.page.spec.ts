import { TestBed } from '@angular/core/testing';

import { AuthService } from 'src/app/core/auth/auth.service';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';
import { LoginPage } from './login.page';

describe('LoginPage · marca', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('al cambiar el servidor, el nombre de la empresa cambia en pantalla', async () => {
    const pedirTexto = vi.fn();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        {
          provide: AuthService,
          useValue: { usuarioRecordado: null, preferencias: { recordarUsuario: true, mantenerConectado: true } },
        },
        { provide: SesionService, useValue: {} },
        { provide: NotificacionService, useValue: { ok: vi.fn() } },
        { provide: DialogoService, useValue: { pedirTexto } },
      ],
    });
    const fixture = TestBed.createComponent(LoginPage);
    const nombre = () => (fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent;

    for (const [servidor, esperado] of [
      ['https://farmacia-api.frcsuite.com', 'Farmacia Franco'],
      ['https://bodega-api.frcsuite.com', 'Bodega Franco'],
    ] as const) {
      pedirTexto.mockResolvedValue(servidor);
      await fixture.componentInstance.cambiarServidor();
      await fixture.whenStable();
      expect(nombre()).toBe(esperado);
    }
  });
});
