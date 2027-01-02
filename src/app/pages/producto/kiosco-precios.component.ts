import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import type { LineaPrecio } from 'src/app/domains/moneda/lineas-precio';

/**
 * Los precios del kiosco: el primero en grande y los demás debajo, con su
 * bandera. Qué va en cada renglón lo decide `lineasDePrecio()`.
 *
 * ⚠️ El precio se achica midiendo el contenedor (`cqi`): quien lo usa tiene
 * que ser `container-type: inline-size`.
 */
@Component({
  selector: 'frc-kiosco-precios',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="cantidad">{{ etiqueta() }}</span>
    <span class="precio" [style.--largo]="lineas()[0]?.texto?.length">{{ lineas()[0]?.texto }}</span>
    @if (convirtiendo()) {
      <!-- Ocupa el lugar de reales y dólares sin verse, así la foto no salta. -->
      <div class="otras reservado"><span class="otra">R$</span><span class="otra">US$</span></div>
      <span class="nota reservado">{{ nota }}</span>
    } @else {
      @if (lineas().length > 1) {
        <div class="otras">
          @for (linea of lineas().slice(1); track $index) {
            <span class="otra">
              @if (linea.bandera; as src) {
                <img class="bandera" [src]="src" alt="" />
              }
              {{ linea.texto }}
            </span>
          }
        </div>
      }
      @if (hayConvertidos()) {
        <span class="nota">{{ nota }}</span>
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: var(--sp-1); }
    .cantidad {
      font-size: var(--fs-kiosco-etiqueta);
      color: var(--text-soft);
      animation: subir var(--kiosco-transicion) both;
    }
    .precio {
      /*
        Un precio largo («₲ 1.285.000») no entra al tamaño de siempre: se
        achica hasta caber en una línea. --largo es la cantidad de
        caracteres, que pone el template.
      */
      font-size: min(
        var(--fs-kiosco-precio),
        calc(100cqi / (var(--largo, 8) * var(--kiosco-ancho-cifra)))
      );
      font-weight: var(--fw-bold);
      line-height: 1;
      /* «₲» y la cifra van juntos: partidos, el número parece otro precio. */
      white-space: nowrap;
      color: var(--brand-text);
    }

    /* Reales y dólares: una grilla para que banderas e importes queden en columna. */
    .otras {
      align-self: center;
      display: grid;
      gap: var(--sp-2);
      margin-top: var(--sp-2);
      padding-top: var(--sp-3);
      border-top: 1px solid var(--border);
    }
    .otra {
      display: flex;
      align-items: center;
      gap: var(--sp-3);
      font-size: var(--fs-kiosco-dolar);
      line-height: 1.1;
      white-space: nowrap;
      color: var(--text-soft);
    }
    .otra:first-child {
      font-size: var(--fs-kiosco-real);
      font-weight: var(--fw-bold);
      color: var(--text);
    }
    .bandera {
      width: 1em;
      height: 1em;
      object-fit: cover;
      border-radius: var(--radius-full);
    }
    .nota {
      margin-top: var(--sp-2);
      font-size: var(--fs-kiosco-nota);
      color: var(--text-mute);
    }
    /* Mientras se convierte: ocupa su lugar sin verse, así la foto no salta. */
    .reservado { visibility: hidden; }
    .precio, .otra {
      font-family: var(--font-num);
      font-variant-numeric: tabular-nums;
      animation: subir var(--kiosco-transicion) both;
    }

    @media (min-width: 720px) and (orientation: landscape) {
      .otras { align-self: start; }
    }

    @keyframes subir {
      from { opacity: 0; transform: translateY(var(--sp-1)); }
    }
    @media (prefers-reduced-motion: reduce) {
      .cantidad, .precio, .otra { animation: none; }
    }
  `,
})
export class KioscoPreciosComponent {
  readonly etiqueta = input.required<string>();
  readonly lineas = input.required<readonly LineaPrecio[]>();
  /** Ya está el precio en guaraníes y faltan llegar las otras monedas. */
  readonly convirtiendo = input(false);

  readonly nota = 'Importes convertidos según la cotización del día';
  readonly hayConvertidos = computed(() => this.lineas().some((l) => l.convertida));
}
