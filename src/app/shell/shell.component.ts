import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { map } from 'rxjs/operators';

import { ActualizacionService } from '../core/actualizacion/actualizacion.service';
import { AuthService } from '../core/auth/auth.service';
import { CargandoService } from '../core/ui/cargando.service';
import { TemaService } from '../core/tema/tema.service';
import { NotificacionesService } from '../pages/notificaciones/notificacion.service';
import { IconoComponent } from '../shared/icono/icono.component';
import { RrhhService } from '../pages/mi-trabajo/rrhh.service';
import { DESTINOS } from './nav';

/**
 * Layout autenticado.
 *
 * Barra inferior en teléfono, riel lateral en tablet. La navegación primaria
 * se filtra por rol.
 */
@Component({
  selector: 'frc-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="shell" [class.tablet]="esTablet()">
      @if (esTablet()) {
        <nav class="rail" aria-label="Navegación principal">
          @for (d of destinos(); track d.ruta) {
            <a
              [routerLink]="d.ruta"
              routerLinkActive="activo"
              class="destino"
              [attr.aria-label]="d.etiqueta + (conAviso(d.ruta) ? ', datos por completar' : '')"
            >
              <span class="marco">
                <frc-icono [nombre]="d.icono" [tamano]="22" />
                @if (conAviso(d.ruta)) { <span class="punto" aria-hidden="true"></span> }
              </span>
              <span>{{ d.etiqueta }}</span>
            </a>
          }
        </nav>
      }

      <div class="area">
        @if (cargando.cargando()) {
          <div class="barra-carga" role="progressbar" aria-label="Cargando"></div>
        }
        <router-outlet />
      </div>

      @if (!esTablet()) {
        <nav class="bottom" aria-label="Navegación principal">
          @for (d of destinos(); track d.ruta) {
            <a [routerLink]="d.ruta" routerLinkActive="activo" class="destino"
              [attr.aria-label]="conAviso(d.ruta) ? d.etiqueta + ', datos por completar' : null">
              <span class="marco">
                <frc-icono [nombre]="d.icono" [tamano]="21" />
                @if (conAviso(d.ruta)) { <span class="punto" aria-hidden="true"></span> }
              </span>
              <span>{{ d.etiqueta }}</span>
            </a>
          }
        </nav>
      }
    </div>
  `,
  styles: `
    :host { display: block; height: 100dvh; }
    .shell { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .shell.tablet { flex-direction: row; }

    /*
      ⚠️ Dos cosas hacen que esta zona sea delicada, y las dos juntas hacían
      que la app entera renderizara a media pantalla y pegada a la derecha:

      1. router-outlet NO envuelve al componente ruteado. Angular lo inserta
         como HERMANO, justo después. Así que .area tiene dos hijos y el
         outlet —vacío— competía por el ancho.
      2. El componente ruteado lo crea el router, no esta plantilla, así que
         NO lleva el atributo de encapsulación del shell. Cualquier regla
         del tipo ".area > *" queda scopeada y nunca lo alcanza: la pantalla
         se quedaba sin ancho asignado y colapsaba a su contenido.

      Por eso el estiramiento NO se pide con una regla sobre los hijos, sino
      que lo da el contenedor: en grid, el item ocupa la celda sin que haga
      falta un selector que lo apunte. Y el outlet, con display:none, sale
      del grid en vez de reservar una celda.
    */
    .area {
      flex: 1;
      min-height: 0;
      min-width: 0;
      position: relative;
      display: grid;
      /*
        minmax(0, 1fr), no 1fr: una pista 1fr toma como mínimo el min-content
        de su item, así que una pantalla ancha estiraba la pista en vez de
        obligar al contenido a reflowear.
      */
      grid-template-rows: minmax(0, 1fr);
      grid-template-columns: minmax(0, 1fr);
    }
    .area > router-outlet { display: none; }

    .barra-carga {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3px;
      background: var(--brand-accent);
      animation: avance 1.1s ease-in-out infinite;
      z-index: 10;
    }
    @keyframes avance {
      0% { transform: scaleX(0); transform-origin: left; }
      50% { transform: scaleX(1); transform-origin: left; }
      51% { transform: scaleX(1); transform-origin: right; }
      100% { transform: scaleX(0); transform-origin: right; }
    }

    .destino {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      font-size: 10px;
      color: var(--text-mute);
      text-decoration: none;
      padding: var(--sp-2) var(--sp-1);
    }
    .destino.activo { color: var(--brand-text); }
    .marco { position: relative; display: inline-flex; line-height: 0; }
    /* Punto de aviso: el mismo rojo que los badges de Inicio. */
    .punto {
      position: absolute;
      top: 0;
      right: calc(-1 * var(--sp-1));
      width: var(--sp-2);
      height: var(--sp-2);
      border-radius: var(--radius-full);
      background: var(--danger-fill);
      box-shadow: 0 0 0 2px var(--surface);
    }
    .destino:focus-visible { outline: 2px solid var(--brand-text); outline-offset: -2px; }

    .bottom {
      display: flex;
      border-top: 1px solid var(--border);
      background: var(--surface);
      flex-shrink: 0;
      padding-bottom: env(safe-area-inset-bottom);
    }
    .bottom .destino { flex: 1; }

    .rail {
      display: flex;
      flex-direction: column;
      gap: var(--sp-2);
      padding: var(--sp-3) var(--sp-2);
      border-right: 1px solid var(--border);
      background: var(--surface);
      flex-shrink: 0;
    }
    .rail .destino { width: 60px; }
  `,
})
export class ShellComponent {
  private readonly auth = inject(AuthService);
  private readonly breakpoints = inject(BreakpointObserver);
  readonly cargando = inject(CargandoService);
  readonly tema = inject(TemaService);
  private readonly actualizacion = inject(ActualizacionService);
  private readonly notificaciones = inject(NotificacionesService);
  private readonly rrhh = inject(RrhhService);

  constructor() {
    // Se arranca acá y no en el arranque de la app porque el shell es la
    // pantalla con sesión: no tiene sentido ofrecer una recarga a alguien que
    // todavía está escribiendo su contraseña.
    this.actualizacion.iniciar();

    // El conteo de no leídas solo se pedía desde la propia pantalla de
    // notificaciones, así que el badge de Inicio siempre habría mostrado
    // cero hasta que alguien entrara a mirarlas — justo lo contrario de para
    // qué existe un badge. Se pide una vez al entrar al área con sesión.
    this.notificaciones.refrescarConteo().subscribe({ error: () => undefined });

    // Datos del legajo que faltan para pedir vales (#794): punto en Cuenta.
    this.rrhh.refrescarFaltantes();
  }

  /** Cuenta lleva punto mientras falte algún dato del legajo. */
  conAviso(ruta: string): boolean {
    return ruta === '/cuenta' && this.rrhh.faltantes().length > 0;
  }

  readonly esTablet = toSignal(
    this.breakpoints
      .observe([Breakpoints.Medium, Breakpoints.Large, Breakpoints.XLarge])
      .pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  readonly destinos = computed(() => {
    const roles = this.auth.roles();
    return DESTINOS.filter(
      (d) => !d.roles?.length || d.roles.some((r) => roles.includes(r)),
    );
  });
}
