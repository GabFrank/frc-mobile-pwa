import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';

import { faltantesLegibles } from 'src/app/domains/rrhh/rrhh.model';
import { RrhhService } from 'src/app/pages/mi-trabajo/rrhh.service';
import { IconoComponent } from 'src/app/shared/icono/icono.component';

/**
 * Invita a completar los datos del legajo que hacen falta para pedir vales
 * (#794). Lleva a Mi cuenta, que es donde se cargan.
 *
 * Lo que falta lo consulta el shell al entrar (`RrhhService.faltantes`). Si
 * esa consulta falla no se muestra nada: quien no es funcionario no tiene
 * esos datos, y un central sin la consulta no tiene que romper Inicio.
 */
@Component({
  selector: 'frc-aviso-datos',
  standalone: true,
  imports: [MatButtonModule, IconoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (faltan(); as que) {
      <section class="alerta" role="status" aria-labelledby="aviso-datos-titulo">
        <p class="titulo" id="aviso-datos-titulo">
          <frc-icono nombre="alerta" [tamano]="20" />
          Completá tus datos
        </p>
        <p class="texto">Para poder pedir vales te falta cargar {{ que }}. Se carga una sola vez.</p>
        <button matButton="filled" (click)="completar()">Completar mis datos</button>
      </section>
    }
  `,
  styles: `
    .alerta {
      display: flex;
      flex-direction: column;
      gap: var(--sp-2);
      padding: var(--sp-4);
      border: 1px solid var(--warn);
      border-radius: var(--radius-md);
      background: var(--warn-bg);
    }
    .titulo {
      display: flex;
      align-items: center;
      gap: var(--sp-2);
      margin: 0;
      color: var(--warn);
      font-weight: var(--fw-bold);
    }
    .texto { margin: 0; color: var(--text); }
  `,
})
export class AvisoDatosComponent {
  private readonly rrhh = inject(RrhhService);
  private readonly router = inject(Router);

  readonly faltan = computed(() => faltantesLegibles(this.rrhh.faltantes()));

  completar(): void {
    void this.router.navigate(['/cuenta']);
  }
}
