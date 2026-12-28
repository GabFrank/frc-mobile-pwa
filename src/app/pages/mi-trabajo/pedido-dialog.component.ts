import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import {
  SolicitudFuncionarioInput,
  SolicitudFuncionarioTipo,
  TIPOS_SOLICITUD,
} from 'src/app/domains/rrhh/rrhh.model';
import { OpcionSeleccion, SelectorComponent } from 'src/app/shared/selector/selector.component';

export const MAX_DETALLE = 500;

/** Hoy en `yyyy-MM-dd`, en la hora del teléfono: a la noche, en UTC ya es mañana. */
export function hoyLocal(ahora = new Date()): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
}

/**
 * Pide algo a RRHH que no es vale ni vacaciones: uniforme, constancia,
 * permiso, cambio de horario, reclamo de marcación u otro. Cada tipo pide
 * solo las fechas que lleva.
 */
@Component({
  selector: 'frc-pedido',
  standalone: true,
  imports: [MatDialogModule, MatFormFieldModule, MatInputModule, MatButtonModule, SelectorComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>Nueva solicitud</h2>

    <mat-dialog-content>
      <frc-selector
        etiqueta="Qué necesitás"
        [opciones]="opciones"
        [valor]="tipo()"
        (valorChange)="elegir($any($event))"
      />

      @if (forma(); as f) {
        @if (f.desde) {
          <mat-form-field appearance="outline" class="campo">
            <mat-label>{{ f.desde }}</mat-label>
            <input matInput type="date" [max]="f.soloPasado ? hoy : null"
              [value]="desde()" (input)="fijarDesde($event)" />
          </mat-form-field>
        }
        @if (f.hasta) {
          <mat-form-field appearance="outline" class="campo">
            <mat-label>{{ f.hasta }}</mat-label>
            <input matInput type="date" [min]="desde()" [value]="hasta()" (input)="hasta.set(valorDe($event))" />
          </mat-form-field>
        }
        @if (rangoInvalido()) {
          <p class="aviso">La fecha de fin no puede ser anterior a la de inicio.</p>
        }
        @if (futuro()) {
          <p class="aviso">El día de la marcación no puede ser futuro.</p>
        }

        <mat-form-field appearance="outline" class="campo">
          <mat-label>Detalle</mat-label>
          <textarea matInput rows="4" [attr.maxlength]="maximo" [value]="detalle()"
            (input)="detalle.set(valorDe($event))"></textarea>
          <mat-hint align="end">{{ detalle().length }} / {{ maximo }}</mat-hint>
        </mat-form-field>
        <p class="ayuda">RRHH te responde en esta pestaña y te llega un aviso.</p>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button matButton (click)="cerrar()">Cancelar</button>
      <button matButton="filled" [disabled]="!valido()" (click)="aceptar()">Enviar</button>
    </mat-dialog-actions>
  `,
  styles: `
    mat-dialog-content {
      display: flex;
      flex-direction: column;
      gap: var(--sp-3);
      padding-top: var(--sp-4);
    }
    .campo { width: 100%; }
    .ayuda {
      margin: 0;
      color: var(--text-soft);
      font-size: var(--fs-caption);
    }
    .aviso {
      margin: 0;
      color: var(--warn);
      font-size: var(--fs-label);
    }
  `,
})
export class PedidoDialogComponent {
  private readonly ref =
    inject<MatDialogRef<PedidoDialogComponent, SolicitudFuncionarioInput | undefined>>(MatDialogRef);

  readonly opciones: OpcionSeleccion[] = TIPOS_SOLICITUD.map((t) => ({ valor: t.valor, texto: t.texto }));
  readonly maximo = MAX_DETALLE;
  readonly hoy = hoyLocal();

  readonly tipo = signal<SolicitudFuncionarioTipo | null>(null);
  readonly detalle = signal('');
  readonly desde = signal(this.hoy);
  readonly hasta = signal(this.hoy);

  readonly forma = computed(() => TIPOS_SOLICITUD.find((t) => t.valor === this.tipo()));
  // Las fechas son `yyyy-MM-dd`: compararlas como texto es compararlas como fechas.
  readonly rangoInvalido = computed(() => !!this.forma()?.hasta && this.hasta() < this.desde());
  readonly futuro = computed(() => !!this.forma()?.soloPasado && this.desde() > this.hoy);
  readonly valido = computed(() => {
    const f = this.forma();
    return (
      f != null &&
      this.detalle().trim().length > 0 &&
      (!f.desde || !!this.desde()) &&
      (!f.hasta || !!this.hasta()) &&
      !this.rangoInvalido() &&
      !this.futuro()
    );
  });

  elegir(tipo: SolicitudFuncionarioTipo): void {
    this.tipo.set(tipo);
    this.desde.set(this.hoy);
    this.hasta.set(this.hoy);
  }

  fijarDesde(evento: Event): void {
    const valor = this.valorDe(evento);
    this.desde.set(valor);
    // Mantener un rango imposible obliga a corregir dos campos en vez de uno.
    if (this.hasta() < valor) {
      this.hasta.set(valor);
    }
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  aceptar(): void {
    const f = this.forma();
    if (!this.valido() || f == null) {
      return;
    }
    this.ref.close({
      tipo: f.valor,
      detalle: this.detalle().trim(),
      fechaDesde: f.desde ? this.desde() : null,
      fechaHasta: f.hasta ? this.hasta() : null,
    });
  }

  cerrar(): void {
    this.ref.close(undefined);
  }
}
