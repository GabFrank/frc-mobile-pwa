import {
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MonedasSesion } from 'src/app/core/moneda/monedas-sesion';
import {
  formatearImporte,
  parsearImporte,
  precisionDe,
  redondearAMoneda,
  type MonedaReferencia,
} from 'src/app/generic/utils/moneda.util';

/**
 * Campo de importe.
 *
 * Existe como componente porque encapsula una regla de negocio: **el guaraní
 * no lleva decimales**. Al perder el foco redondea a la precisión de la
 * moneda, así que nunca se envía al backend un importe en guaraníes con
 * decimales — que es un dato inválido, no un detalle de presentación.
 *
 * Alineado a la derecha y en monoespaciada, igual que se muestra después en
 * las listas.
 *
 * **En guaraníes pone el punto de miles mientras se escribe** («1.500.000»).
 * Con decimales no: ahí el punto puede ser la tecla decimal del teclado del
 * celular, y se formatea recién al salir del campo.
 *
 * **Sin `moneda` ni `simbolo` conserva los dos decimales de siempre**: el monto
 * puede cargarse antes de elegir la moneda (ver `monedaEfectiva`).
 */
@Component({
  selector: 'frc-campo-importe',
  standalone: true,
  imports: [MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => CampoImporteComponent),
      multi: true,
    },
  ],
  template: `
    <!--
      Con símbolo, la etiqueta flota SIEMPRE. Material la coloca al lado del
      prefijo mientras no flota, y "₲ Monto" se lee como un solo texto: no
      queda claro si el campo se llama así o si ya tiene contenido.
    -->
    <mat-form-field
      appearance="outline"
      subscriptSizing="dynamic"
      class="campo"
      [floatLabel]="simbolo() ? 'always' : 'auto'"
    >
      <mat-label>{{ etiqueta() }}</mat-label>
      @if (simbolo()) {
        <span matTextPrefix class="simbolo">{{ simbolo() }}&nbsp;</span>
      }
      <input
        matInput
        class="entrada"
        [attr.inputmode]="precision() === 0 ? 'numeric' : 'decimal'"
        [value]="texto()"
        [disabled]="inhabilitado()"
        (input)="alEscribir($event)"
        (blur)="alSalir()"
      />
      @if (ayuda()) {
        <mat-hint>{{ ayuda() }}</mat-hint>
      }
    </mat-form-field>
  `,
  styles: `
    .campo { width: 100%; }
    .entrada {
      font-family: var(--font-num);
      font-variant-numeric: tabular-nums;
      text-align: right;
    }
    .simbolo { color: var(--text-mute); }
  `,
})
export class CampoImporteComponent implements ControlValueAccessor {
  readonly etiqueta = input('Monto');
  /** Texto de la moneda, o la moneda misma; define la precisión. Sin ella, la de la empresa. */
  readonly moneda = input<MonedaReferencia>(null);
  readonly simbolo = input<string | null>(null);
  readonly ayuda = input<string | null>(null);
  readonly deshabilitado = input(false);

  /** Deshabilitado por el FormControl, vía `setDisabledState`. */
  private readonly deshabilitadoPorForm = signal(false);
  /** El campo está inhabilitado por cualquiera de las dos vías. */
  readonly inhabilitado = computed(() => this.deshabilitado() || this.deshabilitadoPorForm());

  readonly valor = model<number | null>(null);
  /** Texto en edición; se separa del valor para no reformatear mientras se tipea. */
  private readonly enEdicion = signal<string | null>(null);

  private readonly monedas = inject(MonedasSesion);
  /**
   * La moneda que define la precisión. A diferencia de `frc-importe`, sin
   * `moneda` ni `simbolo` no cae a la de la empresa: en un campo de carga eso
   * suele querer decir «todavía no se eligió», y redondear al guaraní al salir
   * borraría los centavos de un monto que después resulta en dólares.
   */
  private readonly monedaEfectiva = computed(() => {
    const moneda = this.moneda();
    const simbolo = this.simbolo();
    if (moneda == null && (simbolo == null || simbolo.trim() === '')) {
      return null;
    }
    return this.monedas.paraImporte(moneda, simbolo);
  });

  readonly precision = computed(() => precisionDe(this.monedaEfectiva()));
  readonly texto = computed(() => {
    const editando = this.enEdicion();
    if (editando !== null) {
      return editando;
    }
    return formatearImporte(this.valor(), this.monedaEfectiva());
  });

  private alTocar: () => void = () => undefined;
  private alCambiarFn: (valor: number | null) => void = () => undefined;

  alEscribir(evento: Event): void {
    const el = evento.target as HTMLInputElement;
    let crudo = el.value;
    if (this.precision() === 0) {
      let cursor = el.selectionStart ?? crudo.length;
      // Borrar un punto de miles no cambia el número: se borra el dígito de al lado.
      const tipo = (evento as InputEvent).inputType;
      if (tipo?.startsWith('delete') && digitos(crudo) === digitos(this.texto())) {
        const atras = tipo === 'deleteContentBackward';
        let k = cursor;
        if (atras) while (k > 0 && !/\d/.test(crudo[k - 1]!)) k--;
        else while (k < crudo.length && !/\d/.test(crudo[k]!)) k++;
        if (atras ? k > 0 : k < crudo.length) {
          crudo = atras ? crudo.slice(0, k - 1) + crudo.slice(k) : crudo.slice(0, k) + crudo.slice(k + 1);
          cursor = atras ? k - 1 : k;
        }
      }
      // Deja el cursor delante de los mismos dígitos que tenía a su derecha.
      const aLaDerecha = digitos(crudo.slice(cursor));
      crudo = conMiles(crudo);
      el.value = crudo;
      let pos = crudo.length;
      for (let n = 0; n < aLaDerecha && pos > 0; ) if (/\d/.test(crudo[--pos]!)) n++;
      el.setSelectionRange(pos, pos);
    }
    this.enEdicion.set(crudo);
    const parseado = parsearImporte(crudo);
    this.valor.set(parseado);
    this.alCambiarFn(parseado);
  }

  /** Al salir del campo se normaliza: redondeo a la moneda y formato. */
  alSalir(): void {
    const actual = this.valor();
    if (actual != null) {
      const redondeado = redondearAMoneda(actual, this.monedaEfectiva());
      this.valor.set(redondeado);
      this.alCambiarFn(redondeado);
    }
    this.enEdicion.set(null);
    this.alTocar();
  }

  writeValue(valor: number | null): void {
    this.valor.set(valor);
    this.enEdicion.set(null);
  }
  registerOnChange(fn: (valor: number | null) => void): void {
    this.alCambiarFn = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.alTocar = fn;
  }

  /**
   * Sin esto, `formControl.disable()` no tenía efecto: el campo seguía
   * editable y seguía empujando valores al modelo.
   */
  setDisabledState(deshabilitado: boolean): void {
    this.deshabilitadoPorForm.set(deshabilitado);
  }
}

function digitos(texto: string): number {
  return texto.replace(/\D/g, '').length;
}

/**
 * «1234567» → «1.234.567». Lo que venga después de una coma queda tal cual:
 * el guaraní no lleva decimales, pero si alguien los escribe se redondean al
 * salir del campo en vez de pegarse a la parte entera.
 */
export function conMiles(texto: string): string {
  const coma = texto.indexOf(',');
  const entera = (coma < 0 ? texto : texto.slice(0, coma)).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const signo = texto.trim().startsWith('-') ? '-' : '';
  const miles = entera.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return signo + miles + (coma < 0 ? '' : ',' + texto.slice(coma + 1).replace(/\D/g, ''));
}
