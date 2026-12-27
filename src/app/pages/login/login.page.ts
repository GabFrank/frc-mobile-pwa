import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';

import { AuthService } from 'src/app/core/auth/auth.service';
import { SesionService } from 'src/app/core/auth/sesion.service';
import { ServerConfigService } from 'src/app/core/config/server-config.service';
import { marcaInicial, tituloDeMarca } from 'src/app/core/marca/marca-empresa';
import { DialogoService } from 'src/app/core/ui/dialogo.service';
import { NotificacionService } from 'src/app/core/ui/notificacion.service';
import { IconoComponent } from 'src/app/shared/icono/icono.component';
import { mensajeSesionNoCargada } from './mensaje-sesion-no-cargada';

@Component({
  selector: 'frc-login',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatCheckboxModule,
    IconoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pantalla">
      <div class="marca">
        <div class="logo"><frc-icono nombre="sucursal" [tamano]="34" /></div>
        <h1>{{ titulo() }}</h1>
        <p class="servidor">{{ servidor.baseUrl() }}</p>
      </div>

      <form [formGroup]="form" (ngSubmit)="entrar()" class="form">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Usuario</mat-label>
          <input
            matInput
            formControlName="nickname"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
          />
        </mat-form-field>

        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Contraseña</mat-label>
          <input
            matInput
            #clave
            formControlName="password"
            [type]="verClave() ? 'text' : 'password'"
            autocomplete="current-password"
          />
          <button
            type="button"
            matIconSuffix
            class="ojo"
            (click)="verClave.set(!verClave())"
            [attr.aria-label]="verClave() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
          >
            <frc-icono [nombre]="verClave() ? 'ocultar' : 'ver'" [tamano]="20" />
          </button>
        </mat-form-field>

        <!--
          Casillas y no switches: un switch promete efecto inmediato, y
          estas opciones se aplican recién al tocar Entrar. Además el switch
          de Material mide 52x32, más que el interior del campo de usuario,
          y para una opción secundaria pesaba más que el formulario.
        -->
        <div class="opciones">
          <mat-checkbox formControlName="recordarUsuario">Recordar usuario</mat-checkbox>
          <mat-checkbox formControlName="mantenerConectado">Mantenerme conectado</mat-checkbox>
          <p class="nota">
            {{
              form.controls.mantenerConectado.value
                ? 'La sesión sigue abierta aunque cierres el navegador.'
                : 'La sesión se cierra al cerrar el navegador.'
            }}
          </p>
        </div>

        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }

        <button
          matButton="filled"
          type="submit"
          class="entrar"
          [disabled]="form.invalid || enviando()"
        >
          {{ enviando() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>

      <button matButton class="config" type="button" (click)="olvideContrasena()">
        ¿Olvidaste tu contraseña?
      </button>
      <button matButton class="config" type="button" (click)="cambiarServidor()">
        Configuración del servidor
      </button>
    </div>
  `,
  styles: `
    .pantalla {
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: var(--sp-8);
      padding: var(--sp-6) var(--sp-4);
      max-width: 420px;
      margin: 0 auto;
    }
    .marca {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--sp-2);
    }
    .logo {
      width: 64px;
      height: 64px;
      border-radius: var(--radius-full);
      background: var(--brand-fill);
      color: var(--on-brand);
      display: grid;
      place-items: center;
    }
    h1 { margin: 0; font-size: var(--fs-display); font-weight: var(--fw-bold); }
    .servidor {
      margin: 0;
      font-family: var(--font-num);
      font-size: var(--fs-caption);
      color: var(--text-mute);
    }
    .form { display: flex; flex-direction: column; gap: var(--sp-4); }
    /*
      Mayúsculas en usuario y contraseña, como el login de frc-mobile. No es
      cosmético: el central resuelve el usuario con findByNicknameIgnoreCase y
      compara la clave con toUpperCase() de los dos lados, así que el login
      entero es insensible a mayúsculas y mostrarlo así no miente sobre lo que
      se envía. La contraseña se ve solo con el ojo abierto.
    */
    .form input { text-transform: uppercase; }
    .entrar { width: 100%; }
    .error {
      margin: 0;
      color: var(--danger);
      font-size: var(--fs-label);
    }
    .opciones {
      display: flex;
      flex-direction: column;
      /*
        Sin gap: la casilla ya trae su propia área táctil de 40 px y
        sumarle separación la despegaba del formulario.
      */
      margin: calc(var(--sp-2) * -1) 0;
    }
    .opciones mat-checkbox {
      --mat-checkbox-label-text-size: var(--fs-label);
    }
    .nota {
      margin: 0;
      color: var(--text-mute);
      font-size: var(--fs-caption);
    }
    .ojo {
      background: none;
      border: none;
      cursor: pointer;
      color: var(--text-mute);
      line-height: 0;
      padding: var(--sp-1);
    }
    .config { align-self: center; color: var(--text-soft); }
  `,
})
export class LoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);
  private readonly ruta = inject(ActivatedRoute);
  private readonly notificacion = inject(NotificacionService);
  readonly servidor = inject(ServerConfigService);
  /** Lee `baseUrl` para recalcularse cuando se cambia el servidor desde esta pantalla. */
  readonly titulo = computed(() => {
    this.servidor.baseUrl();
    return tituloDeMarca(marcaInicial());
  });
  private readonly dialogo = inject(DialogoService);

  readonly form = this.fb.nonNullable.group({
    nickname: [this.auth.usuarioRecordado ?? '', Validators.required],
    password: ['', Validators.required],
    // Ambas arrancan en true: es lo que espera quien usa la app todos los
    // días desde su propio teléfono. Quien entre desde una máquina prestada
    // las apaga y la sesión muere al cerrar el navegador.
    recordarUsuario: [this.auth.preferencias.recordarUsuario],
    mantenerConectado: [this.auth.preferencias.mantenerConectado],
  });

  private readonly clave = viewChild<ElementRef<HTMLInputElement>>('clave');

  constructor() {
    // Con el usuario ya cargado, lo único que falta escribir es la
    // contraseña: el foco arranca ahí y en el teléfono el teclado sube solo.
    afterNextRender(() => {
      if (this.auth.usuarioRecordado) {
        this.clave()?.nativeElement.focus();
      }
    });
  }

  readonly enviando = signal(false);
  readonly verClave = signal(false);
  readonly error = signal<string | null>(null);

  async entrar(): Promise<void> {
    if (this.form.invalid || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.error.set(null);

    const { nickname, password, recordarUsuario, mantenerConectado } = this.form.getRawValue();
    const resultado = await this.auth.login(nickname, password, {
      recordarUsuario,
      mantenerConectado,
    });

    if (!resultado.ok) {
      this.enviando.set(false);
      this.error.set(resultado.mensaje ?? 'No se pudo iniciar sesión.');
      return;
    }

    // El login REST solo devuelve token, usuarioId y sucursal. Los roles —de
    // los que depende todo el control de acceso de la UI— vienen de GraphQL,
    // así que hay que cargar el usuario antes de entrar.
    const usuarioId = this.auth.usuarioIdGuardado;
    if (usuarioId == null || !(await this.sesion.cargarUsuario(usuarioId))) {
      this.enviando.set(false);
      await this.auth.logout(false);
      this.error.set(
        mensajeSesionNoCargada(this.sesion.ultimoFalloFueDeRed(), this.sesion.ultimoError()),
      );
      return;
    }

    this.enviando.set(false);

    if (resultado.requiereCambioContrasena) {
      this.notificacion.warn('Estás usando la contraseña por defecto. Cambiala en Mi cuenta → Seguridad.');
    }

    // Quien llegó por un enlace (una transferencia compartida por WhatsApp)
    // vuelve ahí después de entrar. Solo rutas internas: un `volverA` con
    // otro dominio se ignora.
    const volverA = this.ruta.snapshot.queryParamMap.get('volverA');
    if (volverA && volverA.startsWith('/') && !volverA.startsWith('//') && !volverA.startsWith('/login')) {
      await this.router.navigateByUrl(volverA);
      return;
    }
    await this.router.navigate(['/inicio']);
  }

  olvideContrasena(): void {
    const usuario = this.form.getRawValue().nickname?.trim();
    void this.router.navigate(['/recuperar-contrasena'], {
      queryParams: usuario ? { usuario } : {},
    });
  }

  async cambiarServidor(): Promise<void> {
    const actual = this.servidor.baseUrl();
    const nuevo = await this.dialogo.pedirTexto({
      titulo: 'Servidor',
      etiqueta: 'URL del servidor',
      valor: actual,
      ayuda: 'Ejemplo: http://172.25.1.200:8081',
      tipo: 'url',
    });
    if (!nuevo || nuevo === actual) {
      return;
    }
    this.servidor.cambiarServidor(nuevo);
    this.notificacion.ok('Servidor actualizado.');
  }
}
