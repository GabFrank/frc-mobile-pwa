import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

import type { SugerenciaProducto } from 'src/app/domains/compras/compras.model';

/**
 * «¿Es alguno de estos?»: los productos parecidos que arma el central para un
 * renglón sin reconocer. Lo usan la revisión de la factura y los renglones que
 * quedaron afuera, en el pedido. Sin sugerencias no ocupa lugar.
 */
@Component({
  selector: 'frc-sugerencias-renglon',
  standalone: true,
  imports: [MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sugerencias().length > 0) {
      <div class="sugerencias">
        <span class="motivo">¿Es alguno de estos?</span>
        @for (s of sugerencias(); track $index) {
          <div class="sugerencia">
            <div>
              <span>{{ s.descripcion }} · {{ s.presentacionDescripcion }}</span>
              <span class="motivo">{{ s.motivo }}</span>
            </div>
            @if (editable()) {
              <button matButton [disabled]="trabajando()" (click)="usar.emit(s)">Usar</button>
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    .motivo { color: var(--text-soft); font-size: var(--fs-caption); }
    .sugerencias { display: flex; flex-direction: column; gap: var(--sp-1); padding-top: var(--sp-2); }
    .sugerencia { display: flex; justify-content: space-between; align-items: center; gap: var(--sp-2); font-size: var(--fs-label); }
    .sugerencia > div { display: flex; flex-direction: column; }
  `,
})
export class SugerenciasRenglonComponent {
  readonly sugerencias = input.required<SugerenciaProducto[]>();
  readonly editable = input(true);
  readonly trabajando = input(false);
  readonly usar = output<SugerenciaProducto>();
}
