import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';

import { faltantesLegibles } from 'src/app/domains/rrhh/rrhh.model';
import { RrhhService } from 'src/app/pages/mi-trabajo/rrhh.service';
import { SeccionComponent } from 'src/app/shared/layout/seccion.component';

/**
 * Invita a completar los datos del legajo que hacen falta para pedir vales
 * (#794). Lleva a Mi cuenta, que es donde se cargan.
 *
 * Si la consulta falla no se muestra nada: quien no es funcionario no tiene
 * esos datos, y un central sin la consulta no tiene que romper Inicio.
 */
@Component({
  selector: 'frc-aviso-datos',
  standalone: true,
  imports: [SeccionComponent, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (faltan(); as que) {
      <frc-seccion titulo="Completá tus datos" [panel]="true">
        <p class="texto">Para poder pedir vales te falta cargar {{ que }}. Se carga una sola vez.</p>
        <button matButton="filled" (click)="completar()">Completar mis datos</button>
      </frc-seccion>
    }
  `,
  styles: `
    .texto { margin: 0; }
  `,
})
export class AvisoDatosComponent {
  private readonly rrhh = inject(RrhhService);
  private readonly router = inject(Router);

  readonly faltan = signal('');

  constructor() {
    this.rrhh.misDatos(false).subscribe({
      next: (d) => this.faltan.set(faltantesLegibles(d?.faltantes ?? [])),
      error: () => undefined,
    });
  }

  completar(): void {
    void this.router.navigate(['/cuenta']);
  }
}
