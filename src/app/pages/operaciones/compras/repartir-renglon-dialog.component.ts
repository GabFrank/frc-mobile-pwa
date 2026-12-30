import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import type { OpcionCompra, RenglonPendiente } from 'src/app/domains/compras/compras.model';
import { repartoCompleto, repartoIgual, sumaReparto } from './compras-reglas';

export interface RepartirRenglonData {
  renglon: Pick<RenglonPendiente, 'descripcion' | 'cantidad' | 'unidadMedida'>;
  sucursales: OpcionCompra[];
}

/** Cuánto va a cada sucursal, en el orden de `sucursales` y en la unidad de la factura. */
export type RepartirRenglonResultado = number[];

/**
 * El reparto de un renglón que se carga después de creada la compra, cuando el
 * pedido entrega en varias sucursales. Arranca en partes iguales, como la
 * pantalla de la factura; que sume el renglón lo valida también el central.
 */
@Component({
  selector: 'frc-repartir-renglon-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Repartir entre las sucursales</h2>
    <mat-dialog-content>
      <p class="desc">
        <strong>{{ data.renglon.descripcion }}</strong>
        <span>{{ numero(data.renglon.cantidad) }} {{ data.renglon.unidadMedida || 'unidades de la factura' }}</span>
      </p>
      @for (s of data.sucursales; track s.id; let i = $index) {
        <mat-form-field appearance="outline" class="campo">
          <mat-label>{{ s.descripcion }}</mat-label>
          <input
            matInput
            type="number"
            inputmode="decimal"
            min="0"
            [ngModel]="valores()[i]"
            (ngModelChange)="editar(i, $event)"
          />
        </mat-form-field>
      }
      <p class="suma" [class.falta]="!completo()">
        Suma {{ numero(suma()) }} de {{ numero(data.renglon.cantidad) }}
      </p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton (click)="ref.close(undefined)">Cancelar</button>
      <button matButton="filled" [disabled]="!completo()" (click)="guardar()">Cargar</button>
    </mat-dialog-actions>
  `,
  styles: `
    .desc { display: flex; flex-direction: column; gap: var(--sp-1); margin: 0 0 var(--sp-3); font-size: var(--fs-label); }
    .campo { width: 100%; }
    .suma { margin: 0; color: var(--text-mute); font-size: var(--fs-caption); }
    .suma.falta { color: var(--danger); }
  `,
})
export class RepartirRenglonDialogComponent {
  readonly data = inject<RepartirRenglonData>(MAT_DIALOG_DATA);
  readonly ref =
    inject<MatDialogRef<RepartirRenglonDialogComponent, RepartirRenglonResultado | undefined>>(MatDialogRef);

  readonly valores = signal<(number | null)[]>(
    repartoIgual(this.data.renglon.cantidad, this.data.sucursales.length),
  );
  readonly suma = computed(() => sumaReparto(this.valores()));
  readonly completo = computed(() => repartoCompleto(this.data.renglon.cantidad, this.valores()));

  editar(indice: number, valor: unknown): void {
    const texto = String(valor ?? '').trim();
    const numero = texto === '' ? null : Number(texto);
    this.valores.update((v) =>
      v.map((x, i) => (i === indice ? (numero != null && Number.isFinite(numero) ? numero : null) : x)),
    );
  }

  guardar(): void {
    if (!this.completo()) return;
    this.ref.close(this.valores().map((v) => v ?? 0));
  }

  numero(valor: number | null | undefined): string {
    return (valor ?? 0).toLocaleString('es-PY', { maximumFractionDigits: 3 });
  }
}
